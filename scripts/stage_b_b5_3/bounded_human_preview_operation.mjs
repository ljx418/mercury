#!/usr/bin/env node
// One narrowly bounded owner for the selected sequential human preview.
// The entrypoint is inert unless the current execution-control gate and the
// independently reviewed, hash-bound plan both explicitly admit this run.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { createHash, randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { performance } from "node:perf_hooks";

import { ACTIVE_REGISTRY_PATH, ACTIVE_REGISTRY_SHA256, FROZEN_SIX, RESERVE_SOURCES } from "./lib/registry.mjs";
import { consumeAuthorization, authorizationDigest, authorizationPaths, grantDigest, childGrantId } from "./lib/authorization.mjs";
import { browserScratchChildId, scratchChildEnvironment, removeScratchBatch, exactKeySet } from "./lib/browser_scratch.mjs";
import { resolveBrowserTransportAuthority, validBrowserStartupFailureFacts } from "./lib/browser_launch.mjs";
import { parseOwnedChromeArgv } from "./lib/owned_chrome.mjs";
import { claimPreviewAttempt, createPreviewPhaseTemp, previewPhaseClosureProved,
  transferPreviewDisposal, PREVIEW_BRIDGE_PROFILE, previewAttemptStorePath,
  privateDirectoryIdentity, sameDirectoryIdentity } from "./lib/preview_operation_custody.mjs";
import { buildCandidateLock, prepareCandidate, validatePrivateRoot } from "./lib/candidate_prepare.mjs";
import { resolveRuntimePython } from "./lib/candidate_dependencies.mjs";
import { CANDIDATE_FLOW_FAILURE, PREFLIGHT_PUBLIC_CHECK_IDS, PREFLIGHT_PUBLIC_PHASES, PREFLIGHT_PUBLIC_SIGNALS,
  runOfficialCandidateFlow, spawnProductionPreflight, validPreviewScopeHandshake } from "./lib/candidate_flow.mjs";
import { isOrder6Refusal, readPreviewCloseout } from "./lib/preview_closeout.mjs";
import { commitDesktopPreviewDelivery, discardDesktopPreviewDelivery, readOwnedDesktopCapture,
  stageDesktopPreviewDelivery, transferDesktopPreviewStage, PREVIEW_DESKTOP_ROOT } from "./lib/preview_desktop_delivery.mjs";
import { PREVIEW_RENEWED_WINDOW, PREVIEW_STANDING_WINDOW, claimStandingPreviewAttempt, standingClaimsMatch, standingSlotMatches,
  standingWindowTimingValid } from "./lib/preview_standing_window.mjs";
import { claimPreviewAuthorityEnvelope, previewAuthorityClaimMatches } from "./lib/preview_authority_envelope.mjs";
import { readClosedV76PreviewBasis, validateStandingDualPredecessor,
  prepareStandingDualPredecessor } from "./lib/preview_local_standing_admission.mjs";
import { isV78SecondDual, matchesV78AttemptStore, readClosedV78PreviewBasis, readV78QualificationDelta,
  validateV78SuccessorDebit, verifyV79MappingMaterial, v78SuccessorControlMatches,
  V79_MAPPING_MATERIAL } from "./lib/preview_v78_successor.mjs";
import { isMountedStandingSuccessor, isV80Successor, isV81Successor, isV82Successor, isV83Successor, isV84Successor, isV85Successor, isV86Successor, isV87Successor, isV88Successor, isV89Successor, isV90Successor, isV91Successor, isV92Successor, isV93Successor, isV94Successor, isV95Successor, isV96Successor, isV97Successor, isV98Successor, isV99Successor, isV100Successor, isV101Successor, V101_CONTROL_KEYS, isV102Successor, V102_CONTROL_KEYS, V102_OBSERVED_EXECUTION_PATHS, readV102SnapshotPinProof, readV100SnapshotPinProof, readV101SnapshotPinProof, v100ExecutionPinsMatch, readV99StrictQualification, V99_STRICT_SOURCE, V99_STRICT_REVIEWED_OWNERS,
  isV103Successor, V103_CONTROL_KEYS, readV103SnapshotPinProof,
  isV104Successor, V104_CONTROL_KEYS, readV104SnapshotPinProof,
  isV105Successor, V105_CLOSEOUT, V105_CONTROL_KEYS, readV105SnapshotPinProof,
  v105ExecutionPinsMatch, v105ExecutionPinPathsMatch,
  isV106Successor, V106_CLOSEOUT, V106_CONTROL_KEYS, readV106SnapshotPinProof,
  readV107StrictQualification, v106ExecutionPinsMatch, v106ExecutionPinPathsMatch,
  isV107Successor, V107_CLOSEOUT, V107_CONTROL_KEYS, V107_STATIC_ADMISSION_PATH,
  readV107SnapshotPinProof, v107ExecutionPinsMatch, v107ExecutionPinPathsMatch,
  isV108Successor, V108_CLOSEOUT, V108_CONTROL_KEYS, V108_STATIC_ADMISSION_PATH,
  readV108StrictQualification, readV108SnapshotPinProof, v108ExecutionPinsMatch, v108ExecutionPinPathsMatch,
  mountedStandingPrevious, readV79Successor,
  v79BuildMatches, v79LocalPlanMatches, v79SuccessorControlMatches,
  v79TargetMatches, verifyV79PredecessorDebit, v80LocalLineageMatches, V79_SUCCESSOR_OWNER } from "./lib/preview_v79_successor.mjs";
import { validatePreviewMediaTaskTerminal, validateNegativeAuthorityAcquisitionObservation } from "./lib/stage_a_diagnostics.mjs";
import { projectStageACancelObservation } from "./lib/stage_a_causal_trace.mjs";
import { parseStrictJson } from "./lib/strict_json.mjs";
import { CONCEPT_OPERATION_FAILURE_CODES, validConceptFailureClassification, validConceptFinishDiagnostic, validConceptWireViolations,
  ROUTE_A_GRAPH_APPROVAL, ROUTE_A_FOLLOWUP_GRAPH_APPROVAL,
  ROUTE_A_SHORT_ROOT_GRAPH_APPROVAL, SYNTHESIS_REFUSAL_ADAPTER_CODES, isPreviewProviderTransportAttempt } from "./lib/human_preview.mjs";
import { readStageAccounting } from "./lib/action_ledger.mjs";
import { detectAbsolutePaths } from "./lib/privacy.mjs";
import { detectSecretHits } from "./lib/contracts.mjs";
import { SOURCE_PRODUCER_STAGES, SOURCE_PRODUCER_OUTCOMES, sourceProducerStageRefusalAllowed } from "./lib/source_producer_stages.mjs";
import { sanitizeProducerObservation, SOURCE_PRODUCER_DIAGNOSTIC_SCHEMA } from "./lib/source_observation.mjs";
import { projectSourceProducerDiagnostic } from "./lib/secondary_qualification.mjs";
import { isPublicFailureCode } from "./lib/stable_failure_codes.mjs";
import { frozenV21Schema } from "./lib/v21_artifact.mjs";
import { createPreviewCookieInput, servePreviewCookieInput, checkPreviewCookieLaunchInput,
  PREFLIGHT_FACT_RECEIVER_CHECKS, PREFLIGHT_FACT_SENDER_CHECKS,
  NODE_ROW_RUNTIME_STARTUP_ENV, withoutCookieFileInputs, visionProviderHelper } from "./lib/owned_session.mjs";
import { neutralSynthesisCloseoutAdmitsSuccessor } from "./provider_synthesis_neutral_diagnostic.mjs";
import { postV74ReservationPath, postV74LocalReservation, postV74QualificationReceiptPath,
  validatePostV74LocalPlan, validatePostV74QualificationReceipt }
  from "./lib/post_v74_qualification.mjs";
import { POST_V74_SUCCESSOR_PROFILE, V76_STANDING_SUCCESSOR_PROFILE, isV76StandingSuccessor,
  SUPERVISION_SUCCESSOR_PROFILE, CANCELLATION_SUCCESSOR_PROFILE, CONTROLLER_SUCCESSOR_PROFILE, MAPPING_SUCCESSOR_PROFILE, MAPPING_MATERIAL_PATH, PREFLIGHT_SUCCESSOR_PROFILE,
  requiresOwnedPreviewPty, successorPolicy,
  preflightSuccessorApprovalMatches, preflightSuccessorAuthorizationMatches, preflightSuccessorTimingValid, verifyAttributionPredecessor }
  from "./lib/preview_attribution_draft.mjs";

export const PREVIEW_OPERATION = Object.freeze({
  planDirectory: "docs/active/project/design/gc-stage-c-visual-workspace",
  sourceReviewPattern: /^docs\/active\/project\/design\/gc-stage-c-visual-workspace\/242-preview-package-source-freeze-\d{4}-\d{2}-\d{2}(?:-r[1-9]\d*)?\.json$/,
  order5: Object.freeze({ order: "5", bvid: "BV1HTbi6LERi" }),
  order6: Object.freeze({ order: "6", bvid: "BV1qM9fB8Eb2" }),
  mode: "full_primary_core_secondary",
  maxRequests: 8,
  maxGraphCompletions: 1,
  maxDurationMs: 30 * 60 * 1000,
  terminationGraceMs: 90_000,
  minimumPrelaunchBytes: 8 * 1024 * 1024 * 1024,
  minimumFreeBytes: 8 * 1024 * 1024 * 1024,
  resourcePollIntervalMs: 5_000,
  browserExecutableSha256: "2d18db9d8608b052b6a552ee00ec1e830f93692e928b65ecc67d693bd33fe801",
  browserExecutableBytes: 278_568_152,
  browserExecutableSource: "existing_playwright_cache_chromium-1228",
  playwrightVersion: "1.60.0",
});

const TOOL_IDENTITY_FIELDS = Object.freeze(["node", "python", "platform", "playwright",
  "extensionDependencyTreeSha256", "extensionDependencyCount",
  "runtimeDependencyTreeSha256", "runtimeDependencyCount"]);

function toolIdentityFactsQualified(facts) {
  return Array.isArray(facts) && facts.length === TOOL_IDENTITY_FIELDS.length
    && TOOL_IDENTITY_FIELDS.every(field => facts.some(fact => fact?.field === field && fact.outcome === "match"));
}

const C3_V5_SCOPE = Object.freeze({
  root: "docs/active/project/contracts/gc-c3-concept-graph-scoped-v5",
  scopeFile: "operation-scope.json",
  approvalRecord: "docs/active/project/design/gc-stage-c-visual-workspace/242-v5-user-scope-approval-2026-12-03.md",
  approvalRecordSha256: "de409851e9b534c14b6a2a8e60738873f021c378d8ef06ee23f8d8f09620831e",
  order5Selection: "docs/active/project/design/gc-stage-c-visual-workspace/242-full-c3-option-B-user-selection-2026-11-30.json",
  order5SelectionSha256: "1581f697903f8baddb85a721a58a4948218f178561fdae7b43b9e7de47bc5584",
  order6Route: "docs/active/project/design/gc-stage-c-visual-workspace/242-sequential-core-route-A.md",
  order6RouteSha256: "5348c2f30f963f29a7762230a55b7bd72bd06cc79f11407419df9a5df8b7083b",
});
const C3_PROMPT_RUNTIME_ROOT = "docs/active/project/contracts/gc-c3-concept-graph-scoped-v6";
const C3_PROMPT_OPERATION_ROOT = "docs/active/project/contracts/gc-c3-concept-graph-scoped-v7";
const C3_PROMPT_POLICY_SHA256 = "5f0acd84e165468f2bf3fa2d003c990eb0c8311536a339e8f2673c24898dbfb3";
const C3_NODE_ROWS_ROOT = "docs/active/project/contracts/gc-c3-concept-graph-scoped-v8";
const C3_NODE_ROWS_MANIFEST = "d1cdda63de2639db93a65cbca96aba5025ee2abcb2038fa4cfb6e69ca2d9ee3c";
const C3_NODE_ROWS_FREEZE = "7b5d9f352022753b98b91be5c97053ab85112780426880d484526f2128b76b1c";
const C3_NODE_ROWS_LOAD_FACTS = Object.freeze({
  encoding: "evidence_scoped_node_rows_v1",
  transport: "178a16824ffd27e41632c10192f92bdd1d43526a62a5fe96a8c45d8d73d2f894",
  prompt: "e41a1f8a206a331a03b89eab7aebc2d446ec73fb62067406d18b0f49c1ec1f9a",
  profile: "minimax_guided_tool_v1",
});
const C3_CONTRACT_ROOT_ENV = "NAVIA_CONCEPT_GRAPH_CONTRACT_ROOT";
const C3_RUNTIME_DOCUMENTS = Object.freeze({
  "README.md": "a421f33750f28610333f32efc3c30a7c2ba67ae6e53ef974369c7aeaf1319804",
  "contract.md": "cc7b8c9eff4f8118fdc3949c8efc1c4973847d9c2df31947dc82e51356d56b14",
});

export function readPromptRuntimeSnapshotPins(repositoryRoot, sourcePins, operationFiles) {
  try {
    const root = C3_PROMPT_RUNTIME_ROOT;
    const manifestRef = `${root}/PAYLOAD_MANIFEST.sha256`;
    const manifestFile = resolveRepositoryFile(repositoryRoot, manifestRef);
    const bytes = fs.readFileSync(manifestFile);
    if (sourcePins[manifestRef] !== sha256(bytes)
        || operationFiles.get("policy.json") !== C3_PROMPT_POLICY_SHA256) return null;
    const result = { [manifestRef]: sha256(bytes) };
    for (const line of bytes.toString("utf8").trimEnd().split("\n")) {
      const item = /^([0-9a-f]{64})  ([A-Za-z0-9._-]+)$/.exec(line);
      if (!item) return null;
      const [, digest, name] = item, relative = `${root}/${name}`;
      if (Object.hasOwn(result, relative) || name === "operation-scope.json"
          || (!["freeze.json", "independent-review.json"].includes(name)
            && (C3_RUNTIME_DOCUMENTS[name] ?? operationFiles.get(name)) !== digest)
          || sha256(fs.readFileSync(resolveRepositoryFile(repositoryRoot, relative))) !== digest) return null;
      result[relative] = digest;
    }
    if (Object.keys(result).length !== operationFiles.size
        || result[`${root}/freeze.json`] !== sourcePins[`${root}/freeze.json`]
        || result[`${root}/policy.json`] !== C3_PROMPT_POLICY_SHA256) return null;
    const freeze = parseStrictJson(fs.readFileSync(resolveRepositoryFile(repositoryRoot, `${root}/freeze.json`)));
    const review = parseStrictJson(fs.readFileSync(resolveRepositoryFile(repositoryRoot, `${root}/independent-review.json`)));
    if (!Array.isArray(freeze.payloads) || freeze.payloads.length !== Object.keys(result).length - 2
        || new Set(freeze.payloads.map(item => item.file)).size !== freeze.payloads.length
        || freeze.payloads.some(item => ["freeze.json", "PAYLOAD_MANIFEST.sha256"].includes(item.file)
          || result[`${root}/${item.file}`] !== item.sha256)) return null;
    if (!contractPermissionBindingIsValid({ contract: { status: "approved", implementationAllowed: true,
      visibleActionAllowed: false, semanticReviewAllowed: false, fullGatesAllowed: false }, contractFreeze: freeze,
      contractReview: review, contractReviewSha256: result[`${root}/independent-review.json`] })) return null;
    return result;
  } catch { return null; }
}

export function readNodeRowRuntimeSnapshotPins(repositoryRoot, sourcePins) {
  try {
    const file = name => `${C3_NODE_ROWS_ROOT}/${name}`;
    const read = name => fs.readFileSync(resolveRepositoryFile(repositoryRoot, file(name)));
    const manifestRef = file("PAYLOAD_MANIFEST.sha256");
    const bytes = read("PAYLOAD_MANIFEST.sha256");
    if (sourcePins[manifestRef] !== C3_NODE_ROWS_MANIFEST || sha256(bytes) !== C3_NODE_ROWS_MANIFEST
        || sourcePins[file("freeze.json")] !== C3_NODE_ROWS_FREEZE) return null;
    const result = { [manifestRef]: C3_NODE_ROWS_MANIFEST };
    for (const line of bytes.toString("utf8").trimEnd().split("\n")) {
      const parsed = /^([a-f0-9]{64})  ([A-Za-z0-9._-]+)$/.exec(line);
      if (!parsed) return null;
      const [, digest, name] = parsed, relative = file(name);
      if (Object.hasOwn(result, relative) || sha256(read(name)) !== digest) return null;
      result[relative] = digest;
    }
    return Object.keys(result).length === 19 && result[file("freeze.json")] === C3_NODE_ROWS_FREEZE
      && result[file("transport.schema.json")] === C3_NODE_ROWS_LOAD_FACTS.transport ? result : null;
  } catch { return null; }
}

export function verifyNodeRowRuntimeLoad({ snapshotRoot, python, sourcePins, spawnSyncImpl = spawnSync }) {
  try {
    if (!path.isAbsolute(snapshotRoot) || fs.realpathSync(snapshotRoot) !== snapshotRoot
        || typeof python !== "string" || !path.isAbsolute(python)
        || !readNodeRowRuntimeSnapshotPins(snapshotRoot, sourcePins)) return null;
    const runtime = path.join(snapshotRoot, "services/local-runtime");
    const contract = path.join(snapshotRoot, C3_NODE_ROWS_ROOT);
    const probe = [
      "import json, pathlib, sys",
      "runtime = pathlib.Path(sys.argv[1]).resolve()",
      "sys.path.insert(0, str(runtime))",
      "from navia_runtime.modules.media_companion.comprehension import concept_graph_contracts as contracts",
      "if not pathlib.Path(contracts.__file__).resolve().is_relative_to(runtime): sys.exit(1)",
      "package = contracts.ConceptGraphContractPackage()",
      "if package.root.resolve() != pathlib.Path(sys.argv[2]).resolve(): sys.exit(2)",
      'print(json.dumps(dict(encoding=package.candidate_encoding(), transport=package.transport_schema_sha256(),',
      ' prompt=package.system_prompt_sha256(), profile=package.concept_transport_profile({"structureMode":"openai_chat_object"}))))',
    ].join("\n");
    const report = spawnSyncImpl(python, ["-I", "-B", "-c", probe, runtime, contract], {
      cwd: runtime, env: { PATH: "/usr/bin:/bin", LANG: "C.UTF-8", [C3_CONTRACT_ROOT_ENV]: contract },
      encoding: "utf8", timeout: 8000, maxBuffer: 4096,
    });
    return report.status === 0 && isDeepStrictEqual(parseStrictJson(report.stdout), C3_NODE_ROWS_LOAD_FACTS)
      ? Object.freeze({ contract, python, facts: C3_NODE_ROWS_LOAD_FACTS }) : null;
  } catch { return null; }
}

export function bindNodeRowRunnerEnvironment({ snapshotRoot, environment, proof }) {
  if (!proof || !environment || Object.hasOwn(environment, C3_CONTRACT_ROOT_ENV)
      || Object.hasOwn(environment, NODE_ROW_RUNTIME_STARTUP_ENV)
      || proof.contract !== path.join(snapshotRoot, C3_NODE_ROWS_ROOT)
      || proof.python !== environment.NAVIA_RUNTIME_PYTHON
      || !isDeepStrictEqual(proof.facts, C3_NODE_ROWS_LOAD_FACTS)) return null;
  return { ...environment, [C3_CONTRACT_ROOT_ENV]: proof.contract, [NODE_ROW_RUNTIME_STARTUP_ENV]: "1" };
}

export function verifyStrictGraphRuntimeLoad({ snapshotRoot, python, spawnSyncImpl = spawnSync }) {
  try {
    if (!path.isAbsolute(snapshotRoot) || fs.realpathSync(snapshotRoot) !== snapshotRoot
        || typeof python !== "string" || !path.isAbsolute(python)) return false;
    const runtime = path.join(snapshotRoot, "services/local-runtime");
    const contract = path.join(snapshotRoot, "docs/active/project/contracts/gc-c3-concept-graph-scoped-v6");
    const probe = [
      "import pathlib,sys",
      "runtime = pathlib.Path(sys.argv[1])",
      "sys.path.insert(0,str(runtime))",
      "from navia_runtime.modules.media_companion.comprehension import concept_graph as graph, strict_graph_preview as bridge",
      "assert all(pathlib.Path(m.__file__).resolve().is_relative_to(runtime) for m in (graph, bridge))",
      "package = graph.concept_graph_package()",
      "assert package.root.resolve() == pathlib.Path(sys.argv[2])",
      "graph.StrictConceptGraphTransport(package, graph.strip_annotations(package.transport_schema()))",
    ].join("\n");
    const result = spawnSyncImpl(python, ["-I", "-B", "-c", probe, runtime, contract], {
      cwd: runtime, env: { PATH: "/usr/bin:/bin", LANG: "C.UTF-8" },
      encoding: "utf8", timeout: 8000, maxBuffer: 4096,
    });
    return result.status === 0;
  } catch { return false; }
}

export function nodeRowInterpreterPin(value) {
  if (!value || !/^[a-f0-9]{64}$/.test(value.binarySha256 ?? "")
      || !/^[a-f0-9]{64}$/.test(value.distributionsSha256 ?? "")
      || typeof value.version !== "string") return null;
  const { binarySha256, distributionsSha256, version } = value;
  return { binarySha256, distributionsSha256, version };
}

export function previewTerminalPaths(runId) {
  if (typeof runId !== "string" || !/^gc-b6b-[0-9]{8}T[0-9]{6}Z$/.test(runId)) return null;
  const directory = `docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-${runId}`;
  return { terminal: `${directory}/preview-terminal.json`, manifest: `${directory}/PAYLOAD_MANIFEST.sha256` };
}

export function previewTerminalTargetIsFresh(repositoryRoot, runId, fsImpl = fs) {
  const paths = previewTerminalPaths(runId);
  if (!paths) return false;
  try {
    const root = fsImpl.realpathSync(path.resolve(repositoryRoot));
    const directory = path.resolve(root, path.dirname(paths.terminal));
    if (!directory.startsWith(`${root}${path.sep}`)) return false;
    const relative = path.relative(root, directory).split(path.sep).filter(Boolean);
    let current = root;
    for (let index = 0; index < relative.length; index += 1) {
      current = path.join(current, relative[index]);
      try {
        const stat = fsImpl.lstatSync(current);
        if (stat.isSymbolicLink() || !stat.isDirectory()) return false;
        if (index === relative.length - 1) return false;
      } catch (error) {
        if (error?.code === "ENOENT") return true;
        return false;
      }
    }
    return false;
  } catch { return false; }
}

function validOperationPlanPath(value, suffix) {
  return typeof value === "string"
    && new RegExp(`^${PREVIEW_OPERATION.planDirectory}/242-bounded-B-prelaunch-v[0-9]+-${suffix}\\.json$`).test(value);
}

export const PREVIEW_OPERATION_FAILURE = Object.freeze({
  GATE: "HPREVIEW_OPERATION_GATE_CLOSED",
  PLAN: "HPREVIEW_OPERATION_PLAN_INVALID",
  REVIEW: "HPREVIEW_OPERATION_REVIEW_INVALID",
  ROOT: "HPREVIEW_OPERATION_ROOT_INVALID",
  AUTHORIZATION: "HPREVIEW_OPERATION_AUTHORIZATION_FAILED",
  GRANTS: "HPREVIEW_OPERATION_GRANTS_INVALID",
  RUNNER: "HPREVIEW_OPERATION_RUNNER_FAILED",
  CLEANUP: "HPREVIEW_OPERATION_CLEANUP_FAILED",
  SOURCE_FREEZE: "HPREVIEW_OPERATION_SOURCE_FREEZE_INVALID",
  LEDGER: "HPREVIEW_OPERATION_LEDGER_INVALID",
  DISK_RESERVE: "HPREVIEW_OPERATION_DISK_RESERVE_BREACHED",
  PROCESS_OWNERSHIP: "HPREVIEW_OPERATION_RUNNER_OWNERSHIP_UNKNOWN",
  BROWSER_IDENTITY: "HPREVIEW_OPERATION_BROWSER_IDENTITY_INVALID",
  BROWSER_PROC_ENTRY_MISSING: "HPREVIEW_OPERATION_BROWSER_PROC_ENTRY_MISSING",
  BROWSER_OBSERVATION_UNAVAILABLE: "HPREVIEW_OPERATION_BROWSER_OBSERVATION_UNAVAILABLE",
  DESKTOP_DELIVERY: "HPREVIEW_DESKTOP_DELIVERY_INCOMPLETE",
  CONTRACT_AUTHORITY: "HPREVIEW_OPERATION_CONTRACT_AUTHORITY_MISSING",
});

export function isPreviewSourceReviewPath(value) {
  return typeof value === "string" && PREVIEW_OPERATION.sourceReviewPattern.test(value);
}

export function contractPermissionBindingIsValid({ contract, contractFreeze, contractReview,
  contractReviewSha256, operationScopeValid = false } = {}) {
  const visibleActionAllowed = contract?.visibleActionAllowed;
  const expectedResult = visibleActionAllowed === true
    ? "READY_FOR_BOUNDED_VISIBLE_ACTION" : "READY_FOR_OFFLINE_IMPLEMENTATION";
  return contract?.status === "approved" && contract?.implementationAllowed === true
    && typeof visibleActionAllowed === "boolean"
    && contract?.semanticReviewAllowed === false && contract?.fullGatesAllowed === false
    && contractFreeze?.schemaVersion === "navia-c3-freeze/v1"
    && contractFreeze?.status === "approved"
    && contractFreeze?.implementationAllowed === contract.implementationAllowed
    && contractFreeze?.visibleActionAllowed === visibleActionAllowed
    && contractFreeze?.semanticReviewAllowed === contract.semanticReviewAllowed
    && contractFreeze?.fullGatesAllowed === contract.fullGatesAllowed
    && contractFreeze?.approval?.result === expectedResult
    && contractFreeze?.approval?.independentReview === "independent-review.json"
    && contractFreeze?.approval?.independentReviewSha256 === contractReviewSha256
    && contractReview?.schemaVersion === "navia-c3-independent-review/v1"
    && contractReview?.independent === true && contractReview?.result === expectedResult
    && contractReview?.noLiveAuthorization === true
    && (visibleActionAllowed !== true || (operationScopeValid === true
      && contractReview?.operationScopeReviewed === true
      && contractReview?.perOperationProductConfirmationRequired === true));
}

export function validateC3BoundedOperationScope({ scope, approvalRecordBytes, order5SelectionBytes,
  order6RouteBytes } = {}) {
  try {
    if (!Buffer.isBuffer(approvalRecordBytes) || !Buffer.isBuffer(order5SelectionBytes)
        || !Buffer.isBuffer(order6RouteBytes)
        || sha256(approvalRecordBytes) !== C3_V5_SCOPE.approvalRecordSha256
        || sha256(order5SelectionBytes) !== C3_V5_SCOPE.order5SelectionSha256
        || sha256(order6RouteBytes) !== C3_V5_SCOPE.order6RouteSha256) return false;
    const order5Selection = JSON.parse(order5SelectionBytes.toString("utf8"));
    const routeText = order6RouteBytes.toString("utf8");
    const expected = {
      schemaVersion: "navia-c3-bounded-operation-scope/v1",
      status: "approved_for_preparation",
      scopeId: "hpreview-order5-c3-then-order6-core-v1",
      approvalRecord: { path: C3_V5_SCOPE.approvalRecord, sha256: C3_V5_SCOPE.approvalRecordSha256 },
      authorityBindings: {
        order5SelectionPath: C3_V5_SCOPE.order5Selection,
        order5SelectionSha256: C3_V5_SCOPE.order5SelectionSha256,
        order6RoutePath: C3_V5_SCOPE.order6Route,
        order6RouteSha256: C3_V5_SCOPE.order6RouteSha256,
      },
      operation: {
        sources: [
          { order: 5, bvid: PREVIEW_OPERATION.order5.bvid, mode: "full",
            graphCompletionsMaximum: 1, sharedSynthesisFamilyRequestsMaximum: 8 },
          { order: 6, bvid: PREVIEW_OPERATION.order6.bvid, mode: "core",
            graphCompletionsMaximum: 0, synthesisRequestsMaximum: 8 },
        ],
        executionOrder: [5, 6], automaticRetries: 0, transportRetries: 0,
        reserveSources: 0, substitutions: 0, queueOrConcurrency: false, blindReview: false,
      },
      review: { semanticReviewAllowed: false, fullGatesAllowed: false, stagePass: false, v3Pass: false },
      authorizationSemantics: {
        visibleActionPermissionIsScopeCeilingOnly: true,
        currentRunAuthorizationGranted: false,
        freshOperationPlanAndIndependentReviewRequired: true,
      },
      livePrerequisites: {
        freshRunSpecificHarnessGrantRequired: true,
        authenticatedPerOperationProductConfirmationRequired: true,
        productConfirmationMustBindRunSourceRecipientAndInputHash: true,
        harnessGrantIsNotProductConfirmation: true,
      },
      failurePolicy: "Stop on source refusal, HTTP 429, unknown request accounting, identity drift, privacy failure, or uncertain cleanup; preserve the result and never auto-retry.",
    };
    return isDeepStrictEqual(scope, expected)
      && order5Selection?.schemaVersion === "navia-user-material-selection/v1"
      && order5Selection?.decision === "B_single_fresh_order5_full_C3"
      && order5Selection?.source?.order === 5
      && order5Selection?.source?.bvid === PREVIEW_OPERATION.order5.bvid
      && order5Selection?.graphCompletionsMaximum === 1
      && order5Selection?.sharedSynthesisFamilyRequestsMaximum === 8
      && order5Selection?.automaticRetries === 0 && order5Selection?.transportRetries === 0
      && routeText.includes("primary6 BV1qM9fB8Eb2")
      && routeText.includes("graph0") && routeText.includes("at most8 comprehension requests per task");
  } catch { return false; }
}

const OWNED_RUNNER_SPAWNS = new WeakMap();
const VERIFIED_RUNNER_EXIT_WINDOWS = new WeakMap();

function safePreviewFailureCode(code) {
  const exactProductCodes = frozenV21Schema().$defs.FailureCode.enum;
  const exactAdapterCodes = [
    "V352_ASK_EVIDENCE_UNCLOSED", "V352_ASK_RESPONSE_INVALID", "V352_ASK_VISUAL_EVIDENCE_INVALID",
    "V352_SYNTHESIS_CREDENTIAL_REGION_MISMATCH", "V352_SYNTHESIS_EVIDENCE_UNCLOSED",
    "V352_SYNTHESIS_INPUT_INVALID", "V352_SYNTHESIS_PROVIDER_UNAVAILABLE",
    "V352_SYNTHESIS_RESPONSE_INVALID", "V352_SYNTHESIS_STYLE_INVALID",
    "V352_SYNTHESIS_TASK_UNSUPPORTED", "V352_SYNTHESIS_TIMEOUT", "V352_SYNTHESIS_TIME_INVALID",
  ];
  return code === null || code === undefined
    || Object.values(PREVIEW_OPERATION_FAILURE).includes(code)
    || Object.values(CANDIDATE_FLOW_FAILURE).includes(code)
    || (isPublicFailureCode(code, { reviewFamily: "v2" })
      && (!/^(?:V3510B|V352)_/.test(code)
        || exactProductCodes.includes(code) || exactAdapterCodes.includes(code)
        || Object.hasOwn(SYNTHESIS_REFUSAL_ADAPTER_CODES, code)));
}

function validSerializedPreviewFailureCode(code) {
  return code === null || (typeof code === "string" && safePreviewFailureCode(code));
}

function validPrimarySynthesisRefusal(attempt, record) {
  if (!isPreviewProviderTransportAttempt(attempt)) return false;
  const [primary, secondary] = Array.isArray(record.sources) ? record.sources : [];
  const ledger = record.actionLedger;
  if (primary?.disposition !== "failed" || !Number.isSafeInteger(primary.requestCount) || primary.requestCount < 1
      || !Number.isSafeInteger(primary.attemptCount) || primary.attemptCount < 1
      || record.actionLedgerIntegrityKnown !== true || ledger?.providerCall !== primary.requestCount
      || ledger.sourceAttempt !== 1 || ledger.mediaTask !== 1
      || ledger.runtimeSynthesize !== primary.attemptCount || ledger.displayOperation !== 0
      || secondary?.requestCount !== null || secondary.attemptCount !== null
      || secondary.qualified !== false || secondary.artifactBound !== false
      || record.graphOutboundRequests !== null || record.graphOutcome?.terminal !== null
      || record.previewPredicate?.primaryArtifactBound !== false || record.previewPredicate?.primaryDisplayCaptured !== false
      || record.previewReadyObserved !== false || record.operationSucceeded !== false) return false;
  const { upstreamHttpStatus: status, errorFamily: family } = attempt;
  switch (primary.failureCode) {
    case "V3510B_PROVIDER_UNAVAILABLE":
      return family === "http_error" && status !== null && (status < 200 || status >= 300);
    case "V3510B_PROVIDER_AUTHORIZATION_DENIED":
      return family === "http_error" && (status === 401 || status === 403);
    case "V3510B_PROVIDER_TIMEOUT":
      return family === "timeout" && status === null;
    case "V3510B_PROVIDER_RESPONSE_INVALID":
      return (family === "response_invalid" && status >= 200 && status < 300)
        || (family === "transport_error" && status === null);
    default:
      return false;
  }
}

const sha256 = value => createHash("sha256").update(value).digest("hex");
function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function parsePlanUtc(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(value)) return null;
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().replace(".000Z", "Z") === value ? parsed : null;
}

function planWindowIsCurrent(plan, now) {
  const operation = plan?.previewOperation;
  const limits = operation?.limits;
  const times = [plan?.atUtc, limits?.latestAdmissibleStartAtUtc, limits?.sessionStopAtUtc,
    limits?.parentCleanupDeadlineUtc, operation?.deleteByUtc].map(parsePlanUtc);
  if (times.some(value => value === null) || !(now instanceof Date) || !Number.isFinite(now.getTime())) return false;
  const [plannedAt, latestStart, sessionStop, cleanupDeadline, deleteBy] = times;
  return plannedAt <= now && now <= latestStart && latestStart < sessionStop
    && sessionStop <= cleanupDeadline && cleanupDeadline <= deleteBy;
}

function operationIdentityIsInPlanWindow(plan, operation) {
  const run = /^gc-b6b-([0-9]{8}T[0-9]{6}Z)$/.exec(operation?.runId ?? "");
  const authorization = /^authorization-hpreview-c3b-([0-9]{8}T[0-9]{6}Z)$/.exec(operation?.authorizationId ?? "");
  const limits = operation?.limits;
  if (!run || !authorization || run[1] !== authorization[1]) return false;
  const stamp = run[1];
  const identityAt = Date.parse(`${stamp.slice(0, 4)}-${stamp.slice(4, 6)}-${stamp.slice(6, 8)}`
    + `T${stamp.slice(9, 11)}:${stamp.slice(11, 13)}:${stamp.slice(13, 15)}Z`);
  const planAt = parsePlanUtc(plan?.atUtc);
  const latestStart = parsePlanUtc(limits?.latestAdmissibleStartAtUtc);
  return Number.isFinite(identityAt) && planAt !== null && latestStart !== null
    && planAt <= identityAt && identityAt <= latestStart;
}

export function validPreviewSourcePinCount(value, standing = false, freshPreflight = false, mapping = false, cancellation = false,
  postV74 = false, standingV76 = false) {
  if (standingV76) return Number.isInteger(value) && value >= 43 && value <= 64;
  return freshPreflight ? value === (postV74 ? 41 : cancellation ? 38 : mapping ? 37 : 34)
    : Number.isInteger(value) && value >= 9 && value <= (standing ? 32 : 23);
}

export const DELEGATED_GRAPH_APPROVAL = Object.freeze({
  path: "docs/active/project/design/gc-stage-c-visual-workspace/293-hpreview-handoff-fresh-user-approval.json",
  sha256: "3796242652666df379f033b8ce6942b46af55e86992690c90fafbc947db90130",
  profile: "codex_delegated_292_once",
});

export function claimBoundedPreviewAttempt(input, delegated) {
  const approval = delegatedApprovalClaimId(delegated);
  // Spend the approval first, so interruption cannot reopen it under a different run.
  if (delegated && (!approval || !claimPreviewAttempt({ ...input,
    planSha256: approvalClaimPlanIdentity(input, delegated), runId: approval, authorizationId: approval }))) return false;
  return claimPreviewAttempt(input);
}

export const ROUTE_A_PROPOSAL_SHA256 = "ca8f1dc6cf42ae886c58c224fa5e0e96575062788de8a5413a3de2b6735d175d";
export const ROUTE_A_FOLLOWUP_PROPOSAL_SHA256 = "a506209376994087249d20664fbebf64927beafeff8aae7ad0cc0f49e3535761";
export const ROUTE_A_BROWSER_QUALIFICATION = Object.freeze({
  path: "docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-chromium-supervisor-2e3e18e3b080c2e7863f17fab827ec418a13c6aa19be1a037c5824dcd2c5feee/qualification.json",
  sha256: "e49a1eebb5f06f3b1c286aaa23bd680cd1a9536c410129d5a90a30f7e3cb8c59",
});
export const ROUTE_A_SHORT_ROOT_PROPOSAL_SHA256 = "4991c5622d354ab04c0e00bdb28e0e2177f43e50e9487c083cc0ba5a0a57978d";
export const ROUTE_A_SHORT_ROOT_QUALIFICATION = Object.freeze({
  path: "docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-chromium-supervisor-b770a9470271a3ed95be522daab036ef39552bd16a6347b6b44245317b5f60f3/qualification.json",
  sha256: "55d29a773e3c4f4e8b2c74c41df834c9e9bcbb46e7abc6cdaec6568e5bf38070",
});
const STANDING_APPROVAL = Object.freeze({
  path: PREVIEW_STANDING_WINDOW.path, sha256: PREVIEW_STANDING_WINDOW.sha256, profile: PREVIEW_STANDING_WINDOW.profile,
});
const RENEWED_APPROVAL = Object.freeze({
  path: PREVIEW_RENEWED_WINDOW.path, sha256: PREVIEW_RENEWED_WINDOW.sha256, profile: PREVIEW_RENEWED_WINDOW.profile,
});
const successorProfiles = [PREFLIGHT_SUCCESSOR_PROFILE, CONTROLLER_SUCCESSOR_PROFILE, MAPPING_SUCCESSOR_PROFILE,
  CANCELLATION_SUCCESSOR_PROFILE, SUPERVISION_SUCCESSOR_PROFILE, POST_V74_SUCCESSOR_PROFILE];
const usesCancellationMaterial = profile => [CANCELLATION_SUCCESSOR_PROFILE, SUPERVISION_SUCCESSOR_PROFILE].includes(profile);
const isStandingApproval = approval => [STANDING_APPROVAL, RENEWED_APPROVAL, ...successorProfiles, V76_STANDING_SUCCESSOR_PROFILE].includes(approval);
const standingProfile = profile => [STANDING_APPROVAL, RENEWED_APPROVAL, ...successorProfiles, V76_STANDING_SUCCESSOR_PROFILE]
  .some(approval => approval.profile === profile);
const V61_CLOSEOUT = Object.freeze({
  path: "docs/active/project/design/stage-c-route-a-v61-execution-no-go.json",
  sha256: "4e015735f52a1848814d1895180fdbfb835e4d82d38717057d86fe10c49b9daa",
});
const STANDING_PINS = [
  "scripts/stage_b_b5_3/lib/preview_standing_window.mjs",
  "scripts/stage_b_b5_3/lib/preview_desktop_delivery.mjs",
  "scripts/stage_b_b5_3/lib/preview_closeout.mjs",
  ...["concept_graph", "diagnostics", "synthesis"].map(name =>
    `services/local-runtime/navia_runtime/modules/media_companion/comprehension/${name}.py`),
];
const STANDING_RESERVED_NO_DISPATCH = "HPREVIEW_STANDING_RESERVED_NO_DISPATCH";
const GRAPH_SOURCE = "services/local-runtime/navia_runtime/modules/media_companion/comprehension/";
const MAPPING_SOURCE = "services/local-runtime/navia_runtime/modules/media_companion/acquisition/";
const CASE_SOURCE = "scripts/stage_b_b5_3/";
const V62_MAPPING_BASELINE = Object.freeze({
  path: "docs/active/project/design/stage-c-route-a-v62-mapping-offline-scope.json", sha256: "f4e8eb945f6696a856c4f884423c1acc5fe9f0808e0cb9548fe8279f7d848cca",
});
const V63_RUN_ID = "gc-b6b-20261206T131250Z";
const V63_BUNDLE_MANIFEST_DRIFT = "B6_BUNDLE_MANIFEST_DRIFT";
const V63_DISPLAY_BASELINE = Object.freeze({
  path: "docs/active/project/design/stage-c-route-a-v63-display-offline-scope.json", sha256: "df23666ef5c27a181b75fd8359a8fd9289ad4bc66df08a4c0a3b64c797e7652c",
});
const V64_RUN_ID = "gc-b6b-20261206T143604Z";
const V64_MEDIA_TASK_BLOCKED = "B6_STAGE_A_MEDIA_TASK_BLOCKED";
const V64_MAPPING_BASELINE = Object.freeze({
  path: "docs/active/project/design/stage-c-route-a-v64-mapping-offline-scope.json", sha256: "4170d273f755470e3e1847ae76f976534afe7f436fbd3b90dc1f308c617845f9",
});
// The consumed v64 media task refused before mapping finalization could prove a
// receipt, so the only causal owner this classification may admit is the
// pending-proof context the bound offline witness pins.
const V64_CAUSAL_OWNER = `${MAPPING_SOURCE}proof_context.py`;
const STANDING_CAUSAL_OWNERS = Object.freeze({
  CONCEPT_GRAPH_INVALID: [`${GRAPH_SOURCE}concept_graph.py`, `${GRAPH_SOURCE}synthesis.py`, `${GRAPH_SOURCE}diagnostics.py`,
    `${CASE_SOURCE}lib/human_preview.mjs`, `${CASE_SOURCE}lib/preview_closeout.mjs`],
  B6_DISPLAY_SOURCE_UNAVAILABLE: [`${MAPPING_SOURCE}proof_context.py`, `${MAPPING_SOURCE}downloaders/yt_dlp.py`,
    `${MAPPING_SOURCE}timeline_provenance.py`],
  // The consumed v63 refusal stopped at the display bundle writer and its
  // validator. The concrete manifest predicate stays UNKNOWN, so this entry
  // names only the owners the public terminal actually reached.
  [V63_BUNDLE_MANIFEST_DRIFT]: [`${CASE_SOURCE}lib/display_capture.mjs`, `${CASE_SOURCE}lib/review_bundle.mjs`],
  // The consumed v64 media-task refusal is narrower than the v62 mapping
  // refusal it resembles: only the proof-context owner is admitted here.
  [V64_MEDIA_TASK_BLOCKED]: [V64_CAUSAL_OWNER],
  [STANDING_RESERVED_NO_DISPATCH]: [`${CASE_SOURCE}bounded_human_preview_operation.mjs`,
    `${CASE_SOURCE}lib/preview_standing_window.mjs`],
  [PREVIEW_OPERATION_FAILURE.DESKTOP_DELIVERY]: [`${CASE_SOURCE}lib/preview_desktop_delivery.mjs`,
    `${CASE_SOURCE}lib/human_preview.mjs`, `${CASE_SOURCE}bounded_human_preview_operation.mjs`],
  [PREVIEW_OPERATION_FAILURE.DISK_RESERVE]: [`${CASE_SOURCE}bounded_human_preview_operation.mjs`,
    `${CASE_SOURCE}lib/candidate_flow.mjs`],
  [PREVIEW_OPERATION_FAILURE.BROWSER_IDENTITY]: [`${CASE_SOURCE}lib/browser_launch.mjs`,
    `${CASE_SOURCE}bounded_human_preview_operation.mjs`],
});
const STANDING_EXTERNAL_CONDITION = Object.freeze({
  [PREVIEW_OPERATION_FAILURE.DISK_RESERVE]: "disk_capacity",
  [PREVIEW_OPERATION_FAILURE.BROWSER_IDENTITY]: "browser_host_readiness",
  CONCEPT_PROVIDER_UNAVAILABLE: "provider_availability",
});
const routeAScopes = new Map([
  [ROUTE_A_PROPOSAL_SHA256, ROUTE_A_GRAPH_APPROVAL],
  [ROUTE_A_FOLLOWUP_PROPOSAL_SHA256, ROUTE_A_FOLLOWUP_GRAPH_APPROVAL],
  [ROUTE_A_SHORT_ROOT_PROPOSAL_SHA256, ROUTE_A_SHORT_ROOT_GRAPH_APPROVAL],
  [PREVIEW_STANDING_WINDOW.sha256, STANDING_APPROVAL],
  [PREVIEW_RENEWED_WINDOW.sha256, RENEWED_APPROVAL],
  [PREFLIGHT_SUCCESSOR_PROFILE.sha256, PREFLIGHT_SUCCESSOR_PROFILE],
  [CONTROLLER_SUCCESSOR_PROFILE.sha256, CONTROLLER_SUCCESSOR_PROFILE],
  [MAPPING_SUCCESSOR_PROFILE.sha256, MAPPING_SUCCESSOR_PROFILE],
  [CANCELLATION_SUCCESSOR_PROFILE.sha256, CANCELLATION_SUCCESSOR_PROFILE],
  [SUPERVISION_SUCCESSOR_PROFILE.sha256, SUPERVISION_SUCCESSOR_PROFILE],
  [POST_V74_SUCCESSOR_PROFILE.sha256, POST_V74_SUCCESSOR_PROFILE],
  [V76_STANDING_SUCCESSOR_PROFILE.sha256, V76_STANDING_SUCCESSOR_PROFILE],
]);
const SHORT_ROOT_GEOMETRY_PINS = Object.freeze({
  "scripts/stage_b_b5_3/run_one_bvid.mjs": "b10838b98a8618aac8262fed4d5cc27aaf351da3d2c27d8cc297f8150562b524",
  "scripts/stage_b_b5_3/lib/preview_operation_custody.mjs": "2b7b52bf3294d4ac633cfa5494ef2fafbb15875fd40578c98ad7a4ec9d50808b",
  "scripts/stage_b_b5_3/lib/extension_fixture.mjs": "0bdee8a7f5e361ef2acbe8e98732884fb362c878f60bf915e86bf62e9cdd8cc0",
});

export function routeAShortRootGeometryMatches(pins, { v66 = false, qualifiedRunnerPin = V66_RUNNER_PIN } = {}) {
  return Object.entries(SHORT_ROOT_GEOMETRY_PINS).every(([relative, digest]) =>
    pins?.[relative] === (v66 && relative === `${CASE_SOURCE}run_one_bvid.mjs` ? qualifiedRunnerPin : digest));
}

export function routeAShortRootSocketFits(ownedRoot) {
  return typeof ownedRoot === "string" && path.isAbsolute(ownedRoot)
    && Buffer.byteLength(path.join(ownedRoot, "private", "phase-runner",
      ".org.chromium.Chromium.XXXXXX", "SingletonSocket")) <= 100;
}
const routeAApproval = delegated => [...routeAScopes.values()].includes(delegated);
const shortRootApproval = approval => approval === ROUTE_A_SHORT_ROOT_GRAPH_APPROVAL || isStandingApproval(approval);
const qualificationFor = approval => shortRootApproval(approval) ? ROUTE_A_SHORT_ROOT_QUALIFICATION
  : approval === ROUTE_A_FOLLOWUP_GRAPH_APPROVAL ? ROUTE_A_BROWSER_QUALIFICATION : null;

export const ROUTE_A_V66_EXTENSION = Object.freeze({
  logicalRoot: "apps/chrome-extension/chrome-mv3-unpacked",
  fileCount: 99,
  extensionManifestSha256: "73d5edd2fad9e0fc47ef8526b4ab1e0cc2a0a47b0a2be87fbbfc729b30d344b8",
  backgroundJsSha256: "90de9bec4ecb3c8cd6a9f9ce8a8d8d4dc939902046c04aa327f4f0eaec156797",
});
export const POST_V74_EXTENSION = Object.freeze({
  logicalRoot: ROUTE_A_V66_EXTENSION.logicalRoot,
  fileCount: 99,
  extensionManifestSha256: "f450d51e9737dd36af6d166db026a3d88e114700339532f221bd25ff94ac89fb",
  backgroundJsSha256: "dfe6bcaeeb70ee13bf1f2435696f9bbd93d75255592f8731d7a5ded86aedbe8c",
});
export const V66_PRODUCT_SOURCE_PINS = Object.freeze({
  "apps/chrome-extension/entrypoints/background/index.ts": "23d1caebdfe79056ee0835f1e172457f96496d6107f4247905b189748b9fd7e1",
  "apps/chrome-extension/src/modules/media_companion/PortalProcessingOwnerGuard.ts": "3eed2e15a4d70cf47cc2d9dde1b535e02b486ba04c72c30e8ce6c918e8aafd3a",
});
const V66_QUALIFICATION_PLAN = "docs/active/project/design/stage-c-route-a-v66-chromium-qualification-plan.json";
const V66_QUALIFICATION_APPROVAL = "docs/active/project/design/stage-c-route-a-v66-chromium-approval.json";
// The closed local qualification predates the receipt timestamp consumer fix.
// The fresh candidate still pins and rehashes the current operator separately.
const V66_QUALIFIED_OPERATOR_SHA256 = "6bca0c75d6a201b279fa9662b99e1ef305f00103e97fb42c707cd41e10220004";
const V66_RUNNER_PIN = "a7da568cc70501678492fc21a34eba595f40f9e545af894533d6c01466ad06ba";
const V66_EQUIVALENCE = Object.freeze({
  path: "docs/active/project/design/gc-stage-c-visual-workspace/242-v66-browser-runner-equivalence.json",
  sha256: "4e07945a0042cccd689404cf3c689261dcb68323843b6e849e3d0f7d50e111cb",
});

export function v66EffectiveRunnerPin(repositoryRoot, operation) {
  const source = operation?.sourceBuildBinding;
  const policy = successorPolicy(operation);
  const mapping = policy?.profile === MAPPING_SUCCESSOR_PROFILE;
  const cancellation = usesCancellationMaterial(policy?.profile);
  if (!Object.hasOwn(source ?? {}, "browserRunnerEquivalence")) return mapping || cancellation ? null : V66_RUNNER_PIN;
  try {
    if ((!mapping && !cancellation) || operation.standingAttempt?.ordinal !== policy.ordinal
        || !isDeepStrictEqual(source.browserRunnerEquivalence, V66_EQUIVALENCE)) return null;
    const eq = parseStrictJson(readStandingEvidence(repositoryRoot, V66_EQUIVALENCE));
    if (!isDeepStrictEqual(operation.browserQualification, eq.historicalQualification)
        || eq.runner.qualifiedSha256 !== V66_RUNNER_PIN
        || !readStandingEvidence(repositoryRoot, eq.diagnosticHelper)) return null;
    if (cancellation) {
      const proposal = readCancellationMaterial(repositoryRoot, operation);
      const current = proposal?.evidence?.browserEquivalenceContinuation;
      if (current?.priorEquivalenceSha256 !== V66_EQUIVALENCE.sha256
          || current.qualifiedRunnerSha256 !== V66_RUNNER_PIN || current.v72RunnerSha256 !== eq.runner.currentSha256
          || !readStandingEvidence(repositoryRoot, { path: eq.runner.path, sha256: current.currentRunnerSha256 })
          || !readStandingEvidence(repositoryRoot, { path: `${CASE_SOURCE}lib/stage_a_causal_trace.mjs`,
            sha256: current.passiveTraceHelperSha256 })) return null;
      return current.currentRunnerSha256;
    }
    if (!readStandingEvidence(repositoryRoot, { path: eq.runner.path, sha256: eq.runner.currentSha256 })) return null;
    return eq.runner.currentSha256;
  } catch { return null; }
}
const V65_RUN_ID = "gc-b6b-20261206T150309Z";
const V65_TERMINAL_SHA256 = "499319578705f456e27095df503cc7adcb9f67da4712aae1f77d53b52ba88618";
const V66_RUN_ID = "gc-b6b-20261206T162728Z";
const V66_TERMINAL_SHA256 = "43ddb2e43eaa46b8811b59276fc9c44aefbe7247c87ba5f6d8c9a66a8532ad8d";
const V67_PROVIDER_REFUSAL = Object.freeze({
  runId: "gc-b6b-20261206T165407Z",
  terminal: "03f733c485b900ba35fa55a3fe2e6184c1e5b26cce275827c9991db90778fd93",
  controller: "9b6509ef2b9d0dfe681c9bb58c07dab3b614c93ab214dc96c633182a7450d63a",
  plan: "3a98f23f3ff37e834ddf2129ac2f248ffa30181e202633a6b0c033eff190c867",
  recipient: "9a99fad9a72b7bb81362c876380c4c8f62a429f67644f40dcb32f7dbfdfe9fdc",
});
const isV68Successor = operation => usesV66Build(operation) && operation.standingAttempt?.ordinal === 7;
const isPreflightSuccessor = operation => {
  const policy = successorPolicy(operation);
  return Boolean(policy && operation.standingAttempt?.ordinal === policy.ordinal
    && (policy.profile === POST_V74_SUCCESSOR_PROFILE ? usesPostV74Build(operation) : usesV66Build(operation)));
};
const V67_AUDIO_WITNESS = Object.freeze({
  path: "docs/active/project/design/stage-c-route-a-v67-audio-proof-material-witness.json",
  sha256: "a62a81b6b10ea0002511fbc4bba4a6d4cd6e489269b43bfc9a1133616548539a",
});
const legacyBackgroundSha256 = "4244ab733c692fc53a5b02c97b950f86419f89e6662c5e00f3cdc221a24e9bbf";
const usesV66Build = operation => operation?.sourceBuildBinding?.extensionManifestSha256
  === ROUTE_A_V66_EXTENSION.extensionManifestSha256;
const isPostV74Profile = operation => successorPolicy(operation)?.profile === POST_V74_SUCCESSOR_PROFILE;
const usesPostV74Build = operation => (isPostV74Profile(operation) || isV76StandingSuccessor(operation))
  && operation.sourceBuildBinding?.extensionManifestSha256 === POST_V74_EXTENSION.extensionManifestSha256
  && operation.sourceBuildBinding?.backgroundJsSha256 === POST_V74_EXTENSION.backgroundJsSha256
  && operation.sourceBuildBinding?.extensionFileCount === POST_V74_EXTENSION.fileCount;

function validateReadOnlyExtensionMount({ repositoryRoot, mountBinding, fsImpl, uid, schema, logicalRoot }) {
  try {
    if (!exactKeySet(mountBinding, ["schemaVersion", "directoryIdentity"])
        || mountBinding.schemaVersion !== schema
        || !exactKeySet(mountBinding.directoryIdentity, ["dev", "ino", "uid"])
        || !Object.values(mountBinding.directoryIdentity).every(Number.isSafeInteger)
        || uid !== mountBinding.directoryIdentity.uid || uid <= 0) return false;
    const target = path.join(repositoryRoot, logicalRoot);
    if (fsImpl.realpathSync(repositoryRoot) !== repositoryRoot || fsImpl.realpathSync(target) !== target) return false;
    const actual = fsImpl.lstatSync(target);
    if (!actual.isDirectory() || (actual.mode & 0o777) !== 0o700
        || !sameDirectoryIdentity(actual, mountBinding.directoryIdentity)) return false;
    const targetField = target.replace(/[\t\n \\]/g, char => `\\${char.charCodeAt(0).toString(8).padStart(3, "0")}`);
    const mounts = fsImpl.readFileSync("/proc/self/mountinfo", "utf8").split("\n")
      .map(line => line.split(" ")).filter(fields => fields[4] === targetField);
    if (mounts.length !== 1 || mounts[0][5]?.split(",")[0] !== "ro") return false;
    const status = fsImpl.readFileSync("/proc/self/status", "utf8");
    if (!["CapInh", "CapPrm", "CapEff", "CapBnd", "CapAmb"].every(field =>
      new RegExp(`^${field}:\\s+0+$`, "m").test(status))) return false;
    return true;
  } catch { return false; }
}

export function validateV66MountedBuild({ repositoryRoot, mountBinding, fsImpl = fs, uid = process.getuid?.() }) {
  const logicalRoot = ROUTE_A_V66_EXTENSION.logicalRoot;
  if (!validateReadOnlyExtensionMount({ repositoryRoot, mountBinding, fsImpl, uid, logicalRoot,
    schema: "navia-route-a-v66-build-mount/v1" })) return false;
  try {
    const background = path.join(repositoryRoot, logicalRoot, "background.js");
    return fsImpl.lstatSync(background).isFile()
      && sha256(fsImpl.readFileSync(background)) === ROUTE_A_V66_EXTENSION.backgroundJsSha256;
  } catch { return false; }
}

export function readExtensionBuildFacts(repositoryRoot, logicalRoot, fsImpl = fs, physicalRoot = null) {
  const entries = [];
  const walk = directory => {
    for (const name of fsImpl.readdirSync(directory).sort()) {
      const absolute = path.join(directory, name);
      const stat = fsImpl.lstatSync(absolute);
      if (stat.isSymbolicLink()) throw new Error("extension_build_link");
      if (stat.isDirectory()) walk(absolute);
      else if (stat.isFile()) {
        const relative = path.posix.join(logicalRoot, path.relative(extensionRoot, absolute).split(path.sep).join("/"));
        const content = fsImpl.readFileSync(absolute);
        entries.push({ relative, line: `${relative}\t${sha256(content)}\t${content.length}` });
      } else throw new Error("extension_build_entry_type");
    }
  };
  const extensionRoot = physicalRoot ?? path.join(repositoryRoot, logicalRoot);
  walk(extensionRoot);
  entries.sort((left, right) => left.relative.localeCompare(right.relative));
  return { fileCount: entries.length, manifestSha256: sha256(entries.map(entry => entry.line).join("\n")),
    backgroundJsSha256: sha256(fsImpl.readFileSync(path.join(extensionRoot, "background.js"))) };
}

export function validatePostV74MountedBuild({ repositoryRoot, mountBinding, fsImpl = fs, uid = process.getuid?.() }) {
  return validateStandingMountedBuild({ repositoryRoot, mountBinding, extension: POST_V74_EXTENSION, fsImpl, uid });
}

export function validateStandingMountedBuild({ repositoryRoot, mountBinding, extension, fsImpl = fs, uid = process.getuid?.() }) {
  const logicalRoot = POST_V74_EXTENSION.logicalRoot;
  if (!validateReadOnlyExtensionMount({ repositoryRoot, mountBinding, fsImpl, uid, logicalRoot,
    schema: "navia-hpreview-post-v74-build-mount/v1" })) return false;
  try {
    const facts = readExtensionBuildFacts(repositoryRoot, logicalRoot, fsImpl);
    return facts.fileCount === extension.fileCount && facts.manifestSha256 === extension.extensionManifestSha256
      && facts.backgroundJsSha256 === extension.backgroundJsSha256;
  } catch { return false; }
}

const reviewedStandingExtension = operation => isMountedStandingSuccessor(operation) ? {
  fileCount: operation.sourceBuildBinding.extensionFileCount,
  extensionManifestSha256: operation.sourceBuildBinding.extensionManifestSha256,
  backgroundJsSha256: operation.sourceBuildBinding.backgroundJsSha256,
} : POST_V74_EXTENSION;

const standingMountMatches = (repositoryRoot, operation) => validateStandingMountedBuild({
  repositoryRoot, mountBinding: operation.sourceBuildBinding.buildMount, extension: reviewedStandingExtension(operation),
});

export const POST_V74_LOCAL_PLAN_PATH =
  "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-post-v74-qualification-plan.json";
export const POST_V74_LOCAL_REVIEW_PATH =
  "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-post-v74-qualification-review.json";
export const POST_V74_CORRECTED_LOCAL_PLAN_PATH = POST_V74_LOCAL_PLAN_PATH.replace("qualification-plan", "corrected-qualification-plan");
export const POST_V74_CORRECTED_LOCAL_REVIEW_PATH = POST_V74_LOCAL_REVIEW_PATH.replace("qualification-review", "corrected-qualification-review");

export function validatePostV74CandidateQualification({ repositoryRoot, operation, nowMs = Date.now(), checkMount = true }) {
  try {
    if (!usesPostV74Build(operation)) return false;
    const binding = operation.sourceBuildBinding;
    const proof = operation.browserQualification;
    const approvalRef = operation.standingAttempt?.changeEvidence;
    const approvalPath = successorPolicy(operation).approvalPath;
    const sharedStart = binding.qualificationSharedStart ?? 16;
    if (!exactKeySet(proof, ["plan", "review", "receipt"]) || approvalRef?.path !== approvalPath
      || proof.plan?.path !== (sharedStart === 17 ? POST_V74_CORRECTED_LOCAL_PLAN_PATH : POST_V74_LOCAL_PLAN_PATH)
      || proof.review?.path !== (sharedStart === 17 ? POST_V74_CORRECTED_LOCAL_REVIEW_PATH : POST_V74_LOCAL_REVIEW_PATH)
      || proof.receipt?.path !== postV74QualificationReceiptPath(approvalRef?.sha256)) return false;
    const material = readStandingEvidence(repositoryRoot, { path: POST_V74_SUCCESSOR_PROFILE.path,
      sha256: POST_V74_SUCCESSOR_PROFILE.sha256 });
    if (!material) return false;
    const approval = parseStrictJson(readStandingEvidence(repositoryRoot, approvalRef));
    const localPlan = parseStrictJson(readStandingEvidence(repositoryRoot, proof.plan));
    const localReview = parseStrictJson(readStandingEvidence(repositoryRoot, proof.review));
    const receipt = parseStrictJson(readStandingEvidence(repositoryRoot, proof.receipt));
    if (approval.runId !== operation.runId || approval.authorizationId !== operation.authorizationId
        || approval.shortRoot !== operation.rootBinding?.basename
        || localPlan.intentSha256 !== binding.qualificationIntentSha256 || (localPlan.sharedStart ?? 16) !== sharedStart
        || !isDeepStrictEqual(localPlan.browserIdentity, operation.browserIdentity)
        || !isDeepStrictEqual(localPlan.mountBinding, binding.buildMount)
        || !validatePostV74LocalPlan(localPlan, { approval, approvalSha256: approvalRef.sha256,
          materialSha256: POST_V74_SUCCESSOR_PROFILE.sha256, extension: POST_V74_EXTENSION, nowMs })
        || localReview.schemaVersion !== "navia-hpreview-post-v74-qualification-review/v1"
        || localReview.planSha256 !== proof.plan.sha256 || localReview.result !== "READY"
        || localReview.independentNoncontributor !== true
        || parsePlanUtc(operation.deleteByUtc) === null || Date.parse(operation.deleteByUtc) > Date.parse(localPlan.expiresAtUtc)
        || !validatePostV74QualificationReceipt(receipt, { plan: localPlan, planSha256: proof.plan.sha256,
          reviewSha256: proof.review.sha256, nowMs })) return false;
    const manifest = resolveRepositoryFile(repositoryRoot, path.posix.join(path.posix.dirname(proof.receipt.path),
      "PAYLOAD_MANIFEST.sha256"));
    const reserved = parseStrictJson(readStandingEvidence(repositoryRoot, { path: postV74ReservationPath(localPlan),
      sha256: receipt.reservationSha256 }));
    return manifest !== null && fs.readFileSync(manifest, "utf8") === `${proof.receipt.sha256}  qualification.json\n`
      && isDeepStrictEqual(reserved, postV74LocalReservation({ intentSha256: localPlan.intentSha256,
        approvalSha256: approvalRef.sha256, planSha256: proof.plan.sha256, reviewSha256: proof.review.sha256,
        localSharedStart: sharedStart }))
      && Object.entries(localPlan.sourcePins).every(([relative, sha256]) =>
        readStandingEvidence(repositoryRoot, { path: relative, sha256 }) !== null)
      && (!checkMount || validatePostV74MountedBuild({ repositoryRoot, mountBinding: binding.buildMount }));
  } catch { return false; }
}

export function validateV66Qualification({ repositoryRoot, operation }) {
  try {
    const qualification = operation.browserQualification;
    const bytes = readStandingEvidence(repositoryRoot, qualification);
    if (!bytes) return false;
    const receipt = parseStrictJson(bytes);
    const planFile = resolveRepositoryFile(repositoryRoot, V66_QUALIFICATION_PLAN);
    const approvalFile = resolveRepositoryFile(repositoryRoot, V66_QUALIFICATION_APPROVAL);
    if (!planFile || !approvalFile) return false;
    const planBytes = fs.readFileSync(planFile);
    const approvalBytes = fs.readFileSync(approvalFile);
    const plan = parseStrictJson(planBytes), approval = parseStrictJson(approvalBytes);
    const approvalSha256 = sha256(approvalBytes);
    const receiptPath = `docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-chromium-supervisor-${approvalSha256}/qualification.json`;
    const manifest = resolveRepositoryFile(repositoryRoot, path.posix.join(path.posix.dirname(receiptPath), "PAYLOAD_MANIFEST.sha256"));
    const approvedBuild = operation.sourceBuildBinding;
    const effectiveRunner = v66EffectiveRunnerPin(repositoryRoot, operation);
    const finishedAt = Date.parse(receipt.finishedAtUtc);
    const diagnostic = { attemptClaimed: true, browserContextReady: true, localPageVerified: true,
      browserClosed: true, ownedRootRemoved: true, passed: true, launchAttempts: 1, failureCode: null,
      extensionWorkerVerified: true };
    return usesV66Build(operation) && qualification.path === receiptPath
      && manifest !== null && fs.readFileSync(manifest, "utf8") === `${qualification.sha256}  qualification.json\n`
      && receipt.schemaVersion === "navia-route-a-v66-chromium-supervisor/v1"
      && receipt.approvalSha256 === approvalSha256 && plan.approvalSha256 === approvalSha256
      && receipt.planSha256 === sha256(planBytes) && receipt.signal === null && receipt.observedExitCode === 0
      && receipt.outcome === "qualified" && receipt.passed === true && isDeepStrictEqual(receipt.diagnostic, diagnostic)
      && receipt.namespaceExited === true && receipt.hostBuildUnchanged === true && receipt.ownedRootAbsent === true
      && receipt.standingStartsBefore === 4 && receipt.standingStartsReserved === 1
      && ([5, 6, 7].includes(operation.standingAttempt?.ordinal) || isPreflightSuccessor(operation))
      && operation.standingAttempt.ordinal + receipt.standingStartsReserved + Number(isV68Successor(operation))
        <= PREVIEW_STANDING_WINDOW.maximumAttempts
      && Number.isFinite(finishedAt) && new Date(finishedAt).toISOString() === receipt.finishedAtUtc
      && finishedAt <= Date.parse(approval.expiresAtUtc) && finishedAt >= Date.parse(approval.startsAtUtc)
      && finishedAt <= Date.parse(operation.limits?.latestAdmissibleStartAtUtc)
      && receipt.extensionManifestSha256 === ROUTE_A_V66_EXTENSION.extensionManifestSha256
      && plan.extensionManifestSha256 === ROUTE_A_V66_EXTENSION.extensionManifestSha256
      && receipt.mountBindingSha256 === sha256(JSON.stringify(plan.mountBinding))
      && isDeepStrictEqual(plan.mountBinding, approvedBuild.buildMount)
      && isDeepStrictEqual(plan.previewOperation?.browserIdentity, operation.browserIdentity)
      && isDeepStrictEqual(plan.productSourcePins, V66_PRODUCT_SOURCE_PINS)
      && Object.entries(V66_PRODUCT_SOURCE_PINS).every(([file, sha]) =>
        readStandingEvidence(repositoryRoot, { path: file, sha256: sha }) !== null)
      && plan.sourcePins?.[`${CASE_SOURCE}bounded_human_preview_operation.mjs`] === V66_QUALIFIED_OPERATOR_SHA256
      && effectiveRunner !== null && plan.sourcePins?.[`${CASE_SOURCE}run_one_bvid.mjs`] === V66_RUNNER_PIN
      && ["lib/browser_launch.mjs", "lib/extension_fixture.mjs",
        "lib/preview_operation_custody.mjs", "qualify_route_a_chromium.mjs", "run_one_bvid.mjs"].every(relative => {
        const source = `${CASE_SOURCE}${relative}`;
        return readStandingEvidence(repositoryRoot, { path: source,
          sha256: relative === "run_one_bvid.mjs" ? effectiveRunner : plan.sourcePins?.[source] }) !== null;
      })
      && validateV66MountedBuild({ repositoryRoot, mountBinding: approvedBuild.buildMount });
  } catch { return false; }
}

export function routeAFollowupStackMatches(binding, pins) {
  return binding?.extensionManifestSha256 === "50fdbdd3d89f9730ed184995e139650d9b0adba4d22598f129860a8c0f6e6f4c"
    && pins?.["scripts/stage_b_b5_3/lib/browser_launch.mjs"] === "714ab808359a88fd42366f37f38606e6b84c92bd6583adc7908643cab1841a84";
}
// This approval is for this installation's existing custody store, not a plan-selected store.
export const ROUTE_A_ATTEMPT_STORE_IDENTITY = Object.freeze({ dev: 2096, ino: 106719, uid: 1000 });
const ROUTE_A_REQUIRED_SOURCE_PINS = [
  "scripts/stage_b_b5_3/bounded_human_preview_operation.mjs",
  "scripts/stage_b_b5_3/run_one_bvid.mjs",
  "scripts/stage_b_b5_3/lib/human_preview.mjs",
  "scripts/stage_b_b5_3/production_preflight.mjs",
];

function delegatedApprovalClaimId(delegated) {
  if (isStandingApproval(delegated)) return null;
  if (routeAApproval(delegated)) return `approval-route-a-${delegated.sha256}`;
  if (delegated === true || delegated === DELEGATED_GRAPH_APPROVAL) return `approval-292-${DELEGATED_GRAPH_APPROVAL.sha256}`;
  return null;
}

function approvalClaimPlanIdentity({ planSha256, runId, authorizationId }, delegated) {
  // Preserve historical marker bytes while binding the new marker to its exact run pair.
  return routeAApproval(delegated)
    ? sha256(JSON.stringify([planSha256, runId, authorizationId])) : planSha256;
}

export function delegatedAttemptClaimsMatch({ store = previewAttemptStorePath(), storeIdentity, planSha256,
  runId, authorizationId, deleteByUtc, delegated = DELEGATED_GRAPH_APPROVAL }) {
  let directory;
  try {
    if (!sameDirectoryIdentity(privateDirectoryIdentity(store), storeIdentity)) return false;
    directory = fs.openSync(store, fs.constants.O_RDONLY | fs.constants.O_DIRECTORY | fs.constants.O_NOFOLLOW);
    const { dev, ino, uid } = fs.fstatSync(directory);
    if (!sameDirectoryIdentity({ dev, ino, uid }, storeIdentity)) return false;
    const approval = delegatedApprovalClaimId(delegated);
    if (!approval) return false;
    return [[approval, approval], [runId, authorizationId]].every(([run, auth]) => {
      const runSha256 = sha256(run);
      const handle = fs.openSync(`/proc/self/fd/${directory}/${runSha256}.attempt`,
        fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
      try {
        const stat = fs.fstatSync(handle);
        return stat.isFile() && stat.uid === process.getuid() && stat.size <= 2048
          && isDeepStrictEqual(JSON.parse(fs.readFileSync(handle, "utf8")), {
            schemaVersion: "navia-preview-attempt/v1", runSha256, authorizationSha256: sha256(auth),
            planSha256: run === approval
              ? approvalClaimPlanIdentity({ planSha256, runId, authorizationId }, delegated) : planSha256,
            deleteByUtc,
          });
      } finally { fs.closeSync(handle); }
    });
  } catch { return false; }
  finally { if (directory !== undefined) fs.closeSync(directory); }
}

export function admitBoundedPreviewAttempt({ environment, binding, input, delegated, mayClaim, standing, authority = null }) {
  const cookie = checkPreviewCookieLaunchInput({ environment, binding });
  if (!cookie.ok) return cookie;
  if (!mayClaim()) return { ok: false, code: PREVIEW_OPERATION_FAILURE.PLAN };
  const claimRun = () => isStandingApproval(delegated)
    ? claimStandingPreviewAttempt({ input, mayClaim, ordinal: standing?.ordinal,
      previousCloseoutVerified: standing?.previousCloseoutVerified, onReserved: standing?.onReserved })
    : claimBoundedPreviewAttempt(input, delegated);
  const debited = authority === null ? null : claimPreviewAuthorityEnvelope({
    ...authority, store: input.store, storeIdentity: input.storeIdentity, canStart: mayClaim,
  });
  const claimed = debited === null ? claimRun() : debited.ok;
  return claimed
    ? { ok: true, code: null } : { ok: false, code: PREVIEW_OPERATION_FAILURE.AUTHORIZATION,
      ...(debited?.code === "spent_without_admission" ? { authorityReservation: "spent_without_admission" } : {}) };
}

function graphConsentMode(operation, gate) {
  const policy = operation?.productConfirmationPolicy;
  if (policy?.trustedUserClickRequired === true && !Object.hasOwn(policy, "delegation")) {
    return gate?.graphDelegation === undefined && gate?.routeAProposalSha256 === undefined ? "personal" : null;
  }
  return exactGraphDelegation(operation, gate) ? "delegated" : null;
}

function exactGraphDelegation(operation, gate) {
  const policy = operation?.productConfirmationPolicy;
  const routeA = gate?.routeAProposalSha256;
  if (routeA !== undefined && !routeAScopes.has(routeA)) return null;
  const approval = routeAScopes.get(routeA) ?? DELEGATED_GRAPH_APPROVAL;
  const expected = { ...approval, recipientConfigSha256: policy?.delegation?.recipientConfigSha256 };
  return policy?.trustedUserClickRequired === false && isDeepStrictEqual(policy.delegation, expected)
    && /^[a-f0-9]{64}$/.test(expected.recipientConfigSha256 ?? "")
    && isDeepStrictEqual(gate?.graphDelegation, expected) ? approval : null;
}

export function readStandingEvidence(repositoryRoot, binding) {
  if (!exactKeySet(binding, ["path", "sha256"]) || !/^[a-f0-9]{64}$/.test(binding.sha256)) return null;
  const relative = binding.path;
  if (typeof relative !== "string" || !relative || path.isAbsolute(relative)
      || relative.split(/[\\/]/).some(part => !part || part === "." || part === "..")) return null;
  let fd;
  try {
    const root = fs.realpathSync.native(path.resolve(repositoryRoot));
    const target = path.resolve(root, relative);
    if (!target.startsWith(`${root}${path.sep}`) || fs.realpathSync.native(target) !== target) return null;
    fd = fs.openSync(target, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
    // Verify the actually opened file, not just the earlier path resolution.
    if (!fs.fstatSync(fd).isFile() || fs.readlinkSync(`/proc/self/fd/${fd}`) !== target) return null;
    const bytes = fs.readFileSync(fd);
    return sha256(bytes) === binding.sha256 ? bytes : null;
  } catch { return null; }
  finally { if (fd !== undefined) fs.closeSync(fd); }
}

export function checkPostV105StaticAdmission(repositoryRoot, binding) {
  return checkStaticAdmission(repositoryRoot, binding, "--check-post-v105-static-admission");
}

function isPostV106StaticAdmissionBinding(binding) {
  return exactKeySet(binding, ["path", "sha256"])
    && binding.path === "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v107-dual-static-admission.json"
    && /^[a-f0-9]{64}$/.test(binding.sha256);
}

export function checkPostV106StaticAdmission(repositoryRoot, binding) {
  return isPostV106StaticAdmissionBinding(binding)
    && checkStaticAdmission(repositoryRoot, binding, "--check-post-v106-static-admission");
}

function isPostV107StaticAdmissionBinding(binding) {
  return exactKeySet(binding, ["path", "sha256"]) && binding.path === V107_STATIC_ADMISSION_PATH
    && /^[a-f0-9]{64}$/.test(binding.sha256);
}

export function checkPostV107StaticAdmission(repositoryRoot, binding) {
  return isPostV107StaticAdmissionBinding(binding)
    && checkStaticAdmission(repositoryRoot, binding, "--check-post-v107-static-admission");
}

function isPostV108StaticAdmissionBinding(binding) {
  return exactKeySet(binding, ["path", "sha256"]) && binding.path === V108_STATIC_ADMISSION_PATH
    && /^[a-f0-9]{64}$/.test(binding.sha256);
}

export function checkPostV108StaticAdmission(repositoryRoot, binding) {
  return isPostV108StaticAdmissionBinding(binding)
    && checkStaticAdmission(repositoryRoot, binding, "--check-post-v108-static-admission");
}

function checkStaticAdmission(repositoryRoot, binding, flag) {
  if (!exactKeySet(binding, ["path", "sha256"]) || !/^[a-f0-9]{64}$/.test(binding.sha256)
      || !resolveRepositoryFile(repositoryRoot, binding.path)) return false;
  const result = spawnSync("/usr/bin/python3", ["-B", "scripts/verify_v3_execution_control.py",
    flag, binding.path, binding.sha256], {
    cwd: repositoryRoot, env: { PATH: "/usr/bin:/bin", LANG: "C.UTF-8" },
    // WSL can take longer to reread the pinned candidate in a mount namespace.
    stdio: "ignore", timeout: 30_000, killSignal: "SIGKILL",
  });
  return !result.error && result.status === 0;
}

export function readV79StagePacketPin(repositoryRoot, control) {
  try {
    const root = "docs/active/project/stage-packets/v3-stage-b-closeout-2026-10-31";
    const packetBytes = fs.readFileSync(resolveRepositoryFile(repositoryRoot, `${root}/stage-control.json`));
    const manifest = fs.readFileSync(resolveRepositoryFile(repositoryRoot, `${root}/PAYLOAD_MANIFEST.sha256`));
    const entries = manifest.toString("utf8").split("\n").filter(line => /\s+stage-control\.json$/.test(line));
    const packetSha256 = sha256(packetBytes);
    if (entries.length !== 1 || entries[0] !== `${packetSha256}  stage-control.json`) return null;
    const packet = parseStrictJson(packetBytes), gate = control.nextClaudeCodeGate;
    const keys = ["operationProfile", "operationPlanPath", "operationPlanSha256",
      "operationReviewPath", "operationReviewSha256", "operationRunId", "operationAuthorizationId"];
    return packet.status === "bounded_preview_operation" && isDeepStrictEqual(packet.coordinate, control.coordinate)
      && isDeepStrictEqual(packet.previewOperationBinding, Object.fromEntries(keys.map(key => [key, gate[key]])))
      && ["postV79Admission", "standingAttempt", "browserQualification", "graphDelegation", "routeAProposalSha256", "strictGraphRouting"]
        .every(key => isDeepStrictEqual(packet[key], gate[key]))
      && (gate.standingAttempt?.ordinal !== 34 || isDeepStrictEqual(packet.v97PreviewCloseout, control.v97PreviewCloseout))
      && (gate.standingAttempt?.ordinal !== 35 || isDeepStrictEqual(packet.v98PreviewCloseout, control.v98PreviewCloseout))
      && (gate.standingAttempt?.ordinal !== 36 || (isDeepStrictEqual(packet.v99PreviewCloseout, control.v99PreviewCloseout)
        && isDeepStrictEqual(packet.v99StrictQualification, control.v99StrictQualification)))
      && (gate.standingAttempt?.ordinal !== 37 || ["v100PreviewCloseout", "v99StrictQualification", "v100SnapshotPinProof"]
        .every(key => isDeepStrictEqual(packet[key], control[key])))
      && (gate.standingAttempt?.ordinal !== 38 || V101_CONTROL_KEYS
        .every(key => isDeepStrictEqual(packet[key], control[key])))
      && (gate.standingAttempt?.ordinal !== 39 || V102_CONTROL_KEYS
        .every(key => isDeepStrictEqual(packet[key], control[key])))
      && (gate.standingAttempt?.ordinal !== 40 || V103_CONTROL_KEYS
        .every(key => exactKeySet(control[key], ["path", "sha256"]) && isDeepStrictEqual(packet[key], control[key])))
      && (gate.standingAttempt?.ordinal !== 41 || V104_CONTROL_KEYS
        .every(key => exactKeySet(control[key], ["path", "sha256"]) && isDeepStrictEqual(packet[key], control[key])))
      && (gate.standingAttempt?.ordinal !== 42 || (V105_CONTROL_KEYS
        .every(key => exactKeySet(control[key], ["path", "sha256"]) && isDeepStrictEqual(packet[key], control[key]))
        && exactKeySet(gate.postV105StaticAdmission, ["path", "sha256"])
        && isDeepStrictEqual(packet.postV105StaticAdmission, gate.postV105StaticAdmission)
        && exactKeySet(gate.browserObserver, ["path", "sha256"])
        && isDeepStrictEqual(packet.browserObserver, gate.browserObserver)))
      && (gate.standingAttempt?.ordinal !== 43 || (V106_CONTROL_KEYS
        .every(key => exactKeySet(control[key], ["path", "sha256"]) && isDeepStrictEqual(packet[key], control[key]))
        && isPostV106StaticAdmissionBinding(gate.postV106StaticAdmission)
        && isDeepStrictEqual(packet.postV106StaticAdmission, gate.postV106StaticAdmission)
        && exactKeySet(gate.browserObserver, ["path", "sha256"])
        && isDeepStrictEqual(packet.browserObserver, gate.browserObserver)))
      && (gate.standingAttempt?.ordinal !== 44 || (V107_CONTROL_KEYS
        .every(key => exactKeySet(control[key], ["path", "sha256"]) && isDeepStrictEqual(packet[key], control[key]))
        && isPostV107StaticAdmissionBinding(gate.postV107StaticAdmission)
        && isDeepStrictEqual(packet.postV107StaticAdmission, gate.postV107StaticAdmission)
        && exactKeySet(gate.browserObserver, ["path", "sha256"])
        && isDeepStrictEqual(packet.browserObserver, gate.browserObserver)))
      && (gate.standingAttempt?.ordinal !== 45 || (V108_CONTROL_KEYS
        .every(key => exactKeySet(control[key], ["path", "sha256"]) && isDeepStrictEqual(packet[key], control[key]))
        && isPostV108StaticAdmissionBinding(gate.postV108StaticAdmission)
        && isDeepStrictEqual(packet.postV108StaticAdmission, gate.postV108StaticAdmission)
        && exactKeySet(gate.browserObserver, ["path", "sha256"])
        && isDeepStrictEqual(packet.browserObserver, gate.browserObserver)))
      && (gate.standingAttempt?.ordinal !== 18 || isDeepStrictEqual(packet.v81DualPreviewCloseout, control.v81DualPreviewCloseout))
      && (gate.standingAttempt?.ordinal !== 19 || (isDeepStrictEqual(packet.v82LocalOnlyPreviewCloseout, control.v82LocalOnlyPreviewCloseout)
        && isDeepStrictEqual(packet.hpreviewStandingUserDirection, control.hpreviewStandingUserDirection)))
      && (gate.standingAttempt?.ordinal !== 20 || (isDeepStrictEqual(packet.v83PreviewCloseout, control.v83PreviewCloseout)
        && isDeepStrictEqual(packet.hpreviewStandingUserDirection, control.hpreviewStandingUserDirection)))
      && (gate.standingAttempt?.ordinal !== 21 || (isDeepStrictEqual(packet.v84PreviewCloseout, control.v84PreviewCloseout)
        && isDeepStrictEqual(packet.hpreviewStandingUserDirection, control.hpreviewStandingUserDirection)))
      && (gate.standingAttempt?.ordinal !== 22 || (isDeepStrictEqual(packet.v85PreviewCloseout, control.v85PreviewCloseout)
        && isDeepStrictEqual(packet.hpreviewStandingUserDirection, control.hpreviewStandingUserDirection)))
      && (gate.standingAttempt?.ordinal !== 23 || (isDeepStrictEqual(packet.v86PreviewCloseout, control.v86PreviewCloseout)
        && isDeepStrictEqual(packet.hpreviewStandingUserDirection, control.hpreviewStandingUserDirection)))
      && (gate.standingAttempt?.ordinal !== 24 || (isDeepStrictEqual(packet.v87PreviewCloseout, control.v87PreviewCloseout)
        && isDeepStrictEqual(packet.hpreviewStandingUserDirection, control.hpreviewStandingUserDirection)))
      && (gate.standingAttempt?.ordinal !== 25 || (isDeepStrictEqual(packet.v88PreviewCloseout, control.v88PreviewCloseout)
        && isDeepStrictEqual(packet.hpreviewStandingUserDirection, control.hpreviewStandingUserDirection)))
      && (gate.standingAttempt?.ordinal !== 26 || (isDeepStrictEqual(packet.v89PreviewCloseout, control.v89PreviewCloseout)
        && isDeepStrictEqual(packet.hpreviewStandingUserDirection, control.hpreviewStandingUserDirection)))
      && (gate.standingAttempt?.ordinal !== 27 || (isDeepStrictEqual(packet.v90PreviewCloseout, control.v90PreviewCloseout)
        && isDeepStrictEqual(packet.hpreviewStandingUserDirection, control.hpreviewStandingUserDirection)))
      && (gate.standingAttempt?.ordinal !== 28 || (isDeepStrictEqual(packet.v91PreviewCloseout, control.v91PreviewCloseout)
        && isDeepStrictEqual(packet.hpreviewStandingUserDirection, control.hpreviewStandingUserDirection)))
      && (gate.standingAttempt?.ordinal !== 29 || (isDeepStrictEqual(packet.v92PreviewCloseout, control.v92PreviewCloseout)
        && isDeepStrictEqual(packet.hpreviewStandingUserDirection, control.hpreviewStandingUserDirection)))
      && (gate.standingAttempt?.ordinal !== 30 || (isDeepStrictEqual(packet.v93PreviewCloseout, control.v93PreviewCloseout)
        && isDeepStrictEqual(packet.hpreviewStandingUserDirection, control.hpreviewStandingUserDirection)))
      && (gate.standingAttempt?.ordinal !== 33 || (isDeepStrictEqual(packet.v96PreviewCloseout, control.v96PreviewCloseout)
        && isDeepStrictEqual(packet.hpreviewStandingUserDirection, control.hpreviewStandingUserDirection)))
      && (gate.standingAttempt?.ordinal !== 32 || (isDeepStrictEqual(packet.v95PreviewCloseout, control.v95PreviewCloseout)
        && isDeepStrictEqual(packet.hpreviewStandingUserDirection, control.hpreviewStandingUserDirection)))
      && (gate.standingAttempt?.ordinal !== 31 || (isDeepStrictEqual(packet.v94PreviewCloseout, control.v94PreviewCloseout)
        && isDeepStrictEqual(packet.hpreviewStandingUserDirection, control.hpreviewStandingUserDirection)))
      && isDeepStrictEqual(packet.previewStandingAuthority, control.previewStandingAuthority)
      ? sha256(manifest) : null;
  } catch { return null; }
}

export function standingDualIntent(operation, planSha256) {
  const limits = operation.limits;
  return { effect: "dualPreview", slot: operation.authoritySpend.slot, effectSlot: operation.authoritySpend.effectSlot,
    runId: operation.runId, authorizationId: operation.authorizationId, planSha256,
    latestStartUtc: limits.latestAdmissibleStartAtUtc, sessionStopUtc: limits.sessionStopAtUtc,
    cleanupByUtc: limits.parentCleanupDeadlineUtc, deleteByUtc: operation.deleteByUtc,
    effects: { browser: 1, cookie: limits.cookieReadsMaximum, provider: limits.totalSynthesisAndGraphRequests,
      retries: limits.retryBudget, publicMetadata: limits.publicMetadataRequestsMaximum, sources: [
        { order: operation.source.order, bvid: operation.source.bvid, mode: "full",
          requests: limits.primarySynthesisAndGraphRequests, graph: limits.primaryGraphCompletions },
        { order: Number(operation.additionalSources[0].order), bvid: operation.additionalSources[0].bvid,
          mode: operation.additionalSources[0].mode, requests: limits.secondarySynthesisRequests,
          graph: limits.secondaryGraphCompletions },
      ] } };
}

export function readV79PreviewOperationBasis(control, operation, read, planSha256) {
  if (!isMountedStandingSuccessor(operation)) return null;
  if (isV105Successor(operation) && (!isDeepStrictEqual(operation.postV105StaticAdmission, control.nextClaudeCodeGate?.postV105StaticAdmission)
      || !isDeepStrictEqual(operation.browserObserver, control.nextClaudeCodeGate?.browserObserver)
      || !read(operation.postV105StaticAdmission))) return null;
  if (isV106Successor(operation) && (!isPostV106StaticAdmissionBinding(operation.postV106StaticAdmission)
      || !isDeepStrictEqual(operation.postV106StaticAdmission, control.nextClaudeCodeGate?.postV106StaticAdmission)
      || !isDeepStrictEqual(operation.browserObserver, control.nextClaudeCodeGate?.browserObserver)
      || !read(operation.postV106StaticAdmission))) return null;
  if (isV107Successor(operation) && (!isPostV107StaticAdmissionBinding(operation.postV107StaticAdmission)
      || !isDeepStrictEqual(operation.postV107StaticAdmission, control.nextClaudeCodeGate?.postV107StaticAdmission)
      || !isDeepStrictEqual(operation.browserObserver, control.nextClaudeCodeGate?.browserObserver)
      || !read(operation.postV107StaticAdmission))) return null;
  if (isV108Successor(operation) && (!isPostV108StaticAdmissionBinding(operation.postV108StaticAdmission)
      || !isDeepStrictEqual(operation.postV108StaticAdmission, control.nextClaudeCodeGate?.postV108StaticAdmission)
      || !isDeepStrictEqual(operation.browserObserver, control.nextClaudeCodeGate?.browserObserver)
      || !read(operation.postV108StaticAdmission))) return null;
  const successor = readV79Successor({ control, admission: operation.postV79Admission,
    authority: control.previewStandingAuthority, read, postV80: isV80Successor(operation),
    postV81: isV81Successor(operation), postV82: isV82Successor(operation), postV83: isV83Successor(operation), postV84: isV84Successor(operation), postV85: isV85Successor(operation), postV86: isV86Successor(operation), postV87: isV87Successor(operation), postV88: isV88Successor(operation), postV89: isV89Successor(operation), postV90: isV90Successor(operation), postV91: isV91Successor(operation), postV92: isV92Successor(operation), postV93: isV93Successor(operation), postV94: isV94Successor(operation), postV95: isV95Successor(operation), postV96: isV96Successor(operation), postV97: isV97Successor(operation), postV98: isV98Successor(operation), postV99: isV99Successor(operation), postV100: isV100Successor(operation), postV101: isV101Successor(operation), postV102: isV102Successor(operation), postV103: isV103Successor(operation), postV104: isV104Successor(operation), postV105: isV105Successor(operation), postV106: isV106Successor(operation), postV107: isV107Successor(operation), postV108: isV108Successor(operation) });
  if (!successor || !v79BuildMatches(successor.build, operation.sourceBuildBinding)
      || ((successor.postV99 || successor.postV100 || successor.postV101 || successor.postV102 || successor.postV103 || successor.postV104 || successor.postV105 || successor.postV106 || successor.postV107 || successor.postV108) && !isDeepStrictEqual(operation.strictGraphRouting?.qualification, successor.strictQualificationRef))
      || !isDeepStrictEqual(operation.browserIdentity, successor.prior.browserIdentity)
      || !isDeepStrictEqual(operation.launcherBinding.attemptStoreIdentity, successor.prior.launcherBinding.attemptStoreIdentity)
      || !isDeepStrictEqual(operation.productConfirmationPolicy.delegation, successor.prior.productConfirmationPolicy.delegation)
      || !v79TargetMatches(successor.spec.dual, standingDualIntent(operation, planSha256), operation.rootBinding.basename)) return null;
  return successor;
}

export function readStandingDualAuthority({ repositoryRoot, control, plan, planSha256, nowMs, store }) {
  return evaluateStandingDualAuthority({ repositoryRoot, control, plan, planSha256, nowMs, store,
    read: binding => readStandingEvidence(repositoryRoot, binding) });
}

export function checkStandingPreviewDispatch({ isLive, readPinnedEvidence, checkRecipient, checkDebit }) {
  if (!isLive()) return false;
  // Reuse only pinned bytes, never verdicts, clock samples or durable debit records.
  const reads = new Map();
  const read = binding => {
    if (!exactKeySet(binding, ["path", "sha256"])
        || typeof binding.path !== "string" || typeof binding.sha256 !== "string") return null;
    const key = JSON.stringify([binding.path, binding.sha256]);
    if (!reads.has(key)) reads.set(key, readPinnedEvidence(binding));
    return reads.get(key);
  };
  return checkRecipient(read) === true && checkDebit(read) === true && isLive() === true;
}

export function checkMountedStandingPreviewDispatch({ isLive, readPinnedEvidence, checkControl, readAuthority,
  checkRecipient, checkMount, checkDebit, preparedAtMs, claimedAt }) {
  if (!Number.isFinite(preparedAtMs) || !Number.isFinite(claimedAt) || claimedAt < preparedAtMs) return false;
  let current;
  // Only the evidence evaluation is shared within one synchronous guard.
  // The spent record is read at claimedAt and current control is checked again.
  return checkStandingPreviewDispatch({ isLive, readPinnedEvidence,
    checkRecipient: read => checkControl(read) && (current = readAuthority(read)) != null && checkRecipient(current),
    checkDebit: () => checkMount() && checkDebit(current, claimedAt) && checkControl(readPinnedEvidence),
  });
}

// Prepare the hash-verified history outside the child IPC window. The returned
// guard is scoped to one preflight child and never caches live authorization.
export function prepareMountedPreviewFactsGuard({ isLive, readPinnedEvidence, checkControl, readAuthority,
  checkRecipient, checkMount, checkDebit, checkActiveProof = () => true,
  preparedAtMs, claimedAt, nowMs = Date.now }) {
  const live = () => isLive() === true && nowMs() >= claimedAt;
  if (!Number.isFinite(preparedAtMs) || !Number.isFinite(claimedAt) || claimedAt < preparedAtMs
      || !live() || checkControl(readPinnedEvidence) !== true) return null;
  const history = new Map();
  let sealed = false;
  const readHistory = binding => {
    if (!exactKeySet(binding, ["path", "sha256"])
        || typeof binding.path !== "string" || typeof binding.sha256 !== "string") return null;
    const key = JSON.stringify([binding.path, binding.sha256]);
    if (!history.has(key) && !sealed) history.set(key, readPinnedEvidence(binding));
    return history.get(key) ?? null;
  };
  const current = readAuthority(readHistory);
  if (current == null) return null;
  let revoked = false;
  const guard = () => {
    try {
      if (!revoked && live() && checkControl(readPinnedEvidence) === true
          && checkRecipient(current) === true && checkMount() === true
          && checkDebit(current, claimedAt) === true
          && checkActiveProof(readPinnedEvidence) === true
          && checkControl(readPinnedEvidence) === true && live()) return true;
    } catch { /* A refused observation permanently closes this child guard. */ }
    revoked = true;
    return false;
  };
  if (!guard()) return null;
  sealed = true;
  return guard;
}

function v100ExecutionFreezeMatches(proof, freeze, source, postV105 = false, postV106 = false, postV107 = false, postV108 = false) {
  const matchPins = postV108 ? v108ExecutionPinsMatch : postV107 ? v107ExecutionPinsMatch : postV106 ? v106ExecutionPinsMatch : postV105 ? v105ExecutionPinsMatch : v100ExecutionPinsMatch;
  return matchPins(proof, freeze.sourcePins, source.sourcePinCount)
    && isDeepStrictEqual(freeze.executionClosureVerification, {
      sourcePins: proof.sourcePinCount, extensionFiles: proof.extensionFileCount,
      contractFiles: proof.contractFileCount, unresolved: 0,
    });
}

const V103_EXECUTION_PROOF_PATHS = [
  ...V102_OBSERVED_EXECUTION_PATHS,
  CASE_SOURCE + "lib/human_preview.mjs", CASE_SOURCE + "lib/preview_closeout.mjs",
  CASE_SOURCE + "bounded_human_preview_operation.mjs",
];
const V104_EXECUTION_PROOF_PATHS = [
  ...V103_EXECUTION_PROOF_PATHS, CASE_SOURCE + "lib/secondary_qualification.mjs",
  "services/local-runtime/navia_runtime/modules/media_companion/acquisition/downloaders/yt_dlp.py",
];

function reviewedExecutionPinsMatch(paths, buildReview, freeze, local) {
  return paths.every(file => {
    const digest = buildReview.sourcePins?.[file];
    return /^[a-f0-9]{64}$/.test(digest ?? "") && freeze.sourcePins?.[file] === digest && local.sourcePins?.[file] === digest;
  });
}

export function mountedFactsProofStillBound(operation, read, snapshotPinProofRef, inheritedStrictQualificationRef) {
  const proof = operation.browserQualification;
  const intent = parseStrictJson(read(operation.postV79Admission));
  const local = parseStrictJson(read(proof.plan));
  const source = operation.sourceBuildBinding;
  const freeze = parseStrictJson(read({ path: source.sourceReview, sha256: source.sourceReviewSha256 }));
  const buildReview = parseStrictJson(read(intent.buildReview));
  const postV105 = isV105Successor(operation);
  const postV106 = isV106Successor(operation);
  const postV107 = isV107Successor(operation);
  const postV108 = isV108Successor(operation);
  if (postV105 && (local.previousCloseoutSha256 !== V105_CLOSEOUT.sha256
      || !read(V105_CLOSEOUT) || !read(operation.postV105StaticAdmission))) return false;
  if (postV106 && (local.previousCloseoutSha256 !== V106_CLOSEOUT.sha256
      || !read(V106_CLOSEOUT) || !read(operation.postV106StaticAdmission)
      || !readV99StrictQualification(inheritedStrictQualificationRef, read))) return false;
  if (postV107 && (local.previousCloseoutSha256 !== V107_CLOSEOUT.sha256
      || !read(V107_CLOSEOUT) || !read(operation.postV107StaticAdmission))) return false;
  if (postV108 && (local.previousCloseoutSha256 !== V108_CLOSEOUT.sha256
      || !read(V108_CLOSEOUT) || !read(operation.postV108StaticAdmission))) return false;
  if (isV100Successor(operation) || isV101Successor(operation) || isV102Successor(operation) || isV103Successor(operation) || isV104Successor(operation) || postV105 || postV106 || postV107 || postV108) {
    const readProof = postV108 ? readV108SnapshotPinProof : postV107 ? readV107SnapshotPinProof : postV106 ? readV106SnapshotPinProof : postV105 ? readV105SnapshotPinProof : isV104Successor(operation) ? readV104SnapshotPinProof
      : isV103Successor(operation) ? readV103SnapshotPinProof
      : isV102Successor(operation) ? readV102SnapshotPinProof : isV101Successor(operation) ? readV101SnapshotPinProof : readV100SnapshotPinProof;
    if (!v100ExecutionFreezeMatches(readProof(snapshotPinProofRef, read, buildReview, buildReview.scope), freeze, source, postV105, postV106, postV107, postV108)) return false;
  }
  if (isV102Successor(operation) && !reviewedExecutionPinsMatch(V102_OBSERVED_EXECUTION_PATHS, buildReview, freeze, local)) return false;
  if (isV103Successor(operation) && !reviewedExecutionPinsMatch(V103_EXECUTION_PROOF_PATHS, buildReview, freeze, local)) return false;
  if ((isV104Successor(operation) || postV105 || postV106 || postV107 || postV108) && !reviewedExecutionPinsMatch(V104_EXECUTION_PROOF_PATHS, buildReview, freeze, local)) return false;
  if (isV99Successor(operation) || isV100Successor(operation) || isV101Successor(operation) || isV102Successor(operation) || isV103Successor(operation) || isV104Successor(operation) || postV105 || postV106 || postV107 || postV108) {
    const readStrictQualification = postV108 ? readV108StrictQualification : postV106 || postV107 ? readV107StrictQualification : readV99StrictQualification;
    const strict = readStrictQualification(operation.strictGraphRouting?.qualification, read);
    if (!strict || buildReview.sourcePins?.[V99_STRICT_SOURCE] !== strict.sourceSha256
        || !V99_STRICT_REVIEWED_OWNERS.every(file => {
          const digest = buildReview.sourcePins?.[file];
          return /^[a-f0-9]{64}$/.test(digest ?? "") && freeze.sourcePins?.[file] === digest && local.sourcePins?.[file] === digest;
        })) return false;
  }
  // These are the current build/qualification source pins, not closed run
  // evidence. A stale path or source change must still revoke this handoff.
  const pins = new Map();
  for (const sourcePins of [buildReview.sourcePins, local.sourcePins]) {
    for (const [path, digest] of Object.entries(sourcePins)) {
      if (pins.has(path) && pins.get(path) !== digest) return false;
      pins.set(path, digest);
    }
  }
  const qualificationManifest = Buffer.from(`${proof.receipt.sha256}  qualification.json\n`);
  const receiptRoot = path.posix.dirname(proof.receipt.path);
  return pins.size > 0 && [...pins].every(([path, sha256]) => read({ path, sha256 }) !== null)
    && read(proof.review) !== null && read(proof.receipt) !== null
    && read({ path: `${receiptRoot}/PAYLOAD_MANIFEST.sha256`, sha256: sha256(qualificationManifest) }) !== null
    && verifiedStandingBrowserObserver({ read, binding: postV105 || postV106 || postV107 || postV108 ? operation.browserObserver : freeze.refreshBasis?.browserObserver,
      receiptRoot, runId: local.runId, planSha256: proof.plan.sha256 });
}

function mountedLocalLineageMatches({ postV80, postV81, postV82, postV83, postV84, postV85, postV86, postV87, postV88, postV89, postV90, postV91, postV92, postV93, postV94, postV95, postV96, postV97, postV98, postV99, postV100, postV101, postV102, postV103, postV104, postV105, postV106, postV107, postV108, store, storeIdentity, planSha256, deleteByUtc }) {
  return !(postV80 || postV81 || postV82 || postV83 || postV84 || postV85 || postV86 || postV87 || postV88 || postV89 || postV90 || postV91 || postV92 || postV93 || postV94 || postV95 || postV96 || postV97 || postV98 || postV99 || postV100 || postV101 || postV102 || postV103 || postV104 || postV105 || postV106 || postV107 || postV108)
    || v80LocalLineageMatches({ store, storeIdentity, planSha256, deleteByUtc, postV81, postV82, postV83, postV84, postV85, postV86, postV87, postV88, postV89, postV90, postV91, postV92, postV93, postV94, postV95, postV96, postV97, postV98, postV99, postV100, postV101, postV102, postV103, postV104, postV105, postV106, postV107, postV108 });
}

export function validateMountedStandingLocalProof(input, { postV80, postV81, postV82, postV83, postV84, postV85, postV86, postV87, postV88, postV89, postV90, postV91, postV92, postV93, postV94, postV95, postV96, postV97, postV98, postV99, postV100, postV101, postV102, postV103, postV104, postV105, postV106, postV107, postV108, deleteByUtc }) {
  return mountedLocalLineageMatches({ postV80, postV81, postV82, postV83, postV84, postV85, postV86, postV87, postV88, postV89, postV90, postV91, postV92, postV93, postV94, postV95, postV96, postV97, postV98, postV99, postV100, postV101, postV102, postV103, postV104, postV105, postV106, postV107, postV108, store: input.store, storeIdentity: input.storeIdentity,
    planSha256: input.local.planSha256, deleteByUtc }) ? validateStandingDualPredecessor(input) : null;
}

function evaluateStandingDualAuthority({ repositoryRoot, control, plan, planSha256, nowMs, store, read, captureReadback }) {
  try {
    const operation = plan.previewOperation;
    const references = control.previewStandingAuthority;
    const spend = operation.authoritySpend;
    const proof = operation.browserQualification;
    if (!exactKeySet(references, ["envelope", "approval"])
        || !exactKeySet(spend, ["envelope", "approval", "slot", "effectSlot"])
        || !isDeepStrictEqual(spend.envelope, references.envelope)
        || !isDeepStrictEqual(spend.approval, references.approval)
        || !exactKeySet(proof, ["plan", "review", "receipt"])) return null;
    if (isMountedStandingSuccessor(operation)) {
      const successor = readV79PreviewOperationBasis(control, operation, read, planSha256);
      const storeIdentity = operation.launcherBinding.attemptStoreIdentity;
      if (!successor || spend.slot !== 2 || spend.effectSlot !== 1) return null;
      const priorIntent = standingDualIntent(successor.prior, successor.previous.plan.sha256);
      const priorDebit = () => verifyV79PredecessorDebit({ successor, read, priorIntent, store, storeIdentity });
      if (!captureReadback && !priorDebit()) return null;
      const planBytes = read(proof.plan), localPlan = parseStrictJson(planBytes);
      if (!v79LocalPlanMatches(successor, localPlan) || !standingLocalPinsPresent(localPlan.sourcePins)) return null;
      const lineageOptions = { postV80: successor.postV80, postV81: successor.postV81, postV82: successor.postV82, postV83: successor.postV83, postV84: successor.postV84, postV85: successor.postV85, postV86: successor.postV86, postV87: successor.postV87, postV88: successor.postV88, postV89: successor.postV89, postV90: successor.postV90, postV91: successor.postV91, postV92: successor.postV92, postV93: successor.postV93, postV94: successor.postV94, postV95: successor.postV95, postV96: successor.postV96, postV97: successor.postV97, postV98: successor.postV98, postV99: successor.postV99, postV100: successor.postV100, postV101: successor.postV101, postV102: successor.postV102, postV103: successor.postV103, postV104: successor.postV104, postV105: successor.postV105, postV106: successor.postV106, postV107: successor.postV107, postV108: successor.postV108,
        deleteByUtc: localPlan.deleteByUtc };
      const lineageDebit = () => mountedLocalLineageMatches({ ...lineageOptions, store, storeIdentity, planSha256: proof.plan.sha256 });
      const receiptRoot = `docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-standing-local-${localPlan.runId}`;
      if (proof.receipt.path !== `${receiptRoot}/qualification.json`) return null;
      if (successor.postV87 || successor.postV88 || successor.postV89 || successor.postV90 || successor.postV91 || successor.postV92 || successor.postV93 || successor.postV94 || successor.postV95 || successor.postV96 || successor.postV97 || successor.postV98 || successor.postV99 || successor.postV100 || successor.postV101 || successor.postV102 || successor.postV103 || successor.postV104 || successor.postV105 || successor.postV106 || successor.postV107 || successor.postV108) {
        const source = operation.sourceBuildBinding;
        const freeze = parseStrictJson(read({ path: source.sourceReview, sha256: source.sourceReviewSha256 }));
        if ((successor.postV100 || successor.postV101 || successor.postV102 || successor.postV103 || successor.postV104 || successor.postV105 || successor.postV106 || successor.postV107 || successor.postV108) && !v100ExecutionFreezeMatches(successor.snapshotPinProof, freeze, source, successor.postV105, successor.postV106, successor.postV107, successor.postV108)) return null;
        if ((successor.postV102 || successor.postV103 || successor.postV104 || successor.postV105 || successor.postV106 || successor.postV107 || successor.postV108) && !Object.entries(successor.observedExecutionPins).every(([file, digest]) =>
          freeze.sourcePins?.[file] === digest)) return null;
        if (!verifiedStandingBrowserObserver({
          read, binding: successor.postV105 || successor.postV106 || successor.postV107 || successor.postV108 ? operation.browserObserver : freeze.refreshBasis?.browserObserver,
          receiptRoot, runId: localPlan.runId, planSha256: proof.plan.sha256,
        })) return null;
        if (successor.postV99 || successor.postV100 || successor.postV101 || successor.postV102 || successor.postV103 || successor.postV104 || successor.postV105 || successor.postV106 || successor.postV107 || successor.postV108) {
          const old = successor.prior.sourceBuildBinding;
          const oldFreeze = parseStrictJson(read({ path: old.sourceReview, sha256: old.sourceReviewSha256 }));
          const contractPins = record => Object.fromEntries(Object.entries(record.sourcePins).filter(([file]) =>
            file.startsWith(`${C3_PROMPT_RUNTIME_ROOT}/`) || file.startsWith(`${C3_PROMPT_OPERATION_ROOT}/`)));
          if (!Object.entries(successor.strictReviewedPins).every(([file, digest]) =>
            freeze.sourcePins?.[file] === digest && localPlan.sourcePins?.[file] === digest)
              || !isDeepStrictEqual(source.approvedContracts, old.approvedContracts)
              || !isDeepStrictEqual(contractPins(freeze), contractPins(oldFreeze))
              || Object.keys(freeze.sourcePins).some(file => file.startsWith(`${C3_NODE_ROWS_ROOT}/`))) return null;
        }
      }
      const manifest = Buffer.from(`${proof.receipt.sha256}  qualification.json\n`);
      const authority = { references, envelopeBytes: read(references.envelope), expectedSha256: references.envelope.sha256,
        approvalBytes: read(references.approval), approvalSha256: references.approval.sha256 };
      const intent = standingDualIntent(operation, planSha256);
      const preparedAtMs = parsePlanUtc(plan.atUtc)?.getTime();
      const receiptBytes = read(proof.receipt);
      const receipt = parseStrictJson(receiptBytes);
      if (!(successor.finishedAtMs < Date.parse(receipt.startedAtUtc))) return null;
      const local = { planBytes, reviewBytes: read(proof.review), planSha256: proof.plan.sha256, reviewSha256: proof.review.sha256,
        authority, previousCloseoutVerified: true,
        previousCloseoutSha256: successor.postV108 ? V108_CLOSEOUT.sha256 : successor.postV107 ? V107_CLOSEOUT.sha256 : successor.postV106 ? V106_CLOSEOUT.sha256 : successor.postV105 ? V105_CLOSEOUT.sha256 : successor.previous.controller.sha256 };
      const localInput = {
        local,
        receiptBytes, manifestBytes: read({ path: `${receiptRoot}/PAYLOAD_MANIFEST.sha256`, sha256: sha256(manifest) }),
        receiptSha256: proof.receipt.sha256, dualIntent: intent,
        dualBinding: { rootBasename: operation.rootBinding.basename, browserIdentity: operation.browserIdentity,
          mountBinding: successor.build.buildMount, extensionManifestSha256: successor.build.extensionManifestSha256,
          backgroundJsSha256: successor.build.backgroundJsSha256 },
        sourcePinMatches: (path, sha256) => read({ path, sha256 }) !== null,
        store, storeIdentity, now: nowMs, preparedAtMs,
      };
      // For a guarded dispatch, read each mutable claim once, at the final
      // readback. Standalone authority checks still prove the claims directly.
      const prepared = captureReadback ? prepareStandingDualPredecessor(localInput) : null;
      const predecessor = captureReadback ? prepared?.predecessor : validateMountedStandingLocalProof(localInput, lineageOptions);
      const recipientReference = parseStrictJson(read({
        path: V76_STANDING_SUCCESSOR_PROFILE.path, sha256: V76_STANDING_SUCCESSOR_PROFILE.sha256,
      }));
      const recipientBasis = readClosedV76PreviewBasis({ previous: control.v76DualPreviewCloseout,
        previousPlan: recipientReference.plan, readPinnedBytes: read });
      if (prepared) captureReadback(() => priorDebit() && lineageDebit() && prepared.readDebit());
      return predecessor && recipientBasis
        && recipientBasis.recipientConfigSha256 === operation.productConfirmationPolicy.delegation.recipientConfigSha256
        ? { ...authority, ...predecessor, intent, storeIdentity, providerMetadataSha256: recipientBasis.providerMetadataSha256,
          ...(successor.postV100 || successor.postV101 || successor.postV102 || successor.postV103 || successor.postV104 || successor.postV105 || successor.postV106 || successor.postV107 || successor.postV108 ? { snapshotPinProof: successor.snapshotPinProof } : {}) }
        : null;
    }
    const second = isV78SecondDual(operation);
    const successor = second ? { closeout: control.v78DualPreviewCloseout, previousReferences: operation.standingAttempt.previous,
      readPinnedBytes: read } : null;
    const v78 = second ? readClosedV78PreviewBasis(successor) : null;
    const prior = v78?.plan.previewOperation;
    const requalified = second && spend.slot === 4;
    if (second && (!prior || !isV76StandingSuccessor(operation) || !matchesV78AttemptStore(prior, operation)
        || !v78SuccessorControlMatches(control, control, operation.mappingMaterialCorrection)
        || !verifyV79MappingMaterial(operation.mappingMaterialCorrection, read)
        || isDeepStrictEqual(prior.browserQualification, proof) === requalified
        || operation.rootBinding?.basename === prior.rootBinding?.basename
        || !isDeepStrictEqual(operation.browserIdentity, prior.browserIdentity))) return null;
    const basis = readClosedV76PreviewBasis({ previous: control.v76DualPreviewCloseout,
      previousPlan: (second ? prior : operation).standingAttempt?.previous?.plan, readPinnedBytes: read });
    if (!basis || operation.runId === basis.runId
        || operation.productConfirmationPolicy?.delegation?.recipientConfigSha256 !== basis.recipientConfigSha256) return null;
    const planBytes = read(proof.plan);
    const local = parseStrictJson(planBytes);
    const delta = second && !requalified ? readV78QualificationDelta({ reference: operation.browserQualificationDelta,
      receipt: proof.receipt, pins: local.sourcePins, readPinnedBytes: read }) : null;
    if (second && !requalified && !delta) return null;
    if (requalified && (Object.hasOwn(operation, "browserQualificationDelta") || local.slot !== 3 || local.effectSlot !== 2
        || local.runId === prior.runId || local.authorizationId === prior.authorizationId
        || local.rootBasename === prior.rootBinding?.basename
        || !isDeepStrictEqual(local.browserIdentity, prior.browserIdentity)
        || isDeepStrictEqual(local.mountBinding, prior.sourceBuildBinding?.buildMount)
        || !Object.hasOwn(local.sourcePins, `${CASE_SOURCE}lib/preview_v78_successor.mjs`))) return null;
    const rootBasename = operation.rootBinding?.basename;
    if (!/^gc-b6b-[0-9]{8}T[0-9]{6}Z$/.test(local.runId)
        || local.runId === basis.runId || local.rootBasename === basis.rootBasename
        || rootBasename === basis.rootBasename) return null;
    const receiptRoot = `docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-standing-local-${local.runId}`;
    if (proof.receipt.path !== `${receiptRoot}/qualification.json`) return null;
    const manifest = resolveRepositoryFile(repositoryRoot, `${receiptRoot}/PAYLOAD_MANIFEST.sha256`);
    if (!manifest || fs.statSync(manifest).size !== Buffer.byteLength(`${proof.receipt.sha256}  qualification.json\n`)) return null;
    const authority = { references, envelopeBytes: read(references.envelope), expectedSha256: references.envelope.sha256,
      approvalBytes: read(references.approval), approvalSha256: references.approval.sha256 };
    const intent = standingDualIntent(operation, planSha256);
    const { buildMount: mountBinding, extensionManifestSha256, backgroundJsSha256 } = operation.sourceBuildBinding;
    const localClaim = { planBytes, reviewBytes: read(proof.review), planSha256: proof.plan.sha256,
      reviewSha256: proof.review.sha256, authority, previousCloseoutVerified: true,
      previousCloseoutSha256: requalified ? v78.controllerSha256 : basis.controllerSha256 };
    const storeIdentity = operation.launcherBinding.attemptStoreIdentity;
    const preparedAtMs = parsePlanUtc(plan.atUtc)?.getTime();
    const receiptBytes = read(proof.receipt);
    const localPredecessor = validateStandingDualPredecessor({ local: localClaim, receiptBytes,
      manifestBytes: fs.readFileSync(manifest), receiptSha256: proof.receipt.sha256, dualIntent: intent,
      dualBinding: { rootBasename, browserIdentity: operation.browserIdentity, mountBinding,
        extensionManifestSha256, backgroundJsSha256 },
      sourcePinMatches: (relative, sha256) => read({ path: relative, sha256: delta?.get(relative) ?? sha256 }) !== null,
      store, storeIdentity, now: nowMs, preparedAtMs });
    if (!localPredecessor) return null;
    const priorIntent = second ? standingDualIntent(prior, v78.planSha256) : null;
    if (requalified) {
      const receipt = parseStrictJson(receiptBytes);
      const localIntent = { effect: "localQualification", slot: local.slot, effectSlot: local.effectSlot,
        runId: local.runId, authorizationId: local.authorizationId, planSha256: proof.plan.sha256,
        latestStartUtc: local.latestStartUtc, sessionStopUtc: local.sessionStopUtc, cleanupByUtc: local.cleanupByUtc,
        deleteByUtc: local.deleteByUtc, effects: { browser: 1, cookie: 0, provider: 0, publicMetadata: 0, sources: [], retries: 0 } };
      const launchAt = Date.parse(receipt.startedAtUtc);
      if (!(v78.finishedAtMs < launchAt) || !validateV78SuccessorDebit({ ...successor, authority, priorIntent,
        newIntent: localIntent, localReceiptSha256: prior.browserQualification.receipt.sha256,
        store, storeIdentity, preparedAtMs: launchAt, now: launchAt })) return null;
    }
    const predecessor = second && !requalified ? validateV78SuccessorDebit({ ...successor, authority,
      priorIntent, newIntent: intent,
      localReceiptSha256: localPredecessor.previousCloseoutSha256, store, storeIdentity, preparedAtMs, now: nowMs }) : localPredecessor;
    if (!predecessor) return null;
    return { ...authority, ...predecessor, intent, storeIdentity,
      providerMetadataSha256: basis.providerMetadataSha256 };
  } catch { return null; }
}

export function verifiedStandingBrowserObserver({ read, binding, receiptRoot, runId, planSha256 }) {
  try {
    const reportPath = `${receiptRoot}/browser-observer.json`;
    if (!exactKeySet(binding, ["path", "sha256"]) || binding.path !== reportPath || !/^[a-f0-9]{64}$/.test(binding.sha256))
      return false;
    const manifest = Buffer.from(`${binding.sha256}  browser-observer.json\n`);
    const bytes = read(binding);
    return Buffer.isBuffer(bytes) && sha256(bytes) === binding.sha256
      && manifest.equals(read({ path: `${receiptRoot}/BROWSER_OBSERVER.sha256`, sha256: sha256(manifest) }))
      && isDeepStrictEqual(parseStrictJson(bytes), {
        schemaVersion: "navia-hpreview-local-browser-observer/v1", runId, planSha256,
        phase: "complete", outcome: "verified", failureCode: null, rootAbsent: true, exitObserved: true,
      });
  } catch { return false; }
}

export function standingLocalPinsPresent(pins) {
  return [V79_SUCCESSOR_OWNER, `${CASE_SOURCE}qualify_post_v74_chromium.mjs`,
    `${CASE_SOURCE}lib/preview_authority_envelope.mjs`, `${CASE_SOURCE}lib/preview_local_standing_admission.mjs`,
    `${CASE_SOURCE}lib/preview_attribution_draft.mjs`, `${CASE_SOURCE}lib/preview_v78_successor.mjs`,
    `${CASE_SOURCE}lib/post_v74_qualification.mjs`, `${CASE_SOURCE}lib/preview_operation_custody.mjs`,
    `${CASE_SOURCE}lib/browser_launch.mjs`, `${CASE_SOURCE}lib/extension_fixture.mjs`,
    `${CASE_SOURCE}bounded_human_preview_operation.mjs`, `${CASE_SOURCE}run_one_bvid.mjs`,
    "scripts/verify_v3_execution_control.py", "scripts/verify_v3_stage_packet.py"].every(file => Object.hasOwn(pins ?? {}, file));
}

export function readPreflightSuccessorApproval(repositoryRoot, plan, atMs) {
  try {
    const operation = plan?.previewOperation, attempt = operation?.standingAttempt;
    const policy = successorPolicy(operation);
    if (!isPreflightSuccessor(operation)
        || !isDeepStrictEqual(attempt.previous, policy.previous)
        || attempt.changeEvidence?.path !== policy.approvalPath
        || !verifyAttributionPredecessor(repositoryRoot, policy)) return null;
    if ((policy.profile === MAPPING_SUCCESSOR_PROFILE || usesCancellationMaterial(policy.profile)
        || policy.profile === POST_V74_SUCCESSOR_PROFILE)
        && !verifyMappingMaterial(repositoryRoot, operation)) return null;
    const approvalBytes = readStandingEvidence(repositoryRoot, attempt.changeEvidence);
    if (!approvalBytes || approvalBytes.length > 8192) return null;
    const approval = parseStrictJson(approvalBytes);
    return preflightSuccessorApprovalMatches(approval, plan, atMs) ? approval : null;
  } catch { return null; }
}

const MAPPING_OWNERS = [
  "services/local-runtime/navia_runtime/modules/media_companion/acquisition/audio_timing.py",
  "services/local-runtime/navia_runtime/modules/media_companion/acquisition/proof_context.py",
  "services/local-runtime/navia_runtime/modules/media_companion/acquisition/timeline_provenance.py",
  "services/local-runtime/tests/test_v3_bounded_audio_timing_native.py",
];

const MAPPING_GUARDED_RESULT = Object.freeze({ path: "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-mapping-guarded-result-v72.json",
  sha256: "95a17762d58c684762bf0537fc84781d9c4fd39940aca909d66fe70a6413eb46" });
const MAPPING_DIAGNOSTIC_HELPER = `${CASE_SOURCE}lib/source_producer_stages.mjs`;

function readCancellationMaterial(repositoryRoot, operation) {
  const { path, sha256 } = CANCELLATION_SUCCESSOR_PROFILE;
  const ref = operation.sourceBuildBinding?.cancellationMaterialVerification;
  if (!isDeepStrictEqual(ref, { path, sha256 })) return null;
  const bytes = readStandingEvidence(repositoryRoot, ref);
  if (!bytes) return null;
  const proposal = parseStrictJson(bytes);
  const manifest = readStandingEvidence(repositoryRoot, {
    path: "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v72-cancellation-offline.sha256",
    sha256: proposal.evidence.cancellationDeltaManifestSha256,
  });
  if (!manifest) return null;
  const closeout = `${CASE_SOURCE}lib/preview_closeout.mjs`;
  const digest = manifest.toString("utf8").split("\n")
    .map(line => line.split("  ")).find(([, file]) => file === closeout)?.[0];
  return readStandingEvidence(repositoryRoot, { path: closeout, sha256: digest }) ? proposal : null;
}

function verifyMappingMaterial(repositoryRoot, operation, pins) {
  const profile = successorPolicy(operation)?.profile;
  const cancellation = usesCancellationMaterial(profile);
  if (profile === SUPERVISION_SUCCESSOR_PROFILE && !verifySupervisionMaterial(repositoryRoot, operation, pins)) return false;
  const mappingRef = { path: MAPPING_MATERIAL_PATH,
    sha256: "8b88a80bb70290fd357f541217e6afa577f90a73952f7e42774b43396ee99ed5" };
  const ref = cancellation ? mappingRef : operation.sourceBuildBinding?.mappingMaterialVerification;
  if (!isDeepStrictEqual(ref, mappingRef)) return false;
  const proposal = cancellation ? readCancellationMaterial(repositoryRoot, operation) : null;
  const continuation = proposal?.evidence?.browserEquivalenceContinuation;
  if (cancellation && (!proposal || proposal.evidence.sourceProof.guardedResultSha256 !== MAPPING_GUARDED_RESULT.sha256
      || (pins && (pins[`${CASE_SOURCE}lib/stage_a_causal_trace.mjs`] !== continuation.passiveTraceHelperSha256
        || pins[`${CASE_SOURCE}run_one_bvid.mjs`] !== continuation.currentRunnerSha256)))) return false;
  const receipt = parseStrictJson(readStandingEvidence(repositoryRoot, ref));
  const evidence = parseStrictJson(readStandingEvidence(repositoryRoot, MAPPING_GUARDED_RESULT));
  const eq = parseStrictJson(readStandingEvidence(repositoryRoot, V66_EQUIVALENCE));
  return receipt.schemaVersion === "navia-hpreview-mapping-material/v1"
    && receipt.independentReview === "READY" && receipt.liveActions === false
    && receipt.wallBudgetMs === 10000 && receipt.metadataBytes === 16777216
    && Array.isArray(receipt.cacheBoundHeadroomMs) && receipt.cacheBoundHeadroomMs.length === 2
    && receipt.cacheBoundHeadroomMs.every(ms => Number.isSafeInteger(ms) && ms >= 1000 && ms < 10000)
    && receipt.guardedTestsPassed === 6 && receipt.guardVerified === true && receipt.ownedRootRemoved === true
    && isDeepStrictEqual(receipt.guardedEvidence, MAPPING_GUARDED_RESULT)
    && evidence.exitCode === 0 && evidence.guardStatus === "verified" && evidence.networkDisabled === true
    && isDeepStrictEqual(receipt.cacheBoundHeadroomMs, evidence.cacheBoundHeadroomMs)
    && exactKeySet(receipt.sourcePins, MAPPING_OWNERS)
    && MAPPING_OWNERS.every(path => readStandingEvidence(repositoryRoot, { path, sha256: receipt.sourcePins[path] }) !== null)
    && (profile === POST_V74_SUCCESSOR_PROFILE || v66EffectiveRunnerPin(repositoryRoot, operation) !== null)
    && (!pins || (MAPPING_OWNERS.slice(0, 3).every(path => pins[path] === receipt.sourcePins[path])
      && pins[MAPPING_DIAGNOSTIC_HELPER] === eq.diagnosticHelper.sha256));
}

function verifySupervisionMaterial(repositoryRoot, operation, pins) {
  const { path, sha256 } = SUPERVISION_SUCCESSOR_PROFILE;
  const ref = operation.sourceBuildBinding?.supervisionMaterialVerification;
  if (!isDeepStrictEqual(ref, { path, sha256 })) return false;
  const proposal = parseStrictJson(readStandingEvidence(repositoryRoot, ref));
  const review = parseStrictJson(readStandingEvidence(repositoryRoot, proposal.evidence.supervisionCorrection));
  const implementation = `${CASE_SOURCE}bounded_human_preview_operation.mjs`;
  const tests = `${CASE_SOURCE}test/bounded_human_preview_operation.node-test.mjs`;
  return review.schemaVersion === "navia-hpreview-offline-supervision-result/v1"
    && review.sourceReview === "READY" && review.liveAdmissionGranted === false
    && review.consumedBasis === proposal.predecessor.runId && review.originalStopReasonKnown === false
    && review.graphCleanupKnown === false && review.verification.affectedNodeTestsFailed === 0
    && review.verification.realActions === 0
    && readStandingEvidence(repositoryRoot, { path: tests, sha256: review.sourcePins[tests] }) !== null
    && (!pins || (pins[tests] === review.sourcePins[tests]
      && pins[implementation] === operation.sourceBuildBinding.previewOperationSha256
      && readStandingEvidence(repositoryRoot, { path: implementation, sha256: pins[implementation] }) !== null));
}

function standingPinSet(repositoryRoot, plan) {
  const binding = plan?.previewOperation?.sourceBuildBinding;
  if (!isPreviewSourceReviewPath(binding?.sourceReview)) return null;
  const bytes = readStandingEvidence(repositoryRoot, { path: binding.sourceReview, sha256: binding.sourceReviewSha256 });
  return bytes ? parseStrictJson(bytes)?.sourcePins ?? null : null;
}

export function readV68Recovery(repositoryRoot, change, plan, finished, at = Date.parse(plan.atUtc)) {
  try {
  const operation = plan.previewOperation, facts = change?.externalCondition;
  if (!isV68Successor(operation) || change.basis !== "verified_external_condition_change"
      || change.basisRunId !== V67_PROVIDER_REFUSAL.runId || change.priorRefusal !== "B6_CANDIDATE_SEQUENCER_FAILED"
      || !exactKeySet(facts, ["condition", "receipt", "diagnosticPlan", "diagnosticReview"])
      || facts.condition !== "grounded_synthesis_recipient_availability" || !Number.isFinite(finished) || !Number.isFinite(at)) return null;
  const payloads = [facts.receipt, facts.diagnosticPlan, facts.diagnosticReview].map(ref => readStandingEvidence(repositoryRoot, ref));
  if (payloads.some(bytes => bytes === null)) return null;
  const [receipt, diagnostic, review] = payloads.map(bytes => parseStrictJson(bytes));
  const id = diagnostic.diagnosticId;
  if (typeof id !== "string" || !/^hpreview-synthesis-neutral-\d{8}T\d{6}Z$/.test(id)
      || facts.receipt.path !== `docs/active/project/evidence/v3_media_companion/v3-completion/${id}.json`
      || facts.diagnosticPlan.path !== `${PREVIEW_OPERATION.planDirectory}/242-${id}-plan.json`
      || facts.diagnosticReview.path !== `${PREVIEW_OPERATION.planDirectory}/242-${id}-review.json`
      || review.schemaVersion !== "navia-hpreview-synthesis-neutral-plan-review/v1"
      || review.result !== "READY_FOR_COORDINATOR_ACTIVATION" || review.independent !== true
      || review.singleSendAndCustodyReviewed !== true || review.diagnosticId !== id
      || review.planSha256 !== facts.diagnosticPlan.sha256) return null;
  const control = parseStrictJson(fs.readFileSync(path.join(repositoryRoot, "docs/active/project/design/v3-execution-control.json")));
  const spent = control.activeDiagnosticAuthorization;
  if (spent?.status !== "completed_available" || spent.consumed !== true || spent.diagnosticId !== id
      || spent.planSha256 !== facts.diagnosticPlan.sha256 || spent.reviewSha256 !== facts.diagnosticReview.sha256
      || spent.receiptSha256 !== facts.receipt.sha256
      || spent.sharedStartNumber !== (operation.productConfirmationPolicy?.delegation?.profile === RENEWED_APPROVAL.profile ? 9 : 8)
      || spent.sharedStartNumber !== diagnostic.sharedStartNumber) return null;
  const match = neutralSynthesisCloseoutAdmitsSuccessor(receipt, {
    plan: diagnostic, planSha256: facts.diagnosticPlan.sha256, basisRunId: V67_PROVIDER_REFUSAL.runId,
    successorRunId: operation.runId, predecessorClosedAtUtc: new Date(finished).toISOString(),
    atUtc: new Date(at).toISOString(), currentRecipientConfigSha256: V67_PROVIDER_REFUSAL.recipient,
    // The receipt names this exact successor. The independent standing-slot
    // claim is exclusive and prevents dispatching that successor twice.
    unusedReceipt: true,
  });
  return match ? receipt : null;
  } catch { return null; }
}

function readV68SnapshotDigest(filename, expectedIdentity = null) {
  const fd = fs.openSync(filename, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const info = fs.fstatSync(fd);
    if (fs.realpathSync(filename) !== filename || !info.isFile() || info.uid !== process.getuid()
        || info.nlink !== 1 || (info.mode & 0o777) !== 0o400 || info.size > 262_144
        || expectedIdentity && !sameDirectoryIdentity(info, expectedIdentity)) return null;
    const bytes = fs.readFileSync(fd);
    return bytes.length <= 262_144 ? { sha256: sha256(bytes), identity: { dev: info.dev, ino: info.ino, uid: info.uid } } : null;
  } finally { fs.closeSync(fd); }
}

export function prepareV68RecipientSnapshot({ repositoryRoot, privateRoot, expectedSha256,
  copyProvider = visionProviderHelper.prepareOwnedVisionProviderMetadata }) {
  try {
    if (!/^[a-f0-9]{64}$/.test(expectedSha256 ?? "") || !privateDirectoryIdentity(privateRoot)) return null;
    const ownedRoot = path.join(privateRoot, "v68-recipient");
    fs.mkdirSync(ownedRoot, { mode: 0o700 });
    const dbPath = path.join(ownedRoot, "runtime/vision-providers.sqlite3");
    const metadata = copyProvider({
      sourceDb: path.join(repositoryRoot, ".navia/navia.sqlite3"), ownedRoot,
      run: (command, args, options) => spawnSync(command, args, { ...options, timeout: 10_000, maxBuffer: 8_192 }),
    });
    const actual = fs.lstatSync(dbPath);
    if (metadata.dbPath !== dbPath || fs.realpathSync(dbPath) !== dbPath || !actual.isFile() || actual.nlink !== 1
        || actual.uid !== process.getuid()) return null;
    fs.chmodSync(dbPath, 0o400);
    const snapshot = readV68SnapshotDigest(dbPath);
    return snapshot?.sha256 === expectedSha256 ? { ...snapshot, dbPath } : null;
  } catch { return null; }
}

export function v68RecipientSnapshotMatches(snapshot, dependencies = null) {
  try {
    if (!snapshot || readV68SnapshotDigest(snapshot.dbPath, snapshot.identity)?.sha256 !== snapshot.sha256) return false;
    return !dependencies || (dependencies.paths?.visionProviderSourceDb === snapshot.dbPath
      && dependencies.dependencies?.visionProviderSourceDb?.providerMetadataSha256 === snapshot.sha256);
  } catch { return false; }
}

export function v68RecipientEnvironmentAllowed(environment) {
  return environment && Object.keys(environment).every(key => !/^NAVIA_B[56]_TEST_/.test(key));
}

export function standingMaterialChange(repositoryRoot, change, priorPlan, plan, finished) {
  const now = Date.parse(plan.atUtc);
  if (plan.previewOperation?.standingAttempt?.ordinal === 7) return readV68Recovery(repositoryRoot, change, plan, finished) !== null;
  if (change.basis === "verified_code_change") {
    if (usesV66Build(plan.previewOperation)) {
      const extension = ROUTE_A_V66_EXTENSION;
      if (plan.previewOperation.standingAttempt?.ordinal === 6) {
        const bytes = readStandingEvidence(repositoryRoot, V67_AUDIO_WITNESS);
        if (!bytes) return false;
        const witness = parseStrictJson(bytes), before = witness.priorAudioFile, after = witness.currentAudioFile;
        return change.basisRunId === V66_RUN_ID && witness.consumedRunId === V66_RUN_ID
          && change.priorRefusal === "B6_DISPLAY_SOURCE_UNAVAILABLE" && witness.priorRefusal === change.priorRefusal
          && witness.priorTerminalSha256 === V66_TERMINAL_SHA256 && witness.rootDisposed === true
          && witness.priorConcretePredicate === "UNKNOWN" && witness.unresolvedCount === 0
          && priorPlan.preparationEvidence?.staticClosure?.filesSha256 === witness.priorClosureSha256
          && priorPlan.previewOperation?.sourceBuildBinding?.extensionManifestSha256 === extension.extensionManifestSha256
          && before?.relative === after?.relative && isDeepStrictEqual(change.sourceDelta, [{
            path: after.relative, beforeSha256: before.sha256, afterSha256: after.sha256,
          }])
          && before.sha256 !== after.sha256 && readStandingEvidence(repositoryRoot, { path: after.relative, sha256: after.sha256 }) !== null
          && validateV66Qualification({ repositoryRoot, operation: plan.previewOperation });
      }
      return change.basisRunId === V65_RUN_ID && change.priorRefusal === null
        && plan.previewOperation.standingAttempt?.ordinal === 5
        && priorPlan.previewOperation?.sourceBuildBinding?.backgroundJsSha256 === legacyBackgroundSha256
        && isDeepStrictEqual(change.sourceDelta, [{ path: `${extension.logicalRoot}/background.js`,
          beforeSha256: legacyBackgroundSha256, afterSha256: extension.backgroundJsSha256 }])
        && validateV66Qualification({ repositoryRoot, operation: plan.previewOperation });
    }
    const before = standingPinSet(repositoryRoot, priorPlan), after = standingPinSet(repositoryRoot, plan);
    if (!before || !after || !Array.isArray(change.sourceDelta) || !change.sourceDelta.length
        || change.sourceDelta.length > 16) return false;
    if (change.basisRunId === "gc-b6b-20261206T125727Z" && change.priorRefusal === "B6_DISPLAY_SOURCE_UNAVAILABLE") {
      const bytes = readStandingEvidence(repositoryRoot, V62_MAPPING_BASELINE);
      if (!bytes) return false;
      const witness = parseStrictJson(bytes);
      const priorClosure = priorPlan.preparationEvidence?.staticClosure;
      if (witness.consumedRunId !== change.basisRunId || witness.priorExecutionEvidence?.same !== true
          || witness.priorExecutionEvidence.sha !== priorClosure?.filesSha256 || priorClosure.unresolvedCount !== 0
          || !Array.isArray(witness.priorExecutionEvidence.entries)) return false;
      for (const entry of witness.priorExecutionEvidence.entries) {
        if (!STANDING_CAUSAL_OWNERS.B6_DISPLAY_SOURCE_UNAVAILABLE.includes(entry.relative)
            || !/^[a-f0-9]{64}$/.test(entry.sha256) || before[entry.relative] && before[entry.relative] !== entry.sha256) return false;
        before[entry.relative] = entry.sha256;
      }
    }
    if (change.basisRunId === V63_RUN_ID && change.priorRefusal === V63_BUNDLE_MANIFEST_DRIFT) {
      const bytes = readStandingEvidence(repositoryRoot, V63_DISPLAY_BASELINE);
      if (!bytes) return false;
      const witness = parseStrictJson(bytes);
      const priorClosure = priorPlan.preparationEvidence?.staticClosure;
      if (witness.consumedRunId !== change.basisRunId || witness.priorExecutionEvidence?.same !== true
          || witness.priorExecutionEvidence.sha !== priorClosure?.filesSha256 || priorClosure.unresolvedCount !== 0
          || !Array.isArray(witness.priorExecutionEvidence.entries)
          || witness.priorExecutionEvidence.entries.length === 0) return false;
      for (const entry of witness.priorExecutionEvidence.entries) {
        if (!STANDING_CAUSAL_OWNERS[V63_BUNDLE_MANIFEST_DRIFT].includes(entry.relative)
            || !/^[a-f0-9]{64}$/.test(entry.sha256) || before[entry.relative] && before[entry.relative] !== entry.sha256) return false;
        before[entry.relative] = entry.sha256;
      }
    }
    // Keyed on the refusal, not on the basis run, so no other basis run can
    // reach the registered v64 owner without the bound witness.
    if (change.priorRefusal === V64_MEDIA_TASK_BLOCKED) {
      const bytes = readStandingEvidence(repositoryRoot, V64_MAPPING_BASELINE);
      if (!bytes) return false;
      const witness = parseStrictJson(bytes);
      const priorClosure = priorPlan.preparationEvidence?.staticClosure;
      const observed = witness?.priorExecutionEvidence;
      if (change.basisRunId !== V64_RUN_ID || witness?.consumedRunId !== change.basisRunId
          || observed?.same !== true || observed.sha !== priorClosure?.filesSha256
          || priorClosure.unresolvedCount !== 0
          || !Array.isArray(observed.entries) || observed.entries.length === 0) return false;
      // Only the v64 causal owner is restored into the before-pins, so the
      // other files the witness records stay inadmissible as a change basis.
      const owner = observed.entries.find(entry => entry?.relative === V64_CAUSAL_OWNER);
      if (!owner || !/^[a-f0-9]{64}$/.test(owner.sha256 ?? "")) return false;
      if (before[V64_CAUSAL_OWNER] && before[V64_CAUSAL_OWNER] !== owner.sha256) return false;
      before[V64_CAUSAL_OWNER] = owner.sha256;
      // This classification admits exactly the proof-context owner, and only
      // once its current bytes actually differ from the pinned v64 r20 bytes.
      if (change.sourceDelta.length !== 1 || change.sourceDelta[0]?.path !== V64_CAUSAL_OWNER) return false;
      if (readStandingEvidence(repositoryRoot, { path: V64_CAUSAL_OWNER, sha256: owner.sha256 }) !== null) return false;
    }
    const initialDiagnosis = plan.previewOperation.standingAttempt.ordinal === 1
      && change.basisRunId === "gc-b6b-20261206T114418Z" && change.priorRefusal === "CONCEPT_GRAPH_INVALID";
    const owners = change.priorRefusal === "CONCEPT_GRAPH_INVALID" && !initialDiagnosis
      ? [`${GRAPH_SOURCE}concept_graph.py`, `${GRAPH_SOURCE}synthesis.py`]
      : STANDING_CAUSAL_OWNERS[change.priorRefusal];
    if (!owners || !change.sourceDelta.some(item => owners.includes(item?.path))) return false;
    const seen = new Set();
    return change.sourceDelta.every(item => {
      if (!exactKeySet(item, ["path", "beforeSha256", "afterSha256"]) || typeof item.path !== "string"
          || !item.path.startsWith("scripts/stage_b_b5_3/") && !item.path.startsWith("services/local-runtime/navia_runtime/")
          || item.path.startsWith("scripts/stage_b_b5_3/test/") || seen.has(item.path)
          || item.beforeSha256 === item.afterSha256 || before[item.path] !== item.beforeSha256
          || after[item.path] !== item.afterSha256) return false;
      seen.add(item.path);
      return readStandingEvidence(repositoryRoot, { path: item.path, sha256: item.afterSha256 }) !== null;
    });
  }
  const facts = change.externalCondition;
  if (!exactKeySet(facts, ["condition", "before", "after", "observedAtUtc", "receipt"])
      || !STANDING_EXTERNAL_CONDITION[change.priorRefusal]
      || facts.condition !== STANDING_EXTERNAL_CONDITION[change.priorRefusal]
      || facts.before !== "refused" || facts.after !== "available"
      || !Number.isFinite(now) || !parsePlanUtc(facts.observedAtUtc)
      || !(finished < Date.parse(facts.observedAtUtc) && Date.parse(facts.observedAtUtc) <= now)) return false;
  const bytes = readStandingEvidence(repositoryRoot, facts.receipt);
  if (!bytes) return false;
  const receipt = parseStrictJson(bytes);
  const { receipt: _, ...expected } = facts;
  return isDeepStrictEqual(receipt, { schemaVersion: "navia-hpreview-external-condition/v1",
    basisRunId: change.basisRunId, ...expected });
}

// The consumed v63 terminal refused after derivative publication with a
// concrete manifest predicate that stays UNKNOWN. This classifier only makes
// the proved order-5 facts legible to the standing admission path; it is not a
// causal attribution and it cannot serve as the corrective code basis.
function v63BundleManifestDriftProved(terminal) {
  const primary = terminal?.sources?.find(row => row.order === 5);
  const attribution = terminal?.primarySourceAttribution;
  const diagnostic = attribution?.diagnostic;
  const observation = diagnostic?.observation;
  const predicate = terminal?.previewPredicate;
  const ledger = terminal?.actionLedger;
  return primary?.failureCode === V63_BUNDLE_MANIFEST_DRIFT
    && attribution?.qualified === true && attribution.observationAvailability === "valid"
    && diagnostic?.binding?.taskIdMatched === true && diagnostic.binding.sourceIdentityMatched === true
    && diagnostic.binding.acquisitionMatched === true
    && SOURCE_PRODUCER_STAGES.every(stage => diagnostic.stages?.[stage]?.outcome === "reached"
        && diagnostic.stages[stage].refusal === "none")
    && observation?.descriptorState === "ready" && observation.lastObservationPhase === "complete"
    && observation.exceptionFamily === "none" && observation.causeClass === "none"
    && observation.enteredCount === 1 && observation.completedCount === 1
    && observation.transport?.readState === "read" && observation.transport.payloadClass === "success_envelope"
    && observation.transport.wrapperFailure === null
    && predicate?.primaryArtifactBound === true && predicate.primaryDisplayCaptured === false
    && ledger?.displayOperation === 1 && ledger.decodeAttempt === 6 && ledger.pngPublished === 6;
}

// The consumed v64 terminal refused inside the media task: the owned source
// observation is valid and 3/3 bound, mapping finalization and callback
// dispatch both refused, qualification and write were never reached, and
// neither graph nor display was entered. The concrete v64 inner predicate
// stays UNKNOWN, so this classifier only makes the proved order-5 facts
// legible to the standing admission path; it is not a causal attribution and
// it cannot serve as the corrective code basis.
function v64MediaTaskBlockedProved(terminal) {
  const primary = terminal?.sources?.find(row => row.order === 5);
  const secondary = terminal?.sources?.find(row => row.order === 6);
  const attribution = terminal?.primarySourceAttribution;
  const diagnostic = attribution?.diagnostic;
  const binding = diagnostic?.binding;
  const stages = diagnostic?.stages;
  const observation = diagnostic?.observation;
  const transport = observation?.transport;
  const predicate = terminal?.previewPredicate;
  const ledger = terminal?.actionLedger;
  const graph = terminal?.graphOutcome;
  const stageIs = (stage, outcome, refusal) => stages?.[stage]?.outcome === outcome
    && stages[stage].refusal === refusal;
  return primary?.failureCode === V64_MEDIA_TASK_BLOCKED && primary.disposition === "blocked"
    && attribution?.qualified === false && attribution.observationAvailability === "valid"
    && binding?.taskIdMatched === true && binding.sourceIdentityMatched === true && binding.acquisitionMatched === true
    && stageIs("pending_proof", "reached", "none")
    && stageIs("mapping_finalization", "refused", "mapping_proof_failed")
    && stageIs("callback_dispatch", "refused", "callback_no_cache_provenance")
    && stageIs("qualification", "unreached", "none")
    && stageIs("write_completion", "unreached", "none")
    && observation?.descriptorState === "ready" && observation.lastObservationPhase === "complete"
    && observation.exceptionFamily === "none" && observation.causeClass === "none"
    && observation.enteredCount === 1 && observation.completedCount === 1
    && transport?.readState === "read" && transport.payloadClass === "success_envelope"
    && transport.wrapperFailure === null
    // Secondary was never entered, and neither graph nor display was reached.
    && secondary?.qualified === false && secondary.artifactBound === false
    && secondary.requestCount === null && secondary.attemptCount === null
    && graph?.terminal === null && graph.failureCode === null
    && predicate?.primarySourceQualified === false && predicate.primaryArtifactBound === false
    && predicate.primaryDisplayCaptured === false && predicate.graphCompletions === null
    && ledger?.sourceAttempt === 1 && ledger.mediaTask === 1
    && ledger.sourceCompletion === 0 && ledger.runtimeSynthesize === 0 && ledger.providerCall === 0
    && ledger.displayOperation === 0 && ledger.decodeAttempt === 0 && ledger.pngPublished === 0;
}

export function standingPredecessorRefusal(terminal) {
  const graph = terminal?.graphOutcome?.failureCode;
  if (graph && graph !== "unknown") return graph;
  const primary = terminal?.sources?.find(row => row.order === 5);
  const attribution = terminal?.primarySourceAttribution;
  const diagnostic = attribution?.diagnostic;
  if (primary?.failureCode === "B6_DISPLAY_SOURCE_UNAVAILABLE" && attribution?.qualified === false
      && attribution.observationAvailability === "valid"
      && diagnostic?.binding?.taskIdMatched === true && diagnostic.binding.sourceIdentityMatched === true
      && diagnostic.binding.acquisitionMatched === true
      && diagnostic.stages?.mapping_finalization?.outcome === "refused"
      && diagnostic.stages.mapping_finalization.refusal === "mapping_proof_failed") return primary.failureCode;
  if (v63BundleManifestDriftProved(terminal)) return primary.failureCode;
  if (v64MediaTaskBlockedProved(terminal)) return primary.failureCode;
  return terminal?.failureCode;
}

export function verifyStandingPredecessor(repositoryRoot, plan, nowMs = Date.now()) {
  const operation = plan?.previewOperation;
  const standing = operation?.standingAttempt;
  if (!standing) return false;
  if (isPreflightSuccessor(operation)) {
    if (!readPreflightSuccessorApproval(repositoryRoot, plan, nowMs)) return false;
    const bytes = readStandingEvidence(repositoryRoot, standing.previous.plan);
    if (!bytes) return false;
    const prior = parseStrictJson(bytes).previewOperation;
    const previousOrdinal = standing.ordinal - 1;
    return prior?.standingAttempt?.ordinal === previousOrdinal && prior.runId !== operation.runId
      && prior.authorizationId !== operation.authorizationId && standingClaimsMatch({
        storeIdentity: operation.launcherBinding?.attemptStoreIdentity, runId: prior.runId,
        authorizationId: prior.authorizationId, planSha256: standing.previous.plan.sha256, deleteByUtc: prior.deleteByUtc,
      }, previousOrdinal);
  }
  const changeBytes = readStandingEvidence(repositoryRoot, standing.changeEvidence);
  if (!changeBytes || !/^docs\/active\/project\/design\/gc-stage-c-visual-workspace\/242-hpreview-change-v[0-9]+\.json$/
    .test(standing.changeEvidence.path)) return false;
  const change = parseStrictJson(changeBytes);
  const extra = change?.basis === "verified_code_change" ? "sourceDelta" : "externalCondition";
  if (!exactKeySet(change, ["schemaVersion", "basisRunId", "priorRefusal", "basis", "verification", extra])
      || change.schemaVersion !== "navia-hpreview-material-change/v1"
      || !["verified_code_change", "verified_external_condition_change"].includes(change.basis)
      || !Array.isArray(change.verification) || change.verification.length === 0
      || change.verification.some(item => typeof item !== "string" || !item.trim())) return false;
  if (standing.ordinal === 1) {
    if (!isDeepStrictEqual(standing.previous, V61_CLOSEOUT)) return false;
    const bytes = readStandingEvidence(repositoryRoot, standing.previous);
    if (!bytes) return false;
    const record = parseStrictJson(bytes);
    const terminal = readStandingEvidence(repositoryRoot, { path: record.terminal, sha256: record.terminalSha256 });
    const previousPlan = readStandingEvidence(repositoryRoot, { path: record.planPath, sha256: record.planSha256 });
    const finished = terminal ? Date.parse(parseStrictJson(terminal).finishedAtUtc) : NaN;
    return change.basisRunId === record.runId && change.priorRefusal === record.graphOutcome?.failureCode
      && record.authorizationConsumed === true
      && record.ownedRootRemoved === true && record.cleanupOk === true
      && record.result === "PREVIEW_NO_GO" && record.runId !== operation.runId
      && finished < Date.parse(plan.atUtc) && previousPlan !== null
      && standingMaterialChange(repositoryRoot, change, parseStrictJson(previousPlan), plan, finished);
  }
  const previous = standing.previous;
  const reservationOnly = exactKeySet(previous, ["plan", "controller", "reservation"]);
  if ((!reservationOnly && !exactKeySet(previous, ["plan", "terminal", "controller"]))
      || !validOperationPlanPath(previous.plan?.path, "reviewed")) return false;
  const documents = [previous.plan, previous.controller, reservationOnly ? previous.reservation : previous.terminal]
    .map(binding => readStandingEvidence(repositoryRoot, binding));
  if (documents.some(bytes => bytes === null)) return false;
  const [previousPlan, controller, terminal] = documents.map(bytes => parseStrictJson(bytes));
  const prior = previousPlan.previewOperation;
  const finished = Date.parse(controller.finishedAtUtc);
  if (!prior || change.basisRunId !== prior.runId
      || prior.runId === operation.runId || prior.authorizationId === operation.authorizationId
      || prior?.standingAttempt?.ordinal !== standing.ordinal - 1
      || previous.controller.path !== `docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-controller-${prior.runId}/controller-exit.json`
      || controller.schemaVersion !== "navia-hpreview-supervisor-exit/v2" || controller.planSha256 !== previous.plan.sha256
      || controller.rootAbsent !== true || controller.custodyDisposal === "bridge_removal_unproved"
      || controller.runId !== prior.runId || controller.operatorExitObserved !== true
      || !Number.isInteger(controller.exitCode) || controller.stagePass !== false
      || !(Date.parse(previousPlan.atUtc) <= finished && finished < Date.parse(plan.atUtc))) return false;
  const priorClaim = { storeIdentity: operation.launcherBinding.attemptStoreIdentity,
    planSha256: previous.plan.sha256, runId: prior.runId, authorizationId: prior.authorizationId,
    deleteByUtc: prior.deleteByUtc };
  if (reservationOnly) return change.priorRefusal === STANDING_RESERVED_NO_DISPATCH && controller.exitCode !== 0
    && controller.custodyDisposal === "no_bridge_disposal"
    && previous.reservation.path === standingReservationPaths(prior.runId)?.terminal
    && standingReservationManifestMatches(repositoryRoot, prior.runId, previous.reservation.sha256)
    && validStandingReservationCloseout(terminal) && terminal.runId === prior.runId
    && terminal.planSha256 === previous.plan.sha256 && Date.parse(terminal.finishedAtUtc) <= finished
    && standingMaterialChange(repositoryRoot, change, previousPlan, plan, finished)
    && standingSlotMatches(priorClaim, standing.ordinal - 1);
  if (usesV66Build(operation)) {
    const exactPrior = standing.ordinal === 7 ? [V67_PROVIDER_REFUSAL.runId, V67_PROVIDER_REFUSAL.terminal]
      : standing.ordinal === 6 ? [V66_RUN_ID, V66_TERMINAL_SHA256] : [V65_RUN_ID, V65_TERMINAL_SHA256];
    if (prior.runId !== exactPrior[0] || previous.terminal.sha256 !== exactPrior[1]) return false;
    if (standing.ordinal === 7 && (previous.plan.sha256 !== V67_PROVIDER_REFUSAL.plan
        || previous.controller.sha256 !== V67_PROVIDER_REFUSAL.controller)) return false;
  }
  return terminal.runId === prior.runId && terminal.authorizationId === prior.authorizationId
    && change.priorRefusal === standingPredecessorRefusal(terminal)
    && Date.parse(terminal.finishedAtUtc) <= finished
    && previous.terminal.path === previewTerminalPaths(prior.runId)?.terminal && terminal.planSha256 === previous.plan.sha256
    && validatePublicPreviewTerminal(terminal) && terminal.ownedRootRemoved === true
    && standingMaterialChange(repositoryRoot, change, previousPlan, plan, finished)
    && terminal.ownedBrowserScratchRemoved === true && standingClaimsMatch(priorClaim, standing.ordinal - 1);
}

function approvedStandingAttempt(plan, gate, review, now, control) {
  const operation = plan?.previewOperation;
  const attempt = operation?.standingAttempt;
  if (isV76StandingSuccessor(operation)) {
    if (isMountedStandingSuccessor(operation)) {
      return gate.routeAProposalSha256 === V76_STANDING_SUCCESSOR_PROFILE.sha256
        && exactKeySet(attempt, ["ordinal", "previous", "changeEvidence"])
        && isDeepStrictEqual(attempt.previous, mountedStandingPrevious(operation))
        && isDeepStrictEqual(attempt.changeEvidence, operation.postV79Admission)
        && exactKeySet(operation.postV79Admission, ["path", "sha256"])
        && /^[a-f0-9]{64}$/.test(operation.postV79Admission.sha256)
        && isDeepStrictEqual(gate.postV79Admission, operation.postV79Admission)
        && (!isV105Successor(operation) || (exactKeySet(operation.postV105StaticAdmission, ["path", "sha256"])
          && /^[a-f0-9]{64}$/.test(operation.postV105StaticAdmission.sha256)
          && isDeepStrictEqual(gate.postV105StaticAdmission, operation.postV105StaticAdmission)
          && exactKeySet(operation.browserObserver, ["path", "sha256"])
          && isDeepStrictEqual(gate.browserObserver, operation.browserObserver)))
        && (!isV106Successor(operation) || (isPostV106StaticAdmissionBinding(operation.postV106StaticAdmission)
          && isDeepStrictEqual(gate.postV106StaticAdmission, operation.postV106StaticAdmission)
          && exactKeySet(operation.browserObserver, ["path", "sha256"])
          && isDeepStrictEqual(gate.browserObserver, operation.browserObserver)))
        && (!isV107Successor(operation) || (isPostV107StaticAdmissionBinding(operation.postV107StaticAdmission)
          && isDeepStrictEqual(gate.postV107StaticAdmission, operation.postV107StaticAdmission)
          && exactKeySet(operation.browserObserver, ["path", "sha256"])
          && isDeepStrictEqual(gate.browserObserver, operation.browserObserver)))
        && (!isV108Successor(operation) || (isPostV108StaticAdmissionBinding(operation.postV108StaticAdmission)
          && isDeepStrictEqual(gate.postV108StaticAdmission, operation.postV108StaticAdmission)
          && exactKeySet(operation.browserObserver, ["path", "sha256"])
          && isDeepStrictEqual(gate.browserObserver, operation.browserObserver)))
        && isDeepStrictEqual(review?.reviewedPostV79Admission, operation.postV79Admission)
        && isDeepStrictEqual(gate.standingAttempt, attempt) && isDeepStrictEqual(review?.reviewedStandingAttempt, attempt)
        && isDeepStrictEqual(operation.mappingMaterialCorrection, V79_MAPPING_MATERIAL)
        && !Object.hasOwn(operation, "browserQualificationDelta") && !Object.hasOwn(gate, "browserQualificationDelta")
        && !Object.hasOwn(review ?? {}, "reviewedBrowserQualificationDelta")
        && operation.authoritySpend?.slot === 2 && operation.authoritySpend.effectSlot === 1
        && operation.desktopDelivery === "user_desktop_workspace_evidence_v1"
        && planWindowIsCurrent(plan, now);
    }
    if (isV78SecondDual(operation)) {
      const closed = control?.v78DualPreviewCloseout;
      return gate.routeAProposalSha256 === V76_STANDING_SUCCESSOR_PROFILE.sha256
        && exactKeySet(attempt, ["ordinal", "previous", "changeEvidence"])
        && exactKeySet(attempt.previous, ["plan", "terminal", "controller"])
        && isDeepStrictEqual(attempt.previous.plan, closed?.plan)
        && isDeepStrictEqual(attempt.previous.terminal, closed?.previewTerminal)
        && isDeepStrictEqual(attempt.previous.controller, closed?.controllerReceipt)
        && isDeepStrictEqual(attempt.changeEvidence, V79_MAPPING_MATERIAL)
        && isDeepStrictEqual(operation.mappingMaterialCorrection, V79_MAPPING_MATERIAL)
        && (operation.authoritySpend?.slot === 4
          ? !Object.hasOwn(operation, "browserQualificationDelta") && !Object.hasOwn(gate, "browserQualificationDelta")
            && !Object.hasOwn(review ?? {}, "reviewedBrowserQualificationDelta")
          : operation.authoritySpend?.slot === 3 && exactKeySet(operation.browserQualificationDelta, ["path", "sha256"])
            && isDeepStrictEqual(gate.browserQualificationDelta, operation.browserQualificationDelta)
            && isDeepStrictEqual(review?.reviewedBrowserQualificationDelta, operation.browserQualificationDelta))
        && operation.authoritySpend?.effectSlot === 2
        && operation.desktopDelivery === "user_desktop_workspace_evidence_v1"
        && isDeepStrictEqual(gate.standingAttempt, attempt) && isDeepStrictEqual(review?.reviewedStandingAttempt, attempt)
        && planWindowIsCurrent(plan, now);
    }
    const closed = control?.v76DualPreviewCloseout;
    return gate.routeAProposalSha256 === V76_STANDING_SUCCESSOR_PROFILE.sha256
      && exactKeySet(attempt, ["ordinal", "previous", "changeEvidence"])
      && attempt.ordinal === 14 && exactKeySet(attempt.previous, ["plan", "terminal", "controller"])
      && attempt.previous.plan?.sha256 === closed?.planSha256
      && isDeepStrictEqual(attempt.previous.terminal, closed?.previewTerminal)
      && isDeepStrictEqual(attempt.previous.controller, closed?.controllerReceipt)
      && isDeepStrictEqual(attempt.changeEvidence, operation.authoritySpend?.approval)
      && operation.authoritySpend?.effectSlot === 1
      && operation.desktopDelivery === "user_desktop_workspace_evidence_v1"
      && isDeepStrictEqual(gate.standingAttempt, attempt) && isDeepStrictEqual(review?.reviewedStandingAttempt, attempt)
      && planWindowIsCurrent(plan, now);
  }
  const renewed = gate.routeAProposalSha256 === PREVIEW_RENEWED_WINDOW.sha256;
  const fresh = successorProfiles.some(p => p.sha256 === gate.routeAProposalSha256);
  const policy = successorPolicy(operation), closed = control?.[policy?.closeout];
  const mapping = policy?.profile === MAPPING_SUCCESSOR_PROFILE;
  const cancellation = policy?.profile === CANCELLATION_SUCCESSOR_PROFILE;
  const supervision = policy?.profile === SUPERVISION_SUCCESSOR_PROFILE;
  const postV74 = policy?.profile === POST_V74_SUCCESSOR_PROFILE;
  return exactKeySet(attempt, ["ordinal", "previous", "changeEvidence"])
    && (!renewed || (operation.runId === PREVIEW_RENEWED_WINDOW.runId && isV68Successor(operation)))
    && (!fresh || (isPreflightSuccessor(operation) && policy.profile.sha256 === gate.routeAProposalSha256
      && gate.standingRunStartsUsed === policy.shared
      && preflightSuccessorAuthorizationMatches(control.activePreflightSuccessorAuthorization, operation, gate.operationPlanSha256)
      && closed?.runId === policy.prior && closed.planSha256 === policy.previous.plan.sha256
      && closed.sharedStartNumber === (policy.predecessorShared ?? policy.shared) && closed.operationSlotSpent === true
      && closed.ownedRootAbsent === true
      && (postV74 ? closed.status === "stage_a_media_task_cancelled_with_worker_observation"
        && isDeepStrictEqual(closed.primaryTaskTerminal, { state: "cancelled", reason: "cancelled" })
        && closed.cancellationInitiatorKnown === false && closed.primarySourceQualified === false
        && closed.cancellationRequestObserved === true && closed.retryAllowed === false
        && closed.order6Started === false && isDeepStrictEqual(closed.previewTerminal, policy.previous.terminal)
        && isDeepStrictEqual(closed.cancellationObservation, policy.previous.cancellationObservation)
        : supervision ? closed.status === "graph_interrupted_no_go" && closed.primarySourceQualified === true
        && closed.primaryArtifactBound === true && closed.primaryDisplayCaptured === true && closed.order6Started === false
        && closed.graphTerminalKnown === false && closed.graphCleanupKnown === false && closed.stopInitiatorKnown === false
        && closed.originalControllerRootAbsent === false && closed.retryAllowed === false
        && isDeepStrictEqual(closed.previewTerminal, policy.previous.terminal)
        && isDeepStrictEqual(closed.ownedRootPurge, policy.previous.localPurge)
        : cancellation ? closed.status === "stage_a_media_task_cancelled"
        && isDeepStrictEqual(closed.primaryTaskTerminal, { state: "cancelled", reason: "cancelled" })
        && closed.cancellationInitiatorKnown === false && closed.primarySourceQualified === false
        && closed.order6Started === false && isDeepStrictEqual(closed.previewTerminal, policy.previous.terminal)
        : mapping ? closed.status === "source_qualification_no_go" && closed.primarySourceQualified === false
        && closed.order6Started === false && isDeepStrictEqual(closed.previewTerminal, policy.previous.terminal)
        : closed.status === "preflight_no_go" && closed.productTerminal === false
          && isDeepStrictEqual(closed.preflightReceipt, policy.previous.preflight))
      && isDeepStrictEqual(closed.controllerReceipt, policy.previous.controller)))
    && (fresh || ![8, 9, 10, 11, 12, 13].includes(attempt.ordinal))
    && operation.desktopDelivery === "user_desktop_workspace_evidence_v1"
    && (!isV68Successor(operation) || gate.standingRunStartsUsed === (renewed ? 9 : 8))
    && isDeepStrictEqual(gate.standingAttempt, attempt) && isDeepStrictEqual(review?.reviewedStandingAttempt, attempt)
    && (fresh ? preflightSuccessorTimingValid(plan, now.getTime()) : standingWindowTimingValid({ ordinal: attempt.ordinal, approvedAtUtc: plan.atUtc,
      latestStartUtc: operation.limits?.latestAdmissibleStartAtUtc, sessionStopUtc: operation.limits?.sessionStopAtUtc,
      cleanupByUtc: operation.limits?.parentCleanupDeadlineUtc, deleteByUtc: operation.deleteByUtc }, now.getTime(),
    renewed ? PREVIEW_RENEWED_WINDOW : PREVIEW_STANDING_WINDOW));
}

const STRICT_GRAPH_QUALIFICATION = Object.freeze({
  path: "docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-post-v97-deepseek-synthetic-20261209T142819Z/qualification.json",
  sha256: "9d6cd68fedd4ca1aa596106dcf896da5dc93f84af9857bbfd4bda8c21bde8020",
});
const STRICT_GRAPH_PROVIDER = Object.freeze({
  providerId: "hpreview-deepseek-graph", modelId: "deepseek-flash",
  endpointClass: "deepseek_strict_tool", endpointOrigin: "https://api.deepseek.com",
  structureMode: "deepseek_beta_strict_tool_v1",
  providerConfigSha256: createHash("sha256").update(JSON.stringify({
    adapterKind: "", baseUrl: "https://api.deepseek.com", endpointClass: "deepseek_strict_tool",
    modelId: "deepseek-flash", providerId: "hpreview-deepseek-graph", structureMode: "deepseek_beta_strict_tool_v1",
  })).digest("hex"),
});

const usesStrictGraphRoute = operation => isV97Successor(operation) || isV98Successor(operation) || isV99Successor(operation) || isV100Successor(operation) || isV101Successor(operation) || isV102Successor(operation) || isV103Successor(operation) || isV104Successor(operation) || isV105Successor(operation) || isV106Successor(operation) || isV107Successor(operation) || isV108Successor(operation);

export function strictGraphScopeMatches(operation, gate, review, v99StrictQualification, v107StrictQualification, v108StrictQualification = v107StrictQualification) {
  const scope = operation?.strictGraphRouting;
  if (scope === undefined) {
    return !usesStrictGraphRoute(operation)
      && gate?.strictGraphRouting === undefined && review?.strictGraphRoutingReviewed === undefined;
  }
  return exactKeySet(scope, ["schemaVersion", "recipient", "credentialPathSha256", "qualification"])
    && scope.schemaVersion === "navia-hpreview-strict-graph-route/v1"
    && isDeepStrictEqual(scope.recipient, STRICT_GRAPH_PROVIDER)
    && /^[a-f0-9]{64}$/.test(scope.credentialPathSha256 ?? "")
    && ((isV99Successor(operation) || isV100Successor(operation) || isV101Successor(operation) || isV102Successor(operation) || isV103Successor(operation) || isV104Successor(operation) || isV105Successor(operation) || isV106Successor(operation) || isV107Successor(operation) || isV108Successor(operation)) ? exactKeySet(scope.qualification, ["path", "sha256"])
      && typeof scope.qualification.path === "string" && /^[a-f0-9]{64}$/.test(scope.qualification.sha256)
      && !isDeepStrictEqual(scope.qualification, STRICT_GRAPH_QUALIFICATION)
      && isDeepStrictEqual(scope.qualification, isV108Successor(operation) ? v108StrictQualification
        : (isV106Successor(operation) || isV107Successor(operation)) ? v107StrictQualification : v99StrictQualification)
      && ((!isV106Successor(operation) && !isV107Successor(operation) && !isV108Successor(operation)) || (exactKeySet(v99StrictQualification, ["path", "sha256"])
        && typeof v99StrictQualification.path === "string" && /^[a-f0-9]{64}$/.test(v99StrictQualification.sha256)
        && scope.qualification.path !== v99StrictQualification.path
        && scope.qualification.sha256 !== v99StrictQualification.sha256))
      : isDeepStrictEqual(scope.qualification, STRICT_GRAPH_QUALIFICATION))
    && isDeepStrictEqual(gate?.strictGraphRouting, scope)
    && review?.strictGraphRoutingReviewed === true
    && operation?.source?.order === 5 && operation?.source?.bvid === PREVIEW_OPERATION.order5.bvid
    && operation?.previewMode === PREVIEW_OPERATION.mode
    && operation?.productConfirmationPolicy?.trustedUserClickRequired === false
    && /^[a-f0-9]{64}$/.test(operation?.productConfirmationPolicy?.delegation?.recipientConfigSha256 ?? "")
    && operation.productConfirmationPolicy.delegation.recipientConfigSha256 !== STRICT_GRAPH_PROVIDER.providerConfigSha256
    && usesStrictGraphRoute(operation);
}

export function readDelegatedGraphAuthority({ repositoryRoot, runId, childAuthorizationDigest, grantId,
  credentialPath, now = new Date() }) {
  try {
    const controlPath = resolveRepositoryFile(repositoryRoot, "docs/active/project/design/v3-execution-control.json");
    const controlBytes = fs.readFileSync(controlPath);
    const control = JSON.parse(controlBytes);
    const gate = control.nextClaudeCodeGate;
    if (gate?.operationRunId !== runId) return null;
    const planPath = gate.operationPlanPath, reviewPath = gate.operationReviewPath;
    const planBytes = fs.readFileSync(resolveRepositoryFile(repositoryRoot, planPath), "utf8");
    const reviewBytes = fs.readFileSync(resolveRepositoryFile(repositoryRoot, reviewPath), "utf8");
    const plan = JSON.parse(planBytes), review = JSON.parse(reviewBytes);
    if (isMountedStandingSuccessor(plan.previewOperation)) {
      for (const bytes of [controlBytes, planBytes, reviewBytes]) parseStrictJson(bytes);
    }
    const delegated = exactGraphDelegation(plan.previewOperation, gate);
    if (!delegated
        || !validatePreviewOperationAdmission({ control, plan, review, planBytes, reviewBytes, now }).ok
        || review.graphDelegationReviewed !== true) return null;
    const approvalPath = resolveRepositoryFile(repositoryRoot, delegated.path);
    if (sha256(fs.readFileSync(approvalPath)) !== delegated.sha256) return null;
    const operation = plan.previewOperation;
    const qualification = qualificationFor(delegated);
    if (isV76StandingSuccessor(operation)) {
      if (!standingMountMatches(repositoryRoot, operation)
          || (isMountedStandingSuccessor(operation) && (!readV79StagePacketPin(repositoryRoot, control)
            || !validatePreviewSourceFreeze({ plan, repositoryRoot }).ok))) return null;
    } else if (isPostV74Profile(operation)) {
      if (!validatePostV74CandidateQualification({ repositoryRoot, operation, nowMs: now.getTime() })) return null;
    } else if (usesV66Build(operation)) {
      if (!validateV66Qualification({ repositoryRoot, operation })) return null;
    } else if (qualification) {
      const qualificationPath = resolveRepositoryFile(repositoryRoot, qualification.path);
      if (!qualificationPath || sha256(fs.readFileSync(qualificationPath)) !== qualification.sha256) return null;
    }
    const envelopeAuthority = operation.authoritySpend ? readStandingDualAuthority({ repositoryRoot, control,
      plan, planSha256: gate.operationPlanSha256, nowMs: now.getTime() }) : null;
    if (operation.authoritySpend ? envelopeAuthority === null
      : isStandingApproval(delegated) && !verifyStandingPredecessor(repositoryRoot, plan, now.getTime())) return null;
    const claim = { storeIdentity: operation.launcherBinding.attemptStoreIdentity,
      planSha256: gate.operationPlanSha256, runId, authorizationId: operation.authorizationId,
      deleteByUtc: operation.deleteByUtc };
    if ((childAuthorizationDigest !== undefined || (isMountedStandingSuccessor(operation) && grantId !== undefined))
        && (childAuthorizationDigest !== authorizationDigest(operation.authorizationId)
        || (routeAApproval(delegated) && grantId !== childGrantId({
          authorizationDigest: childAuthorizationDigest, runId, order: "5", bvid: PREVIEW_OPERATION.order5.bvid,
        }))
        || !(envelopeAuthority ? previewAuthorityClaimMatches({ ...envelopeAuthority, now: now.getTime() })
          : isStandingApproval(delegated) ? standingClaimsMatch(claim, operation.standingAttempt.ordinal)
          : delegatedAttemptClaimsMatch({ ...claim, delegated })))) return null;
    const strict = operation.strictGraphRouting;
    if (strict) {
      if (typeof credentialPath !== "string" || !path.isAbsolute(credentialPath)
          || path.normalize(credentialPath) !== credentialPath || sha256(credentialPath) !== strict.credentialPathSha256
          || fs.realpathSync.native(credentialPath) !== credentialPath
          || readStandingEvidence(repositoryRoot, strict.qualification) === null) return null;
      const keyStat = fs.lstatSync(credentialPath);
      if (!keyStat.isFile() || keyStat.nlink !== 1 || keyStat.uid !== process.getuid()
          || (keyStat.mode & 0o077) !== 0 || keyStat.size < 1 || keyStat.size > 4096) return null;
    }
    return Object.freeze({ profile: delegated.profile, runId,
      approvalSha256: delegated.sha256,
      recipientConfigSha256: strict?.recipient.providerConfigSha256 ?? gate.graphDelegation.recipientConfigSha256,
      stopAtMs: Date.parse(plan.previewOperation.limits.sessionStopAtUtc),
      ...(strict ? { strictRecipient: STRICT_GRAPH_PROVIDER, credentialPath,
        synthesisRecipientConfigSha256: gate.graphDelegation.recipientConfigSha256 } : {}) });
  } catch { return null; }
}

export function validatePreviewOperationAdmission({ control, plan, planBytes, review, reviewBytes,
  planPath = control?.nextClaudeCodeGate?.operationPlanPath,
  reviewPath = control?.nextClaudeCodeGate?.operationReviewPath, now = new Date() }) {
  const gate = control?.nextClaudeCodeGate;
  if (control?.coordinate?.stage !== "Stage C" || control?.coordinate?.state !== "bounded_preview_operation"
      || gate?.status !== "bounded_preview_operation" || gate?.kind !== "bounded_user_preview"
      || gate?.visibleActionAllowed !== true || gate?.implementationAllowed !== false
      || gate?.fullGatesAllowed !== false || gate?.semanticReviewAllowed !== false) {
    return { ok: false, code: PREVIEW_OPERATION_FAILURE.GATE };
  }
  const operation = plan?.previewOperation;
  if ((Object.hasOwn(control, "previewStandingAuthority") || Object.hasOwn(operation ?? {}, "authoritySpend"))
      && (!exactKeySet(control.previewStandingAuthority, ["envelope", "approval"])
        || !exactKeySet(operation?.authoritySpend, ["envelope", "approval", "slot", "effectSlot"])
        || !isDeepStrictEqual(operation.authoritySpend.envelope, control.previewStandingAuthority.envelope)
        || !isDeepStrictEqual(operation.authoritySpend.approval, control.previewStandingAuthority.approval))) {
    return { ok: false, code: PREVIEW_OPERATION_FAILURE.AUTHORIZATION };
  }
  const consentMode = graphConsentMode(operation, gate);
  if (!strictGraphScopeMatches(operation, gate, review, control.v99StrictQualification, control.v107StrictQualification,
      control.v108StrictQualification)
      || (operation?.strictGraphRouting !== undefined && consentMode !== "delegated")) {
    return { ok: false, code: PREVIEW_OPERATION_FAILURE.PLAN };
  }
  const routeApproval = routeAScopes.get(gate.routeAProposalSha256);
  if (isMountedStandingSuccessor(operation) ? routeApproval !== V76_STANDING_SUCCESSOR_PROFILE
    : operation?.postV79Admission !== undefined || gate.postV79Admission !== undefined
      || review?.reviewedPostV79Admission !== undefined) {
    return { ok: false, code: PREVIEW_OPERATION_FAILURE.PLAN };
  }
  if (isV76StandingSuccessor(operation) !== (operation?.authoritySpend !== undefined)) {
    return { ok: false, code: PREVIEW_OPERATION_FAILURE.AUTHORIZATION };
  }
  if (isStandingApproval(routeApproval) ? !approvedStandingAttempt(plan, gate, review, now, control)
      : operation?.standingAttempt !== undefined || gate.standingAttempt !== undefined || operation?.desktopDelivery !== undefined) {
    return { ok: false, code: PREVIEW_OPERATION_FAILURE.PLAN };
  }
  if (gate.routeAProposalSha256 !== undefined
      && (!sameDirectoryIdentity(ROUTE_A_ATTEMPT_STORE_IDENTITY, operation?.launcherBinding?.attemptStoreIdentity)
        || gate.publicMetadataRequestsMaximum !== 2)) {
    return { ok: false, code: PREVIEW_OPERATION_FAILURE.PLAN };
  }
  const qualification = qualificationFor(routeAScopes.get(gate.routeAProposalSha256));
  const v66 = usesV66Build(operation);
  if (((isPostV74Profile(operation) || isV76StandingSuccessor(operation)) ? (!isStandingApproval(routeApproval)
        || (isMountedStandingSuccessor(operation) ? !validV79BuildBinding(operation.sourceBuildBinding) : !usesPostV74Build(operation))
        || !operation.sourceBuildBinding.buildMount
        || !exactKeySet(operation.browserQualification, ["plan", "review", "receipt"])
        || !isDeepStrictEqual(operation.browserQualification, gate.browserQualification))
      : v66 ? (!isStandingApproval(routeApproval)
        || !([5, 6, 7].includes(operation.standingAttempt?.ordinal) || isPreflightSuccessor(operation))
        || !operation.sourceBuildBinding.buildMount
        || !exactKeySet(operation.browserQualification, ["path", "sha256"])
        || !isDeepStrictEqual(operation.browserQualification, gate.browserQualification))
      : (operation?.sourceBuildBinding?.buildMount !== undefined
        || (qualification && (!isDeepStrictEqual(operation?.browserQualification, qualification)
          || !isDeepStrictEqual(gate.browserQualification, qualification)))))
      || (shortRootApproval(routeApproval)
        && !/^nhp-[a-f0-9]{16}$/.test(operation?.rootBinding?.basename ?? ""))) {
    return { ok: false, code: PREVIEW_OPERATION_FAILURE.PLAN };
  }
  if (plan?.schemaVersion !== "navia-prospective-core-preview-prelaunch/v1"
      || plan?.revision !== "risk-v1" || operation?.status !== "READY_FOR_CONTROL_ACTIVATION"
      || typeof operation?.runId !== "string" || !/^gc-b6b-[0-9]{8}T[0-9]{6}Z$/.test(operation.runId)
      || typeof operation?.authorizationId !== "string" || !/^authorization-hpreview-c3b-[0-9]{8}T[0-9]{6}Z$/.test(operation.authorizationId)
      || operation.runId === control?.currentAuthorization?.runId
      || operation.authorizationId === control?.currentAuthorization?.authorizationId
      || !operationIdentityIsInPlanWindow(plan, operation)
      || operation?.source?.order !== 5 || operation?.source?.bvid !== PREVIEW_OPERATION.order5.bvid
      || operation?.userOperationSelection?.path !== "docs/active/project/design/gc-stage-c-visual-workspace/242-full-c3-option-B-user-selection-2026-11-30.json"
      || !/^[0-9a-f]{64}$/.test(operation?.userOperationSelection?.sha256 ?? "")
      || operation?.userOperationSelection?.decision !== "B_single_fresh_order5_full_C3"
      || operation?.userOperationSelection?.graphCompletionsMaximum !== 1
      || operation?.userOperationSelection?.sharedSynthesisFamilyRequestsMaximum !== 8
      || operation?.userOperationSelection?.automaticRetries !== 0
      || operation?.userOperationSelection?.transportRetries !== 0
      || operation?.userOperationSelection?.source?.order !== 5
      || operation?.userOperationSelection?.source?.bvid !== PREVIEW_OPERATION.order5.bvid
      || operation?.additionalSources?.length !== 1
      || operation.additionalSources[0]?.order !== "6"
      || operation.additionalSources[0]?.bvid !== PREVIEW_OPERATION.order6.bvid
      || operation.previewMode !== PREVIEW_OPERATION.mode
      || !isDeepStrictEqual(operation.order6Admission, {
        mustFollow: 5,
        requiresPrimaryDisposition: "complete",
        requiresPrimaryArtifactPublishedAndBound: true,
        requiresPrimaryDisplayCapturedAndAccountingKnown: true,
        requiresPrimaryGraphState: "published",
        requiresPrimaryGraphCleanupState: "complete",
        requiresKnownLedgerWithinPrimaryBudget: true,
        enforcedBeforeOrder6AttemptOrTaskCreation: true,
        onAnyMissingCondition: "stop_without_order6",
      })
      || !consentMode
      || !isDeepStrictEqual(operation.productConfirmationPolicy, {
        appliesTo: "order5-c3-graph-request",
        productAuthenticatedConsentRequired: true,
        runBinding: "fresh-run-to-primary-task-via-private-run-source-binding-receipt-validated-before-provider-post; product expected.taskId must equal that task",
        sourceBindingFields: ["expected.taskId", "expected.sourceIdentity", "expected.taskRevision"],
        recipientBindingField: "recipient.providerConfigSha256",
        inputBindingField: "confirmationInputSha256",
        trustedUserClickRequired: consentMode === "personal",
        ...(consentMode === "delegated" ? { delegation: gate.graphDelegation } : {}),
        harnessGrantIsSeparate: true,
        missingOrMismatch: "block-provider-post-and-stop",
      })
      || operation.capacityEvidence?.filesystemRootClass !== "wsl-root"
      || !Number.isSafeInteger(operation.capacityEvidence?.observedAvailableBytes)
      || operation.capacityEvidence.observedAvailableBytes < PREVIEW_OPERATION.minimumPrelaunchBytes
      || operation.capacityEvidence?.minimumPrelaunchAvailableBytes !== PREVIEW_OPERATION.minimumPrelaunchBytes
      || operation.capacityEvidence?.minimumFreeBytesDuringOperation !== PREVIEW_OPERATION.minimumPrelaunchBytes
      || operation.capacityEvidence?.recheckAtLaunchAndEvery5Seconds !== true
      || operation.capacityEvidence?.logicalTaskArtifactCapIsNotPeakDiskProof !== true
      || operation.limits?.retryBudget !== 0 || operation.limits?.reserveSources !== 0
      || operation.limits?.substitutions !== 0
      || operation.limits?.primarySynthesisAndGraphRequests !== PREVIEW_OPERATION.maxRequests
      || operation.limits?.secondarySynthesisRequests !== PREVIEW_OPERATION.maxRequests
      || operation.limits?.primaryGraphCompletions !== PREVIEW_OPERATION.maxGraphCompletions
      || operation.limits?.secondaryGraphCompletions !== 0
      || operation.limits?.sessionMaximumMilliseconds !== PREVIEW_OPERATION.maxDurationMs
      || operation.limits?.sources !== 2 || operation.limits?.primaryOrder !== 5
      || operation.limits?.secondaryOrder !== 6 || operation.limits?.queueOrConcurrency !== false
      || operation.limits?.totalSynthesisAndGraphRequests !== 16
      || !isPreviewSourceReviewPath(operation.sourceBuildBinding?.sourceReview)
      || !validPreviewSourcePinCount(operation.sourceBuildBinding?.sourcePinCount, isStandingApproval(routeApproval),
        successorProfiles.includes(routeApproval), routeApproval === MAPPING_SUCCESSOR_PROFILE,
        usesCancellationMaterial(routeApproval), routeApproval === POST_V74_SUCCESSOR_PROFILE,
        routeApproval === V76_STANDING_SUCCESSOR_PROFILE)
      || !Array.isArray(operation.sourceBuildBinding?.approvedContracts)
      || operation.sourceBuildBinding.approvedContracts.length !== 1
      || operation.sourceBuildBinding?.s5AssetStatus !== "asset_identity_only_inference_unqualified"
      || operation.runnerInvocation?.entrypoint !== "scripts/stage_b_b5_3/run_one_bvid.mjs"
      || !operation.runnerInvocation.argv?.includes("--display-mode=v2")
      || !operation.runnerInvocation.argv?.includes(`--run-id=${operation.runId}`)
      || !operation.runnerInvocation.argv?.includes("--order=5")
      || !operation.runnerInvocation.argv?.includes(`--bvid=${PREVIEW_OPERATION.order5.bvid}`)
      || !planWindowIsCurrent(plan, now)
      || !planBytes || typeof planBytes !== "string"
      || !validOperationPlanPath(planPath, "reviewed")
      || !validOperationPlanPath(reviewPath, "independent-review")) {
    return { ok: false, code: PREVIEW_OPERATION_FAILURE.PLAN };
  }
  if (operation.limits.primaryGraphCompletions > 0
      && operation.sourceBuildBinding.approvedContracts.some(contract => contract?.visibleActionAllowed !== true)) {
    return { ok: false, code: PREVIEW_OPERATION_FAILURE.CONTRACT_AUTHORITY };
  }
  if (review?.independent !== true || review?.result !== "IMPLEMENTATION_REVIEW_PASS"
      || (consentMode === "delegated" && review?.graphDelegationReviewed !== true)
      || review?.reviewedPlanSha256 !== sha256(planBytes)
      || review?.implementationReady !== true || review?.stagePass !== false
      || !reviewBytes || typeof reviewBytes !== "string"
      || gate?.operationProfile !== "risk_v1"
      || gate?.operationPlanPath !== planPath
      || gate?.operationPlanSha256 !== sha256(planBytes)
      || gate?.operationReviewPath !== reviewPath
      || gate?.operationReviewSha256 !== sha256(reviewBytes)
      || gate?.operationRunId !== operation.runId
      || gate?.operationAuthorizationId !== operation.authorizationId) {
    return { ok: false, code: PREVIEW_OPERATION_FAILURE.REVIEW };
  }
  return { ok: true, code: null, planSha256: sha256(planBytes), reviewSha256: sha256(reviewBytes) };
}

function validV79BuildBinding(binding) {
  return Number.isSafeInteger(binding?.extensionFileCount) && binding.extensionFileCount > 0
    && /^[a-f0-9]{64}$/.test(binding.extensionManifestSha256 ?? "")
    && /^[a-f0-9]{64}$/.test(binding.backgroundJsSha256 ?? "")
    && binding.extensionManifestSha256 !== POST_V74_EXTENSION.extensionManifestSha256;
}

export function validatePreviewSourceFreeze({ plan, repositoryRoot }) {
  try {
    const binding = plan?.previewOperation?.sourceBuildBinding;
    const standing = standingProfile(plan?.previewOperation?.productConfirmationPolicy?.delegation?.profile);
    const sourceReviewPath = binding?.sourceReview;
    const sourcePath = resolveRepositoryFile(repositoryRoot, sourceReviewPath ?? "");
    if (!isPreviewSourceReviewPath(sourceReviewPath)
        || !/^[0-9a-f]{64}$/.test(binding?.sourceReviewSha256 ?? "")
        || !sourcePath) return { ok: false, code: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE };
    const bytes = fs.readFileSync(sourcePath);
    if (sha256(bytes) !== binding.sourceReviewSha256) return { ok: false, code: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE };
    const review = JSON.parse(bytes);
    const pins = review?.sourcePins;
    if ((isV105Successor(plan.previewOperation) && !v105ExecutionPinPathsMatch(pins))
        || (isV106Successor(plan.previewOperation) && !v106ExecutionPinPathsMatch(pins))
        || (isV107Successor(plan.previewOperation) && !v107ExecutionPinPathsMatch(pins))
        || (isV108Successor(plan.previewOperation) && !v108ExecutionPinPathsMatch(pins))) {
      return { ok: false, code: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE };
    }
    const approvedContracts = review?.approvedContracts;
    const operationAuthority = review?.operationAuthority;
    if (review.schemaVersion !== "navia-preview-package-source-freeze/v1"
        || review.independent !== true || review.qaSourceReady !== true || review.mediaSourceReady !== true
        || typeof review.reviewerAgentId !== "string" || !review.reviewerAgentId
        || review.independentReview?.result !== "SOURCE_READY"
        || review.independentReview?.reviewerAgentId !== review.reviewerAgentId
        || review.independentReview?.liveActions !== false
        || review.independentReview?.stagePass !== false
        || review.fullQualificationPassed !== false || review.realModelOrBrowserPreviewPassed !== false
        || review.stagePass !== false || !pins || Object.keys(pins).length !== binding.sourcePinCount
        || !validPreviewSourcePinCount(Object.keys(pins).length, standing, isPreflightSuccessor(plan.previewOperation),
          successorPolicy(plan.previewOperation)?.profile === MAPPING_SUCCESSOR_PROFILE,
          usesCancellationMaterial(successorPolicy(plan.previewOperation)?.profile), isPostV74Profile(plan.previewOperation),
          isV76StandingSuccessor(plan.previewOperation))
        || !Array.isArray(approvedContracts) || approvedContracts.length !== 1
        || !isDeepStrictEqual(approvedContracts, binding.approvedContracts)
        || !isDeepStrictEqual(operationAuthority, plan?.previewOperation?.userOperationSelection)) {
      return { ok: false, code: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE };
    }
    if ([...routeAScopes.values()].some(approval =>
      plan.previewOperation.productConfirmationPolicy?.delegation?.profile === approval.profile)
        && ROUTE_A_REQUIRED_SOURCE_PINS.some(relative => !Object.hasOwn(pins, relative))) {
      return { ok: false, code: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE };
    }
    const v66 = usesV66Build(plan.previewOperation);
    const successor = successorPolicy(plan.previewOperation)?.profile;
    if ((successor === MAPPING_SUCCESSOR_PROFILE || usesCancellationMaterial(successor)
        || successor === POST_V74_SUCCESSOR_PROFILE)
        && !verifyMappingMaterial(repositoryRoot, plan.previewOperation, pins)) {
      return { ok: false, code: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE };
    }
    if (isV76StandingSuccessor(plan.previewOperation)
      ? (!(isMountedStandingSuccessor(plan.previewOperation) ? validV79BuildBinding(binding) : usesPostV74Build(plan.previewOperation))
        || !standingMountMatches(repositoryRoot, plan.previewOperation))
      : isPostV74Profile(plan.previewOperation)
      ? (!standing || !validatePostV74CandidateQualification({ repositoryRoot, operation: plan.previewOperation }))
      : v66 ? (!standing || !validateV66Qualification({ repositoryRoot, operation: plan.previewOperation }))
      : ([ROUTE_A_FOLLOWUP_GRAPH_APPROVAL.profile, ROUTE_A_SHORT_ROOT_GRAPH_APPROVAL.profile, STANDING_APPROVAL.profile, RENEWED_APPROVAL.profile]
      .includes(plan.previewOperation.productConfirmationPolicy?.delegation?.profile)
        && !routeAFollowupStackMatches(binding, pins))) {
      return { ok: false, code: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE };
    }
    for (const [relative, digest] of Object.entries(pins)) {
      if (!/^[0-9a-f]{64}$/.test(digest)) return { ok: false, code: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE };
      const file = resolveRepositoryFile(repositoryRoot, relative);
      if (!file || sha256(fs.readFileSync(file)) !== digest) {
        return { ok: false, code: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE };
      }
    }
    const profile = plan.previewOperation.productConfirmationPolicy?.delegation?.profile;
    if (successorProfiles.some(p => p.profile === profile) && ![
      "scripts/stage_b_b5_3/lib/preview_attribution_draft.mjs",
      "scripts/stage_b_b5_3/test/preview_attribution_draft.node-test.mjs",
    ].every(file => Object.hasOwn(pins, file))) {
      return { ok: false, code: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE };
    }
    if (isPostV74Profile(plan.previewOperation) && ![
      "scripts/stage_b_b5_3/qualify_post_v74_chromium.mjs",
      "scripts/stage_b_b5_3/lib/post_v74_qualification.mjs",
      "scripts/stage_b_b5_3/test/post_v74_qualification.node-test.mjs",
    ].every(file => Object.hasOwn(pins, file))) {
      return { ok: false, code: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE };
    }
    const postV74 = isPostV74Profile(plan.previewOperation) || isV76StandingSuccessor(plan.previewOperation);
    const qualifiedRunnerPin = postV74
      ? parseStrictJson(readStandingEvidence(repositoryRoot, plan.previewOperation.browserQualification.plan)).sourcePins[CASE_SOURCE + "run_one_bvid.mjs"]
      : v66 ? v66EffectiveRunnerPin(repositoryRoot, plan.previewOperation) : undefined;
    if ((profile === ROUTE_A_SHORT_ROOT_GRAPH_APPROVAL.profile || standingProfile(profile))
        && !routeAShortRootGeometryMatches(pins, { v66: v66 || postV74, qualifiedRunnerPin })) {
      return { ok: false, code: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE };
    }
    if (standingProfile(profile) && STANDING_PINS.some(file => !Object.hasOwn(pins, file))) {
      return { ok: false, code: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE };
    }
    if (plan.previewOperation.authoritySpend && !["preview_authority_envelope", "preview_local_standing_admission"]
      .every(name => Object.hasOwn(pins, `${CASE_SOURCE}lib/${name}.mjs`))) {
      return { ok: false, code: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE };
    }
    if ((isV78SecondDual(plan.previewOperation) || isMountedStandingSuccessor(plan.previewOperation))
        && (!Object.hasOwn(pins, `${CASE_SOURCE}lib/preview_v78_successor.mjs`)
        || (isMountedStandingSuccessor(plan.previewOperation) && !Object.hasOwn(pins, V79_SUCCESSOR_OWNER))
        || !verifyV79MappingMaterial(plan.previewOperation.mappingMaterialCorrection,
          ref => readStandingEvidence(repositoryRoot, ref), pins))) {
      return { ok: false, code: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE };
    }
    const selectionPath = "docs/active/project/design/gc-stage-c-visual-workspace/242-full-c3-option-B-user-selection-2026-11-30.json";
    const selectionFile = resolveRepositoryFile(repositoryRoot, selectionPath);
    const selection = selectionFile ? fs.readFileSync(selectionFile) : null;
    const selectionRecord = selection ? JSON.parse(selection.toString("utf8")) : null;
    if (operationAuthority?.path !== selectionPath
        || operationAuthority?.sha256 !== sha256(selection ?? Buffer.alloc(0))
        || operationAuthority?.decision !== "B_single_fresh_order5_full_C3"
        || operationAuthority?.graphCompletionsMaximum !== 1
        || operationAuthority?.sharedSynthesisFamilyRequestsMaximum !== 8
        || operationAuthority?.automaticRetries !== 0 || operationAuthority?.transportRetries !== 0
        || operationAuthority?.source?.order !== 5
        || operationAuthority?.source?.bvid !== PREVIEW_OPERATION.order5.bvid
        || selectionRecord?.decision !== operationAuthority.decision
        || selectionRecord?.graphCompletionsMaximum !== operationAuthority.graphCompletionsMaximum
        || selectionRecord?.sharedSynthesisFamilyRequestsMaximum !== operationAuthority.sharedSynthesisFamilyRequestsMaximum
        || selectionRecord?.automaticRetries !== operationAuthority.automaticRetries
        || selectionRecord?.transportRetries !== operationAuthority.transportRetries
        || selectionRecord?.source?.order !== operationAuthority.source?.order
        || selectionRecord?.source?.bvid !== operationAuthority.source?.bvid
        || selectionRecord?.schemaVersion !== "navia-user-material-selection/v1"
        || selectionRecord?.appliesTo !== operationAuthority.appliesTo
        || selectionRecord?.failurePolicy !== operationAuthority.failurePolicy) {
      return { ok: false, code: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE };
    }
    const extensionBuild = readExtensionBuildFacts(repositoryRoot, ROUTE_A_V66_EXTENSION.logicalRoot);
    if (extensionBuild.fileCount !== expectedCount(plan)
        || extensionBuild.manifestSha256 !== binding.extensionManifestSha256
        || extensionBuild.backgroundJsSha256 !== binding.backgroundJsSha256) {
      return { ok: false, code: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE };
    }
    const contract = approvedContracts[0];
    const contractRoot = contract?.root;
    const promptRevision = isV94Successor(plan.previewOperation) || isV95Successor(plan.previewOperation)
      || usesStrictGraphRoute(plan.previewOperation);
    const nodeRowRevision = isV96Successor(plan.previewOperation);
    if (typeof contractRoot !== "string" || (promptRevision || nodeRowRevision ? contractRoot !== C3_PROMPT_OPERATION_ROOT
      : !/^docs\/active\/project\/contracts\/gc-c3-concept-graph-scoped-v[45]$/.test(contractRoot))) {
      return { ok: false, code: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE };
    }
    const contractFreezeRelative = `${contractRoot}/freeze.json`;
    const contractManifestRelative = `${contractRoot}/PAYLOAD_MANIFEST.sha256`;
    const contractFreezePath = resolveRepositoryFile(repositoryRoot, contractFreezeRelative);
    const contractManifestPath = resolveRepositoryFile(repositoryRoot, contractManifestRelative);
    if (contract?.freezePath !== contractFreezeRelative
        || contract?.manifestPath !== contractManifestRelative
        || contract?.status !== "approved" || !contractFreezePath || !contractManifestPath
        || sha256(fs.readFileSync(contractFreezePath)) !== contract.freezeSha256
        || sha256(fs.readFileSync(contractManifestPath)) !== contract.manifestSha256) {
      return { ok: false, code: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE };
    }
    const contractFreeze = JSON.parse(fs.readFileSync(contractFreezePath, "utf8"));
    const manifestLines = fs.readFileSync(contractManifestPath, "utf8").trimEnd().split("\n");
    const contractFiles = new Map();
    const contractSnapshotPins = {};
    for (const line of manifestLines) {
      const match = /^([0-9a-f]{64})  ([A-Za-z0-9._-]+)$/.exec(line);
      if (!match || contractFiles.has(match[2])) return { ok: false, code: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE };
      contractFiles.set(match[2], match[1]);
      const relative = `${contractRoot}/${match[2]}`;
      const file = resolveRepositoryFile(repositoryRoot, relative);
      if (!file || sha256(fs.readFileSync(file)) !== match[1]) {
        return { ok: false, code: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE };
      }
      contractSnapshotPins[relative] = match[1];
    }
    const payloads = contractFreeze?.payloads;
    const contractReviewPath = resolveRepositoryFile(repositoryRoot, `${contractRoot}/independent-review.json`);
    const contractReview = contractReviewPath ? JSON.parse(fs.readFileSync(contractReviewPath, "utf8")) : null;
    let operationScopeValid = false;
    if (contractRoot === C3_V5_SCOPE.root || promptRevision || nodeRowRevision) {
      const scopeRelative = `${contractRoot}/${C3_V5_SCOPE.scopeFile}`;
      const scopePath = resolveRepositoryFile(repositoryRoot, scopeRelative);
      const approvalPath = resolveRepositoryFile(repositoryRoot, C3_V5_SCOPE.approvalRecord);
      const selectionPath = resolveRepositoryFile(repositoryRoot, C3_V5_SCOPE.order5Selection);
      const routePath = resolveRepositoryFile(repositoryRoot, C3_V5_SCOPE.order6Route);
      const scopeBytes = scopePath ? fs.readFileSync(scopePath) : null;
      const scope = scopeBytes ? JSON.parse(scopeBytes.toString("utf8")) : null;
      operationScopeValid = Boolean(scopeBytes && approvalPath && selectionPath && routePath
        && contractFreeze?.operationScope?.path === C3_V5_SCOPE.scopeFile
        && contractFreeze?.operationScope?.sha256 === sha256(scopeBytes)
        && contract?.operationScopePath === scopeRelative
        && contract?.operationScopeSha256 === sha256(scopeBytes)
        && contractFiles.get(C3_V5_SCOPE.scopeFile) === sha256(scopeBytes)
        && validateC3BoundedOperationScope({ scope,
          approvalRecordBytes: fs.readFileSync(approvalPath),
          order5SelectionBytes: fs.readFileSync(selectionPath),
          order6RouteBytes: fs.readFileSync(routePath) }));
    }
    if (contractFreeze?.status !== "approved" || !Array.isArray(payloads)
        || contractFiles.get("freeze.json") !== contract.freezeSha256
        || payloads.length !== contractFiles.size - 1
        || payloads.some(item => contractFiles.get(item.file) !== item.sha256)
        || !contractPermissionBindingIsValid({ contract, contractFreeze, contractReview,
          contractReviewSha256: contractFiles.get("independent-review.json"), operationScopeValid })) {
      return { ok: false, code: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE };
    }
    contractSnapshotPins[contractManifestRelative] = contract.manifestSha256;
    if (promptRevision) {
      const runtimePins = readPromptRuntimeSnapshotPins(repositoryRoot, pins, contractFiles);
      if (!runtimePins) return { ok: false, code: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE };
      Object.assign(contractSnapshotPins, runtimePins);
    }
    if (nodeRowRevision) {
      const runtimePins = readNodeRowRuntimeSnapshotPins(repositoryRoot, pins);
      if (!runtimePins || !nodeRowInterpreterPin(review.nodeRowInterpreter)) {
        return { ok: false, code: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE };
      }
      Object.assign(contractSnapshotPins, runtimePins);
    }
    const expected = plan.previewOperation;
    if (!Number.isInteger(expected.sourceBuildBinding.extensionFileCount)
        || expected.sourceBuildBinding.extensionFileCount < 1
        || expected.sourceBuildBinding.typecheckExitCode !== 0
        || expected.sourceBuildBinding.targetedFrontendTestsFailed !== 0
        || expected.sourceBuildBinding.targetedFrontendTestsPassed < 1) {
      return { ok: false, code: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE };
    }
    return { ok: true, code: null, sourcePinCount: Object.keys(pins).length,
      sourcePins: pins, extensionBuild, approvedContracts, operationAuthority, contractSnapshotPins,
      ...(nodeRowRevision ? { nodeRowInterpreter: nodeRowInterpreterPin(review.nodeRowInterpreter) } : {}) };
  } catch {
    return { ok: false, code: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE };
  }
}

export function validatePreviewSnapshotPins({ sourcePins, extensionBuild, approvedContractFiles, manifest,
  promptRevision = false, nodeRowRevision = false } = {}) {
  if (!sourcePins || typeof sourcePins !== "object" || Array.isArray(sourcePins)
      || !extensionBuild || !Number.isInteger(extensionBuild.fileCount)
      || !/^[0-9a-f]{64}$/.test(extensionBuild.manifestSha256 ?? "")
      || !/^[0-9a-f]{64}$/.test(extensionBuild.backgroundJsSha256 ?? "")
      || !approvedContractFiles || typeof approvedContractFiles !== "object"
      || Array.isArray(approvedContractFiles) || Object.keys(approvedContractFiles).length < 2
      || !Array.isArray(manifest?.files) || manifest.files.length === 0) {
    return { ok: false, code: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE };
  }
  const byPath = new Map();
  for (const entry of manifest.files) {
    if (typeof entry?.relative !== "string" || !/^[0-9a-f]{64}$/.test(entry?.sha256 ?? "")
        || !Number.isSafeInteger(entry?.byteCount) || entry.byteCount < 0
        || byPath.has(entry.relative)) {
      return { ok: false, code: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE };
    }
    byPath.set(entry.relative, entry);
  }
  const executionExcludedSourceRoots = [
    "apps/chrome-extension/src/modules/media_companion/tests/",
    "scripts/stage_b_b5_3/test/",
  ];
  const isCanonicalRepositoryRelativePath = relative => typeof relative === "string"
    && relative.length > 0 && !relative.startsWith("/") && !/^[A-Za-z]:/.test(relative)
    && !relative.includes("\\") && !relative.includes("\0")
    && relative.split("/").every(segment => segment.length > 0 && segment !== "." && segment !== "..");
  const isExecutionExcludedSourcePin = relative => executionExcludedSourceRoots
    .some(sourceRoot => relative.startsWith(sourceRoot));
  for (const [relative, expected] of Object.entries(sourcePins)) {
    if (!isCanonicalRepositoryRelativePath(relative) || !/^[0-9a-f]{64}$/.test(expected)) {
      return { ok: false, code: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE };
    }
    const snapshotEntry = byPath.get(relative);
    if (!snapshotEntry && isExecutionExcludedSourcePin(relative)) continue;
    if (snapshotEntry?.sha256 !== expected) return { ok: false, code: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE };
  }
  for (const [relative, expected] of Object.entries(approvedContractFiles)) {
    if (!/^[0-9a-f]{64}$/.test(expected) || byPath.get(relative)?.sha256 !== expected) {
      return { ok: false, code: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE };
    }
  }
  const buildPrefix = "apps/chrome-extension/chrome-mv3-unpacked/";
  const buildFiles = manifest.files.filter(entry => entry.relative.startsWith(buildPrefix))
    .map(entry => ({ relative: entry.relative,
      line: `${entry.relative}\t${entry.sha256}\t${entry.byteCount}` }));
  buildFiles.sort((left, right) => left.relative.localeCompare(right.relative));
  const buildDigest = sha256(buildFiles.map(entry => entry.line).join("\n"));
  const background = byPath.get(`${buildPrefix}background.js`);
  if (buildFiles.length !== extensionBuild.fileCount
      || buildDigest !== extensionBuild.manifestSha256
      || background?.sha256 !== extensionBuild.backgroundJsSha256) {
    return { ok: false, code: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE };
  }
  const contractRoots = [...new Set(Object.keys(approvedContractFiles).map(relative => {
    const match = /^(docs\/active\/project\/contracts\/gc-c3-concept-graph-scoped-v[0-9]+)\/[A-Za-z0-9._-]+$/.exec(relative);
    return match?.[1] ?? null;
  }).filter(Boolean))];
  const expectedRoots = nodeRowRevision ? [C3_PROMPT_OPERATION_ROOT, C3_NODE_ROWS_ROOT]
    : [C3_PROMPT_RUNTIME_ROOT, C3_PROMPT_OPERATION_ROOT];
  if (promptRevision || nodeRowRevision ? !isDeepStrictEqual(contractRoots.sort(), expectedRoots) : contractRoots.length !== 1) {
    return { ok: false, code: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE };
  }
  const snapshotContractFiles = manifest.files.filter(entry =>
    contractRoots.some(root => entry.relative.startsWith(`${root}/`)));
  const expectedContractPaths = Object.keys(approvedContractFiles).sort();
  const snapshotContractPaths = snapshotContractFiles.map(entry => entry.relative).sort();
  if (!isDeepStrictEqual(snapshotContractPaths, expectedContractPaths)) {
    return { ok: false, code: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE };
  }
  return { ok: true, code: null, sourcePinCount: Object.keys(sourcePins).length,
    extensionFileCount: buildFiles.length, contractFileCount: snapshotContractFiles.length };
}

export function resolveRepositoryFile(repositoryRoot, relative, fsImpl = fs) {
  try {
    const root = fsImpl.realpathSync(path.resolve(repositoryRoot));
    if (typeof relative !== "string" || !relative || path.isAbsolute(relative)
        || relative.split(/[\\/]/).some(part => !part || part === "." || part === "..")) return null;
    const target = path.resolve(root, relative);
    if (!target.startsWith(`${root}${path.sep}`)) return null;
    let current = root;
    for (const part of path.relative(root, target).split(path.sep)) {
      current = path.join(current, part);
      const stat = fsImpl.lstatSync(current);
      if (stat.isSymbolicLink()) return null;
    }
    const resolved = fsImpl.realpathSync(target);
    const stat = fsImpl.statSync(resolved);
    return resolved.startsWith(`${root}${path.sep}`) && stat.isFile() ? resolved : null;
  } catch { return null; }
}

function expectedCount(plan) {
  return plan?.previewOperation?.sourceBuildBinding?.extensionFileCount;
}

function projectGraphCompletions(preview) {
  return preview?.graphTerminal === "published" ? 1
    : ["failed", "cancelled"].includes(preview?.graphTerminal) ? 0 : null;
}

export function buildPublicPreviewTerminal({ operation, planSha256, reviewSha256, flow, closeout, deliveryV6 = false,
  browserStartupFailure = null,
  previewReady, ledger, rootRemoved, resourceFacts = null, browserIdentityVerified = false,
  finishedAtUtc = new Date().toISOString() }) {
  const counts = ledger?.totals?.candidate ?? null;
  const integrityKnown = ledger?.totals?.integrityOk === true
    && ledger?.totals?.candidateRunIds?.length === 1
    && ledger.totals.candidateRunIds[0] === operation.runId;
  const primaryRequests = closeout?.machine?.attempted?.requestCount ?? null;
  const primaryAttempts = closeout?.machine?.attempted?.attemptCount ?? null;
  const secondaryRequests = closeout?.preview?.views?.[1]?.publication?.requestCount ?? null;
  const secondaryAttempts = closeout?.secondaryAttemptCount ?? null;
  const graphRequests = deliveryV6 ? closeout?.preview?.graphOutboundRequests : closeout?.preview?.graphPostsAdmitted;
  const toolIdentityDiagnostics = closeout?.toolIdentityDiagnostics ?? closeout?.machine?.toolIdentityDiagnostics ?? [];
  const permissionFieldDiagnostics = closeout?.machine?.permissionFieldDiagnostics ?? [
    { field: "permissionNamed", outcome: "unavailable" },
    { field: "permissionHost", outcome: "unavailable" },
  ];
  const toolIdentityQualified = toolIdentityFactsQualified(toolIdentityDiagnostics);
  const sourceProjection = projectSourceProducerDiagnostic(closeout?.machine?.sourceProducerDiagnostic);
  const sourceDiagnostic = sourceProjection.diagnostic;
  const sourceQualified = sourceDiagnostic?.binding?.taskIdMatched === true
    && sourceDiagnostic?.binding?.sourceIdentityMatched === true
    && sourceDiagnostic?.binding?.acquisitionMatched === true
    && SOURCE_PRODUCER_STAGES.every(stage => sourceDiagnostic.stages?.[stage]?.outcome === "reached"
      && sourceDiagnostic.stages[stage].refusal === "none");
  const requestTotalsKnown = integrityKnown && Number.isSafeInteger(primaryRequests)
    && Number.isSafeInteger(primaryAttempts) && primaryAttempts >= 1 && primaryAttempts <= PREVIEW_OPERATION.maxRequests
    && Number.isSafeInteger(secondaryRequests)
    && Number.isSafeInteger(secondaryAttempts) && secondaryAttempts >= 1 && secondaryAttempts <= PREVIEW_OPERATION.maxRequests
    && Number.isSafeInteger(graphRequests) && graphRequests >= 0
    && graphRequests <= PREVIEW_OPERATION.maxGraphCompletions
    && counts.providerCall === primaryRequests + secondaryRequests + graphRequests
    && counts.runtimeSynthesize === primaryAttempts + secondaryAttempts
    && primaryRequests >= 1 && primaryRequests <= PREVIEW_OPERATION.maxRequests
    && primaryRequests + graphRequests <= PREVIEW_OPERATION.maxRequests
    && secondaryRequests >= 1 && secondaryRequests <= PREVIEW_OPERATION.maxRequests
    && counts.providerCall <= PREVIEW_OPERATION.maxRequests * 2;
  const visibleOperationProof = integrityKnown && counts.browserLaunchAttempt === 1
    && counts.chromeLaunch === 1 && counts.visibleWindow === 1 && counts.runtimeStart === 1
    && counts.mediaTask === 2 && (deliveryV6 ? counts.sourceCompletion === 0 : counts.sourceCompletion >= 1)
    && counts.displayOperation >= 2;
  const boundStartupFailure = deliveryV6 && validBrowserStartupFailureFacts(browserStartupFailure);
  const previewReadyObserved = !boundStartupFailure && previewReady === true && flow?.ok === true && flow?.exitCode === 0
    && (!deliveryV6 || (normalPreviewClose(closeout?.preview)
      && previewReadinessDefects(closeout, { historical: true, expectedRunId: operation.runId, deliveryV6 }).length === 0))
    && flow?.preflightReceipt?.passed === true
    && flow?.cleanup?.removed === true && flow?.cleanup?.ok === true
    && flow?.previewWindowIntact === true
    && resourceFacts?.terminalObserved === true && resourceFacts?.runnerOwnershipVerified === true
    && resourceFacts?.sigkillSent === false && browserIdentityVerified === true
    && toolIdentityQualified && requestTotalsKnown && visibleOperationProof && rootRemoved === true;
  const record = {
    schemaVersion: deliveryV6 ? "navia-hpreview-bounded-terminal/v6" : "navia-hpreview-bounded-terminal/v5",
    runId: operation.runId,
    authorizationId: operation.authorizationId,
    planSha256, reviewSha256,
    registrySha256: ACTIVE_REGISTRY_SHA256,
    sources: [{ order: 5, bvid: PREVIEW_OPERATION.order5.bvid,
      disposition: closeout?.machine?.disposition ?? "unknown",
      failureCode: safePreviewFailureCode(closeout?.machine?.failureCode)
        ? closeout?.machine?.failureCode ?? (!closeout?.machine && boundStartupFailure
          ? browserStartupFailure.code : null) : "B6_RUNNER_UNEXPECTED_FAILURE",
      requestCount: primaryRequests, attemptCount: primaryAttempts },
    { order: 6, bvid: PREVIEW_OPERATION.order6.bvid,
      qualified: closeout?.secondaryQualification?.qualified === true,
      artifactBound: closeout?.preview?.views?.[1]?.publication?.artifactBound === true,
      requestCount: secondaryRequests, attemptCount: secondaryAttempts }],
    primarySourceAttribution: {
      qualified: sourceQualified,
      observationAvailability: sourceProjection.observationAvailability,
      diagnostic: sourceDiagnostic,
    },
    toolIdentityDiagnostics,
    permissionFieldDiagnostics,
    ...(deliveryV6 ? {
      mediaTaskTerminal: closeout?.machine?.failureCode === "B6_STAGE_A_MEDIA_TASK_BLOCKED"
        && validatePreviewMediaTaskTerminal(closeout.machine.mediaTaskTerminal).ok
        ? closeout.machine.mediaTaskTerminal : null,
      graphOutboundRequests: graphRequests === 1 ? 1 : null,
      // The NEGATIVE-ONLY acquisition observation of an EARLY authority
      // outcome. It is present ONLY when the public machine row was refused
      // because the normal media task identity was absent, and it is validated
      // by its own owner before it can reach the terminal.
      ...(validateNegativeAuthorityAcquisitionObservation(closeout?.negativeAuthorityAcquisition).ok
        ? { negativeAuthorityAcquisition: closeout.negativeAuthorityAcquisition } : {}),
    } : {}),
    limits: { primarySynthesisAndGraphRequests: PREVIEW_OPERATION.maxRequests,
      secondarySynthesisRequests: PREVIEW_OPERATION.maxRequests,
      graphCompletionsMaximum: PREVIEW_OPERATION.maxGraphCompletions,
      retries: 0, reserves: 0, substitutions: 0 },
    actionLedger: integrityKnown ? counts : null,
    actionLedgerIntegrityKnown: integrityKnown,
    requestTotalsKnown,
    previewReadyObserved,
    previewPredicate: {
      primarySourceQualified: closeout?.primaryProof?.sourceQualified === true,
      primaryArtifactBound: closeout?.primaryProof?.artifactBound === true,
      primaryDisplayCaptured: closeout?.primaryProof?.displayCaptured === true,
      primaryFullEverReady: closeout?.preview?.primaryFullEverReady === true,
      secondaryCoreEverReady: closeout?.preview?.secondaryCoreEverReady === true,
      pairEverReady: closeout?.preview?.pairEverReady === true,
      completeMediaFeedbackEverReady: closeout?.preview?.completeMediaFeedbackEverReady === true,
      graphCompletions: deliveryV6
        ? projectGraphCompletions(closeout?.preview)
        : closeout?.preview?.graphPostsAdmitted ?? null,
      graphCleanupKnown: closeout?.preview?.graphCleanupKnown === true,
      layoutDragged: closeout?.preview?.layoutDragged === true,
      layoutReopened: closeout?.preview?.layoutReopened === true,
    },
    graphOutcome: {
      terminal: closeout?.preview?.graphTerminal ?? null,
      failureCode: closeout?.preview?.graphFailureCode ?? null,
      cleanupState: closeout?.preview?.graphCleanupState ?? "unknown",
    },
    operationSucceeded: previewReadyObserved,
    previewWindowIntact: flow?.previewWindowIntact === true,
    failureCode: safePreviewFailureCode(flow?.failureCode)
      ? flow?.failureCode ?? null : PREVIEW_OPERATION_FAILURE.RUNNER,
    preflightPassed: flow?.preflightReceipt?.passed === true,
    ownedBrowserScratchRemoved: flow?.cleanup?.removed === true && flow?.cleanup?.ok === true,
    ownedRootRemoved: rootRemoved === true,
    resourceFacts: resourceFacts ?? { observed: false, checks: 0, initialAvailableBytes: null, minimumAvailableBytes: null,
      reserveBreached: false, deadlineExceeded: false, runnerOwnershipVerified: false,
      sigtermSent: false, sigkillSent: false, terminalObserved: false, browserIdentityVerified: false },
    browserIdentityVerified,
    candidate: false, stagePass: false, semanticReviewPerformed: false,
    s5InferenceQualified: false,
    finishedAtUtc,
  };
  const transport = closeout?.machine?.providerTransport;
  if (deliveryV6 && closeout?.machine?.runId === operation.runId && transport?.attemptCountKnown === true
      && Array.isArray(transport.attempts) && transport.attempts.length === primaryRequests) {
    const last = transport.attempts.at(-1);
    if (validPrimarySynthesisRefusal(last, record)) {
      record.primarySynthesisRefusal = { upstreamHttpStatus: last.upstreamHttpStatus, errorFamily: last.errorFamily };
    }
  }
  return record;
}

export function validatePublicPreviewTerminal(record, { scanSecrets = detectSecretHits,
  outputPath = path.resolve(process.cwd(), previewTerminalPaths(record?.runId)?.terminal ?? "invalid-terminal") } = {}) {
  const baseRecordKeys = ["schemaVersion", "runId", "authorizationId", "planSha256", "reviewSha256", "registrySha256",
    "sources", "limits", "actionLedger", "actionLedgerIntegrityKnown", "requestTotalsKnown", "previewReadyObserved",
    "previewPredicate", "operationSucceeded", "previewWindowIntact", "failureCode", "preflightPassed", "ownedBrowserScratchRemoved",
    "ownedRootRemoved", "resourceFacts", "browserIdentityVerified", "candidate", "stagePass", "semanticReviewPerformed", "s5InferenceQualified", "finishedAtUtc"];
  const previewKeys = ["primarySourceQualified", "primaryArtifactBound", "primaryDisplayCaptured", "primaryFullEverReady",
    "secondaryCoreEverReady", "pairEverReady", "completeMediaFeedbackEverReady", "graphCleanupKnown", "layoutDragged",
    "layoutReopened", "graphCompletions"];
  const graphOutcomeKeys = ["terminal", "failureCode", "cleanupState"];
  const toolIdentityFields = new Set(["node", "python", "platform", "playwright",
    "extensionDependencyTreeSha256", "extensionDependencyCount",
    "runtimeDependencyTreeSha256", "runtimeDependencyCount"]);
  const permissionFieldOrder = ["permissionNamed", "permissionHost"];
  const limitKeys = ["primarySynthesisAndGraphRequests", "secondarySynthesisRequests", "graphCompletionsMaximum",
    "retries", "reserves", "substitutions"];
  const actionKeys = ["browserLaunchAttempt", "chromeLaunch", "visibleWindow", "runtimeStart", "runtimeSynthesize",
    "providerCall", "download", "import", "mediaTask", "cookieInjection", "audioOutput", "tabCaptureAction",
    "focusEvent", "sourceAttempt", "sourceCompletion", "displayOperation", "decodeAttempt", "pngPublished"];
  const resourceKeys = ["observed", "checks", "initialAvailableBytes", "minimumAvailableBytes", "reserveBreached", "deadlineExceeded",
    "runnerOwnershipVerified", "sigtermSent", "sigkillSent", "terminalObserved", "browserIdentityVerified"];
  const exactKeys = (value, keys) => value && typeof value === "object" && !Array.isArray(value)
    && Object.keys(value).sort().join("\n") === [...keys].sort().join("\n");
  const isoUtc = typeof record?.finishedAtUtc === "string"
    && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(record.finishedAtUtc)
    && Number.isFinite(Date.parse(record.finishedAtUtc));
  const version3 = record?.schemaVersion === "navia-hpreview-bounded-terminal/v3";
  const version4 = record?.schemaVersion === "navia-hpreview-bounded-terminal/v4";
  const version6 = record?.schemaVersion === "navia-hpreview-bounded-terminal/v6";
  const version5 = record?.schemaVersion === "navia-hpreview-bounded-terminal/v5" || version6;
  const version2 = record?.schemaVersion === "navia-hpreview-bounded-terminal/v2";
  const version1 = record?.schemaVersion === "navia-hpreview-bounded-terminal/v1";
  const recordKeys = version5 ? [...baseRecordKeys, "primarySourceAttribution", "graphOutcome", "toolIdentityDiagnostics", "permissionFieldDiagnostics",
    ...(version6 ? ["mediaTaskTerminal", "graphOutboundRequests"] : [])]
    : version4 ? [...baseRecordKeys, "primarySourceAttribution", "graphOutcome", "toolIdentityDiagnostics"]
    : version3 ? [...baseRecordKeys, "primarySourceAttribution", "graphOutcome"]
    : version2 ? [...baseRecordKeys, "primarySourceAttribution"] : baseRecordKeys;
  // The NEGATIVE acquisition row is OPTIONAL and ADDITIVE: every historical
  // terminal version keeps its own exact key set and stays valid, and a record
  // that carries the row carries it IN ADDITION to that set.
  const negativeAcquisitionKey = "negativeAuthorityAcquisition";
  const carriesNegativeAcquisition = version6 && record?.[negativeAcquisitionKey] !== undefined;
  const carriesSynthesisRefusal = version6 && record?.primarySynthesisRefusal !== undefined;
  const exactRecordKeys = [...recordKeys, ...(carriesNegativeAcquisition ? [negativeAcquisitionKey] : []),
    ...(carriesSynthesisRefusal ? ["primarySynthesisRefusal"] : [])];
  // The row is STRICTLY BOUND to a negative outcome: it can never accompany a
  // qualified source, a bound artifact, a display capture, a media task, a
  // known request total or a PASS. A record that carries it and any of those
  // is refused.
  const negativeAcquisitionValid = !carriesNegativeAcquisition
    || (validateNegativeAuthorityAcquisitionObservation(record[negativeAcquisitionKey]).ok
      && record.previewReadyObserved === false && record.operationSucceeded === false
      && record.sources?.[0]?.disposition === "unknown"
      && record.sources[0].requestCount === null && record.sources[0].attemptCount === null
      && record.sources?.[1]?.qualified === false && record.sources[1].artifactBound === false
      && record.primarySourceAttribution?.qualified === false
      && record.previewPredicate?.primarySourceQualified === false
      && record.previewPredicate?.primaryArtifactBound === false
      && record.previewPredicate?.primaryDisplayCaptured === false
      && record.mediaTaskTerminal === null && record.graphOutboundRequests === null
      && record.requestTotalsKnown === false
      && (!record.actionLedgerIntegrityKnown || (record.actionLedger.mediaTask === 0
        && record.actionLedger.providerCall === 0 && record.actionLedger.runtimeSynthesize === 0
        && record.actionLedger.sourceCompletion === 0 && record.actionLedger.displayOperation === 0)));
  let sourceAttributionValid = true;
  if (version2 || version3 || version4 || version5) {
    const attribution = record.primarySourceAttribution;
    const projected = projectSourceProducerDiagnostic(attribution?.diagnostic);
    const expectedQualified = projected.diagnostic?.binding?.taskIdMatched === true
      && projected.diagnostic?.binding?.sourceIdentityMatched === true
      && projected.diagnostic?.binding?.acquisitionMatched === true
      && SOURCE_PRODUCER_STAGES.every(stage => projected.diagnostic.stages?.[stage]?.outcome === "reached"
        && projected.diagnostic.stages[stage].refusal === "none");
    sourceAttributionValid = exactKeys(attribution, ["qualified", "observationAvailability", "diagnostic"])
      && typeof attribution.qualified === "boolean"
      && ["valid", "missing", "invalid", "unavailable"].includes(attribution.observationAvailability)
      && attribution.observationAvailability === projected.observationAvailability
      && attribution.qualified === expectedQualified
      && attribution.qualified === record.previewPredicate?.primarySourceQualified
      && isDeepStrictEqual(attribution.diagnostic, projected.diagnostic);
  }
  const toolIdentityDiagnosticsValid = !(version4 || version5) || Array.isArray(record.toolIdentityDiagnostics)
    && record.toolIdentityDiagnostics.length <= toolIdentityFields.size
    && record.toolIdentityDiagnostics.every((fact, index, rows) => fact && typeof fact === "object"
      && !Array.isArray(fact) && exactKeys(fact, ["field", "outcome"])
      && toolIdentityFields.has(fact.field)
      && ["match", "mismatch", "unavailable"].includes(fact.outcome)
      && rows.findIndex((other) => other?.field === fact.field) === index);
  const permissionFieldDiagnosticsValid = !version5 || Array.isArray(record.permissionFieldDiagnostics)
    && record.permissionFieldDiagnostics.length === permissionFieldOrder.length
    && record.permissionFieldDiagnostics.every((fact, index) => fact && typeof fact === "object"
      && !Array.isArray(fact) && exactKeys(fact, ["field", "outcome"])
      && fact.field === permissionFieldOrder[index]
      && ["match", "mismatch", "unavailable"].includes(fact.outcome));
  if (!record || (!version1 && !version2 && !version3 && !version4 && !version5)
      || !exactKeys(record, exactRecordKeys) || !sourceAttributionValid
      || !toolIdentityDiagnosticsValid
      || !permissionFieldDiagnosticsValid
      || !negativeAcquisitionValid
      || carriesSynthesisRefusal && !validPrimarySynthesisRefusal(record.primarySynthesisRefusal, record)
      || version6 && (record.mediaTaskTerminal !== null && (!validatePreviewMediaTaskTerminal(record.mediaTaskTerminal).ok
        || record.sources?.[0]?.failureCode !== "B6_STAGE_A_MEDIA_TASK_BLOCKED")
        || ![null, 1].includes(record.graphOutboundRequests)
        || record.previewPredicate?.graphCompletions !== projectGraphCompletions({
          graphTerminal: record.graphOutcome?.terminal,
        }))
      || record.candidate !== false || record.stagePass !== false || record.semanticReviewPerformed !== false
      || record.s5InferenceQualified !== false || !/^gc-b6b-[0-9]{8}T[0-9]{6}Z$/.test(record.runId)
      || typeof record.authorizationId !== "string" || !record.authorizationId.startsWith("authorization-hpreview-c3b-")
      || !/^[0-9a-f]{64}$/.test(record.planSha256) || !/^[0-9a-f]{64}$/.test(record.reviewSha256)
      || !/^[0-9a-f]{64}$/.test(record.registrySha256)
      || record.registrySha256 !== ACTIVE_REGISTRY_SHA256 || record.sources?.length !== 2
      || !exactKeys(record.limits, limitKeys) || record.limits.primarySynthesisAndGraphRequests !== 8
      || record.limits.secondarySynthesisRequests !== 8 || record.limits.graphCompletionsMaximum !== 1
      || record.limits.retries !== 0 || record.limits.reserves !== 0 || record.limits.substitutions !== 0
      || !exactKeys(record.previewPredicate, previewKeys)
      || (version3 || version4 || version5) && (!exactKeys(record.graphOutcome, graphOutcomeKeys)
        || !(record.graphOutcome.terminal === null || ["published", "failed", "cancelled"].includes(record.graphOutcome.terminal))
        || !(record.graphOutcome.failureCode === null || record.graphOutcome.failureCode === "unknown"
          || CONCEPT_OPERATION_FAILURE_CODES.includes(record.graphOutcome.failureCode))
        || !["pending", "complete", "incomplete", "unknown"].includes(record.graphOutcome.cleanupState)
        || record.graphOutcome.terminal === "published" && (record.graphOutcome.failureCode !== null
          || record.graphOutcome.cleanupState !== "complete" && !(version6
            && record.graphOutcome.cleanupState === "unknown" && record.previewPredicate.graphCleanupKnown === false))
        || record.graphOutcome.terminal === "failed" && record.graphOutcome.failureCode === null
        || record.graphOutcome.terminal === "cancelled" && record.graphOutcome.failureCode !== null
          && record.graphOutcome.failureCode !== "unknown")
      || !exactKeys(record.resourceFacts, resourceKeys) || typeof record.resourceFacts.observed !== "boolean"
      || !Number.isSafeInteger(record.resourceFacts.checks) || record.resourceFacts.checks < 0
      || record.resourceFacts.initialAvailableBytes !== null
        && (!Number.isSafeInteger(record.resourceFacts.initialAvailableBytes) || record.resourceFacts.initialAvailableBytes < 0)
      || record.resourceFacts.minimumAvailableBytes !== null
        && (!Number.isSafeInteger(record.resourceFacts.minimumAvailableBytes) || record.resourceFacts.minimumAvailableBytes < 0)
      || !["reserveBreached", "deadlineExceeded", "runnerOwnershipVerified", "sigtermSent", "sigkillSent", "terminalObserved", "browserIdentityVerified"]
        .every(key => typeof record.resourceFacts[key] === "boolean")
      || typeof record.browserIdentityVerified !== "boolean"
      || typeof record.previewWindowIntact !== "boolean"
      || record.previewPredicate.graphCompletions !== null
        && (!Number.isSafeInteger(record.previewPredicate.graphCompletions)
          || record.previewPredicate.graphCompletions < 0 || record.previewPredicate.graphCompletions > 1)
      || !exactKeys(record.sources[0], ["order", "bvid", "disposition", "failureCode", "requestCount", "attemptCount"])
      || !exactKeys(record.sources[1], ["order", "bvid", "qualified", "artifactBound", "requestCount", "attemptCount"])
      || record.sources[0]?.order !== 5 || record.sources[0]?.bvid !== PREVIEW_OPERATION.order5.bvid
      || !["complete", "limited", "blocked", "failed", "unknown"].includes(record.sources[0]?.disposition)
      || !validSerializedPreviewFailureCode(record.sources[0]?.failureCode)
      || !validSerializedPreviewFailureCode(record.failureCode)
      || record.sources[0]?.requestCount !== null && (!Number.isSafeInteger(record.sources[0]?.requestCount)
        || record.sources[0].requestCount < 0 || record.sources[0].requestCount > 8)
      || record.sources[0]?.attemptCount !== null && (!Number.isSafeInteger(record.sources[0]?.attemptCount)
        || record.sources[0].attemptCount < 0 || record.sources[0].attemptCount > 8)
      || record.sources[1]?.order !== 6 || record.sources[1]?.bvid !== PREVIEW_OPERATION.order6.bvid
      || typeof record.sources[1]?.qualified !== "boolean" || typeof record.sources[1]?.artifactBound !== "boolean"
      || record.sources[1]?.requestCount !== null && (!Number.isSafeInteger(record.sources[1]?.requestCount)
        || record.sources[1].requestCount < 0 || record.sources[1].requestCount > 8)
      || record.sources[1]?.attemptCount !== null && (!Number.isSafeInteger(record.sources[1]?.attemptCount)
        || record.sources[1].attemptCount < 0 || record.sources[1].attemptCount > 8)
      || !record.actionLedgerIntegrityKnown && record.actionLedger !== null
      || record.actionLedgerIntegrityKnown && (!exactKeys(record.actionLedger, actionKeys)
        || !Object.values(record.actionLedger).every(value => Number.isSafeInteger(value) && value >= 0))
      || (version3 || version4 || version5) && record.operationSucceeded !== record.previewReadyObserved
      || record.previewReadyObserved && ((version3 || version4 || version5) && (record.graphOutcome.terminal !== "published"
          || record.graphOutcome.cleanupState !== "complete")
        || (version4 || version5) && !toolIdentityFactsQualified(record.toolIdentityDiagnostics)
        || !record.operationSucceeded || !record.preflightPassed
        || !record.previewWindowIntact
        || !record.resourceFacts.observed
        || !record.requestTotalsKnown || record.sources[0].disposition !== "complete"
        || record.resourceFacts.reserveBreached || record.resourceFacts.deadlineExceeded
        || record.resourceFacts.sigkillSent || !record.resourceFacts.runnerOwnershipVerified
        || !record.resourceFacts.terminalObserved || !record.browserIdentityVerified
        || !record.actionLedgerIntegrityKnown || record.actionLedger.browserLaunchAttempt !== 1
        || record.actionLedger.chromeLaunch !== 1 || record.actionLedger.visibleWindow !== 1
        || record.actionLedger.runtimeStart !== 1 || record.actionLedger.mediaTask !== 2
        || (version6 ? record.actionLedger.sourceCompletion !== 0 : record.actionLedger.sourceCompletion < 1)
        || record.actionLedger.displayOperation < 2
        || previewKeys.filter(key => key !== "graphCompletions").some(key => record.previewPredicate[key] !== true)
        || record.previewPredicate.graphCompletions !== 1
        || record.ownedBrowserScratchRemoved !== true || record.ownedRootRemoved !== true)
      || record.requestTotalsKnown && (!record.actionLedgerIntegrityKnown
        || !Number.isSafeInteger(record.sources[0].attemptCount) || record.sources[0].attemptCount < 1
        || !Number.isSafeInteger(record.sources[1].attemptCount) || record.sources[1].attemptCount < 1
        || !Number.isSafeInteger(record.actionLedger?.providerCall)
        || !Number.isSafeInteger(record.actionLedger?.runtimeSynthesize)
        || !Number.isSafeInteger(version6 ? record.graphOutboundRequests : record.previewPredicate.graphCompletions)
        || record.actionLedger.providerCall !== (record.sources[0].requestCount + record.sources[1].requestCount
          + (version6 ? record.graphOutboundRequests : record.previewPredicate.graphCompletions))
        || record.actionLedger.runtimeSynthesize !== record.sources[0].attemptCount + record.sources[1].attemptCount
        || record.actionLedger.providerCall > 16 || record.sources[0].requestCount
          + (version6 ? record.graphOutboundRequests : record.previewPredicate.graphCleanupKnown ? 1 : 0) > 8)
      || !isoUtc) return false;
  const text = JSON.stringify(record, null, 2) + "\n";
  if (detectAbsolutePaths(text).length !== 0 || scanSecrets?.(text)?.length !== 0) return false;
  return typeof outputPath === "string" && path.isAbsolute(outputPath);
}

export function writePublicPreviewTerminal(record, { repositoryRoot, fsImpl = fs } = {}) {
  return writeValidatedPreviewReceipt(record, {
    repositoryRoot, fsImpl, paths: previewTerminalPaths(record?.runId), validate: validatePublicPreviewTerminal,
  });
}

const PREFLIGHT_FAILURE_KEYS = ["receiptStatus", "phase", "failedCheckIds", "childExitObserved", "exitCode", "exitSignal"];

export function writePublicPreviewPreflightFailure(record, { repositoryRoot, fsImpl = fs } = {}) {
  const terminal = previewTerminalPaths(record?.runId);
  const directory = terminal ? path.dirname(terminal.terminal) : null;
  const validate = (value) => {
    const versionedHandshake = value.schemaVersion === "navia-hpreview-preflight-failure/v2";
    if (!exactKeySet(value, ["schemaVersion", "runId", "planSha256", "diagnostic", "cleanup"])
        || (!versionedHandshake && value.schemaVersion !== "navia-hpreview-preflight-failure/v1")
        || typeof value.planSha256 !== "string" || !/^[0-9a-f]{64}$/.test(value.planSha256)
        || !exactKeySet(value.cleanup, ["scratchRemoved", "rootRemoved"])
        || !Object.values(value.cleanup).every(v => typeof v === "boolean")
        || !exactKeySet(value.diagnostic, versionedHandshake
          ? [...PREFLIGHT_FAILURE_KEYS, "scopeHandshake"] : PREFLIGHT_FAILURE_KEYS)) return false;
    const { receiptStatus, phase, failedCheckIds, childExitObserved, exitCode, exitSignal } = value.diagnostic;
    if (!Array.isArray(failedCheckIds) || new Set(failedCheckIds).size !== failedCheckIds.length
        || !failedCheckIds.every(id => PREFLIGHT_PUBLIC_CHECK_IDS.includes(id))) return false;
    const senderIds = failedCheckIds.filter(id => Object.values(PREFLIGHT_FACT_SENDER_CHECKS).includes(id));
    if (senderIds.length > 1 || (senderIds.length === 1 && (childExitObserved !== true
        || !failedCheckIds.some(id => Object.values(PREFLIGHT_FACT_RECEIVER_CHECKS).includes(id))))) return false;
    if (versionedHandshake) {
      const pair = value.diagnostic.scopeHandshake;
      if (!validPreviewScopeHandshake(pair)
          || (pair.scopeCheck !== "not_observed" && (receiptStatus !== "failed_checks" || childExitObserved !== true))
          || (pair.scopeCheck !== "not_observed" && (pair.scopeCheck === "failed") !== failedCheckIds.includes("metadata.previewScope"))) return false;
    }
    const known = receiptStatus === "failed_checks"
      ? failedCheckIds.length > 0 && PREFLIGHT_PUBLIC_PHASES.includes(phase)
      : ["missing", "invalid"].includes(receiptStatus) && failedCheckIds.length === 0 && phase === null;
    const codeValid = Number.isInteger(exitCode) && exitCode >= 0 && exitCode <= 255;
    const signalValid = PREFLIGHT_PUBLIC_SIGNALS.includes(exitSignal);
    return known && (childExitObserved === true
      ? (codeValid && exitSignal === null) || (signalValid && exitCode === null)
      : childExitObserved === false && exitCode === null && exitSignal === null);
  };
  return writeValidatedPreviewReceipt(record, { repositoryRoot, fsImpl, validate,
    paths: directory ? { terminal: `${directory}/preflight-failure.json`,
      manifest: `${directory}/PREFLIGHT_FAILURE.sha256` } : null });
}

export function writePublicPreviewBrowserStartupFailure(record, { repositoryRoot, fsImpl = fs } = {}) {
  const terminal = previewTerminalPaths(record?.runId);
  const directory = terminal ? path.dirname(terminal.terminal) : null;
  const validate = value => exactKeySet(value, ["schemaVersion", "runId", "planSha256", "diagnostic", "cleanup"])
    && value.schemaVersion === "navia-hpreview-browser-startup-failure/v1"
    && typeof value.planSha256 === "string" && /^[0-9a-f]{64}$/.test(value.planSha256)
    && validBrowserStartupFailureFacts(value.diagnostic)
    && exactKeySet(value.cleanup, ["scratchRemoved", "rootRemoved"])
    && Object.values(value.cleanup).every(flag => typeof flag === "boolean")
    && (value.diagnostic.custody !== "unknown" || value.cleanup.rootRemoved === false);
  return writeValidatedPreviewReceipt(record, { repositoryRoot, fsImpl, validate,
    paths: directory ? { terminal: `${directory}/browser-startup-failure.json`,
      manifest: `${directory}/BROWSER_STARTUP_FAILURE.sha256` } : null });
}

export function writePublicPreviewGraphRefusal(record, { repositoryRoot, fsImpl = fs } = {}) {
  const terminal = previewTerminalPaths(record?.runId);
  const directory = terminal ? path.dirname(terminal.terminal) : null;
  const digest = value => typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
  const fields = ["bindingSha256", "validationStage", "failureClass"];
  const diagnosticValid = (value, schema) => {
    if (schema === "navia-hpreview-graph-refusal/v1") return exactKeySet(value, fields);
    if (schema === "navia-hpreview-graph-refusal/v2") {
      return exactKeySet(value, [...fields, "wireViolations"])
        && value.validationStage === "wire_validation" && value.failureClass === "candidate_schema"
        && validConceptWireViolations(value.wireViolations);
    }
    return schema === "navia-hpreview-graph-refusal/v3" && exactKeySet(value, [...fields, "finishCategory"])
      && validConceptFinishDiagnostic(value);
  };
  const validate = value => exactKeySet(value, ["schemaVersion", "runId", "planSha256", "diagnostic", "cleanup"])
    && digest(value.planSha256)
    && diagnosticValid(value.diagnostic, value.schemaVersion)
    && digest(value.diagnostic.bindingSha256)
    && validConceptFailureClassification(value.diagnostic)
    && exactKeySet(value.cleanup, ["scratchRemoved", "rootRemoved"])
    && value.cleanup.scratchRemoved === true && value.cleanup.rootRemoved === true;
  return writeValidatedPreviewReceipt(record, { repositoryRoot, fsImpl, validate,
    paths: directory ? { terminal: `${directory}/graph-refusal.json`,
      manifest: `${directory}/GRAPH_REFUSAL.sha256` } : null });
}

function standingReservationPaths(runId) {
  const terminal = previewTerminalPaths(runId);
  if (!terminal) return null;
  const directory = path.dirname(terminal.terminal);
  return { terminal: `${directory}/reservation-closeout.json`, manifest: `${directory}/RESERVATION_CLOSEOUT.sha256` };
}

export function standingReservationManifestMatches(repositoryRoot, runId, expectedSha256) {
  const paths = standingReservationPaths(runId);
  if (!paths || !/^[a-f0-9]{64}$/.test(expectedSha256)) return false;
  try {
    const manifest = resolveRepositoryFile(repositoryRoot, paths.manifest);
    return Boolean(manifest && fs.statSync(manifest).size <= 160
      && fs.readFileSync(manifest, "utf8") === `${expectedSha256}  reservation-closeout.json\n`);
  } catch { return false; }
}

function validStandingReservationCloseout(record) {
  return exactKeySet(record, ["schemaVersion", "runId", "planSha256", "failureCode", "preflightDispatched",
    "runnerDispatched", "ownedRootAbsent", "finishedAtUtc"])
    && record.schemaVersion === "navia-hpreview-reservation-closeout/v1"
    && /^gc-b6b-[0-9]{8}T[0-9]{6}Z$/.test(record.runId)
    && /^[a-f0-9]{64}$/.test(record.planSha256)
    && record.failureCode === STANDING_RESERVED_NO_DISPATCH && record.preflightDispatched === false
    && record.runnerDispatched === false && record.ownedRootAbsent === true
    && Number.isFinite(Date.parse(record.finishedAtUtc));
}

export function writePublicStandingReservationCloseout(record, { repositoryRoot, fsImpl = fs } = {}) {
  return writeValidatedPreviewReceipt(record, { repositoryRoot, fsImpl,
    paths: standingReservationPaths(record?.runId), validate: validStandingReservationCloseout });
}

function writePublicPreviewCancellation({ repositoryRoot, terminal, terminalSha256, observation, cleanup }) {
  const paths = previewTerminalPaths(terminal.runId);
  const observedRequests = projectStageACancelObservation(observation);
  if (!paths || observation !== null && observedRequests === null) return false;
  const directory = path.dirname(paths.terminal);
  const navObservation = observation && Object.hasOwn(observation, "navObservation") ? observation.navObservation : null;
  const record = {
    schemaVersion: navObservation ? "navia-hpreview-cancellation-observation/v4"
      : observation?.sourceChange ? "navia-hpreview-cancellation-observation/v3" : observation?.initiator
      ? "navia-hpreview-cancellation-observation/v2" : "navia-hpreview-cancellation-observation/v1",
    runId: terminal.runId, planSha256: terminal.planSha256, terminalSha256,
    observationWindow: "after-outline-binding-through-first-cancelled-poll",
    observedRequests, initiator: observation?.initiator ?? "unknown",
    ...(observation?.sourceChange ? { sourceChange: observation.sourceChange } : {}),
    ...(navObservation ? { navObservation: {
      runnerMainFrame: navObservation.runnerMainFrame,
      guardFrameBinding: navObservation.guardFrameBinding,
      relationAtWorkerRequest: navObservation.relationAtWorkerRequest,
      returnedBeforeWorkerRequest: navObservation.returnedBeforeWorkerRequest,
    } } : {}),
  };
  return writeValidatedPreviewReceipt(record, {
    repositoryRoot, fsImpl: fs,
    paths: { terminal: `${directory}/cancellation-observation.json`,
      manifest: `${directory}/CANCELLATION_OBSERVATION.sha256` },
    validate: () => cleanup?.rootRemoved === true && cleanup.scratchRemoved === true
      && terminal.previewReadyObserved === false
      && terminal.sources?.[0]?.failureCode === "B6_STAGE_A_MEDIA_TASK_BLOCKED"
      && terminal.mediaTaskTerminal?.state === "cancelled" && terminal.mediaTaskTerminal.reason === "cancelled"
      && /^[a-f0-9]{64}$/.test(terminalSha256),
  }).ok;
}

const RUNNER_STOP_REASONS = new Set([
  "disk_reserve", "statfs_unavailable", "deadline", "cleanup_deadline", "controller_disconnect",
  "runner_identity_unknown", "browser_identity_invalid", "browser_proc_entry_missing",
  "browser_observation_unavailable", "preview_integrity_lost", "flow_supervisor_exception",
  "parent_SIGINT", "parent_SIGTERM", "unknown",
]);

function writePublicRunnerStop({ repositoryRoot, terminal, terminalSha256, observation }) {
  const paths = previewTerminalPaths(terminal.runId);
  if (!paths || !exactKeySet(observation, ["runId", "reason", "runnerOwnershipVerified",
    "sigtermSent", "sigkillSent", "terminalObserved"]) || observation.runId !== terminal.runId
      || !RUNNER_STOP_REASONS.has(observation.reason)
      || !["runnerOwnershipVerified", "sigtermSent", "sigkillSent", "terminalObserved"]
        .every(key => typeof observation[key] === "boolean")) return false;
  const directory = path.dirname(paths.terminal);
  return writeValidatedPreviewReceipt({
    schemaVersion: "navia-hpreview-runner-stop-observation/v1", planSha256: terminal.planSha256,
    terminalSha256, ...observation,
  }, {
    repositoryRoot, fsImpl: fs,
    paths: { terminal: `${directory}/runner-stop-observation.json`,
      manifest: `${directory}/RUNNER_STOP_OBSERVATION.sha256` },
    validate: () => terminal.operationSucceeded === false && terminal.previewReadyObserved === false
      && /^[a-f0-9]{64}$/.test(terminalSha256),
  }).ok;
}

// The ORDER-6 REFUSAL DETAIL of the secondary producer.
//
// It publishes what the producer OBSERVED at every stage and the sanitized
// producer observation, so a refused order 6 is diagnosable from the public
// receipt alone. It never names a cause of the order-6 outcome: every fact
// is the producer's own stage outcome and the producer's own observation
// classes, and an absent fact stays absent.
const order6RefusalStages = diagnostic => {
  const stages = {};
  for (const stage of SOURCE_PRODUCER_STAGES) {
    const fact = diagnostic?.stages?.[stage];
    if (!fact || typeof fact !== "object" || Array.isArray(fact)) return null;
    if (!SOURCE_PRODUCER_OUTCOMES.has(fact.outcome)) return null;
    if (typeof fact.refusal !== "string" || fact.refusal === "") return null;
    if (!sourceProducerStageRefusalAllowed(stage, fact.refusal, { current: true })) return null;
    if (fact.outcome === "refused" ? fact.refusal === "none" : fact.refusal !== "none") return null;
    stages[stage] = { outcome: fact.outcome, refusal: fact.refusal };
  }
  return stages;
};

// The FIRST stage that was not reached is the refusal of the producer. The
// stages before it were reached and every later stage was never entered.
const firstUnreachedStage = stages => {
  for (const stage of SOURCE_PRODUCER_STAGES) {
    if (stages[stage].outcome === "reached") continue;
    return { stage, outcome: stages[stage].outcome,
      refusal: stages[stage].outcome === "refused" ? stages[stage].refusal : null };
  }
  return null;
};

const isProducerObservationPublic = observation => {
  if (!observation || typeof observation !== "object" || Array.isArray(observation)) return false;
  const sanitized = sanitizeProducerObservation(observation, SOURCE_PRODUCER_DIAGNOSTIC_SCHEMA);
  return sanitized !== null && isDeepStrictEqual(sanitized, observation);
};

// The detail is published only when EVERY fact of it validates exactly. A
// detail that cannot be proven is never published: the receipt falls back to
// the verified subset instead of claiming more than it knows.
const order6RefusalDetail = (refusal, qualification) => {
  if (!refusal?.producerRefusal || qualification?.schemaVersion !== "navia-secondary-source-qualification/v2"
      || qualification.qualified !== false || qualification.observationAvailability !== "valid") return null;
  const diagnostic = qualification.diagnostic;
  if (!diagnostic || diagnostic.schemaVersion !== SOURCE_PRODUCER_DIAGNOSTIC_SCHEMA) return null;
  const stages = order6RefusalStages(diagnostic);
  if (!stages) return null;
  const named = firstUnreachedStage(stages);
  if (!named) return null;
  const producer = refusal.producerRefusal;
  if (producer.stage !== named.stage || producer.outcome !== named.outcome
      || producer.refusal !== named.refusal) return null;
  const observation = sanitizeProducerObservation(diagnostic.observation, diagnostic.schemaVersion);
  if (!observation) return null;
  return { stage: named.stage, outcome: named.outcome, refusal: named.refusal, stages, observation };
};

const isOrder6RefusalDetail = refusal => {
  if (!exactKeySet(refusal, ["stage", "category", "qualificationEvidence", "producerRefusal"])) return false;
  if (refusal.stage !== "source_qualification" || refusal.category !== "source_unavailable"
      || refusal.qualificationEvidence !== "valid") return false;
  const producer = refusal.producerRefusal;
  if (!exactKeySet(producer, ["observation", "outcome", "refusal", "stage", "stages"])) return false;
  if (!SOURCE_PRODUCER_STAGES.includes(producer.stage)) return false;
  if (producer.outcome === "refused") {
    if (typeof producer.refusal !== "string" || producer.refusal === "none"
        || !sourceProducerStageRefusalAllowed(producer.stage, producer.refusal, { current: true })) return false;
  } else if (producer.outcome === "unreached") {
    if (producer.refusal !== null) return false;
  } else return false;
  const stages = producer.stages;
  if (!exactKeySet(stages, SOURCE_PRODUCER_STAGES)) return false;
  for (const stage of SOURCE_PRODUCER_STAGES) {
    const fact = stages[stage];
    if (!exactKeySet(fact, ["outcome", "refusal"])) return false;
    if (!SOURCE_PRODUCER_OUTCOMES.has(fact.outcome) || typeof fact.refusal !== "string"
        || fact.refusal === "" || !sourceProducerStageRefusalAllowed(stage, fact.refusal, { current: true })) return false;
    if (fact.outcome === "refused" ? fact.refusal === "none" : fact.refusal !== "none") return false;
  }
  return isProducerObservationPublic(producer.observation);
};

export function publishPreviewOperationReceipts({ repositoryRoot, terminal, preflightFailure, browserStartupFailure,
  graphRefusal, cancellationObservation, runnerStopObservation, order6Refusal, secondaryQualification, cleanup }) {
  const preflightFailurePublished = preflightFailure ? writePublicPreviewPreflightFailure({
    schemaVersion: Object.hasOwn(preflightFailure, "scopeHandshake")
      ? "navia-hpreview-preflight-failure/v2" : "navia-hpreview-preflight-failure/v1",
    runId: terminal.runId,
    planSha256: terminal.planSha256, diagnostic: preflightFailure, cleanup,
  }, { repositoryRoot }).ok : null;
  const browserStartupFailurePublished = browserStartupFailure ? writePublicPreviewBrowserStartupFailure({
    schemaVersion: "navia-hpreview-browser-startup-failure/v1", runId: terminal.runId,
    planSha256: terminal.planSha256, diagnostic: browserStartupFailure, cleanup,
  }, { repositoryRoot }).ok : null;
  const publishedTerminal = writePublicPreviewTerminal(terminal, { repositoryRoot });
  const graphRefusalPublished = graphRefusal ? publishedTerminal.ok && terminal.previewReadyObserved === false
    && !preflightFailure && !browserStartupFailure && writePublicPreviewGraphRefusal({
      schemaVersion: Object.hasOwn(graphRefusal, "finishCategory") ? "navia-hpreview-graph-refusal/v3"
        : Object.hasOwn(graphRefusal, "wireViolations") ? "navia-hpreview-graph-refusal/v2" : "navia-hpreview-graph-refusal/v1",
      runId: terminal.runId,
      planSha256: terminal.planSha256, diagnostic: graphRefusal, cleanup,
    }, { repositoryRoot }).ok : null;
  const cancellationObservationPublished = cancellationObservation === undefined ? null : publishedTerminal.ok
    && writePublicPreviewCancellation({ repositoryRoot, terminal, terminalSha256: publishedTerminal.terminalSha256,
      observation: cancellationObservation, cleanup });
  const runnerStopObservationPublished = runnerStopObservation == null ? null : publishedTerminal.ok
    && writePublicRunnerStop({ repositoryRoot, terminal, terminalSha256: publishedTerminal.terminalSha256,
      observation: runnerStopObservation });
  const order6RefusalPublished = order6Refusal == null ? null : publishedTerminal.ok && (() => {
    const paths = previewTerminalPaths(terminal.runId);
    const copy = (input, fields) => {
      if (!exactKeySet(input, fields)) return null;
      const properties = Object.getOwnPropertyDescriptors(input);
      return fields.every(key => Object.hasOwn(properties[key], "value"))
        ? Object.fromEntries(fields.map(key => [key, properties[key].value])) : null;
    };
    if (!paths) return false;
    const detailed = Object.hasOwn(order6Refusal, "producerRefusal");
    const fields = ["stage", "category", "qualificationEvidence", ...(detailed ? ["producerRefusal"] : [])];
    const refusal = copy(order6Refusal, fields);
    if (!refusal) return false;
    let schemaVersion = "navia-hpreview-order6-refusal/v1";
    if (detailed) {
      // The ADDED facts are published ONLY when this run's own secondary
      // source qualification proves every one of them. A detail that cannot
      // be proven is NOT published as the old triple form: the receipt is
      // refused instead, because a missing receipt is better than a receipt
      // that hides what the producer already knew.
      const producer = copy(refusal.producerRefusal, ["stage", "outcome", "refusal"]);
      if (!producer) return false;
      const detail = order6RefusalDetail({ ...refusal, producerRefusal: producer }, secondaryQualification);
      if (!detail || !isOrder6RefusalDetail({ ...refusal, producerRefusal: detail })) return false;
      refusal.producerRefusal = detail;
      schemaVersion = "navia-hpreview-order6-refusal/v3";
    }
    if (schemaVersion === "navia-hpreview-order6-refusal/v3") {
      if (!isOrder6RefusalDetail(refusal)) return false;
    } else if (!isOrder6Refusal(refusal)) return false;
    const directory = path.dirname(paths.terminal);
    return writeValidatedPreviewReceipt({
      schemaVersion,
      runId: terminal.runId, planSha256: terminal.planSha256,
      terminalSha256: publishedTerminal.terminalSha256, order: 6, refusal,
    }, {
      repositoryRoot, fsImpl: fs, paths: { terminal: `${directory}/order6-refusal.json`,
        manifest: `${directory}/ORDER6_REFUSAL.sha256` },
      validate: () => terminal.schemaVersion === "navia-hpreview-bounded-terminal/v6"
        && terminal.preflightPassed === true && terminal.operationSucceeded === false
        && terminal.previewReadyObserved === false && terminal.previewPredicate.primaryFullEverReady === true
        && terminal.previewPredicate.secondaryCoreEverReady === false
        && terminal.actionLedgerIntegrityKnown === true && terminal.actionLedger?.sourceAttempt === 2
        && terminal.resourceFacts.terminalObserved === true && terminal.resourceFacts.runnerOwnershipVerified === true
        && terminal.ownedRootRemoved === true && terminal.ownedBrowserScratchRemoved === true
        && cleanup?.rootRemoved === true && cleanup.scratchRemoved === true,
    }).ok;
  })();
  return { preflightFailurePublished, browserStartupFailurePublished, graphRefusalPublished,
    cancellationObservationPublished, runnerStopObservationPublished, order6RefusalPublished, publishedTerminal };
}

function writeValidatedPreviewReceipt(record, { repositoryRoot, fsImpl, paths, validate }) {
  let root;
  const bytes = Buffer.from(`${JSON.stringify(record, null, 2)}\n`, "utf8");
  const digest = sha256(bytes);
  const temporaryFiles = [];
  const published = new Map();
  try {
    root = fsImpl.realpathSync(path.resolve(repositoryRoot));
    const suppliedRoot = path.resolve(repositoryRoot);
    if (root !== suppliedRoot || fsImpl.lstatSync(root).isSymbolicLink()) {
      return { ok: false, code: PREVIEW_OPERATION_FAILURE.CLEANUP };
    }
  } catch { return { ok: false, code: PREVIEW_OPERATION_FAILURE.CLEANUP }; }
  if (!paths) return { ok: false, code: PREVIEW_OPERATION_FAILURE.CLEANUP };
  const manifestText = `${digest}  ${path.basename(paths.terminal)}\n`;
  const terminal = path.resolve(root, paths.terminal);
  const manifest = path.resolve(root, paths.manifest);
  if (!terminal.startsWith(`${root}${path.sep}`) || !manifest.startsWith(`${root}${path.sep}`)
      || !validate(record, { outputPath: terminal })
      || fsImpl.existsSync(terminal) || fsImpl.existsSync(manifest)) {
    return { ok: false, code: PREVIEW_OPERATION_FAILURE.CLEANUP };
  }
  try {
    const directory = path.dirname(terminal);
    let current = root;
    for (const part of path.relative(root, directory).split(path.sep).filter(Boolean)) {
      current = path.join(current, part);
      try { fsImpl.mkdirSync(current, { mode: 0o700 }); }
      catch (error) { if (error?.code !== "EEXIST") throw error; }
      const stat = fsImpl.lstatSync(current);
      if (!stat.isDirectory() || stat.isSymbolicLink() || fsImpl.realpathSync(current) !== current) {
        return { ok: false, code: PREVIEW_OPERATION_FAILURE.CLEANUP };
      }
    }
    const nonce = randomUUID();
    const terminalTemp = `${terminal}.${nonce}.partial`;
    const manifestTemp = `${manifest}.${nonce}.partial`;
    temporaryFiles.push(terminalTemp, manifestTemp);
    fsImpl.writeFileSync(terminalTemp, bytes, { mode: 0o600, flag: "wx" });
    fsImpl.writeFileSync(manifestTemp, manifestText, { mode: 0o600, flag: "wx" });
    const terminalStat = fsImpl.lstatSync(terminalTemp);
    fsImpl.linkSync(terminalTemp, terminal);
    published.set(terminal, { dev: terminalStat.dev, ino: terminalStat.ino });
    fsImpl.unlinkSync(terminalTemp);
    const manifestStat = fsImpl.lstatSync(manifestTemp);
    fsImpl.linkSync(manifestTemp, manifest);
    published.set(manifest, { dev: manifestStat.dev, ino: manifestStat.ino });
    fsImpl.unlinkSync(manifestTemp);
    if (sha256(fsImpl.readFileSync(terminal)) !== digest
        || fsImpl.readFileSync(manifest, "utf8") !== manifestText) {
      throw new Error("terminal_verification_failed");
    }
    return { ok: true, terminalSha256: digest };
  } catch {
    for (const file of temporaryFiles) {
      try { if (fsImpl.existsSync(file) && !fsImpl.lstatSync(file).isSymbolicLink()) fsImpl.unlinkSync(file); }
      catch { /* Retain an uncertain temp entry for the cleanup audit. */ }
    }
    for (const [destination, identity] of published) {
      try {
        const stat = fsImpl.lstatSync(destination);
        if (!stat.isSymbolicLink() && stat.dev === identity.dev && stat.ino === identity.ino) {
          fsImpl.unlinkSync(destination);
        }
      } catch { /* Retain an uncertain publication for the cleanup audit. */ }
    }
    return { ok: false, code: PREVIEW_OPERATION_FAILURE.CLEANUP };
  }
}

export function validateFreshOwnedRoot({ ownedRoot, repositoryRoot }) {
  if (typeof ownedRoot !== "string" || !path.isAbsolute(ownedRoot) || fs.existsSync(ownedRoot)) return false;
  const root = path.resolve(ownedRoot);
  const repository = fs.realpathSync(repositoryRoot);
  const temporary = fs.realpathSync(os.tmpdir());
  return root !== repository && !root.startsWith(`${repository}${path.sep}`)
    && root.startsWith(`${temporary}${path.sep}`)
    && path.dirname(root) === temporary
    && !fs.lstatSync(path.dirname(root)).isSymbolicLink();
}

export function readAvailableBytes(filesystemPath, statfsImpl = fs.statfsSync) {
  try {
    const stats = statfsImpl(filesystemPath);
    const blockSize = Number(stats.bsize ?? stats.frsize);
    const availableBlocks = Number(stats.bavail);
    const bytes = blockSize * availableBlocks;
    return Number.isSafeInteger(bytes) && bytes >= 0 ? bytes : null;
  } catch { return null; }
}

export function checkDiskReserve(filesystemPath, { statfsImpl = fs.statfsSync,
  minimumFreeBytes = PREVIEW_OPERATION.minimumFreeBytes } = {}) {
  const availableBytes = readAvailableBytes(filesystemPath, statfsImpl);
  return { ok: availableBytes !== null && availableBytes >= minimumFreeBytes,
    availableBytes, minimumFreeBytes };
}

export function createOwnedOperationRootAfterCapacityCheck({ ownedRoot, repositoryRoot,
  statfsImpl = fs.statfsSync, rootCreator = createOwnedOperationRoots, beforeRemoval } = {}) {
  const diskCheck = checkDiskReserve(path.dirname(path.resolve(ownedRoot)), {
    statfsImpl, minimumFreeBytes: PREVIEW_OPERATION.minimumPrelaunchBytes,
  });
  if (!diskCheck.ok) return { ok: false, code: PREVIEW_OPERATION_FAILURE.DISK_RESERVE,
    rootCreationEntered: false, diskCheck };
  if (!validateFreshOwnedRoot({ ownedRoot, repositoryRoot })) {
    return { ok: false, code: PREVIEW_OPERATION_FAILURE.ROOT, rootCreationEntered: false, diskCheck };
  }
  return { ...rootCreator(ownedRoot, { beforeRemoval }), rootCreationEntered: true, diskCheck };
}

export function startOperationDiskReserveWatchdog({ filesystemPath, initialAvailableBytes,
  statfsImpl = fs.statfsSync, intervalMs = PREVIEW_OPERATION.resourcePollIntervalMs,
  reserveBytes = PREVIEW_OPERATION.minimumFreeBytes,
  sleep = ms => new Promise(resolve => setTimeout(resolve, ms)), onBreach = null, pollAbortReason = () => null } = {}) {
  let active = true;
  let reason = null;
  let checks = 0;
  let minimumAvailableBytes = initialAvailableBytes;
  let breachPromise = null;
  let stopSleep = null;
  const snapshot = () => ({ observed: true, checks, initialAvailableBytes, minimumAvailableBytes,
    reserveBreached: reason === "disk_reserve", reason });
  const done = (async () => {
    while (active && reason === null) {
      const available = readAvailableBytes(filesystemPath, statfsImpl);
      checks += 1;
      if (available === null) reason = "statfs_unavailable";
      else minimumAvailableBytes = minimumAvailableBytes === null
        ? available : Math.min(minimumAvailableBytes, available);
      if (available !== null && available < reserveBytes) reason = "disk_reserve";
      reason ??= pollAbortReason();
      if (reason !== null) {
        if (typeof onBreach === "function") {
          breachPromise = Promise.resolve().then(() => onBreach(reason));
          try { await breachPromise; } catch { /* preserve the original resource cause */ }
        }
        break;
      }
      await new Promise(resolve => {
        let settled = false;
        const finish = () => { if (!settled) { settled = true; stopSleep = null; resolve(); } };
        stopSleep = finish;
        Promise.resolve(sleep(intervalMs)).then(finish, finish);
      });
    }
    return snapshot();
  })();
  return Object.freeze({ snapshot, done,
    async stop() {
      active = false;
      stopSleep?.();
      return done;
    },
  });
}

export function attachPreviewActionLedger(closeout, accounting) {
  if (!closeout || typeof closeout !== "object" || !accounting || typeof accounting !== "object"
      || !accounting.totals || typeof accounting.totals !== "object") return false;
  closeout.actionLedger = accounting;
  return true;
}

export function previewOperationResult({ flowOk, flowExitCode, lockWritten, cleanupOk,
  terminalPublished, previewReady } = {}) {
  const ok = flowOk === true && flowExitCode === 0 && lockWritten === true
    && cleanupOk === true && terminalPublished === true && previewReady === true;
  return { ok, exitCode: boundedOperationExitCode({ operationOk: ok, flowExitCode }) };
}

export function boundedOperationExitCode({ operationOk, flowExitCode }) {
  return operationOk === true && flowExitCode === 0 ? 0 : 1;
}

export function validatePlaywrightBrowserIdentity({ repositoryRoot, plan, fsImpl = fs,
  requireImpl = createRequire, environment = process.env } = {}) {
  try {
    const packagePath = path.join(repositoryRoot, "apps/chrome-extension/package.json");
    const require = requireImpl(packagePath);
    const playwrightPackage = require.resolve("playwright/package.json");
    const version = JSON.parse(fsImpl.readFileSync(playwrightPackage, "utf8")).version;
    const executable = environment.NAVIA_BROWSER_EXECUTABLE
      || require("playwright").chromium.executablePath();
    const stat = fsImpl.statSync(executable);
    const digest = sha256(fsImpl.readFileSync(executable));
    const expected = plan?.previewOperation?.browserIdentity;
    const explicitBrowserRequired = expected?.source === PREVIEW_OPERATION.browserExecutableSource;
    const valid = version === PREVIEW_OPERATION.playwrightVersion
      && (!explicitBrowserRequired || typeof environment.NAVIA_BROWSER_EXECUTABLE === "string"
        && environment.NAVIA_BROWSER_EXECUTABLE.length > 0)
      && path.basename(executable) === "chrome"
      && stat.isFile() && stat.size === PREVIEW_OPERATION.browserExecutableBytes
      && digest === PREVIEW_OPERATION.browserExecutableSha256
      && expected?.transportClass === "linux_playwright"
      && expected?.headless === false
      && expected?.playwrightVersion === version
      && expected?.source === PREVIEW_OPERATION.browserExecutableSource
      && expected?.executableBasename === "chrome"
      && expected?.executableBytes === stat.size
      && expected?.executableSha256 === digest;
    return { ok: valid, version, basename: path.basename(executable), bytes: stat.size,
      sha256: digest, executablePath: executable };
  } catch { return { ok: false, version: null, basename: null, bytes: null, sha256: null, executablePath: null }; }
}

function inspectProcEvidence(pid, { procRoot = "/proc", readFileImpl = fs.readFileSync } = {}) {
  const base = path.join(procRoot, String(pid));
  let raw;
  try { raw = readFileImpl(path.join(base, "stat"), "utf8"); }
  catch (error) { return { missing: procEntryMissing(error), stat: null, identity: null }; }
  let stat = null;
  try {
    const close = raw.lastIndexOf(")");
    if (close < 0 || !raw.startsWith(`${pid} (`)) return { missing: false, stat, identity: null };
    const fields = raw.slice(close + 1).trim().split(/\s+/);
    const state = fields[0];
    const ppid = Number(fields[1]);
    const processGroup = Number(fields[2]);
    const startTicks = /^\d+$/.test(fields[19] ?? "") ? fields[19] : null;
    if (!Number.isSafeInteger(ppid) || !Number.isSafeInteger(processGroup)) return { missing: false, stat, identity: null };
    stat = { pid, ppid, processGroup, state, startTicks };
    const argv = readFileImpl(path.join(base, "cmdline")).toString("utf8").split("\0").filter(Boolean);
    return { missing: false, stat, identity: argv.length ? { ...stat, argv } : null };
  } catch { return { missing: false, stat, identity: null }; }
}

export function inspectProcIdentity(pid, options = {}) {
  return inspectProcEvidence(pid, options).identity;
}

export function verifyOwnedRunnerProcess(pid, runId, options = {}) {
  return ownedRunnerIdentity(inspectProcIdentity(pid, options), runId, options.expectedParentPid ?? process.pid);
}

function ownedRunnerIdentity(identity, runId, expectedParentPid) {
  if (!identity || identity.ppid !== expectedParentPid || identity.processGroup !== identity.pid || identity.state === "Z") return null;
  const expectedEntry = "scripts/stage_b_b5_3/run_one_bvid.mjs";
  if (!identity.argv.some(value => value.endsWith(expectedEntry))
      || !identity.argv.includes("--order=5") || !identity.argv.includes(`--run-id=${runId}`)) return null;
  return identity;
}

function sameRunnerObservation(before, after) {
  return Boolean(before && after && before.pid === after.pid && before.ppid === after.ppid
    && before.processGroup === after.processGroup && before.startTicks !== null
    && before.startTicks === after.startTicks && isDeepStrictEqual(before.argv, after.argv));
}

export function createOwnedRunnerStopOwner({ child, runId, procRoot = "/proc",
  readFileImpl = fs.readFileSync, expectedParentPid = process.pid,
  killImpl = process.kill, sleep = ms => new Promise(resolve => setTimeout(resolve, ms)),
  now = () => Date.now(), graceMs = PREVIEW_OPERATION.terminationGraceMs,
  finalWaitMs = 10_000, cleanupDeadlineMs = Infinity } = {}) {
  let stopPromise = null, identityRefused = false;
  const spawnBinding = OWNED_RUNNER_SPAWNS.get(child);
  const bindingIsExact = () => OWNED_RUNNER_SPAWNS.get(child) === spawnBinding
    && spawnBinding?.pid === child?.pid && spawnBinding?.runId === runId
    && spawnBinding?.detached === true && spawnBinding.argv.includes("--order=5")
    && spawnBinding.argv.includes(`--run-id=${runId}`);
  const liveIdentity = () => verifyOwnedRunnerProcess(child?.pid, runId,
    { procRoot, readFileImpl, expectedParentPid });
  let boundIdentity = liveIdentity();
  const isOwned = () => {
    if (identityRefused) return false;
    const current = liveIdentity();
    if (boundIdentity && boundIdentity.startTicks !== null) return sameRunnerObservation(boundIdentity, current);
    if (current) {
      boundIdentity = current;
      return true;
    }
    return boundIdentity === null && inspectProcIdentity(child?.pid, { procRoot, readFileImpl }) === null && bindingIsExact();
  };
  return Object.freeze({
    async observation() {
      if (!stopPromise) return null;
      const facts = await stopPromise;
      return { runId, ...facts, reason: RUNNER_STOP_REASONS.has(facts.reason) ? facts.reason : "unknown" };
    },
    request(reason = "unspecified", { withholdSignal = false } = {}) {
      if (withholdSignal) identityRefused = true;
      if (stopPromise) return stopPromise;
      OWNED_RUNNER_SPAWNS.get(child)?.revokeCookieInput?.();
      stopPromise = (async () => {
        const facts = { reason, runnerOwnershipVerified: isOwned(), sigtermSent: false,
          sigkillSent: false, terminalObserved: Number.isInteger(child?.exitCode) || Boolean(child?.signalCode) };
        if (facts.terminalObserved || !facts.runnerOwnershipVerified) return facts;
        try { killImpl(-child.pid, "SIGTERM"); facts.sigtermSent = true; } catch { /* still observe and revalidate */ }
        const grace = Math.min(graceMs, Math.max(0, cleanupDeadlineMs - now() - finalWaitMs));
        if (await waitForChildExit(child, { timeoutMs: grace, sleep, now })) {
          facts.terminalObserved = true;
          return facts;
        }
        if (now() >= cleanupDeadlineMs) return facts;
        if (!isOwned()) {
          facts.runnerOwnershipVerified = false;
          return facts;
        }
        try { killImpl(-child.pid, "SIGKILL"); facts.sigkillSent = true; } catch { /* still bound by the final wait */ }
        facts.terminalObserved = await waitForChildExit(child, {
          timeoutMs: Math.min(finalWaitMs, Math.max(0, cleanupDeadlineMs - now())), sleep, now,
        });
        return facts;
      })();
      return stopPromise;
    },
  });
}

const procEntryMissing = error => error?.code === "ENOENT" || error?.code === "ESRCH";

function processDescendants(rootPid, { procRoot = "/proc", readFileImpl = fs.readFileSync } = {}) {
  const found = [], missing = new Set(), parents = new Map();
  const visit = (pid, seen) => {
    if (seen.has(pid)) return;
    seen.add(pid);
    let children;
    try {
      children = readFileImpl(path.join(procRoot, String(pid), "task", String(pid), "children"), "utf8")
        .trim().split(/\s+/).filter(Boolean).map(Number).filter(Number.isSafeInteger);
    } catch (error) {
      if (pid === rootPid || !procEntryMissing(error)) throw error;
      missing.add(pid);
      return;
    }
    for (const childPid of children) {
      if (seen.has(childPid)) continue;
      found.push(childPid);
      parents.set(childPid, pid);
      visit(childPid, seen);
    }
  };
  visit(rootPid, new Set());
  return { found, missing, parents };
}

export const BROWSER_PROCESS_IDENTITY_DETAILS = Object.freeze([
  "pinned_executable_changed", "headless_flag", "executable_digest_mismatch",
  "pinned_is_auxiliary", "multiple_main_candidates", "descendant_launch_args_changed", "pinned_main_changed", "unstable_main",
]);

export function verifyOwnedBrowserProcess({ runnerPid, expectedExecutableSha256, procRoot = "/proc",
  readFileImpl = fs.readFileSync, readlinkImpl = fs.readlinkSync, expectedMain = null,
  onIdentityRefusal = () => {} } = {}) {
  try {
    const { found, missing, parents } = processDescendants(runnerPid, { procRoot, readFileImpl });
    const unavailable = { observed: false, valid: false, reason: "browser_observation_unavailable" };
    const invalid = detail => {
      onIdentityRefusal(detail);
      return { observed: true, valid: false };
    };
    const procFields = pid => {
      const stat = readFileImpl(path.join(procRoot, String(pid), "stat"), "utf8");
      const close = stat.lastIndexOf(")");
      return close < 0 ? [] : stat.slice(close + 1).trim().split(/\s+/);
    };
    const exited = pid => {
      try { return ["Z", "X"].includes(procFields(pid)[0]); }
      catch (error) { if (procEntryMissing(error)) return true; throw error; }
    };
    let main = null;
    const mainCandidates = new Map(), clones = [];
    for (const pid of found) {
      const base = path.join(procRoot, String(pid));
      if (missing.has(pid)) continue;
      try {
        const executable = path.join(base, "exe");
        if (path.basename(readlinkImpl(executable)) !== "chrome") {
          if (pid === expectedMain?.pid) return invalid("pinned_executable_changed");
          continue;
        }
        const statTicks = fields => {
          return !["Z", "X"].includes(fields[0]) && /^\d+$/.test(fields[19] ?? "") ? fields[19] : null;
        };
        const start = procFields(pid);
        const startTicks = statTicks(start);
        const argv = parseOwnedChromeArgv(readFileImpl(path.join(base, "cmdline")).toString("utf8"));
        if (argv.length === 0) return unavailable;
        const auxiliary = argv.some(value => value === "--type" || value.startsWith("--type="));
        if (argv.some(value => value === "--headless" || value.startsWith("--headless="))) return invalid("headless_flag");
        if (sha256(readFileImpl(executable)) !== expectedExecutableSha256) return invalid("executable_digest_mismatch");
        if (auxiliary) {
          if (pid === expectedMain?.pid) return invalid("pinned_is_auxiliary");
          continue;
        }
        const finish = procFields(pid);
        if (startTicks === null || statTicks(finish) !== startTicks
            || Number(start[1]) !== parents.get(pid) || finish[1] !== start[1]) return unavailable;
        const candidate = { pid, startTicks, argvSha256: sha256(JSON.stringify(argv)) };
        mainCandidates.set(pid, candidate);
      } catch (error) {
        if (!procEntryMissing(error)) throw error;
        missing.add(pid);
      }
    }
    for (const candidate of mainCandidates.values()) {
      // An early fork can carry the exact launcher argv until it identifies
      // itself. A distinct branch is not proof of the same launched browser.
      const owner = mainCandidates.get(parents.get(candidate.pid));
      if (owner) {
        if (owner.argvSha256 !== candidate.argvSha256) return invalid("descendant_launch_args_changed");
        if (expectedMain?.pid === candidate.pid) return invalid("pinned_main_changed");
        clones.push(candidate);
        continue;
      }
      if (main) return invalid("multiple_main_candidates");
      if (expectedMain && !isDeepStrictEqual(candidate, expectedMain)) return invalid("pinned_main_changed");
      main = candidate;
    }
    const complete = !missing.size || Boolean(expectedMain && [...missing].every(exited));
    if (main && complete) {
      for (const clone of clones) {
        let identity;
        try { identity = procFields(clone.pid); }
        catch (error) { if (procEntryMissing(error)) continue; throw error; }
        if (["Z", "X"].includes(identity[0])) continue;
        if (identity[19] !== clone.startTicks || Number(identity[1]) !== parents.get(clone.pid)) return unavailable;
      }
      const final = procFields(main.pid);
      if (["Z", "X"].includes(final[0])) return { observed: false, valid: false, reason: "browser_proc_entry_missing" };
      if (final[19] !== main.startTicks || Number(final[1]) !== parents.get(main.pid)) return invalid("unstable_main");
      // The pinned browser still exists; an unrelated descendant can exit
      // between any two /proc reads without making that browser disappear.
      return { observed: true, valid: true, main };
    }
    if (expectedMain) {
      if (main || !complete || !exited(expectedMain.pid)) return unavailable;
      return { observed: false, valid: true };
    }
    return missing.size ? { observed: false, valid: false, reason: "browser_proc_entry_missing" }
      : { observed: false, valid: true };
  } catch (error) {
    // A proc entry can disappear between the descendant scan and the read.
    // That is not evidence of a changed executable, or of valid ownership.
    return { observed: false, valid: false, reason: procEntryMissing(error)
      ? "browser_proc_entry_missing" : "browser_observation_unavailable" };
  }
}

async function waitForChildExit(child, { timeoutMs, sleep, now }) {
  const started = now();
  while (!Number.isInteger(child?.exitCode) && !child?.signalCode && now() - started < timeoutMs) {
    await sleep(Math.min(250, Math.max(0, timeoutMs - (now() - started))));
  }
  return Number.isInteger(child?.exitCode) || Boolean(child?.signalCode);
}

export async function superviseRunnerResources({ child, operationRoot, runId, initialAvailableBytes = null,
  statfsImpl = fs.statfsSync, procRoot = "/proc", readFileImpl = fs.readFileSync,
  readlinkImpl = fs.readlinkSync, killImpl = process.kill,
  expectedBrowserSha256 = PREVIEW_OPERATION.browserExecutableSha256,
  expectedParentPid = process.pid,
  requestStop = null,
  browserClosing = () => false, browserCloseHandshake = null,
  intervalMs = PREVIEW_OPERATION.resourcePollIntervalMs,
  reserveBytes = PREVIEW_OPERATION.minimumFreeBytes,
  durationMs = PREVIEW_OPERATION.maxDurationMs, deadlineMonotonicMs = null,
  monotonicNow = () => performance.now(), graceMs = PREVIEW_OPERATION.terminationGraceMs,
  now = () => Date.now(), sleep = ms => new Promise(resolve => setTimeout(resolve, ms)) } = {}) {
  const started = now();
  const stopOwner = requestStop ? null : createOwnedRunnerStopOwner({ child, runId, procRoot,
    readFileImpl, expectedParentPid, killImpl, sleep, now, graceMs });
  const stop = requestStop ?? ((reason, options) => stopOwner.request(reason, options));
  let checks = 0, minimumAvailableBytes = initialAvailableBytes, browserIdentityVerified = false;
  let reason = null, sigtermSent = false, sigkillSent = false, runnerOwnershipVerified = false;
  let verifiedBrowserRunner = null, verifiedBrowserMain = null, browserCloseObservedAt = null;
  let pinnedRunnerIdentity = null, runnerIdentityDrifted = false, runnerExitWindow = false;
  const observeRunner = () => {
    const { stat, identity, missing } = inspectProcEvidence(child?.pid, { procRoot, readFileImpl });
    const runner = ownedRunnerIdentity(identity, runId, expectedParentPid);
    if (pinnedRunnerIdentity) {
      const pin = pinnedRunnerIdentity;
      const sameStat = stat?.startTicks === pin.startTicks && stat.ppid === pin.ppid
        && stat.processGroup === pin.processGroup;
      if (stat && ((stat.startTicks !== null && stat.startTicks !== pin.startTicks)
          || stat.ppid !== pin.ppid || stat.processGroup !== pin.processGroup
          || (identity && stat.state !== "Z" && !isDeepStrictEqual(identity.argv, pin.argv)))) {
        runnerIdentityDrifted = true;
      }
      runnerExitWindow = !runnerIdentityDrifted && (missing || (sameStat && stat.state === "Z"));
    } else if (runner?.startTicks) {
      pinnedRunnerIdentity = runner;
    }
    return runner;
  };
  let closeAcknowledged = false;
  const inSession = () => now() - started < durationMs
    && (!Number.isFinite(deadlineMonotonicMs) || monotonicNow() < deadlineMonotonicMs);
  const facts = () => ({ observed: true, checks, initialAvailableBytes, minimumAvailableBytes,
    reserveBreached: reason === "disk_reserve", deadlineExceeded: reason === "deadline",
    runnerOwnershipVerified, sigtermSent, sigkillSent,
    terminalObserved: Number.isInteger(child?.exitCode) || Boolean(child?.signalCode),
    browserIdentityVerified });
  while (!Number.isInteger(child?.exitCode) && !child?.signalCode) {
    checks += 1;
    const available = readAvailableBytes(operationRoot, statfsImpl);
    if (available === null) { reason = "statfs_unavailable"; }
    else minimumAvailableBytes = minimumAvailableBytes === null ? available : Math.min(minimumAvailableBytes, available);
    const runner = observeRunner();
    const spawnBinding = OWNED_RUNNER_SPAWNS.get(child);
    const ownedSpawn = spawnBinding && spawnBinding.pid === child?.pid
      && spawnBinding.runId === runId && spawnBinding.detached === true
      && spawnBinding.argv.includes("--order=5") && spawnBinding.argv.includes(`--run-id=${runId}`);
    if (runner || ownedSpawn) runnerOwnershipVerified = true;
    if (!runner && reason === null) reason = "runner_identity_unknown";
    let withholdSignal = runnerIdentityDrifted
      || (pinnedRunnerIdentity !== null && runner === null)
      || (verifiedBrowserRunner !== null && !sameRunnerObservation(verifiedBrowserRunner, runner));
    if (withholdSignal) reason = "runner_identity_unknown";
    const observeBrowser = () => verifyOwnedBrowserProcess({ runnerPid: child.pid,
      expectedExecutableSha256: expectedBrowserSha256,
      procRoot, readFileImpl, readlinkImpl, expectedMain: verifiedBrowserMain });
    const sameRunner = candidate => sameRunnerObservation(runner, candidate);
    const pinnedRunner = reason === null && available >= reserveBytes
      && sameRunnerObservation(verifiedBrowserRunner, runner);
    // Mounted runners wait for ACK, so a request arriving during this scan can
    // be handled at the next poll without treating disappearance as a close.
    const closeRequest = pinnedRunner && inSession() && !closeAcknowledged
      ? browserCloseHandshake?.readRequest(runner) : null;
    const closingBeforeScan = pinnedRunner && (browserCloseHandshake
      ? closeAcknowledged
      : browserClosing(runner));
    let browser = runner && !withholdSignal ? observeBrowser() : null;
    if ((browser?.reason === "browser_proc_entry_missing"
        || (verifiedBrowserRunner && browser?.reason === "browser_observation_unavailable")
        || (verifiedBrowserRunner && browser?.valid && !browser.observed))
        && reason === null && available >= reserveBytes
        && inSession()) {
      if (sameRunner(observeRunner())) {
        const reobserved = observeBrowser();
        withholdSignal = !sameRunner(observeRunner());
        if (reobserved.valid && reobserved.observed || !reobserved.valid) browser = reobserved;
        else if (!withholdSignal && closingBeforeScan) {
          browserCloseObservedAt ??= monotonicNow();
          browser = monotonicNow() - browserCloseObservedAt < graceMs ? reobserved
            : { valid: false, reason: "browser_proc_entry_missing" };
        } else browser = { valid: false, reason: "browser_proc_entry_missing" };
      } else withholdSignal = true;
    }
    if (closeRequest && !withholdSignal && browser?.valid && browser.observed
        && isDeepStrictEqual(browser.main, verifiedBrowserMain) && inSession()) {
      withholdSignal = !sameRunner(observeRunner());
      if (!withholdSignal && inSession() && browserCloseHandshake.acknowledge(runner, closeRequest)) {
        closeAcknowledged = true;
      }
    }
    if (browser && browser.valid !== true) reason = browser.reason ?? "browser_identity_invalid";
    if (browser?.observed && browser.valid && !withholdSignal) {
      browserIdentityVerified = true;
      verifiedBrowserRunner = runner;
      verifiedBrowserMain ??= browser.main;
    }
    if (available !== null && available < reserveBytes) reason = "disk_reserve";
    if ((now() - started >= durationMs
        || (Number.isFinite(deadlineMonotonicMs) && monotonicNow() >= deadlineMonotonicMs))
        && reason === null) reason = "deadline";
    if (withholdSignal) reason = "runner_identity_unknown";
    if (reason !== null) {
      if (!runner && !ownedSpawn && !pinnedRunnerIdentity) return { ok: false, reason, facts: facts() };
      const stopped = await stop(reason, { withholdSignal });
      sigtermSent = stopped.sigtermSent === true;
      sigkillSent = stopped.sigkillSent === true;
      // An older stop can finish after a newer identity refusal. Its exit
      // observation cannot restore custody of the now unverified process.
      runnerOwnershipVerified = !withholdSignal && stopped.runnerOwnershipVerified === true;
      if (sigtermSent && !runnerOwnershipVerified && !facts().terminalObserved) reason = "runner_ownership_lost_after_sigterm";
      const ended = { ok: false, reason, facts: facts(), ...(runnerIdentityDrifted ? { runnerIdentityDrifted: true } : {}) };
      if (reason === "runner_identity_unknown" && runnerExitWindow && !runnerIdentityDrifted && withholdSignal
          && !sigtermSent && !sigkillSent) {
        ended.runnerExitWindow = true;
        VERIFIED_RUNNER_EXIT_WINDOWS.set(ended, child);
      }
      return Object.freeze(ended);
    }
    await sleep(intervalMs);
  }
  return { ok: true, reason: null, facts: facts() };
}

export function readBoundPreviewBrowserClosing({ privateRoot, privateIdentity, runId, runner }) {
  const marker = readPreviewBrowserCloseRecord(privateRoot, privateIdentity, "preview-browser-closing.json");
  return matchesPreviewBrowserClose(recordBinding(runId, runner), marker, "navia-preview-browser-closing/v1");
}

function recordBinding(runId, runner) {
  return { runId, runnerPid: runner?.pid, startTicks: runner?.startTicks };
}

function matchesPreviewBrowserClose(binding, record, schemaVersion, extra = {}) {
  return Number.isSafeInteger(binding.runnerPid) && /^\d+$/.test(binding.startTicks ?? "")
    && isDeepStrictEqual(record, { schemaVersion, ...binding, ...extra });
}

function withPreviewBrowserCloseDirectory(privateRoot, privateIdentity, action) {
  let directory;
  try {
    if (!sameDirectoryIdentity(privateDirectoryIdentity(privateRoot), privateIdentity)) return null;
    directory = fs.openSync(privateRoot, fs.constants.O_RDONLY | fs.constants.O_DIRECTORY | fs.constants.O_NOFOLLOW);
    if (!sameDirectoryIdentity(fs.fstatSync(directory), privateIdentity)) return null;
    return action(`/proc/self/fd/${directory}`);
  } catch { return null; }
  finally { if (directory !== undefined) fs.closeSync(directory); }
}

function readPreviewBrowserCloseRecord(privateRoot, privateIdentity, name) {
  return withPreviewBrowserCloseDirectory(privateRoot, privateIdentity, directory => {
    const descriptor = fs.openSync(`${directory}/${name}`,
      fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
    try {
      const stat = fs.fstatSync(descriptor);
      if (!stat.isFile() || stat.uid !== privateIdentity.uid || stat.nlink !== 1
          || (stat.mode & 0o777) !== 0o600 || stat.size < 1 || stat.size > 1024) return null;
      const bytes = Buffer.alloc(stat.size + 1);
      const length = fs.readSync(descriptor, bytes, 0, bytes.length, 0);
      return length === stat.size ? parseStrictJson(bytes.subarray(0, length)) : null;
    } finally { fs.closeSync(descriptor); }
  });
}

const browserCloseRequestFile = "preview-browser-close-request.json";
const browserCloseAckFile = "preview-browser-close-ack.json";
const browserCloseRequestSchema = "navia-preview-browser-close-request/v1";
const browserCloseAckSchema = "navia-preview-browser-close-ack/v1";
// Allow the next resource poll, but never spend past the existing session stop.
const browserCloseWaitMs = 2 * PREVIEW_OPERATION.resourcePollIntervalMs;

function writePreviewBrowserCloseRecord(privateRoot, privateIdentity, name, record) {
  return withPreviewBrowserCloseDirectory(privateRoot, privateIdentity, directory => {
    fs.writeFileSync(`${directory}/${name}`, JSON.stringify(record), { flag: "wx", mode: 0o600 });
    return true;
  }) === true;
}

export function createPreviewBrowserCloseHandshake({ privateRoot, privateIdentity, runId, canAck = () => true }) {
  const readRequest = runner => {
    const request = readPreviewBrowserCloseRecord(privateRoot, privateIdentity, browserCloseRequestFile);
    if (typeof request?.deadlineNs !== "string" || !/^\d{1,24}$/.test(request.deadlineNs)
        || !matchesPreviewBrowserClose(recordBinding(runId, runner), request, browserCloseRequestSchema,
          { deadlineNs: request.deadlineNs })) return null;
    const remaining = BigInt(request.deadlineNs) - process.hrtime.bigint();
    return remaining > 0n && remaining <= BigInt(browserCloseWaitMs) * 1_000_000n ? request : null;
  };
  return {
    readRequest,
    acknowledge(runner, request) {
      if (!request || !isDeepStrictEqual(readRequest(runner), request) || !canAck()) return false;
      return writePreviewBrowserCloseRecord(privateRoot, privateIdentity, browserCloseAckFile,
        { ...request, schemaVersion: browserCloseAckSchema });
    },
  };
}

export const PREVIEW_BROWSER_CLOSE_STOP_ENV = "NAVIA_HPREVIEW_BROWSER_CLOSE_STOP_MS";

export async function waitForPreviewBrowserCloseAck({ privateRoot, runId, stopAt, signal }) {
  try {
    const privateIdentity = privateDirectoryIdentity(privateRoot);
    const runner = inspectProcIdentity(process.pid);
    const binding = recordBinding(runId, runner);
    const waitMs = Math.min(browserCloseWaitMs, stopAt - Date.now());
    if (signal?.aborted || !Number.isSafeInteger(waitMs) || waitMs <= 0 || !runner?.startTicks) return false;
    const deadline = process.hrtime.bigint() + BigInt(waitMs) * 1_000_000n;
    const deadlineNs = String(deadline);
    if (!writePreviewBrowserCloseRecord(privateRoot, privateIdentity, browserCloseRequestFile,
      { schemaVersion: browserCloseRequestSchema, ...binding, deadlineNs })) return false;
    const waiting = () => !signal?.aborted && Date.now() < stopAt && process.hrtime.bigint() < deadline;
    while (waiting()) {
      const ack = readPreviewBrowserCloseRecord(privateRoot, privateIdentity, browserCloseAckFile);
      if (matchesPreviewBrowserClose(binding, ack, browserCloseAckSchema, { deadlineNs })) return waiting();
      const remainingMs = Number((deadline - process.hrtime.bigint()) / 1_000_000n);
      const delay = Math.min(25, stopAt - Date.now(), remainingMs);
      if (delay <= 0) return false;
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  } catch { /* A missing handshake must not suppress the owned cleanup. */ }
  return false;
}

export function readBoundPreviewBrowserStartupFailure({ privateRoot, privateIdentity, runId, runnerPid,
  terminalObserved, runnerOwnershipVerified }) {
  if (terminalObserved !== true || runnerOwnershipVerified !== true
      || !Number.isSafeInteger(runnerPid) || runnerPid <= 1) return null;
  let directory, descriptor;
  try {
    if (!sameDirectoryIdentity(privateDirectoryIdentity(privateRoot), privateIdentity)) return null;
    directory = fs.openSync(privateRoot, fs.constants.O_RDONLY | fs.constants.O_DIRECTORY | fs.constants.O_NOFOLLOW);
    if (!sameDirectoryIdentity(fs.fstatSync(directory), privateIdentity)) return null;
    descriptor = fs.openSync(`/proc/self/fd/${directory}/preview-browser-startup-failure.json`,
      fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
    const stat = fs.fstatSync(descriptor);
    if (!stat.isFile() || stat.uid !== process.getuid() || stat.nlink !== 1
        || (stat.mode & 0o777) !== 0o600 || stat.size > 2048) return null;
    const receipt = parseStrictJson(fs.readFileSync(descriptor, "utf8"));
    return exactKeySet(receipt, ["schemaVersion", "runId", "registrySha256", "order", "bvid", "runnerPid", "failure"])
      && receipt.schemaVersion === "navia-preview-browser-startup-failure/v1"
      && receipt.runId === runId && receipt.registrySha256 === ACTIVE_REGISTRY_SHA256
      && receipt.order === 5 && receipt.bvid === PREVIEW_OPERATION.order5.bvid && receipt.runnerPid === runnerPid
      && validBrowserStartupFailureFacts(receipt.failure) ? receipt.failure : null;
  } catch { return null; }
  finally {
    if (descriptor !== undefined) fs.closeSync(descriptor);
    if (directory !== undefined) fs.closeSync(directory);
  }
}

export function readBoundSourceReceipt({ root, runId, order, bvid, taskId, sourceIdentity,
  taskRevision, artifactSha256, disposition, requestCount, attemptCount, fsImpl = fs,
  previewObservation = false } = {}) {
  try {
    if (![[5, PREVIEW_OPERATION.order5.bvid], [6, PREVIEW_OPERATION.order6.bvid]]
      .some(([expectedOrder, expectedBvid]) => order === expectedOrder && bvid === expectedBvid)) return null;
    const ownedRoot = path.resolve(root);
    const rootStat = fsImpl.lstatSync(ownedRoot);
    if (!rootStat.isDirectory() || rootStat.isSymbolicLink() || fsImpl.realpathSync(ownedRoot) !== ownedRoot
        || rootStat.uid !== process.getuid()) return null;
    const relative = previewObservation
      ? (order === 5 ? "private/primary-publication-observation.json" : "private/secondary-publication-observation.json")
      : `evidence/bvid-${order}-${bvid}/b5-source-receipt.json`;
    let file = ownedRoot;
    const parts = relative.split("/");
    for (const part of parts) {
      file = path.join(file, part);
      const stat = fsImpl.lstatSync(file);
      if (stat.isSymbolicLink()) return null;
      if (file !== path.join(ownedRoot, relative) && !stat.isDirectory()) return null;
    }
    const fd = fsImpl.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    let raw;
    try {
      const stat = fsImpl.fstatSync(fd);
      if (!stat.isFile() || stat.nlink !== 1 || stat.size > 1024 * 1024) return null;
      raw = parseStrictJson(fsImpl.readFileSync(fd, "utf8"));
    } finally { fsImpl.closeSync(fd); }
    const valid = raw?.runId === runId && raw?.order === order && raw?.bvid === bvid
      && raw?.registrySha256 === ACTIVE_REGISTRY_SHA256 && raw?.taskId === taskId
      && raw?.sourceIdentity === sourceIdentity && canonicalSourceIdentity(raw?.sourceIdentity, bvid)
      && raw?.taskRevision === taskRevision && raw?.derivativeSha256 === artifactSha256
      && raw?.disposition === disposition && Number.isSafeInteger(raw?.provider?.attempted?.attemptCount)
      && raw.provider.attempted.attemptCount >= 1 && raw.provider.attempted.attemptCount <= PREVIEW_OPERATION.maxRequests;
    const fullyBound = valid && Number.isSafeInteger(attemptCount) && attemptCount >= 1
      && attemptCount <= PREVIEW_OPERATION.maxRequests && Number.isSafeInteger(requestCount)
      && requestCount >= 1 && requestCount <= PREVIEW_OPERATION.maxRequests
      && raw.provider.attempted.attemptCount === attemptCount
      && Number.isSafeInteger(raw.provider.attempted.requestCount)
      && raw.provider.attempted.requestCount === requestCount;
    return fullyBound ? raw : null;
  } catch { return null; }
}

export function validatePrimaryReceiptIdentity({ root, runId, closeout, fsImpl = fs, previewObservation = false } = {}) {
  const machine = closeout?.machine, primary = closeout?.preview?.views?.[0];
  return readBoundSourceReceipt({ root, runId, order: 5, bvid: PREVIEW_OPERATION.order5.bvid,
    taskId: machine?.taskId, sourceIdentity: primary?.sourceIdentity, taskRevision: primary?.taskRevision,
    artifactSha256: closeout?.primaryProof?.artifactSha256, disposition: machine?.disposition,
    requestCount: machine?.attempted?.requestCount, attemptCount: machine?.attempted?.attemptCount,
    fsImpl, previewObservation }) !== null;
}

function canonicalSourceIdentity(identity, bvid) {
  return typeof identity === "string" && identity.split(":").length === 5
    && identity.startsWith(`portal:bilibili:${bvid}:`)
    && identity.split(":").slice(3).every(part => part.length > 0);
}

export function previewReadinessDefects(closeout, {
  historical = false, expectedRunId = closeout?.machine?.runId, deliveryV6 = false,
} = {}) {
  const machine = closeout?.machine;
  const proof = closeout?.primaryProof;
  const preview = closeout?.preview;
  const secondary = closeout?.secondaryQualification;
  const ledger = closeout?.actionLedger;
  const defects = [];
  const canonicalIdentity = (identity, bvid) => typeof identity === "string"
    && identity.split(":").length === 5 && identity.startsWith(`portal:bilibili:${bvid}:`)
    && identity.split(":").slice(3).every(part => part.length > 0);
  if (typeof expectedRunId !== "string" || machine?.runId !== expectedRunId
      || !/^media_task_[0-9a-f]{32}$/.test(machine?.taskId ?? "")) defects.push("primary_machine_identity_invalid");
  if (closeout?.primaryIdentityBinding !== true) defects.push("primary_raw_identity_binding_invalid");
  if (closeout?.secondaryIdentityBinding !== true) defects.push("secondary_raw_identity_binding_invalid");
  if (!Number.isSafeInteger(closeout?.secondaryAttemptCount) || closeout.secondaryAttemptCount < 1
      || closeout.secondaryAttemptCount > PREVIEW_OPERATION.maxRequests) defects.push("secondary_attempt_count_unknown");
  if (machine?.disposition !== "complete") defects.push("primary_not_complete");
  if (!Number.isSafeInteger(machine?.attempted?.attemptCount) || machine.attempted.attemptCount < 1
      || !Number.isSafeInteger(machine?.attempted?.requestCount) || machine.attempted.requestCount < 1
      || machine.attempted.requestCount > PREVIEW_OPERATION.maxRequests) defects.push("primary_ledger_unknown_or_over_budget");
  if (proof?.sourceQualified !== true || proof?.artifactBound !== true || proof?.displayCaptured !== true
      || proof?.displayAccountingKnown !== true) defects.push("primary_provenance_or_display_incomplete");
  const ready = (current, past) => preview?.[historical ? past : current] === true;
  if (preview?.previewMode !== PREVIEW_OPERATION.mode || !ready("primaryFullReady", "primaryFullEverReady")
      || !ready("secondaryCoreReady", "secondaryCoreEverReady") || !ready("pairReady", "pairEverReady")
      || !ready("completeMediaFeedbackReady", "completeMediaFeedbackEverReady") || preview?.graphPostsAdmitted !== 1
      || preview?.graphCleanupKnown !== true || preview?.layoutDragged !== true
      || preview?.layoutReopened !== true || preview?.views?.length !== 2) {
    defects.push("complete_preview_predicate_false");
  }
  if (!Array.isArray(preview?.sequentialSwitchChecks) || preview.sequentialSwitchChecks.length !== 3) {
    defects.push("a_b_a_switch_proof_missing");
  }
  const [primary, secondaryView] = preview?.views ?? [];
  if (primary?.order !== 5 || primary?.bvid !== PREVIEW_OPERATION.order5.bvid
      || primary?.taskId !== machine?.taskId || !canonicalIdentity(primary?.sourceIdentity, PREVIEW_OPERATION.order5.bvid)
      || !Number.isSafeInteger(primary?.taskRevision) || primary.taskRevision < 1
      || proof?.taskRevision !== primary?.taskRevision
      || primary?.publication?.requestCount !== machine?.attempted?.requestCount
      || primary?.publication?.qualityStatus !== "complete") defects.push("primary_view_identity_invalid");
  if (secondaryView?.order !== 6 || secondaryView?.bvid !== PREVIEW_OPERATION.order6.bvid
      || !/^media_task_[0-9a-f]{32}$/.test(secondaryView?.taskId ?? "")
      || secondaryView.taskId === primary?.taskId
      || !canonicalIdentity(secondaryView?.sourceIdentity, PREVIEW_OPERATION.order6.bvid)
      || !Number.isSafeInteger(secondaryView?.taskRevision) || secondaryView.taskRevision < 1
      || secondaryView?.publication?.qualityStatus !== "complete") {
    defects.push("secondary_view_identity_invalid");
  }
  for (const [label, view] of [["primary", primary], ["secondary", secondaryView]]) {
    const requestCount = view?.publication?.requestCount;
    if (view?.publication?.artifactBound !== true || view.publication.displayCleanupKnown !== true
        || view.publication.displayAccountingKnown !== true || !Number.isSafeInteger(requestCount)
        || requestCount < 1 || requestCount > PREVIEW_OPERATION.maxRequests) {
      defects.push(`${label}_publication_or_request_ledger_invalid`);
    }
  }
  if (secondary?.availability !== "valid" || secondary?.qualified !== true
      || secondary.order !== "6" || secondary.bvid !== PREVIEW_OPERATION.order6.bvid
      || secondary.taskId !== secondaryView?.taskId) defects.push("secondary_source_binding_invalid");
  const totals = ledger?.totals;
  const counts = totals?.candidate;
  const graphRequests = deliveryV6 ? (preview?.graphOutboundRequests === 1 ? 1 : NaN)
    : Number.isSafeInteger(preview?.graphPostsAdmitted) ? preview.graphPostsAdmitted : NaN;
  const expectedRequests = machine?.attempted?.requestCount
    + (Number.isSafeInteger(secondaryView?.publication?.requestCount) ? secondaryView.publication.requestCount : NaN)
    + graphRequests;
  const expectedSwitches = [[primary, 5], [secondaryView, 6], [primary, 5]];
  const switchKeys = ["shellTaskIdMatched", "workspaceCurrent", "workspaceCommitted", "seekLocated", "playerSourceMatched"];
  const switchProofValid = Array.isArray(preview?.sequentialSwitchChecks)
    && preview.sequentialSwitchChecks.length === expectedSwitches.length
    && expectedSwitches.every(([view, order], index) => {
      const row = preview.sequentialSwitchChecks[index];
      return row?.order === order && row?.bvid === view?.bvid && row?.taskId === view?.taskId
        && row?.taskRevision === view?.taskRevision && row?.sourceIdentity === view?.sourceIdentity
        && switchKeys.every(key => row?.[key] === true);
    });
  if (!switchProofValid) defects.push("a_b_a_switch_binding_invalid");
  if (totals?.integrityOk !== true || totals?.candidateRunIds?.length !== 1
      || totals.candidateRunIds[0] !== machine?.runId || !counts
      || !Number.isSafeInteger(counts.providerCall) || !Number.isSafeInteger(counts.runtimeSynthesize)
      || counts.browserLaunchAttempt !== 1 || counts.chromeLaunch !== 1 || counts.visibleWindow !== 1
      || counts.runtimeStart !== 1 || counts.mediaTask !== 2
      || (deliveryV6 ? counts.sourceCompletion !== 0 : counts.sourceCompletion < 1)
      || counts.displayOperation < 2
      || counts.providerCall !== expectedRequests
      || counts.runtimeSynthesize !== machine?.attempted?.attemptCount + closeout?.secondaryAttemptCount
      || counts.providerCall > PREVIEW_OPERATION.maxRequests * 2
      || machine?.attempted?.requestCount + graphRequests > PREVIEW_OPERATION.maxRequests) {
    defects.push("action_ledger_unknown_or_over_budget");
  }
  return [...new Set(defects)];
}

export function createOwnedOperationRoots(ownedRoot, { fsImpl = fs, mkdirImpl = fsImpl.mkdirSync, beforeRemoval } = {}) {
  const root = path.resolve(ownedRoot);
  const paths = { root, privateRoot: path.join(root, "private"), evidenceRoot: path.join(root, "evidence"),
    stageRoot: path.join(root, "stage") };
  let created = false;
  let rootIdentity = null;
  try {
    mkdirImpl(root, { mode: 0o700 });
    created = true;
    const stat = fsImpl.lstatSync(root);
    if (!stat.isDirectory() || stat.isSymbolicLink() || stat.uid !== process.getuid()
        || fsImpl.realpathSync(root) !== root) throw new Error("owned_root_identity_invalid");
    rootIdentity = { dev: stat.dev, ino: stat.ino, uid: stat.uid };
    for (const directory of [paths.privateRoot, paths.evidenceRoot, paths.stageRoot]) mkdirImpl(directory, { mode: 0o700 });
    return { ok: true, ...paths, rootIdentity };
  } catch {
    const cleanupOk = created && rootIdentity
      ? removeExactOwnedRoot(root, rootIdentity, { fsImpl, beforeRemoval })
      : !fsImpl.existsSync(root);
    return { ok: false, ...paths, rootIdentity, cleanupOk };
  }
}

export function scheduleOwnedRunnerDeadline(child, { durationMs = PREVIEW_OPERATION.maxDurationMs,
  graceMs = PREVIEW_OPERATION.terminationGraceMs, killImpl = process.kill, setTimeoutImpl = setTimeout,
  clearTimeoutImpl = clearTimeout, verifyOwnedGroup = () => false, onForcedKill = () => {} } = {}) {
  let exited = Number.isInteger(child?.exitCode) || Boolean(child?.signalCode);
  let deadlineTimer = null;
  let killTimer = null;
  const onExit = () => {
    exited = true;
    if (deadlineTimer !== null) clearTimeoutImpl(deadlineTimer);
    if (killTimer !== null) clearTimeoutImpl(killTimer);
  };
  const onSpawn = () => {
    deadlineTimer = setTimeoutImpl(() => {
      if (exited) return;
      if (verifyOwnedGroup(child) !== true) return;
      try { killImpl(-child.pid, "SIGTERM"); } catch { /* owned process group may have exited */ }
      killTimer = setTimeoutImpl(() => {
        if (!exited) {
          if (verifyOwnedGroup(child) === true) {
            try { killImpl(-child.pid, "SIGKILL"); onForcedKill(); } catch { /* owned process group may have exited */ }
          }
        }
      }, graceMs);
      killTimer.unref?.();
    }, durationMs);
    deadlineTimer.unref?.();
  };
  child.once("spawn", onSpawn);
  child.once("exit", onExit);
  return () => {
    child.removeListener("spawn", onSpawn);
    child.removeListener("exit", onExit);
    if (deadlineTimer !== null) clearTimeoutImpl(deadlineTimer);
    if (killTimer !== null) clearTimeoutImpl(killTimer);
  };
}

export function projectLivePreviewHandoff(closeout, { runId, now = Date.now(), deadlineUtc } = {}) {
  if (previewReadinessDefects(closeout, { expectedRunId: runId, deliveryV6: true }).length) return null;
  const preview = closeout.preview;
  const parseObservedUtc = value => {
    const time = typeof value === "string" ? Date.parse(value) : NaN;
    return Number.isFinite(time) && new Date(time).toISOString() === value ? time : null;
  };
  const observed = parseObservedUtc(preview.liveObservedAtUtc);
  const producerExpiry = parseObservedUtc(preview.expiresAtUtc);
  const operationExpiry = parsePlanUtc(deadlineUtc);
  if (preview.phase !== "awaiting-human-media" || observed === null || producerExpiry === null
      || operationExpiry === null || !Number.isFinite(now) || observed > now || now - observed > 25_000) return null;
  const expiry = Math.min(producerExpiry, operationExpiry);
  if (expiry <= now || preview.workspaceLinks?.length !== 2) return null;
  let extensionId = null;
  for (const [i, link] of preview.workspaceLinks.entries()) {
    const match = typeof link === "string"
      && /^chrome-extension:\/\/([a-p]{32})\/workspace\.html#\/media\/tasks\/(media_task_[0-9a-f]{32})\/outline$/.exec(link);
    if (!match || match[2] !== preview.views[i]?.taskId || extensionId && extensionId !== match[1]) return null;
    extensionId = match[1];
  }
  return { workspaceLinks: [...preview.workspaceLinks], expiresAtUtc: new Date(expiry).toISOString(),
    stopMethod: "ask_operator_to_end_preview" };
}

function normalPreviewClose(preview) {
  return preview?.phase === "ended" && ["human-ended", "operator-ended", "expired"].includes(preview.endReason);
}

export function readBoundPreviewCloseout({ root, runId, stageRoot, allowLivePrimary = false, graphCustody = null,
  closeoutReader = readPreviewCloseout }) {
  const closeout = closeoutReader({ root: root, runId: runId, allowLivePrimary, graphCustody });
  closeout.primaryIdentityBinding = validatePrimaryReceiptIdentity({ root: root,
    runId: runId, closeout, previewObservation: allowLivePrimary });
  const accounting = readStageAccounting({ stageRoot, candidateRunId: runId });
  attachPreviewActionLedger(closeout, accounting);
  const ledgerTotals = accounting.totals;
  const secondaryView = closeout?.preview?.views?.[1];
  const secondary = closeout?.secondaryQualification;
  const primaryAttempts = closeout?.machine?.attempted?.attemptCount;
  const totalSyntheses = ledgerTotals?.candidate?.runtimeSynthesize;
  const expectedSecondaryAttempts = Number.isSafeInteger(primaryAttempts) && Number.isSafeInteger(totalSyntheses)
    ? totalSyntheses - primaryAttempts : null;
  const secondaryReceipt = readBoundSourceReceipt({ root: root, runId: runId, order: 6,
    bvid: PREVIEW_OPERATION.order6.bvid, taskId: secondary?.taskId,
    sourceIdentity: secondaryView?.sourceIdentity, taskRevision: secondaryView?.taskRevision,
    artifactSha256: secondaryView?.publication?.artifactSha256,
    disposition: secondaryView?.publication?.qualityStatus,
    requestCount: secondaryView?.publication?.requestCount,
    attemptCount: expectedSecondaryAttempts, previewObservation: true });
  closeout.secondaryIdentityBinding = secondaryReceipt !== null;
  closeout.secondaryAttemptCount = secondaryReceipt?.provider?.attempted?.attemptCount ?? null;
  return closeout;
}

export function waitForPreviewReady({ root, runId, child, readCloseout = readPreviewCloseout,
  deliveryV6 = false, deadlineUtc, now = () => Date.now(),
  onReady = () => {}, intervalMs = 1000, timeoutMs = PREVIEW_OPERATION.maxDurationMs,
  setIntervalImpl = setInterval, clearIntervalImpl = clearInterval } = {}) {
  return new Promise(resolve => {
    let settled = false;
    let timer = null;
    let deadline = null;
    const finish = result => {
      if (settled) return;
      settled = true;
      if (timer !== null) clearIntervalImpl(timer);
      if (deadline !== null) clearTimeout(deadline);
      child?.removeListener?.("exit", onExit);
      resolve(result);
    };
    const inspect = () => {
      if (Number.isInteger(child?.exitCode) || child?.signalCode) {
        onExit(child.exitCode, child.signalCode);
        return;
      }
      let closeout;
      try { closeout = readCloseout({ root, runId }); } catch { return; }
      if (Number.isInteger(child?.exitCode) || child?.signalCode) {
        onExit(child.exitCode, child.signalCode);
        return;
      }
      const defects = previewReadinessDefects(closeout, { expectedRunId: runId, deliveryV6 });
      const handoff = deliveryV6 ? projectLivePreviewHandoff(closeout, { runId, now: now(), deadlineUtc }) : null;
      if (deliveryV6 && !handoff) return;
      if (defects.length === 0) {
        const receipt = { ready: true, provisional: true, runId, stagePass: false, semanticReviewPerformed: false,
          sourceCount: 2, graphCompletions: 1, primaryRequests: closeout.machine.attempted.requestCount,
          primaryAttempts: closeout.machine.attempted.attemptCount,
          secondaryRequests: closeout.preview.views[1].publication.requestCount, defects: [], ...handoff };
        try { onReady(receipt); } finally { finish(receipt); }
      }
    };
    const onExit = (code, signal) => finish({ ready: false, runId, childExitObserved: true,
      exitCode: Number.isInteger(code) ? code : null, signal: typeof signal === "string" ? signal : null,
      stagePass: false, defects: ["runner_exited_before_preview_ready"] });
    timer = setIntervalImpl(inspect, intervalMs);
    child?.once?.("exit", onExit);
    deadline = setTimeout(() => finish({ ready: false, runId, childExitObserved: false,
      stagePass: false, defects: ["preview_readiness_deadline"] }), timeoutMs);
    inspect();
    if (Number.isInteger(child?.exitCode) || child?.signalCode) onExit(child.exitCode, child.signalCode);
  });
}

export function removeExactOwnedRoot(ownedRoot, expectedIdentity, {
  fsImpl = fs, beforeRemoval = () => true, onRetainedTombstone = () => {}, alreadyQuarantined = false,
  quarantineId = randomUUID(),
} = {}) {
  let tombstone = null;
  try {
    const resolved = path.resolve(ownedRoot);
    if (!expectedIdentity || !Number.isSafeInteger(expectedIdentity.dev)
        || !Number.isSafeInteger(expectedIdentity.ino) || expectedIdentity.uid !== process.getuid()
        || path.dirname(resolved) !== fsImpl.realpathSync(os.tmpdir())) return false;
    const before = fsImpl.lstatSync(resolved);
    if (!before.isDirectory() || before.isSymbolicLink() || before.uid !== expectedIdentity.uid
        || before.dev !== expectedIdentity.dev || before.ino !== expectedIdentity.ino
        || fsImpl.realpathSync(resolved) !== resolved) return false;
    if (alreadyQuarantined) {
      if (beforeRemoval() !== true) return false;
      fsImpl.rmSync(resolved, { recursive: true, force: false });
      return !fsImpl.existsSync(resolved) && beforeRemoval() === true;
    }
    if (!/^(?:[a-f0-9-]{36}|[a-f0-9]{64})$/.test(quarantineId)) return false;
    const target = path.join(path.dirname(resolved), `.${path.basename(resolved)}.cleanup-${quarantineId}`);
    if (beforeRemoval() !== true || fsImpl.existsSync(target)) return false;
    tombstone = target;
    fsImpl.renameSync(resolved, tombstone);
    const moved = fsImpl.lstatSync(tombstone);
    const sameOwnedDirectory = moved.isDirectory() && !moved.isSymbolicLink()
      && moved.uid === expectedIdentity.uid && moved.dev === expectedIdentity.dev
      && moved.ino === expectedIdentity.ino && fsImpl.realpathSync(tombstone) === tombstone;
    if (!sameOwnedDirectory || beforeRemoval() !== true) {
      if (!fsImpl.existsSync(resolved)) fsImpl.renameSync(tombstone, resolved);
      return false;
    }
    fsImpl.rmSync(tombstone, { recursive: true, force: false });
    return !fsImpl.existsSync(resolved) && !fsImpl.existsSync(tombstone) && beforeRemoval() === true;
  } catch {
    if (tombstone) {
      try {
        const retained = fsImpl.lstatSync(tombstone);
        if (retained.isDirectory() && !retained.isSymbolicLink()
            && retained.uid === expectedIdentity.uid && retained.dev === expectedIdentity.dev
            && retained.ino === expectedIdentity.ino && fsImpl.realpathSync(tombstone) === tombstone) {
          onRetainedTombstone(path.basename(tombstone));
        }
      } catch { /* no second path is authorized without exact identity */ }
    }
    return false;
  }
}

export function previewRootRemovalAllowed({ browserScratchCleanupOk, runnerOwnershipVerified, terminalObserved,
  runnerDispatched = true, preflightCustody = "not_dispatched", grantsConsumed = false } = {}) {
  return browserScratchCleanupOk === true
    && ["not_dispatched", "terminal_proved"].includes(preflightCustody)
    && !(grantsConsumed && !runnerDispatched)
    && (!runnerDispatched || runnerOwnershipVerified === true && terminalObserved === true);
}

export function runnerCloseoutCustodyProved({ child, monitor, sequencerExit, phaseClosed }) {
  if (phaseClosed !== true || monitor?.runnerIdentityDrifted === true
      || sequencerExit?.exitObserved !== true || sequencerExit.terminalUnconfirmed === true
      || sequencerExit.timedOut === true || !child) return false;
  const code = Number.isInteger(child.exitCode) ? child.exitCode : null;
  const signal = typeof child.signalCode === "string" && child.signalCode ? child.signalCode : null;
  if ((code === null) === (signal === null) || sequencerExit.code !== code || sequencerExit.signal !== signal) return false;
  return (monitor?.facts?.terminalObserved === true && monitor.facts.runnerOwnershipVerified === true)
    || (monitor?.runnerExitWindow === true && VERIFIED_RUNNER_EXIT_WINDOWS.get(monitor) === child);
}

export function bindPreviewController(processState = process) {
  const parentPid = processState.ppid;
  const hasIpc = Boolean(processState.channel);
  return () => parentPid > 1 && processState.ppid === parentPid
    && hasIpc && processState.connected === true;
}

export function stopActivePreviewChild({ child, activeRunnerChild, runnerStopOwner, preflightCustody, preflightOwner }, reason) {
  if (child && child === activeRunnerChild) return runnerStopOwner?.request(reason);
  if (preflightCustody === "dispatched") preflightOwner.stop();
  return null;
}

export const PREVIEW_BRIDGE_PLAN_ENV = "NAVIA_HPREVIEW_BRIDGE_PLAN_SHA256";

export function ownedPtyControllerParent(parentPid, root, { fsImpl = fs, procRoot = "/proc",
  node = process.execPath, bridge } = {}) {
  try {
    if (!Number.isSafeInteger(parentPid) || parentPid <= 1) return false;
    const parent = path.join(procRoot, String(parentPid));
    const descriptor = path.join(parent, "fd", "0");
    const argv = fsImpl.readFileSync(path.join(parent, "cmdline"), "utf8").split("\0");
    return argv.length === 4 && [node, path.basename(node)].includes(argv[0])
      && argv[1] === bridge && argv[2] === root && argv[3] === ""
      && fsImpl.realpathSync(path.join(parent, "exe")) === fsImpl.realpathSync(node)
      && /^\/dev\/pts\/\d+$/.test(fsImpl.readlinkSync(descriptor)) && fsImpl.statSync(descriptor).isCharacterDevice();
  } catch { return false; }
}

export function reviewedPreviewBridge({ repositoryRoot, operation, ownedRoot, planSha256,
  processState = process, fsImpl = fs, procRoot = "/proc" }) {
  try {
    const relative = "scripts/stage_b_b5_3/bounded_human_preview_bridge.mjs";
    const binding = operation.launcherBinding;
    if (binding?.profile !== PREVIEW_BRIDGE_PROFILE || binding?.entrypoint !== relative
        || Object.keys(binding).length !== 4
        || !processState.connected || processState.ppid <= 1) return false;
    const entrypoint = resolveRepositoryFile(repositoryRoot, relative);
    const parent = path.join(procRoot, String(processState.ppid));
    const argv = fsImpl.readFileSync(path.join(parent, "cmdline"), "utf8").split("\0");
    if (argv.at(-1) === "") argv.pop();
    const root = `--owned-root=${ownedRoot}`;
    const node = processState.execPath;
    if (entrypoint === null || sha256(fsImpl.readFileSync(entrypoint)) !== binding.entrypointSha256
        || fsImpl.realpathSync(path.join(parent, "exe")) !== fsImpl.realpathSync(node)
        || !isDeepStrictEqual(argv, [node, entrypoint, "--supervisor", root])) return false;
    const inheritedPlan = processState.env[PREVIEW_BRIDGE_PLAN_ENV];
    if (!requiresOwnedPreviewPty(operation)) return !inheritedPlan;
    if (!/^[a-f0-9]{64}$/.test(planSha256) || inheritedPlan !== planSha256) return false;
    const controller = /^PPid:\s+(\d+)$/m.exec(fsImpl.readFileSync(path.join(parent, "status"), "utf8"));
    return ownedPtyControllerParent(Number(controller?.[1]), root, { fsImpl, procRoot, node, bridge: entrypoint });
  } catch { return false; }
}

export function createOwnedPreviewPreflight({ stopAt, cleanupBy, disposeBy = cleanupBy, now = () => Date.now(),
  spawnPreflight = spawnProductionPreflight, schedule = setTimeout, cancel = clearTimeout } = {}) {
  let child = null, stopRequested = false, stopSent = false, used = false;
  const stop = () => {
    stopRequested = true;
    if (!child || stopSent || Number.isInteger(child.exitCode) || child.signalCode) return;
    stopSent = true;
    if (child.connected) { try { child.disconnect(); } catch { /* exact channel already closed */ } }
    try { child.kill("SIGTERM"); } catch { /* only the exact retained child */ }
  };
  return {
    stop,
    async run(options) {
      if (used) throw new Error("preview preflight owner already used");
      if (![stopAt, cleanupBy, disposeBy].every(Number.isFinite)
          || cleanupBy < stopAt || disposeBy < cleanupBy) {
        return { ok: false, dispatchRefused: true, receipt: null, exitCode: null,
          code: CANDIDATE_FLOW_FAILURE.PREFLIGHT, reason: "preflight_deadlines_invalid" };
      }
      used = true;
      let stopTimer, cleanupTimer, disposalTimer;
      let cleanupDeadlineReached = false;
      const deadline = new Promise(resolve => {
        stopTimer = schedule(stop, Math.max(0, stopAt - now()));
        cleanupTimer = schedule(() => {
          cleanupDeadlineReached = true;
          stop();
        }, Math.max(0, cleanupBy - now()));
        disposalTimer = schedule(() => {
          stop();
          // No late terminal before disposal: release only the waits on the
          // retained child, without declaring its Runtime clean.
          child?.stdout?.destroy?.();
          child?.stderr?.destroy?.();
          if (child?.connected) { try { child.disconnect(); } catch { /* exact channel already closed */ } }
          child?.unref?.();
          resolve({ ok: false, childExitObserved: false, receipt: null, exitCode: null,
            code: CANDIDATE_FLOW_FAILURE.PREFLIGHT });
        }, Math.max(0, disposeBy - now()));
      });
      try {
        const result = await Promise.race([deadline, spawnPreflight({ ...options, onChild: ownedChild => {
          child = ownedChild;
          try { options.onChild?.(child); } finally { if (stopRequested) stop(); }
        } })]);
        return cleanupDeadlineReached || now() >= cleanupBy
          ? { ...result, ok: false, code: CANDIDATE_FLOW_FAILURE.PREFLIGHT } : result;
      } finally {
        cancel(stopTimer);
        cancel(cleanupTimer);
        cancel(disposalTimer);
      }
    },
  };
}

export function createBoundPlanPreflight(operation, options = {}) {
  const limits = operation?.limits;
  const [latestStart, sessionStop, cleanupBy, deleteBy] = [limits?.latestAdmissibleStartAtUtc,
    limits?.sessionStopAtUtc, limits?.parentCleanupDeadlineUtc, operation?.deleteByUtc]
    .map(value => parsePlanUtc(value)?.getTime() ?? null);
  if (![latestStart, sessionStop, cleanupBy, deleteBy].every(Number.isFinite)
      || latestStart >= sessionStop || sessionStop > cleanupBy || cleanupBy > deleteBy) return null;
  return { latestStart, sessionStop, cleanupBy, deleteBy,
    preflightOwner: createOwnedPreviewPreflight({ ...options, stopAt: sessionStop, cleanupBy, disposeBy: deleteBy }) };
}

export const PREVIEW_CONTROL_PHASES = Object.freeze(["attempt_reserved", "owned_root_created", "prepared",
  "entering_preflight", "preflight_child_owned", "runner_child_owned"]);
export const PREVIEW_CONTROL_PHASE_FD = 5;

function writePreviewControlPhase(runId, phase) {
  if (!PREVIEW_CONTROL_PHASES.includes(phase)) return;
  try {
    fs.writeSync(PREVIEW_CONTROL_PHASE_FD, `${JSON.stringify({ runId, phase })}\n`);
  } catch { /* lifecycle ownership stays with the operator */ }
}

function waitForOwnedChildExit(child, timeoutMs = 90_000) {
  if (!child || Number.isInteger(child.exitCode) || child.signalCode) return Promise.resolve(true);
  return new Promise(resolve => {
    let done = false;
    const finish = value => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      child.removeListener("exit", onExit);
      resolve(value);
    };
    const onExit = () => finish(true);
    const timer = setTimeout(() => finish(Number.isInteger(child.exitCode) || Boolean(child.signalCode)), timeoutMs);
    child.once("exit", onExit);
    if (Number.isInteger(child.exitCode) || child.signalCode) onExit();
  });
}

async function stopExactOwnedRunner(child, { runId, procRoot = "/proc", readFileImpl = fs.readFileSync,
  killImpl = process.kill, expectedParentPid = process.pid } = {}) {
  if (!child || Number.isInteger(child.exitCode) || child.signalCode) return true;
  if (!Number.isInteger(child.pid) || child.pid <= 0) return false;
  if (!verifyOwnedRunnerProcess(child.pid, runId, { procRoot, readFileImpl, expectedParentPid })) return false;
  try { killImpl(-child.pid, "SIGTERM"); } catch { /* verified run-bound group may have exited */ }
  if (await waitForOwnedChildExit(child, PREVIEW_OPERATION.terminationGraceMs)) return true;
  if (!verifyOwnedRunnerProcess(child.pid, runId, { procRoot, readFileImpl, expectedParentPid })) return false;
  try { killImpl(-child.pid, "SIGKILL"); } catch { /* verified run-bound group may have exited */ }
  await waitForOwnedChildExit(child, 10_000);
  return false;
}

export async function monitorCompletePreviewWindow({ child, readCloseout, intervalMs = 250,
  deliveryV6 = false, deadlineUtc, emittedHandoff,
  graceMs = PREVIEW_OPERATION.terminationGraceMs, killImpl = process.kill,
  runId, procRoot = "/proc", readFileImpl = fs.readFileSync,
  expectedParentPid = process.pid,
  requestStop = null,
  verifyOwnedGroup = (pid, id) => verifyOwnedRunnerProcess(pid, id, { procRoot, readFileImpl, expectedParentPid }) !== null,
  maximumWaitMs = PREVIEW_OPERATION.maxDurationMs + PREVIEW_OPERATION.terminationGraceMs + 10_000,
  deadlineMonotonicMs = null, now = () => Date.now(), monotonicNow = () => performance.now(),
  sleep = ms => new Promise(resolve => setTimeout(resolve, ms)) } = {}) {
  const startedAt = now();
  const matchesHandoff = preview => {
    const expiry = Date.parse(preview?.expiresAtUtc);
    const deadline = parsePlanUtc(deadlineUtc);
    return Boolean(emittedHandoff && deadline !== null && Number.isFinite(expiry)
      && isDeepStrictEqual(preview?.workspaceLinks, emittedHandoff.workspaceLinks)
      && new Date(Math.min(expiry, deadline)).toISOString() === emittedHandoff.expiresAtUtc);
  };
  const validClose = closeout => matchesHandoff(closeout?.preview)
    && normalPreviewClose(closeout.preview)
    && previewReadinessDefects(closeout, { historical: true, expectedRunId: runId, deliveryV6 }).length === 0;
  while (!Number.isInteger(child?.exitCode) && !child?.signalCode) {
    if ((Number.isFinite(deadlineMonotonicMs) && monotonicNow() >= deadlineMonotonicMs)
        || (!Number.isFinite(deadlineMonotonicMs) && now() - startedAt >= maximumWaitMs)) {
      return { intact: false, exitObserved: false, ownershipVerified: false, deadlineExceeded: true };
    }
    let closeout;
    try { closeout = readCloseout(); } catch { closeout = null; }
    const preview = closeout?.preview;
    const graceAtExpiry = deliveryV6 && preview?.phase === "awaiting-human-media"
      && Number.isFinite(Date.parse(preview.expiresAtUtc)) && parsePlanUtc(deadlineUtc) !== null
      && now() >= Math.min(Date.parse(preview.expiresAtUtc), parsePlanUtc(deadlineUtc));
    const closingNormally = deliveryV6 && (normalPreviewClose(preview)
      || preview?.phase === "closing" && ["human-ended", "operator-ended", "expired"].includes(preview.endReason));
    if ((closingNormally || graceAtExpiry) && matchesHandoff(preview)
        && previewReadinessDefects(closeout, { historical: true, expectedRunId: runId, deliveryV6 }).length === 0) {
      await sleep(intervalMs);
      continue;
    }
    const intact = deliveryV6 ? matchesHandoff(preview)
      && projectLivePreviewHandoff(closeout, { runId, now: now(), deadlineUtc }) !== null
      : preview?.primaryFullReady === true && preview?.secondaryCoreReady === true
        && preview?.pairReady === true && preview?.completeMediaFeedbackReady === true;
    if (!intact) {
      if (typeof requestStop === "function") {
        const stopped = await requestStop("preview_integrity_lost");
        return { intact: false, exitObserved: stopped.terminalObserved === true,
          ownershipVerified: stopped.runnerOwnershipVerified === true };
      }
      if (Number.isInteger(child?.pid) && child.pid > 0) {
        if (verifyOwnedGroup(child.pid, runId) !== true) {
          return { intact: false, exitObserved: Number.isInteger(child?.exitCode) || Boolean(child?.signalCode), ownershipVerified: false };
        }
        try { killImpl(-child.pid, "SIGTERM"); } catch { /* verified run-bound group may have exited */ }
        if (!await waitForOwnedChildExit(child, graceMs)) {
          if (verifyOwnedGroup(child.pid, runId) !== true) {
            return { intact: false, exitObserved: false, ownershipVerified: false };
          }
          try { killImpl(-child.pid, "SIGKILL"); } catch { /* verified run-bound group may have exited */ }
          await waitForOwnedChildExit(child, 10_000);
        }
      }
      return { intact: false, exitObserved: Number.isInteger(child?.exitCode) || Boolean(child?.signalCode), ownershipVerified: true };
    }
    await sleep(intervalMs);
  }
  let intact = !deliveryV6;
  if (deliveryV6 && child.exitCode === 0) {
    try { intact = validClose(readCloseout()); } catch { /* Missing final observation. */ }
  }
  return { intact, exitObserved: true };
}

export function narrowAuthorizationGrants({ stageRoot, authorizationId, runId, onConsumed = () => {} }) {
  const identities = FROZEN_SIX.map(row => ({ order: String(row.order), bvid: row.bvid }));
  if (typeof authorizationId !== "string" || !authorizationId.trim()) {
    return { ok: false, code: PREVIEW_OPERATION_FAILURE.AUTHORIZATION };
  }
  const digest = authorizationDigest(authorizationId);
  const { consumedDirectory, grantDirectory } = authorizationPaths({ stageRoot });
  const markerPath = path.join(consumedDirectory, `${digest}.consumed`);
  let issued;
  try {
    issued = consumeAuthorization({ stageRoot, authorizationId, runId,
      registrySha256: ACTIVE_REGISTRY_SHA256, identities });
  } catch { /* A marker can already exist even when a later grant write failed. */ }
  if (!issued?.ok || issued.grants.length !== 6) {
    try {
      fs.lstatSync(markerPath);
      onConsumed({ digest });
    } catch (error) {
      if (error?.code !== "ENOENT") onConsumed({ digest, uncertain: true });
    }
    return { ok: false, code: PREVIEW_OPERATION_FAILURE.AUTHORIZATION };
  }
  onConsumed({ digest });
  const markerBefore = fs.readFileSync(markerPath);
  const marker = JSON.parse(markerBefore.toString("utf8"));
  const selected = new Map(issued.grants.filter(row => ["5", "6"].includes(String(row.order)))
    .map(row => [String(row.order), row]));
  for (const order of ["1", "2", "3", "4"]) {
    const grant = issued.grants.find(row => String(row.order) === order);
    if (!grant) return { ok: false, code: PREVIEW_OPERATION_FAILURE.GRANTS };
    fs.unlinkSync(path.join(grantDirectory, `${grant.grantId}.grant.json`));
    if (fs.existsSync(path.join(grantDirectory, `${grant.grantId}.grant.json`))) {
      return { ok: false, code: PREVIEW_OPERATION_FAILURE.GRANTS };
    }
  }
  if (!markerBefore.equals(fs.readFileSync(markerPath)) || marker.grants.length !== 6
      || selected.size !== 2) return { ok: false, code: PREVIEW_OPERATION_FAILURE.GRANTS };
  for (const [order, bvid] of [["5", PREVIEW_OPERATION.order5.bvid], ["6", PREVIEW_OPERATION.order6.bvid]]) {
    const issuedGrant = selected.get(order);
    const grantPath = path.join(grantDirectory, `${issuedGrant.grantId}.grant.json`);
    const grant = readJson(grantPath);
    const markerEntry = marker.grants.find(row => String(row.order) === order);
    if (grant.order !== order || grant.bvid !== bvid || grant.runId !== runId
        || grant.registrySha256 !== ACTIVE_REGISTRY_SHA256
        || grant.grantDigest !== grantDigest(grant)
        || issuedGrant.grantId !== childGrantId({ authorizationDigest: issued.digest, runId, order, bvid })
        || markerEntry?.grantId !== issuedGrant.grantId || markerEntry?.grantDigest !== grant.grantDigest) {
      return { ok: false, code: PREVIEW_OPERATION_FAILURE.GRANTS };
    }
  }
  return { ok: true, digest: issued.digest, primary: selected.get("5"), secondary: selected.get("6"),
    markerSha256: sha256(markerBefore) };
}

export function launchBoundedRunner({ snapshotRoot, environment, evidenceRoot, runId, authorizationId,
  stageRoot, batch, onChild, onGrantsConsumed = () => {}, notAfterUtc = null,
  now = () => Date.now(), admissionOpen = () => true, takePreviewCookies = null, spawnImpl = spawn,
  delegated = false, browserCloseStopAt = null }) {
  const notAfterMs = typeof notAfterUtc === "string" ? Date.parse(notAfterUtc) : null;
  const mayStart = () => admissionOpen() && (notAfterMs === null || Number.isFinite(notAfterMs) && now() < notAfterMs);
  if (!mayStart()) {
    return { ok: false, child: null, code: PREVIEW_OPERATION_FAILURE.RUNNER };
  }
  const grants = narrowAuthorizationGrants({ stageRoot, authorizationId, runId, onConsumed: onGrantsConsumed });
  if (!grants.ok) return { ok: false, child: null, code: grants.code };
  if (!mayStart()) {
    return { ok: false, child: null, code: PREVIEW_OPERATION_FAILURE.RUNNER,
      grantsConsumed: true };
  }
  const childId = browserScratchChildId({ kind: "source", order: "5", bvid: PREVIEW_OPERATION.order5.bvid });
  const runnerEnvironment = scratchChildEnvironment({ batch, childId, environment: {
    ...withoutCookieFileInputs(environment),
    NAVIA_CORE_PREVIEW_ADDITIONAL_GRANT: JSON.stringify({
      grantId: grants.secondary.grantId,
      authorizationDigest: grants.digest,
    }),
  } });
  runnerEnvironment.NAVIA_B6_DISPLAY_MODE = "v2";
  delete runnerEnvironment[PREVIEW_BROWSER_CLOSE_STOP_ENV];
  if (Number.isSafeInteger(browserCloseStopAt)) {
    runnerEnvironment[PREVIEW_BROWSER_CLOSE_STOP_ENV] = String(browserCloseStopAt);
  }
  delete runnerEnvironment.NAVIA_HPREVIEW_DELEGATION_REQUIRED;
  if (delegated) runnerEnvironment.NAVIA_HPREVIEW_DELEGATION_REQUIRED =
    delegated === true ? DELEGATED_GRAPH_APPROVAL.profile : delegated.profile;
  const script = path.join(snapshotRoot, "scripts/stage_b_b5_3/run_one_bvid.mjs");
  const args = [script, `--order=5`, `--bvid=${PREVIEW_OPERATION.order5.bvid}`,
    `--run-id=${runId}`, `--evidence-root=${path.resolve(evidenceRoot)}`,
    `--grant-id=${grants.primary.grantId}`, `--authorization-digest=${grants.digest}`,
    "--human-preview=1", "--human-preview-scope=full_primary_core_secondary",
    "--core-preview-additional-order=6", "--display-mode=v2"];
  if (!mayStart()) {
    return { ok: false, child: null, code: PREVIEW_OPERATION_FAILURE.RUNNER,
      grantsConsumed: true };
  }
  const child = spawnImpl(process.execPath, args, { cwd: snapshotRoot, env: runnerEnvironment,
    detached: true, stdio: takePreviewCookies ? ["inherit", "inherit", "inherit", "ipc"] : "inherit" });
  if (!child || !Number.isInteger(child.pid) || child.pid <= 0) {
    child?.once("error", () => {});
    return { ok: false, child: null, code: PREVIEW_OPERATION_FAILURE.RUNNER };
  }
  const revokeCookieInput = takePreviewCookies ? servePreviewCookieInput(child, {
    phase: "runner", runId, grantId: grants.primary.grantId, take: takePreviewCookies, maySend: mayStart,
    requestDeadlineMs: notAfterMs, now,
    onOutcome: code => { if (code !== "HPREVIEW_COOKIE_SENDER_SENT") process.stderr.write(code + "\n"); },
  }) : null;
  OWNED_RUNNER_SPAWNS.set(child, { pid: child.pid, runId, argv: Object.freeze([...args]), detached: true, revokeCookieInput });
  if (typeof onChild === "function") onChild(child);
  return { ok: true, child, code: null, grants: { markerSha256: grants.markerSha256,
    retainedOrders: ["5", "6"], revokedOrders: ["1", "2", "3", "4"] } };
}

export async function executeBoundedHumanPreviewOperation({
  repoRoot,
  ownedRoot,
  controlPath,
  planPath,
  reviewPath,
  environment = process.env,
  spawnImpl = spawn,
  flowRunner = runOfficialCandidateFlow,
  statfsImpl = fs.statfsSync,
  resourceSupervisor = superviseRunnerResources,
  now = () => Date.now(),
  controllerAttached = null,
  onControlPhase = () => {},
  onPreviewReady = receipt => process.stdout.write(`${JSON.stringify({ event: "H_PREVIEW_WINDOW_OPEN", ...receipt })}\n`),
  closeoutReader = readPreviewCloseout,
} = {}) {
  const root = path.resolve(repoRoot ?? process.cwd());
  const controlBytes = fs.readFileSync(controlPath);
  const control = JSON.parse(controlBytes);
  const gateCheck = validatePreviewOperationAdmission({ control });
  if (!gateCheck.ok && gateCheck.code === PREVIEW_OPERATION_FAILURE.GATE) {
    return { ok: false, exitCode: 1, failureCode: gateCheck.code,
      actions: { authorization: 0, browser: 0, provider: 0, media: 0 } };
  }
  planPath ??= control?.nextClaudeCodeGate?.operationPlanPath;
  reviewPath ??= control?.nextClaudeCodeGate?.operationReviewPath;
  if (!validOperationPlanPath(planPath, "reviewed")
      || !validOperationPlanPath(reviewPath, "independent-review")) {
    return { ok: false, exitCode: 1, failureCode: PREVIEW_OPERATION_FAILURE.PLAN,
      actions: { authorization: 0, browser: 0, provider: 0, media: 0 } };
  }
  const planBytes = fs.readFileSync(path.resolve(root, planPath));
  const reviewBytes = fs.readFileSync(path.resolve(root, reviewPath));
  const plan = JSON.parse(planBytes);
  const review = JSON.parse(reviewBytes);
  if (isMountedStandingSuccessor(plan.previewOperation)) {
    try { for (const bytes of [controlBytes, planBytes, reviewBytes]) parseStrictJson(bytes); }
    catch { return { ok: false, exitCode: 1, failureCode: PREVIEW_OPERATION_FAILURE.PLAN,
      actions: { authorization: 0, browser: 0, provider: 0, media: 0 } }; }
  }
  const admission = validatePreviewOperationAdmission({ control,
    plan, planBytes: planBytes.toString("utf8"),
    review, reviewBytes: reviewBytes.toString("utf8"), planPath, reviewPath,
    now: new Date(now()) });
  if (!admission.ok) return { ok: false, exitCode: 1, failureCode: admission.code, actions: { authorization: 0, browser: 0, provider: 0, media: 0 } };
  const sourceFreeze = validatePreviewSourceFreeze({ plan, repositoryRoot: root });
  if (!sourceFreeze.ok) return { ok: false, exitCode: 1, failureCode: sourceFreeze.code,
    actions: { authorization: 0, browser: 0, provider: 0, media: 0 } };
  const browserIdentity = validatePlaywrightBrowserIdentity({ repositoryRoot: root, plan, environment });
  if (!browserIdentity.ok) return { ok: false, exitCode: 1, failureCode: PREVIEW_OPERATION_FAILURE.BROWSER_IDENTITY,
    actions: { authorization: 0, browser: 0, provider: 0, media: 0 } };
  const operation = plan.previewOperation;
  if (Object.hasOwn(environment, "NAVIA_PREVIEW_STRICT_GRAPH_SCOPE")) {
    return { ok: false, exitCode: 1, failureCode: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE,
      actions: { authorization: 0, browser: 0, provider: 0, media: 0 } };
  }
  if ((isV94Successor(operation) || isV95Successor(operation) || isV96Successor(operation) || usesStrictGraphRoute(operation))
      && Object.hasOwn(environment, "NAVIA_CONCEPT_GRAPH_CONTRACT_ROOT")) {
    return { ok: false, exitCode: 1, failureCode: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE,
      actions: { authorization: 0, browser: 0, provider: 0, media: 0 } };
  }
  if (isV96Successor(operation) && (Object.hasOwn(environment, "NAVIA_RUNTIME_PYTHON")
      || Object.hasOwn(environment, NODE_ROW_RUNTIME_STARTUP_ENV))) {
    return { ok: false, exitCode: 1, failureCode: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE,
      actions: { authorization: 0, browser: 0, provider: 0, media: 0 } };
  }
  const stagePacketPin = isMountedStandingSuccessor(operation) ? readV79StagePacketPin(root, control) : null;
  const delegated = exactGraphDelegation(operation, control.nextClaudeCodeGate);
  if (delegated && !readDelegatedGraphAuthority({ repositoryRoot: root, runId: operation.runId,
    credentialPath: environment.NAVIA_HPREVIEW_STRICT_GRAPH_KEY_FILE, now: new Date(now()) })) {
    return { ok: false, exitCode: 1, failureCode: PREVIEW_OPERATION_FAILURE.REVIEW,
      actions: { authorization: 0, browser: 0, provider: 0, media: 0 } };
  }
  const attached = controllerAttached ?? bindPreviewController();
  const browserTransport = resolveBrowserTransportAuthority({ environment, platform: process.platform });
  if (!reviewedPreviewBridge({ repositoryRoot: root, operation, ownedRoot, planSha256: admission.planSha256 })
      || !browserTransport.ok || browserTransport.authority?.transportClass !== "linux_playwright"
      || browserTransport.authority?.scratchRequired !== false) {
    return { ok: false, exitCode: 1, failureCode: PREVIEW_OPERATION_FAILURE.PLAN,
      actions: { authorization: 0, browser: 0, provider: 0, media: 0 } };
  }
  const timing = createBoundPlanPreflight(operation, { now });
  if (!timing) return { ok: false, exitCode: 1, failureCode: PREVIEW_OPERATION_FAILURE.PLAN,
    actions: { authorization: 0, browser: 0, provider: 0, media: 0 } };
  const { latestStart, sessionStop, cleanupBy, deleteBy, preflightOwner } = timing;
  const beforeStartCutoff = () => latestStart !== null && now() < latestStart && attached();
  const qualificationStillBound = () => !isPostV74Profile(operation) || validatePostV74CandidateQualification({
    repositoryRoot: root, operation, nowMs: now(), checkMount: false,
  });
  if (!previewTerminalTargetIsFresh(root, operation.runId)) {
    return { ok: false, exitCode: 1, failureCode: PREVIEW_OPERATION_FAILURE.PLAN,
      actions: { authorization: 0, browser: 0, provider: 0, media: 0 } };
  }
  const initialCheck = checkDiskReserve(path.dirname(path.resolve(ownedRoot)), {
    statfsImpl, minimumFreeBytes: PREVIEW_OPERATION.minimumPrelaunchBytes,
  });
  const initialAvailableBytes = initialCheck.availableBytes;
  if (!initialCheck.ok) {
    return { ok: false, exitCode: 1, failureCode: PREVIEW_OPERATION_FAILURE.DISK_RESERVE,
      resourceFacts: { availableBytes: initialAvailableBytes, minimumFreeBytes: initialCheck.minimumFreeBytes },
      actions: { authorization: 0, browser: 0, provider: 0, media: 0 } };
  }
  if (!validateFreshOwnedRoot({ ownedRoot, repositoryRoot: root })) {
    return { ok: false, exitCode: 1, failureCode: PREVIEW_OPERATION_FAILURE.ROOT, actions: { authorization: 0, browser: 0, provider: 0, media: 0 } };
  }
  if (path.basename(path.resolve(ownedRoot)) !== operation.rootBinding?.basename
      || (shortRootApproval(delegated) && !routeAShortRootSocketFits(path.resolve(ownedRoot)))
      || operation.limits?.sessionMaximumMilliseconds !== PREVIEW_OPERATION.maxDurationMs
      || !planWindowIsCurrent(plan, new Date(now())) || !beforeStartCutoff()) {
    return { ok: false, exitCode: 1, failureCode: PREVIEW_OPERATION_FAILURE.PLAN,
      actions: { authorization: 0, browser: 0, provider: 0, media: 0 } };
  }
  let standingReserved = false, envelopeReserved = false;
  const closeUnstartedStandingReservation = cleanupProved => {
    if ((!standingReserved && !envelopeReserved) || cleanupProved !== true) return false;
    try { fs.lstatSync(path.resolve(ownedRoot)); return false; }
    catch (error) { if (error?.code !== "ENOENT") return false; }
    return writePublicStandingReservationCloseout({
      schemaVersion: "navia-hpreview-reservation-closeout/v1", runId: operation.runId,
      planSha256: admission.planSha256, failureCode: STANDING_RESERVED_NO_DISPATCH,
      preflightDispatched: false, runnerDispatched: false, ownedRootAbsent: true, finishedAtUtc: new Date(now()).toISOString(),
    }, { repositoryRoot: root }).ok;
  };
  const previousCloseoutVerified = operation.authoritySpend === undefined && isStandingApproval(delegated)
    && verifyStandingPredecessor(root, plan, now());
  const envelope = control.previewStandingAuthority;
  const spend = operation.authoritySpend;
  let authority = null;
  const authorityStillBound = (read = binding => readStandingEvidence(root, binding)) => {
    if (envelope === undefined && spend === undefined) return true;
    try {
      const current = parseStrictJson(fs.readFileSync(controlPath));
      return current.coordinate?.state === "bounded_preview_operation"
        && isDeepStrictEqual(current.nextClaudeCodeGate, control.nextClaudeCodeGate)
        && isDeepStrictEqual(current.previewStandingAuthority, envelope)
        && isDeepStrictEqual(current.v76DualPreviewCloseout, control.v76DualPreviewCloseout)
        && (!isV78SecondDual(operation) || v78SuccessorControlMatches(current, control, operation.mappingMaterialCorrection))
        && (!isMountedStandingSuccessor(operation) || (stagePacketPin !== null && stagePacketPin === readV79StagePacketPin(root, current)
          && v79SuccessorControlMatches(current, control, isV80Successor(operation), isV81Successor(operation),
            isV82Successor(operation), isV83Successor(operation), isV84Successor(operation), isV85Successor(operation), isV86Successor(operation), isV87Successor(operation), isV88Successor(operation), isV89Successor(operation), isV90Successor(operation), isV91Successor(operation), isV92Successor(operation), isV93Successor(operation), isV94Successor(operation), isV95Successor(operation), isV96Successor(operation), isV97Successor(operation), isV98Successor(operation), isV99Successor(operation), isV100Successor(operation), isV101Successor(operation), isV102Successor(operation), isV103Successor(operation), isV104Successor(operation), isV105Successor(operation), isV106Successor(operation), isV107Successor(operation), isV108Successor(operation)))
          && read({ path: planPath, sha256: admission.planSha256 }) !== null
          && read({ path: reviewPath, sha256: admission.reviewSha256 }) !== null
          && (!isV105Successor(operation) || read(operation.postV105StaticAdmission) !== null)
          && (!isV106Successor(operation) || read(operation.postV106StaticAdmission) !== null)
          && (!isV107Successor(operation) || read(operation.postV107StaticAdmission) !== null)
          && (!isV108Successor(operation) || read(operation.postV108StaticAdmission) !== null))
        && isDeepStrictEqual(current.activePreflightSuccessorAuthorization, control.activePreflightSuccessorAuthorization)
        && read(envelope.envelope) !== null && read(envelope.approval) !== null;
    } catch { return false; }
  };
  const getAuthority = (nowMs = now(), read = binding => readStandingEvidence(root, binding), captureReadback) =>
    evaluateStandingDualAuthority({ repositoryRoot: root, control, plan, planSha256: admission.planSha256, nowMs, read, captureReadback });
  if (envelope !== undefined || spend !== undefined) {
    const bound = getAuthority();
    if (!bound) {
      return { ok: false, exitCode: 1, failureCode: PREVIEW_OPERATION_FAILURE.AUTHORIZATION,
        actions: { authorization: 0, browser: 0, provider: 0, media: 0 } };
    }
    if ((isV100Successor(operation) || isV101Successor(operation) || isV102Successor(operation) || isV103Successor(operation) || isV104Successor(operation) || isV105Successor(operation) || isV106Successor(operation) || isV107Successor(operation) || isV108Successor(operation))
        && Object.keys(sourceFreeze.contractSnapshotPins).length !== bound.snapshotPinProof?.contractFileCount) {
      return { ok: false, exitCode: 1, failureCode: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE,
        actions: { authorization: 0, browser: 0, provider: 0, media: 0 } };
    }
    authority = { ...bound, clock: now,
      onReserved: () => { envelopeReserved = true; onControlPhase(operation.runId, "attempt_reserved"); },
    };
  }
  // Ordinals 42 through 45 also require Python's final comparison to the read-only
  // prequalification candidate. The exported operator cannot bypass it.
  if ((isV105Successor(operation) || isV106Successor(operation) || isV107Successor(operation) || isV108Successor(operation)) && spawnSync("/usr/bin/python3",
    ["-B", "scripts/verify_v3_execution_control.py", path.resolve(controlPath)], {
      cwd: root, env: { PATH: "/usr/bin:/bin", LANG: "C.UTF-8" },
      stdio: "ignore", timeout: 7000, killSignal: "SIGKILL",
    }).status !== 0) {
    return { ok: false, exitCode: 1, failureCode: PREVIEW_OPERATION_FAILURE.AUTHORIZATION,
      actions: { authorization: 0, browser: 0, provider: 0, media: 0 } };
  }
  const attempt = admitBoundedPreviewAttempt({ environment, binding: operation.cookieBinding, delegated, authority,
    standing: isStandingApproval(delegated) ? { ordinal: operation.standingAttempt.ordinal,
      previousCloseoutVerified,
      onReserved: () => { standingReserved = true; onControlPhase(operation.runId, "attempt_reserved"); } } : undefined,
    mayClaim: () => beforeStartCutoff() && qualificationStillBound() && authorityStillBound()
      && (!isMountedStandingSuccessor(operation) || standingMountMatches(root, operation))
      && (!authority || getAuthority()?.previousCloseoutSha256 === authority.previousCloseoutSha256),
    input: { runId: operation.runId, authorizationId: operation.authorizationId,
      planSha256: admission.planSha256, deleteByUtc: operation.deleteByUtc,
      storeIdentity: operation.launcherBinding.attemptStoreIdentity } });
  const attemptClaimed = attempt.ok;
  const claimedAt = now();
  // The start cutoff is checked at the actual debit. Later watchdog checks
  // re-read that same admission at its start time, never extend its window.
  const v79SpendStillBound = (read) => {
    if (!isMountedStandingSuccessor(operation)) return true;
    if (!authorityStillBound() || !standingMountMatches(root, operation)) return false;
    const current = getAuthority(claimedAt, read);
    return current?.previousCloseoutSha256 === authority?.previousCloseoutSha256
      && current !== null && previewAuthorityClaimMatches({ ...current, now: claimedAt });
  };
  if (!attemptClaimed || !beforeStartCutoff() || !authorityStillBound() || !v79SpendStillBound()) {
    return { ok: false, exitCode: 1, failureCode: attempt.code ?? PREVIEW_OPERATION_FAILURE.AUTHORIZATION,
      ...(standingReserved || envelopeReserved ? { reservationClosedWithoutDispatch: closeUnstartedStandingReservation(true) } : {}),
      ...(envelopeReserved ? { authorityReservation: "spent_without_dispatch" } : {}),
      actions: { authorization: 0, browser: 0, provider: 0, media: 0 } };
  }
  if (!isStandingApproval(delegated)) onControlPhase(operation.runId, "attempt_reserved");
  let activeFlowChild = null;
  let operationResourceReason = null;
  let activeRunnerChild = null;
  let runnerStopOwner = null;
  let preflightCustody = "not_dispatched";
  let preflightFactsGuard = null;
  const beforeDisposalCutoff = () => now() < deleteBy;
  const stopOwnedPhase = (child, reason) => stopActivePreviewChild({
    child, activeRunnerChild, runnerStopOwner, preflightCustody, preflightOwner,
  }, reason);
  let operationWatchdog = startOperationDiskReserveWatchdog({
    filesystemPath: path.dirname(path.resolve(ownedRoot)), initialAvailableBytes,
    statfsImpl,
    pollAbortReason: () => !attached() ? "controller_disconnect"
      : now() >= cleanupBy ? "cleanup_deadline"
        : !(preflightFactsGuard && preflightCustody === "dispatched"
          ? preflightFactsGuard() : authorityStillBound() && v79SpendStillBound()) ? "authority_revoked" : null,
    onBreach: async reason => {
      operationResourceReason = reason;
      await stopOwnedPhase(activeFlowChild, reason);
    },
  });
  const roots = createOwnedOperationRootAfterCapacityCheck({ ownedRoot, repositoryRoot: root, statfsImpl,
    beforeRemoval: beforeDisposalCutoff });
  if (!roots.ok) {
    await operationWatchdog.stop();
    operationWatchdog = null;
    return { ok: false, exitCode: 1, failureCode: roots.cleanupOk
      ? PREVIEW_OPERATION_FAILURE.ROOT : PREVIEW_OPERATION_FAILURE.CLEANUP,
      ...(standingReserved || envelopeReserved ? { reservationClosedWithoutDispatch: closeUnstartedStandingReservation(
        roots.rootCreationEntered === false || roots.cleanupOk === true) } : {}),
    cleanupOk: roots.cleanupOk, actions: { authorization: 0, browser: 0, provider: 0, media: 0 } };
  }
  const { privateRoot, evidenceRoot, stageRoot } = roots;
  const desktopDeliveryRequired = operation.desktopDelivery === "user_desktop_workspace_evidence_v1";
  onControlPhase(operation.runId, "owned_root_created");
  let privateIdentity = null;
  try { privateIdentity = privateDirectoryIdentity(privateRoot); }
  catch { /* Refuse to read sidecar evidence without the creation identity. */ }
  const rootCheck = validatePrivateRoot({ privateRoot, repoRoot: root });
  if (!rootCheck.ok) {
    const cleanupOk = removeExactOwnedRoot(ownedRoot, roots.rootIdentity, { beforeRemoval: beforeDisposalCutoff });
    await operationWatchdog.stop();
    operationWatchdog = null;
    return { ok: false, exitCode: 1, failureCode: PREVIEW_OPERATION_FAILURE.ROOT,
      ...(standingReserved || envelopeReserved ? { reservationClosedWithoutDispatch: closeUnstartedStandingReservation(cleanupOk) } : {}),
      cleanupOk, actions: { authorization: 0, browser: 0, provider: 0, media: 0 } };
  }

  let preparedBatch = null;
  let nodeRowRuntime = null;
  let preflightTemp = null;
  let runnerTemp = null;
  let lockWritten = false;
  let grantsConsumed = false;
  let grantCustodyUncertain = false;
  let previewWatcher = null;
  let previewWindowGuard = Promise.resolve({ intact: false, exitObserved: false });
  let runnerSessionDeadlineMonotonicMs = null;
  let runnerTerminalDeadlineMonotonicMs = null;
  let resourceMonitorPromise = null;
  let resourceMonitorResult = null;
  let flow;
  let supervisorException = false;
  let previewInput = null;
  let recipientSnapshot = null;
  let recoveryChange = null, predecessorFinished = null, recipientProof = null;
  const freshPreflight = isPreflightSuccessor(operation);
  const recipientRequired = isV68Successor(operation) || freshPreflight || isV76StandingSuccessor(operation);
  const readRecipientProof = (read) => {
    if (isV76StandingSuccessor(operation)) {
      if (!authorityStillBound()) return null;
      const evidence = getAuthority(now(), read);
      return evidence ? { providerMetadataSha256: evidence.providerMetadataSha256 } : null;
    }
    if (!freshPreflight) return readV68Recovery(root, recoveryChange, plan, predecessorFinished, now());
    try {
      const current = parseStrictJson(fs.readFileSync(path.join(root, "docs/active/project/design/v3-execution-control.json")));
      return current.coordinate?.state === "bounded_preview_operation"
        && isDeepStrictEqual(current.nextClaudeCodeGate, control.nextClaudeCodeGate)
        && isDeepStrictEqual(current.activePreflightSuccessorAuthorization, control.activePreflightSuccessorAuthorization)
        && isDeepStrictEqual(current[successorPolicy(operation).closeout], control[successorPolicy(operation).closeout])
        ? readPreflightSuccessorApproval(root, plan, now()) : null;
    } catch { return null; }
  };
  const recipientStillBound = (read) => qualificationStillBound() && authorityStillBound() && (!recipientRequired
    || (v68RecipientSnapshotMatches(recipientSnapshot) && isDeepStrictEqual(recipientProof, readRecipientProof(read))));
  const dispatchLive = () => attemptClaimed && !operationResourceReason && beforeStartCutoff();
  const mountedDispatchChecks = () => {
    let checkPriorClaims;
    return {
      isLive: dispatchLive,
      readPinnedEvidence: binding => readStandingEvidence(root, binding),
      checkControl: read => qualificationStillBound() && authorityStillBound(read),
      readAuthority: read => getAuthority(now(), read, recheck => { checkPriorClaims = recheck; }),
      checkRecipient: current => recipientRequired && v68RecipientSnapshotMatches(recipientSnapshot)
        && current.providerMetadataSha256 === recipientProof?.providerMetadataSha256
        && current.previousCloseoutSha256 === authority?.previousCloseoutSha256,
      checkMount: () => standingMountMatches(root, operation),
      checkDebit: (current, at) => checkPriorClaims?.() === true && previewAuthorityClaimMatches({ ...current, now: at }),
      preparedAtMs: parsePlanUtc(plan.atUtc)?.getTime(),
      claimedAt,
    };
  };
  const atDispatchBoundary = () => isMountedStandingSuccessor(operation)
    ? checkMountedStandingPreviewDispatch(mountedDispatchChecks())
    : dispatchLive() && recipientStillBound() && v79SpendStillBound();
  const readPreviewInput = createPreviewCookieInput({ environment, binding: operation.cookieBinding,
    mayRead: atDispatchBoundary });
  const readBoundCloseout = ({ allowLivePrimary = false, graphCustody = null } = {}) => readBoundPreviewCloseout({
    root: ownedRoot, runId: operation.runId, stageRoot, allowLivePrimary, closeoutReader, graphCustody,
  });
  try {
    if (recipientRequired) {
      if (!v68RecipientEnvironmentAllowed(environment)) throw new Error("v68 test override refused");
      if (!freshPreflight) {
        recoveryChange = parseStrictJson(readStandingEvidence(root, operation.standingAttempt.changeEvidence));
        const controller = parseStrictJson(readStandingEvidence(root, operation.standingAttempt.previous.controller));
        predecessorFinished = Date.parse(controller.finishedAtUtc);
      }
      recipientProof = readRecipientProof();
      if (!recipientProof || !beforeStartCutoff()) throw new Error("v68 recipient recovery not admitted");
      recipientSnapshot = prepareV68RecipientSnapshot({ repositoryRoot: root, privateRoot,
        expectedSha256: recipientProof.providerMetadataSha256 });
      if (!recipientStillBound() || !beforeStartCutoff()) throw new Error("v68 recipient snapshot mismatch");
    }
    const preparedEnv = withoutCookieFileInputs(environment);
    delete preparedEnv.NAVIA_HPREVIEW_STRICT_GRAPH_KEY_FILE;
    if (recipientSnapshot) {
      preparedEnv.NAVIA_WP_B_VISION_PROVIDER_DB = recipientSnapshot.dbPath;
      preparedEnv.NAVIA_HPREVIEW_RECIPIENT_METADATA_SHA256 = recipientSnapshot.sha256;
    }
    flow = await flowRunner({
    repoRoot: root, toolRoot: root, privateRoot, evidenceRoot, stageRoot,
    runId: operation.runId,
    sources: FROZEN_SIX.map(row => ({ order: String(row.order), bvid: row.bvid })),
    registrySha256: ACTIVE_REGISTRY_SHA256, registryPath: ACTIVE_REGISTRY_PATH,
    reserves: RESERVE_SOURCES.map(row => row.bvid), environment: preparedEnv,
    ...(isV96Successor(operation) ? { prepare: options => prepareCandidate({ ...options, includeNodeRows: true }) } : {}),
    terminalDeadlineAtMonotonicMs: () => runnerTerminalDeadlineMonotonicMs,
    beforePreflight: atDispatchBoundary,
    provePreflightPhaseClosed: () => previewPhaseClosureProved("preflight", operation.runId, preflightTemp),
    beforeBatchRemoval: beforeDisposalCutoff,
    onPreflightCustody: state => { preflightCustody = state; },
    runPreflight: options => {
      const childEnvironment = isV96Successor(operation)
        ? bindNodeRowRunnerEnvironment({ snapshotRoot: options.snapshotRoot, environment: options.environment, proof: nodeRowRuntime })
        : options.environment;
      if (!childEnvironment) throw new Error("preview_preflight_node_row_runtime_unproved");
      onControlPhase(operation.runId, "entering_preflight");
      return preflightOwner.run({
        ...options, environment: { ...childEnvironment, ...preflightTemp },
        onChild: child => {
          if (Number.isInteger(child?.pid) && child.pid > 0) onControlPhase(operation.runId, "preflight_child_owned");
          options.onChild?.(child);
        },
        previewCookieInput: { runId: operation.runId, preflightScope: {
          runId: operation.runId,
          planSha256: admission.planSha256,
          registrySha256: ACTIVE_REGISTRY_SHA256,
          sources: [
            { order: String(operation.source.order), bvid: operation.source.bvid },
            ...operation.additionalSources.map(({ order, bvid }) => ({ order, bvid })),
          ],
        }, ...(isV91Successor(operation) || isV92Successor(operation) || isV93Successor(operation) || isV94Successor(operation) || isV95Successor(operation) || isV96Successor(operation) || usesStrictGraphRoute(operation) ? {
          prepareFactsGuard: () => {
            preflightFactsGuard = prepareMountedPreviewFactsGuard({
              ...mountedDispatchChecks(),
              nowMs: now,
              checkActiveProof: read => mountedFactsProofStillBound(operation, read,
                isV108Successor(operation) ? control.v108SnapshotPinProof : isV107Successor(operation) ? control.v107SnapshotPinProof : isV106Successor(operation) ? control.v106SnapshotPinProof : isV105Successor(operation) ? control.v105SnapshotPinProof : isV104Successor(operation) ? control.v104SnapshotPinProof
                  : isV103Successor(operation) ? control.v103SnapshotPinProof
                  : isV102Successor(operation) ? control.v102SnapshotPinProof
                  : isV101Successor(operation) ? control.v101SnapshotPinProof : control.v100SnapshotPinProof,
                control.v99StrictQualification),
            });
            return preflightFactsGuard;
          },
          onFactsClosed: () => { preflightFactsGuard = null; },
        } : {}), prepare: () => {
          previewInput = readPreviewInput();
          return previewInput?.facts;
        } },
      }).finally(() => { preflightFactsGuard = null; });
    },
    stopActiveChild: ({ child, signal, reason }) => stopOwnedPhase(child, reason ?? `parent_${signal}`),
    onPrepared: ({ prepared }) => {
      if (recipientRequired && !v68RecipientSnapshotMatches(recipientSnapshot, prepared.dependencies)) {
        throw new Error("v68 prepared recipient snapshot mismatch");
      }
      preparedBatch = prepared.batch ?? null;
      if (preparedBatch !== null || prepared.browserAuthority?.transportClass !== "linux_playwright"
          || prepared.browserAuthority?.scratchRequired !== false) throw new Error("preview_browser_transport_changed");
      preflightTemp = createPreviewPhaseTemp(privateRoot, "preflight", operation.deleteByUtc);
      runnerTemp = createPreviewPhaseTemp(privateRoot, "runner", operation.deleteByUtc);
      const currentFreeze = validatePreviewSourceFreeze({ plan, repositoryRoot: root });
      if (!currentFreeze.ok) throw new Error("preview_source_freeze_changed_after_prepare");
      const snapshotPins = validatePreviewSnapshotPins({ sourcePins: currentFreeze.sourcePins,
        extensionBuild: currentFreeze.extensionBuild,
        approvedContractFiles: currentFreeze.contractSnapshotPins,
        manifest: prepared.manifest, promptRevision: isV94Successor(operation) || isV95Successor(operation) || usesStrictGraphRoute(operation),
        nodeRowRevision: isV96Successor(operation) });
      if (!snapshotPins.ok) throw new Error("preview_snapshot_source_freeze_invalid");
      if (usesStrictGraphRoute(operation)
          && !verifyStrictGraphRuntimeLoad({ snapshotRoot: prepared.snapshotRoot,
            python: prepared.dependencies?.childEnvironment?.NAVIA_RUNTIME_PYTHON })) {
        throw new Error("preview_snapshot_strict_graph_runtime_unproved");
      }
      if (isV96Successor(operation)) {
        const python = prepared.dependencies?.childEnvironment?.NAVIA_RUNTIME_PYTHON;
        const isolated = resolveRuntimePython({ toolRoot: root, environment: {}, isolated: true });
        if (python !== isolated.path || !isDeepStrictEqual(nodeRowInterpreterPin(isolated.identity),
              currentFreeze.nodeRowInterpreter)) throw new Error("preview_node_row_runtime_interpreter_unreviewed");
        nodeRowRuntime = verifyNodeRowRuntimeLoad({ snapshotRoot: prepared.snapshotRoot,
          python, sourcePins: currentFreeze.sourcePins });
        if (!nodeRowRuntime) throw new Error("preview_snapshot_node_row_runtime_unproved");
        fs.writeFileSync(path.join(evidenceRoot, "node-row-runtime-load.json"),
          `${JSON.stringify({ runId: operation.runId, planSha256: admission.planSha256,
            manifestSha256: C3_NODE_ROWS_MANIFEST, ...nodeRowRuntime.facts })}\n`, { mode: 0o600, flag: "wx" });
      }
      const lock = buildCandidateLock({ runId: operation.runId,
        registrySha256: ACTIVE_REGISTRY_SHA256,
        registryOrder: FROZEN_SIX.map(row => ({ order: String(row.order), bvid: row.bvid })),
        reserves: RESERVE_SOURCES.map(row => row.bvid), manifest: prepared.manifest,
        registryPath: path.relative(root, ACTIVE_REGISTRY_PATH), dependencies: prepared.dependencies,
        contractProbe: prepared.contractProbe, browserAuthority: prepared.browserAuthority, displayMode: "v2" });
      fs.writeFileSync(path.join(evidenceRoot, "00-candidate-lock.json"), `${JSON.stringify(lock, null, 2)}\n`, { mode: 0o600, flag: "wx" });
      lockWritten = true;
      onControlPhase(operation.runId, "prepared");
    },
    onActiveChild: child => { activeFlowChild = child; },
    resourceAbortReason: () => operationResourceReason ?? (!beforeStartCutoff() ? "latest_start_elapsed_or_disconnected" : null),
    launchSequencer: ({ snapshotRoot, environment: candidateEnv, onChild }) => {
      const runnerEnvironment = isV96Successor(operation)
        ? bindNodeRowRunnerEnvironment({ snapshotRoot, environment: candidateEnv, proof: nodeRowRuntime })
        : candidateEnv;
      if (!previewInput || !atDispatchBoundary()
          || !runnerEnvironment
          || recipientRequired && (candidateEnv.NAVIA_WP_B_VISION_PROVIDER_DB !== recipientSnapshot.dbPath
            || candidateEnv.NAVIA_HPREVIEW_RECIPIENT_METADATA_SHA256 !== recipientSnapshot.sha256
            || !v68RecipientEnvironmentAllowed(candidateEnv))) {
        return { ok: false, child: null, code: PREVIEW_OPERATION_FAILURE.RUNNER };
      }
      return launchBoundedRunner({
        snapshotRoot, environment: { ...runnerEnvironment, ...runnerTemp,
          ...(operation.strictGraphRouting ? {
            NAVIA_HPREVIEW_STRICT_GRAPH_KEY_FILE: environment.NAVIA_HPREVIEW_STRICT_GRAPH_KEY_FILE,
          } : {}) }, evidenceRoot, runId: operation.runId,
        authorizationId: operation.authorizationId, stageRoot, batch: preparedBatch,
        notAfterUtc: operation.limits.latestAdmissibleStartAtUtc,
        browserCloseStopAt: isMountedStandingSuccessor(operation) ? sessionStop : null,
        delegated,
        now, admissionOpen: atDispatchBoundary,
        takePreviewCookies: () => {
          const cookies = previewInput?.cookies;
          previewInput = null;
          return cookies;
        },
        onChild: child => {
          activeRunnerChild = child;
          onControlPhase(operation.runId, "runner_child_owned");
          const startedMonotonic = performance.now();
          const sessionRemainingMs = Math.max(0, sessionStop - now());
          runnerSessionDeadlineMonotonicMs = startedMonotonic
            + Math.min(PREVIEW_OPERATION.maxDurationMs, sessionRemainingMs);
          runnerTerminalDeadlineMonotonicMs = Math.min(runnerSessionDeadlineMonotonicMs
            + PREVIEW_OPERATION.terminationGraceMs + 10_000, startedMonotonic + Math.max(0, cleanupBy - now()));
          runnerStopOwner = createOwnedRunnerStopOwner({ child, runId: operation.runId, now, cleanupDeadlineMs: cleanupBy });
          resourceMonitorPromise = resourceSupervisor({ child, operationRoot: ownedRoot,
            runId: operation.runId, initialAvailableBytes, statfsImpl,
            deadlineMonotonicMs: runnerSessionDeadlineMonotonicMs,
            browserClosing: runner => beforeDisposalCutoff() && readBoundPreviewBrowserClosing({
              privateRoot, privateIdentity, runId: operation.runId, runner,
            }),
            browserCloseHandshake: isMountedStandingSuccessor(operation) ? createPreviewBrowserCloseHandshake({
              privateRoot, privateIdentity, runId: operation.runId,
              canAck: () => !operationResourceReason && attached() && now() < sessionStop,
            }) : null,
            requestStop: (reason, options) => runnerStopOwner.request(reason, options) });
          onChild(child);
          previewWatcher = waitForPreviewReady({ root: ownedRoot, runId: operation.runId, child,
            readCloseout: () => readBoundCloseout({ allowLivePrimary: true }), onReady: receipt => {
              if (desktopDeliveryRequired && attached() && now() < sessionStop) {
                try {
                  if (sameDirectoryIdentity(privateDirectoryIdentity(privateRoot), privateIdentity)) {
                    fs.writeFileSync(path.join(privateRoot, "desktop-preview-end.json"),
                      JSON.stringify({ runId: operation.runId, reviewMode: "desktop_async" }),
                      { flag: "wx", mode: 0o600 });
                  }
                } catch { /* With no bound auto-close mark, the original session deadline still applies. */ }
              }
              onPreviewReady({ ...receipt, runId: operation.runId });
            },
            deliveryV6: true, deadlineUtc: operation.limits.sessionStopAtUtc,
            timeoutMs: Math.min(PREVIEW_OPERATION.maxDurationMs,
              Math.max(1, Date.parse(operation.limits.sessionStopAtUtc) - Date.now())) });
          previewWindowGuard = previewWatcher.then(readiness => readiness.ready
            ? monitorCompletePreviewWindow({ child, runId: operation.runId,
              readCloseout: () => readBoundCloseout({ allowLivePrimary: true }),
              deliveryV6: true, deadlineUtc: operation.limits.sessionStopAtUtc, emittedHandoff: readiness,
              requestStop: reason => runnerStopOwner.request(reason),
              deadlineMonotonicMs: runnerTerminalDeadlineMonotonicMs })
            : { intact: false, exitObserved: readiness.childExitObserved === true });
        }, onGrantsConsumed: ({ uncertain }) => {
          grantCustodyUncertain ||= uncertain === true;
          grantsConsumed ||= uncertain !== true;
        }, spawnImpl,
      });
    },
  }); } catch {
    supervisorException = true;
    const stopped = await stopOwnedPhase(activeFlowChild, "flow_supervisor_exception");
    const mayRemoveScratch = beforeDisposalCutoff() && preflightCustody !== "dispatched"
      && (!activeRunnerChild || stopped?.terminalObserved === true && stopped.runnerOwnershipVerified === true);
    const scratchRemoval = mayRemoveScratch && preparedBatch
      ? removeScratchBatch({ batch: preparedBatch }) : { ok: false, removed: false };
    flow = { ok: false, exitCode: 1, steps: [], preflightReceipt: null,
      cleanup: { ok: scratchRemoval.ok && beforeDisposalCutoff(), removed: scratchRemoval.removed },
      failureCode: PREVIEW_OPERATION_FAILURE.RUNNER };
  } finally { previewInput = null; }
  if (resourceMonitorPromise) {
    try { resourceMonitorResult = await resourceMonitorPromise; }
    catch { resourceMonitorResult = { ok: false, reason: "monitor_exception", facts: null }; }
  }
  const resourceFacts = resourceMonitorResult?.facts ?? {
    observed: false, checks: 0, initialAvailableBytes, minimumAvailableBytes: initialAvailableBytes,
    reserveBreached: false, deadlineExceeded: false, runnerOwnershipVerified: false,
    sigtermSent: false, sigkillSent: false, terminalObserved: false,
  };
  const postBrowserIdentity = validatePlaywrightBrowserIdentity({ repositoryRoot: root, plan, environment });
  const browserIdentityVerified = browserIdentity.ok && postBrowserIdentity.ok && resourceFacts.browserIdentityVerified === true;
  if (operationResourceReason || (resourceMonitorResult && resourceMonitorResult.ok !== true)) {
    flow.ok = false;
    const resourceReason = operationResourceReason ?? resourceMonitorResult.reason;
    flow.failureCode = resourceReason === "disk_reserve" ? PREVIEW_OPERATION_FAILURE.DISK_RESERVE
      : resourceReason === "browser_identity_invalid" ? PREVIEW_OPERATION_FAILURE.BROWSER_IDENTITY
        : resourceReason === "browser_proc_entry_missing" ? PREVIEW_OPERATION_FAILURE.BROWSER_PROC_ENTRY_MISSING
          : resourceReason === "browser_observation_unavailable" ? PREVIEW_OPERATION_FAILURE.BROWSER_OBSERVATION_UNAVAILABLE
        : resourceReason === "authority_revoked" ? PREVIEW_OPERATION_FAILURE.AUTHORIZATION
        : ["deadline", "cleanup_deadline", "controller_disconnect"].includes(resourceReason) ? PREVIEW_OPERATION_FAILURE.RUNNER
          : operationResourceReason ? PREVIEW_OPERATION_FAILURE.DISK_RESERVE
            : PREVIEW_OPERATION_FAILURE.PROCESS_OWNERSHIP;
  }
  if (!postBrowserIdentity.ok) {
    flow.ok = false;
    flow.failureCode = PREVIEW_OPERATION_FAILURE.BROWSER_IDENTITY;
  }
  const preview = previewWatcher ? await previewWatcher : { ready: false, defects: ["runner_not_started"] };
  const windowGuard = await previewWindowGuard;
  const runnerCustodyClosed = !activeRunnerChild || runnerCloseoutCustodyProved({ child: activeRunnerChild,
    monitor: resourceMonitorResult, sequencerExit: flow.sequencerExit,
    phaseClosed: previewPhaseClosureProved("runner", operation.runId, runnerTemp) });
  // Late exit proof may authorize disposal, never publication or a positive preview.
  const runnerOwnerClosed = runnerCustodyClosed && (!activeRunnerChild
    || (resourceFacts.terminalObserved === true && resourceFacts.runnerOwnershipVerified === true));
  let closeout = null;
  let ledger = null;
  try {
    closeout = readBoundCloseout({ graphCustody: activeRunnerChild && runnerOwnerClosed && beforeDisposalCutoff()
      ? { privateIdentity, beforeCutoff: beforeDisposalCutoff } : null });
    ledger = readStageAccounting({ stageRoot, candidateRunId: operation.runId });
  } catch { /* Missing or malformed terminal facts remain unknown. */ }
  const browserStartupFailure = beforeDisposalCutoff() ? readBoundPreviewBrowserStartupFailure({
    privateRoot, privateIdentity, runId: operation.runId, runnerPid: activeRunnerChild?.pid,
    terminalObserved: resourceFacts.terminalObserved, runnerOwnershipVerified: resourceFacts.runnerOwnershipVerified,
  }) : null;
  flow.previewWindowIntact = windowGuard.intact && windowGuard.exitObserved;
  const sourceRequestCount = closeout?.machine?.attempted?.requestCount ?? null;
  const secondaryRequestCount = closeout?.preview?.views?.[1]?.publication?.requestCount ?? null;
  const browserScratchCleanupOk = !supervisorException
    && flow.cleanup?.removed === true && flow.cleanup?.ok === true;
  const desktopCapture = desktopDeliveryRequired && activeRunnerChild && runnerOwnerClosed
      && browserScratchCleanupOk && preview.ready === true && beforeDisposalCutoff()
    ? readOwnedDesktopCapture({ privateRoot, privateIdentity, runId: operation.runId }) : null;
  const terminalDeletionAllowed = runnerCustodyClosed && previewRootRemovalAllowed({ browserScratchCleanupOk,
    preflightCustody, runnerDispatched: activeRunnerChild !== null,
    runnerOwnershipVerified: runnerCustodyClosed, terminalObserved: runnerCustodyClosed });
  const mustTransferSpentMarker = (grantsConsumed || grantCustodyUncertain) && !activeRunnerChild;
  let retainedName = null;
  const rootRemoved = terminalDeletionAllowed && beforeDisposalCutoff() && !mustTransferSpentMarker
    && removeExactOwnedRoot(ownedRoot, roots.rootIdentity, { beforeRemoval: beforeDisposalCutoff,
      quarantineId: sha256(operation.runId),
      onRetainedTombstone: name => { retainedName = name; } });
  // Once sent, only the bridge may remove the root, and only after observing
  // this process exit. A missing or partial handoff is not cleanup authority.
  const disposalTransferred = !rootRemoved && terminalDeletionAllowed && beforeDisposalCutoff()
    && transferPreviewDisposal({ operation, rootIdentity: roots.rootIdentity, retainedName });
  const operationResourceFacts = await operationWatchdog.stop();
  operationWatchdog = null;
  resourceFacts.observed = true;
  resourceFacts.checks = (resourceFacts.checks ?? 0) + operationResourceFacts.checks;
  resourceFacts.initialAvailableBytes = initialAvailableBytes;
  resourceFacts.minimumAvailableBytes = resourceFacts.minimumAvailableBytes === null
    ? operationResourceFacts.minimumAvailableBytes
    : operationResourceFacts.minimumAvailableBytes === null ? resourceFacts.minimumAvailableBytes
      : Math.min(resourceFacts.minimumAvailableBytes, operationResourceFacts.minimumAvailableBytes);
  resourceFacts.reserveBreached = resourceFacts.reserveBreached === true || operationResourceFacts.reserveBreached;
  if (operationResourceFacts.reason) operationResourceReason = operationResourceFacts.reason;
  if (!operationResourceReason && now() >= cleanupBy) operationResourceReason = "cleanup_deadline";
  if (operationResourceReason) {
    flow.ok = false;
    flow.failureCode = operationResourceReason === "browser_identity_invalid" ? PREVIEW_OPERATION_FAILURE.BROWSER_IDENTITY
      : operationResourceReason === "authority_revoked" ? PREVIEW_OPERATION_FAILURE.AUTHORIZATION
      : ["deadline", "cleanup_deadline", "controller_disconnect"].includes(operationResourceReason) ? PREVIEW_OPERATION_FAILURE.RUNNER
        : PREVIEW_OPERATION_FAILURE.DISK_RESERVE;
  }
  const finalDefects = previewReadinessDefects(closeout, { historical: true, deliveryV6: true });
  if (!normalPreviewClose(closeout?.preview)) finalDefects.push("preview_close_not_observed");
  if (resourceMonitorResult?.ok !== true || !resourceFacts.terminalObserved || !resourceFacts.runnerOwnershipVerified
      || resourceFacts.sigkillSent || !browserIdentityVerified || operationResourceReason) {
    finalDefects.push("resource_supervision_or_browser_identity_not_ready");
  }
  if (!windowGuard.intact || !windowGuard.exitObserved) finalDefects.push("preview_window_not_intact_or_exit_unknown");
  const finalPreviewReady = browserStartupFailure === null && preview.ready === true && finalDefects.length === 0
    && flow.ok === true && flow.exitCode === 0 && flow.preflightReceipt?.passed === true
    && browserScratchCleanupOk && rootRemoved;
  const cleanupOk = browserScratchCleanupOk && rootRemoved;
  const terminalFlow = cleanupOk ? flow : { ...flow, failureCode: PREVIEW_OPERATION_FAILURE.CLEANUP };
  const buildTerminal = (previewReady, finalFlow) => buildPublicPreviewTerminal({ operation,
    planSha256: admission.planSha256, reviewSha256: admission.reviewSha256, flow: finalFlow, closeout, browserStartupFailure,
    previewReady, ledger, rootRemoved, resourceFacts, browserIdentityVerified, deliveryV6: true });
  const observedTerminal = buildTerminal(finalPreviewReady, terminalFlow);
  const desktopDelivery = desktopDeliveryRequired && finalPreviewReady && validatePublicPreviewTerminal(observedTerminal)
    ? stageDesktopPreviewDelivery({ capture: desktopCapture, terminal: observedTerminal,
      desktopRoot: PREVIEW_DESKTOP_ROOT }) : null;
  const deliveryReady = finalPreviewReady && (!desktopDeliveryRequired || desktopDelivery?.complete === true);
  const terminal = finalPreviewReady === deliveryReady ? observedTerminal
    : buildTerminal(false, { ...terminalFlow, failureCode: PREVIEW_OPERATION_FAILURE.DESKTOP_DELIVERY });
  const deferToBridge = isV76StandingSuccessor(operation) && deliveryReady && lockWritten;
  const pendingTerminal = deferToBridge ? {
    success: terminal,
    refusal: buildTerminal(false, { ...terminalFlow, failureCode: PREVIEW_OPERATION_FAILURE.DESKTOP_DELIVERY }),
  } : null;
  const { preflightFailurePublished, browserStartupFailurePublished, graphRefusalPublished,
    cancellationObservationPublished, runnerStopObservationPublished, order6RefusalPublished, publishedTerminal } = deferToBridge ? {
      preflightFailurePublished: null, browserStartupFailurePublished: null, graphRefusalPublished: null,
      cancellationObservationPublished: null, runnerStopObservationPublished: null, order6RefusalPublished: null, publishedTerminal: { ok: false },
    } : publishPreviewOperationReceipts({
    repositoryRoot: root, terminal, preflightFailure: flow.preflightFailure,
    browserStartupFailure,
    graphRefusal: activeRunnerChild && runnerOwnerClosed && cleanupOk ? closeout?.graphRefusal : null,
    cancellationObservation: activeRunnerChild && runnerOwnerClosed && cleanupOk
      ? closeout?.machine?.mediaTaskCancelObservation : undefined,
    order6Refusal: activeRunnerChild && runnerOwnerClosed && cleanupOk ? closeout?.order6Refusal : null,
    secondaryQualification: activeRunnerChild && runnerOwnerClosed && cleanupOk
      ? closeout?.secondaryQualification ?? null : null,
    runnerStopObservation: await runnerStopOwner?.observation(),
    cleanup: { scratchRemoved: browserScratchCleanupOk === true, rootRemoved: rootRemoved === true },
  });
  const operationResult = previewOperationResult({ flowOk: flow.ok, flowExitCode: flow.exitCode,
    lockWritten, cleanupOk, terminalPublished: deferToBridge || publishedTerminal.ok, previewReady: deliveryReady });
  const handoff = finalizePreviewDesktopHandoff({ operationOk: operationResult.ok, desktopDelivery,
    deferToBridge: isV76StandingSuccessor(operation) });
  const operationOk = operationResult.ok && (!desktopDeliveryRequired || Boolean(handoff.desktopDelivery || handoff.desktopStage));
  const exitCode = operationOk ? operationResult.exitCode : 1;
  const failureCode = !cleanupOk ? PREVIEW_OPERATION_FAILURE.CLEANUP : flow.failureCode
    ?? (!(publishedTerminal.ok || deferToBridge) ? PREVIEW_OPERATION_FAILURE.CLEANUP
        : finalPreviewReady && !operationOk && desktopDeliveryRequired ? PREVIEW_OPERATION_FAILURE.DESKTOP_DELIVERY
          : !deliveryReady ? PREVIEW_OPERATION_FAILURE.RUNNER : null);
  return { ok: operationOk, exitCode,
    failureCode,
    steps: flow.steps, preflightPassed: flow.preflightReceipt?.passed === true, preflightFailurePublished,
    browserStartupFailurePublished, graphRefusalPublished, cancellationObservationPublished, runnerStopObservationPublished,
    order6RefusalPublished,
    ...(desktopDeliveryRequired ? handoff : {}),
    ...(pendingTerminal ? { pendingTerminal } : {}),
    scratchCleanup: browserScratchCleanupOk,
    runId: operation.runId, planSha256: admission.planSha256, reviewSha256: admission.reviewSha256,
    actions: { authorization: grantsConsumed ? 1 : null, browser: null, provider: null, media: null },
    previewReady: operationOk,
    preview: { ready: operationOk, completeWindowObserved: finalPreviewReady,
      defects: finalDefects.length ? finalDefects : (preview.defects ?? []),
      primaryDisposition: closeout?.machine?.disposition ?? "unknown",
      primarySourceQualified: closeout?.primaryProof?.sourceQualified === true,
      primaryArtifactBound: closeout?.primaryProof?.artifactBound === true,
      primaryDisplayCaptured: closeout?.primaryProof?.displayCaptured === true,
      primaryDisplayAccountingKnown: closeout?.primaryProof?.displayAccountingKnown === true,
      primaryFullEverReady: closeout?.preview?.primaryFullEverReady === true,
      secondaryCoreEverReady: closeout?.preview?.secondaryCoreEverReady === true,
      pairEverReady: closeout?.preview?.pairEverReady === true,
      graphCompletions: projectGraphCompletions(closeout?.preview),
      layoutDragged: closeout?.preview?.layoutDragged === true,
      layoutReopened: closeout?.preview?.layoutReopened === true,
      secondaryQualified: closeout?.secondaryQualification?.qualified === true },
    requestAccounting: { primary: sourceRequestCount, secondary: secondaryRequestCount,
      providerCalls: ledger?.totals?.candidate?.providerCall ?? null,
      known: !finalDefects.includes("action_ledger_unknown_or_over_budget") },
    cleanupOk, disposalTransferred, publicTerminalWritten: publishedTerminal.ok, resourceFacts, browserIdentityVerified,
    publicTerminalSha256: publishedTerminal.terminalSha256 ?? null,
    stagePass: false, semanticReviewPerformed: false };
}

export function finalizePreviewDesktopHandoff({ operationOk, desktopDelivery, deferToBridge = false }) {
  if (operationOk === true && deferToBridge) {
    const desktopStage = transferDesktopPreviewStage(desktopDelivery);
    if (desktopStage) return { desktopDelivery: null, desktopStage };
  }
  if (operationOk === true && !deferToBridge && commitDesktopPreviewDelivery(desktopDelivery)) return { desktopDelivery };
  return { desktopDelivery: null,
    ...(desktopDelivery ? { desktopRollbackOk: desktopDelivery.stagingFailed === true
      ? desktopDelivery.rollbackOk === true : discardDesktopPreviewDelivery(desktopDelivery) } : {}) };
}

function parseArgs(argv) {
  const values = {};
  for (const arg of argv) if (arg.startsWith("--") && arg.includes("=")) {
    const [key, ...rest] = arg.slice(2).split("="); values[key] = rest.join("=");
  }
  return values;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  const controlPath = path.join(repoRoot, "docs/active/project/design/v3-execution-control.json");
  const ownedRoot = args["owned-root"];
  if (!ownedRoot) {
    process.stderr.write(`${PREVIEW_OPERATION_FAILURE.ROOT}\n`);
    process.exitCode = 2;
  } else if (spawnSync("python3", ["scripts/verify_v3_execution_control.py"],
      { cwd: repoRoot, stdio: "ignore" }).status !== 0
      || spawnSync("python3", ["scripts/verify_v3_stage_packet.py"],
        { cwd: repoRoot, stdio: "ignore" }).status !== 0) {
    process.stderr.write(`${PREVIEW_OPERATION_FAILURE.GATE}\n`);
    process.exitCode = 1;
  } else {
    try {
      const result = await executeBoundedHumanPreviewOperation({
        repoRoot, ownedRoot, controlPath, onControlPhase: writePreviewControlPhase,
      });
      process.stdout.write(`${JSON.stringify(result)}\n`);
      process.exitCode = result.ok === true && result.exitCode === 0 ? 0 : 1;
    } catch {
      process.stderr.write("HPREVIEW_OPERATOR_UNEXPECTED_EXIT\n");
      process.exitCode = 1;
    }
  }
}
