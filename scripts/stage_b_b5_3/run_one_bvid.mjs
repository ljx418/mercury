// Stage B B-5-3 fresh 6-BVID runner (per-BVID isolation)
//
// Purpose: run a single bilibili BVID through the Stage A (acquire + transcribe)
// and Stage B (synthesize_v2 → grounded-comprehension-v2.1) flow WITHOUT any
// manual Chrome navigation. Reuses existing chrome-extension scripts:
//   - apps/chrome-extension/e2e/chrome-v2-t01-r1-frontend.mjs::launchExtension()
//       (Windows Chrome + --mute-audio + --load-extension + --disable-extensions-except)
//   - apps/chrome-extension/e2e/v3-media-experience-stage-a-fresh.mjs
//       (BVID → goto → resolve → ready → synthesize)
//
// Each invocation produces 10 evidence files into:
//   <evidenceRoot>/bvid-<order>-<bvid>/
//
// Usage:
//   node scripts/stage_b_b5_3/run_one_bvid.mjs \
//     --order=1 --bvid=BV1pohR6rEEh \
//     --run-id=stage-b-b5-3-<utc> \
//     --evidence-root=docs/active/project/evidence/.../stage-b-b5-3-evidence
//
// Hard-coded: --mute-audio ON; --load-extension + --disable-extensions-except ON;
// uploads only transcript/ocr/vision-caption text.

import { assertFrozenIdentity } from "./lib/preflight.mjs";
import { ACTIVE_REGISTRY_SHA256 } from "./lib/registry.mjs";
import {
  PROVIDER_LOCK,
  SELECTED_PROVIDER_ID,
  dispositionForQualityStatus,
  providerLockOffenders,
} from "./lib/contracts.mjs";
import {
  inspectCookieFile,
  ownedChromeHelpers,
  productHarnessError,
  realAdapters,
  resolveCookieFile,
  resolveOwnedProductPaths,
  visionProviderHelper,
} from "./lib/owned_session.mjs";
import {
  BROWSER_FAILURE,
  BROWSER_PHASE,
  BROWSER_TRANSPORT,
  createBrowserPhaseState,
  launchOwnedBrowser,
  resolveBrowserTransportAuthority,
  resolveBrowserLaunchPlan,
  resolveLiveBrowserFacts,
  verifyBrowserTransportAuthority,
} from "./lib/browser_launch.mjs";
import { createBrowserAccounting } from "./lib/browser_accounting.mjs";
import {
  BROWSER_SCRATCH_FAILURE,
  BROWSER_SCRATCH_CHILD_ENV,
  BROWSER_SCRATCH_ENV,
  BROWSER_SCRATCH_IDENTITY_ENV,
  BROWSER_SCRATCH_KIND,
  BROWSER_SCRATCH_MARKER,
  BROWSER_SCRATCH_PHASE,
  SCRATCH_CLOCK_SKEW_MS,
  SCRATCH_MARKER_WINDOW_MS,
  beginScratchChildConsumption,
  browserScratchBindingFromEnvironment,
  completeScratchChildConsumption,
  describeScratchChild,
  exactKeySet,
  readScratchMarker,
  removeScratchChild,
  scratchCleanupDisposition,
  verifyScratchChild,
} from "./lib/browser_scratch.mjs";
import { buildPregrantedFixture, inspectPregrantedManifest } from "./lib/extension_fixture.mjs";
import {
  openStageLedger,
  resolveStageRoot,
} from "./lib/action_ledger.mjs";
import { verifyChildGrant } from "./lib/authorization.mjs";
import { mergeMachineReceipt } from "./lib/audit_finalizer.mjs";
import { activateStageAControl } from "./lib/stage_a_activation.mjs";
import { captureGateDecision } from "./lib/b6_capture_gate.mjs";
import {
  CAPTURE_RECEIPT_SCHEMA,
  CAPTURE_FAILURE,
  captureFromRuntime,
  readRuntimeDerivedText,
  validateCaptureDiagnostic,
} from "./lib/review_capture.mjs";
import {
  deriveDisplayIdempotencyKey,
  readDisplayWorkspace,
  readSemanticDerivative,
  readDisplayJournal,
  fetchBounded,
  DISPLAY_BODY_LIMITS,
  runDisplayGeneration,
  projectDisplayLedgerEvents,
  DISPLAY_SCHEMA_VERSIONS
} from "./lib/display_v2.mjs";
import { LEDGER_SCHEMA_V3 } from "./lib/action_ledger.mjs";
import { harnessFetch } from "./lib/http_client.mjs";
import { captureDisplayGeneration } from "./lib/display_capture.mjs";
import { REVIEW_PROTOCOL_FROZEN, REVIEW_PROTOCOL_SCHEMA } from "./lib/review_protocol.mjs";
import { reviewProtocolForFamily } from "./lib/review_protocol_v2.mjs";
import {
  CANARY_CODE,
  ORDER2_OBSERVATIONS_SCHEMA,
  assertOrder2Identity,
  recordVisualObservation,
  sanitizeObservedErrorCode,
} from "./lib/order2_canary.mjs";
import { isStrictPng, normalizeEvidenceText } from "./lib/review_bundle.mjs";
import {
  V21_ARTIFACT_FILENAME,
  canonicalJson,
  frozenV21Schema,
} from "./lib/v21_artifact.mjs";
import { FROZEN_SIX, FROZEN_PORTAL_ID } from "./lib/registry.mjs";
import {
  contractInputIdentities,
  resolveExecutionRootIdentities,
  verifyExecutionSnapshot,
} from "./lib/execution_closure.mjs";
import {
  CAUSAL_OPERATION,
  CAUSAL_OPERATION_CODE,
  createCausalOperationState,
} from "./lib/causal_operations.mjs";
import {
  PROVIDER_ACCOUNTING_FAILURE,
  createProviderAttemptAccounting,
  readDurableProviderState,
} from "./lib/provider_accounting.mjs";
import {
  parseStageAObservationAttribute,
  stageAObservationTerminalCode,
} from "./lib/stage_a_observation.mjs";
import {
  CANDIDATE_STOP_CODE,
  candidatePathRequired,
  resolveCandidateRoots,
} from "./lib/candidate_prepare.mjs";
import {
  CANDIDATE_DEPENDENCY_CODE,
  CANDIDATE_DEPENDENCY_FILE_ENV,
  CANDIDATE_DEPENDENCY_KIND,
  primaryDependencyCode,
  readPreparedDependencyObject,
  verifyCandidateDependencies,
} from "./lib/candidate_dependencies.mjs";
import {
  AUTHORITY_BLOCKED_STATES,
  AUTHORITY_PENDING_STATES,
  MEDIA_TASK_BLOCKED_STATES,
  MEDIA_TASK_TERMINAL_STATES,
  STAGE_A_BUDGETS,
  STAGE_A_CODE,
  elapsedBucket,
  matchesFrozenIdentity,
  cleanupDurationBucket,
  deriveAcquisitionState,
  validateStageADiagnostic,
  deriveCapabilityState,
  deriveContextState,
  deriveCredentialState,
  derivePermissionState,
  derivePolicyState,
  deriveRuntimeState,
  newStageADiagnostic,
  stateClass,
  statusClass,
  timeoutText,
} from "./lib/stage_a_diagnostics.mjs";
import { waitForOwnedChromeProcess } from "./lib/owned_chrome.mjs";
import {
  classifyRuntimeFailure,
  detectAbsolutePaths,
  redactAbsolutePaths,
  safeFileReference,
} from "./lib/privacy.mjs";
import { spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { setTimeout as delay } from "node:timers/promises";

const here = path.dirname(fileURLToPath(import.meta.url));
// GC-B6H-R: the candidate path runs from a SEALED SNAPSHOT.
//
//   * the PRODUCT root holds the executed bytes: the Runtime package, the
//     built extension and the child harness;
//   * the TOOL root holds the pinned third-party dependency trees (the
//     Playwright install and the Python virtual environment);
//   * the REPO root holds the DURABLE state (the authorization, the ledger
//     and the stage root).
//
// Without the candidate environment the runner falls back to its own
// location: that is the NON-candidate path, and it is not a candidate run.
const candidateRoots = resolveCandidateRoots({
  environment: process.env,
  fallbackRepoRoot: path.resolve(here, "../.."),
});
const repoRoot = candidateRoots.repoRoot ?? path.resolve(here, "../..");
const toolRoot = candidateRoots.toolRoot ?? repoRoot;
const productRoot = candidateRoots.snapshotRoot ?? repoRoot;
// Playwright + chrome-extension e2e deps live in apps/chrome-extension.
// We resolve them via absolute file: URLs so this runner can sit anywhere
// in the repo and still find them. The dependency tree is a TOOL binding:
// it stays at its pinned identity and is not copied into the snapshot.
const playwrightUrl = `file://${path.join(toolRoot, "apps/chrome-extension/node_modules/playwright/index.mjs").replaceAll("\\", "/")}`;
const { chromium } = await import(playwrightUrl);

const extensionRoot = fs.realpathSync(path.join(productRoot, "apps/chrome-extension/chrome-mv3-unpacked"));
const runtimeRoot = path.join(productRoot, "services/local-runtime");
const runtimePython = path.join(toolRoot, "services/local-runtime/.venv/bin/python");
const t01FrontendToolkit = path.join(productRoot, "apps/chrome-extension/e2e/chrome-v2-t01-r1-frontend.mjs");

// CLI parsing
/**
 * The MACHINE-READABLE product state of the visible sidepanel surface.
 *
 * GC-B6M: the harness OBSERVES the product's own enums. It never reads a
 * title, a URL, a response body, a Cookie, a token or a path, and it never
 * infers a permission from a click.
 */
async function observeStageAProductState(page) {
  const attributes = {
    policyStatus: "data-media-policy-status",
    capabilityStatus: "data-media-capability-status",
    runtimeStatus: "data-media-runtime-status",
    credentialState: "data-media-credential-state",
    acquisitionState: "data-media-acquisition-state",
    contextErrorCode: "data-media-context-error-code",
    permissionNamed: "data-media-permission-named",
    permissionHost: "data-media-permission-host",
    observation: "data-media-stage-a-observation",
  };
  const observed = {
    policyStatus: null,
    capabilityStatus: null,
    runtimeStatus: null,
    credentialState: null,
    acquisitionState: null,
    contextErrorCode: null,
    permissionNamed: null,
    permissionHost: null,
    observationRaw: null,
  };
  try {
    const embedded = page.frameLocator('[data-testid="navia-inpage-sidebar-frame"]');
    const card = embedded.locator("[data-testid='media-companion-launch']");
    for (const [key, attribute] of Object.entries(attributes)) {
      const value = await card.getAttribute(attribute).catch(() => null);
      observed[key] = value === null || value === "" ? null : String(value);
    }
  } catch {
    // The product surface is absent: the state stays absent.
  }
  return observed;
}

function parseArgs(argv) {
  const out = {};
  for (const arg of argv) {
    if (!arg.startsWith("--")) continue;
    const eq = arg.indexOf("=");
    if (eq === -1) out[arg.slice(2)] = "1";
    else out[arg.slice(2, eq)] = arg.slice(eq + 1);
  }
  const required = ["order", "bvid", "run-id", "evidence-root"];
  for (const key of required) if (!out[key]) throw new Error(`Missing --${key}`);
  if (!/^BV[0-9A-Za-z]{10}$/.test(out.bvid)) throw new Error(`Invalid --bvid ${out.bvid}`);
  if (!/^[1-6]$/.test(out.order)) throw new Error(`Invalid --order ${out.order}`);
  return out;
}

const args = parseArgs(process.argv.slice(2));
// GC-B5R G4: the runner may only be asked for the exact frozen identity.
// A substituted BVID is refused before anything is started.
assertFrozenIdentity({ order: args.order, bvid: args.bvid });
// GC-B6C: the ORDER-2 DIAGNOSTIC CANARY mode.
//
// It is a NON-CANDIDATE diagnostic: it reuses THIS runner (the owned
// Chrome/Runtime, the ledger, the capture and the cleanup owner) and it
// adds NO owner path. It may only diagnose the frozen registry order 2:
// every other primary order and every reserve source is refused BEFORE
// anything is started.
const canaryMode = args.canary === "order2-diagnostic" ? "order2-diagnostic" : null;

// GC-B6AE-C (H01): the acceptance family is dispatched EXPLICITLY by the
// sealed candidate lock.  The mode is known before anything is read, so
// the derivative is fetched the way the family requires it.
const displayMode = args["display-mode"] || null;
const ambientDisplayMode = process.env.NAVIA_B6_DISPLAY_MODE || null;
if (ambientDisplayMode && ambientDisplayMode !== displayMode) {
  // The sealed dispatch is the authority: an ambient switch that
  // disagrees with it fails the source closed.
  throw new Error("The ambient display mode does not match the sealed dispatch.");
}
if (displayMode !== null && displayMode !== "v1" && displayMode !== "v2") {
  throw new Error(`The unknown display mode ${displayMode}.`);
}
if (canaryMode) {
  const canaryIdentity = assertOrder2Identity({ order: args.order, bvid: args.bvid });
  if (!canaryIdentity.ok) {
    throw new Error(`The order-2 diagnostic canary refused this identity: ${canaryIdentity.code}.`);
  }
}
/** The PASSIVE visual observations of the canary mode. */
const canaryVisualObservations = [];
/** The canary's own stable observation codes (never a product string). */
const canaryObservationCodes = [];
/** The canary's observations. They are written in the finally path. */
let canaryObservations = null;
const evidenceRoot = path.resolve(args["evidence-root"]);
const bvidEvidenceDir = path.join(evidenceRoot, `bvid-${args.order}-${args.bvid}`);
fs.mkdirSync(bvidEvidenceDir, { recursive: true, mode: 0o700 });
const profileRoot = fs.mkdtempSync(path.join(os.tmpdir(), `navia-b5-3-bvid${args.order}-`));
const profilePath = fs.mkdtempSync(path.join(profileRoot, `navia-t01-profile-`));
const runtimeScratch = fs.mkdtempSync(path.join(os.tmpdir(), `navia-b5-3-rtbvid${args.order}-`));
// The TEST-ONLY media task root: the Runtime double of the offline tests
// writes the published derivative and the internal diagnostic into it.
const mediaTaskRootOverride = process.env.NAVIA_B5_TEST_MEDIA_TASK_ROOT || null;
const dbPath = process.env.NAVIA_B5_TEST_DB_PATH
  || path.join(runtimeScratch, `bvid-${args.order}.sqlite3`);
if (!fs.existsSync(dbPath)) {
  // A fresh database. An existing one (the TEST-ONLY double) is never
  // truncated: the runner must not destroy the database it was given.
  fs.writeFileSync(dbPath, "");
  fs.chmodSync(dbPath, 0o600);
}
const mediaTaskRoot = mediaTaskRootOverride ?? path.join(runtimeScratch, "media-tasks");
const mediaAsrTaskRoot = path.join(runtimeScratch, "media-asr-tasks");
const mediaDownloadCacheRoot = path.join(runtimeScratch, "media-download-cache");
fs.mkdirSync(mediaTaskRoot, { mode: 0o700, recursive: true });
fs.mkdirSync(mediaAsrTaskRoot, { mode: 0o700, recursive: true });
fs.mkdirSync(mediaDownloadCacheRoot, { mode: 0o700, recursive: true });

const TASK_NAMESPACE = `media_task_${randomUUID().replaceAll("-", "").slice(0, 32)}`;
// The product's FROZEN Runtime port. The extension is built against it.
const PRODUCT_RUNTIME_PORT = 17861;
const DERIVED_TEXT_SCOPE = ["transcript", "ocr", "vision-caption"];
const UPLOAD_COUNTER_HARD_ZERO = {
  rawVideoUploadCount: 0, rawAudioUploadCount: 0, frameByteUploadCount: 0,
  cookieUploadCount: 0, apiKeyDisclosureCount: 0, localPathUploadCount: 0,
};
const SECRET_PATTERNS = [
  /sk-[A-Za-z0-9_\-]{16,}/, /sk_live_[A-Za-z0-9]{8,}/,
  /AIza[0-9A-Za-z_\-]{16,}/, /gho_[A-Za-z0-9]{16,}/,
  /deepseek-[A-Za-z0-9]{8,}/, /minimax-[A-Za-z0-9]{8,}/,
];

const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const writeJson = (target, value) => fs.writeFileSync(target, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
const ensure = (cond, message) => { if (!cond) throw new Error(message); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// --- The fault seam (TEST ONLY, off unless the environment asks) -----------
//
// The offline suite must drive the real runner through every failure
// milestone WITHOUT a Chrome, a Runtime, a Provider or a download. The seam
// therefore fails BEFORE the milestone's real work: the milestone is never
// reached and no external action ever happens. It is off unless
// NAVIA_B5_FAULT_POINT names a milestone.
export const FAULT_POINTS = Object.freeze([
  "before_chrome",
  "after_chrome",
  "after_task_creation",
  "provider_rejection",
  "during_cleanup",
]);

const faultPoint = process.env.NAVIA_B5_FAULT_POINT || null;

/**
 * The TEST-ONLY external doubles.
 *
 * They exist so the offline suite can drive a REAL structured Runtime
 * response through the runner without a real media Runtime and without a
 * browser. The response is a REAL HTTP exchange: the runner's own
 * classification, its own finalization and its own audit set run with it.
 *
 * They are OFF unless the environment asks for them, and they never change
 * the production path.
 */
const testRuntimeUrl = process.env.NAVIA_B5_TEST_RUNTIME_URL || null;
const testDatabasePath = process.env.NAVIA_B5_TEST_DB_PATH || null;
const testNoBrowser = process.env.NAVIA_B5_TEST_NO_BROWSER === "1";
// The TEST-ONLY scratch seams. They exist so the offline suite can drive
// the PRODUCTION runner composition with the browser-scratch ACL boundary
// doubled, and so the TERMINAL cleanup semantics can be proved without
// touching the Windows host. They are off unless the environment names
// them.
const testScratchCleanupFault = process.env.NAVIA_B5_TEST_SCRATCH_CLEANUP_FAULT === "1";
const testScratchAdaptersPath = process.env.NAVIA_B5_TEST_SCRATCH_ADAPTERS || null;
function faultAt(point) {
  if (faultPoint !== point) return;
  throw new Error(`Injected fault at ${point}.`);
}

/**
 * Run one EXTERNAL milestone.
 *
 * When a fault is armed the offline suite must never launch a browser, start
 * a Runtime, read a Cookie or call a Provider: the milestone is SKIPPED (its
 * facts stay absent) and the named milestone fails. A skipped milestone never
 * invents a fact.
 */
function externalMilestone(point, perform, operation = null) {
  if (faultPoint !== null) {
    faultAt(point);
    return null;
  }
  // GC-B6Q: an EXPLICIT scoped operation boundary. The operation is
  // recorded BEFORE the call, so an exception that escapes it carries its
  // provenance and the terminal code belongs to that plane.
  if (operation === null) return perform();
  return causalOperations.run(operation, perform);
}

/**
 * The CAUSAL OPERATION STATE of THIS source run.
 *
 * It owns the provenance of a terminal failure: a plane-specific code comes
 * only from a code latched by that plane's owner or from an exception that
 * escaped an explicit scoped operation boundary.
 */
const causalOperations = createCausalOperationState();

/**
 * The DURABLE outbound attempt accounting of THIS source run.
 *
 * It reconciles the durable journal and the Runtime response diagnostic
 * EXACTLY ONCE.
 */
const providerAttemptAccounting = createProviderAttemptAccounting();

// --- Logger -----------------------------------------------------------------
const logLines = [];
const log = (line) => {
  const stamped = `[${new Date().toISOString()}] ${line}`;
  console.log(stamped);
  logLines.push(stamped);
};

// --- T01 toolkit shim (we import launchExtension + extensionWorker from it) ----
const t01Module = await import(`file://${t01FrontendToolkit.replaceAll("\\", "/")}`);
const { launchExtension, extensionWorker } = t01Module;

/**
 * Write the machine receipt of THIS source.
 *
 * It carries the product-owned route, the task/source/revision/generation
 * identities, the terminal disposition, the artifact digests, the Provider and
 * endpoint identity, the six upload counters, the redacted request counts and
 * the cleanup outcome. It NEVER carries a cookie value, an API key, raw
 * media, a transcript text, a file name or a private absolute path: the
 * database and the profile are referenced by a digest of their path.
 */
/**
 * Write one evidence file ATOMICALLY.
 *
 * A temporary sibling plus a rename: a reader never sees a half-written file.
 */
function writeEvidenceFile(name, content) {
  const target = path.join(bvidEvidenceDir, name);
  const temporary = path.join(bvidEvidenceDir, `${name}.tmp`);
  fs.writeFileSync(temporary, content, { mode: 0o600 });
  fs.renameSync(temporary, target);
}

function writeEvidenceJson(name, value) {
  writeEvidenceFile(name, `${JSON.stringify(value, null, 2)}\n`);
}

/** The durable machine receipt of this source, if one exists. */
function readExistingMachineReceipt() {
  try {
    const target = path.join(bvidEvidenceDir, "b5-source-receipt.json");
    if (!fs.existsSync(target)) return null;
    return JSON.parse(fs.readFileSync(target, "utf8"));
  } catch {
    return null;
  }
}

/**
 * The SINGLE finalizer of the mandatory audit set.
 *
 * It writes the SAME nine files for every disposition (complete, limited,
 * blocked and failed). A failure never loses the evidence of what DID happen:
 * the identity, the upload hard-zero counters, the mute flag, the ownership
 * and the cleanup facts that are known are all preserved.
 *
 * It is IDEMPOTENT: a second finalization merges the facts and never
 * overwrites a stronger durable fact with null.
 */
function finalizeAuditEvidence() {
  const finishedAtUtc = new Date().toISOString();
  // The EXPLICIT merge: the durable evidence is re-read and every field
  // follows its own rule (see lib/audit_finalizer.mjs). The cleanup
  // booleans converge false -> true, the cleanup failure is never erased, a
  // published receipt may replace an earlier null but is never fabricated,
  // the terminal pair follows an explicit precedence and the evidence of a
  // different run or source is never combined.
  const previous = readExistingMachineReceipt();
  // GC-B6M: the typed diagnostics are validated with their ONE owners
  // before they are merged: a malformed diagnostic is never published.
  const merge = (next) => mergeMachineReceipt({
    previous,
    next,
    diagnosticValidators: {
      stageADiagnostic: validateStageADiagnostic,
      captureDiagnostic: validateCaptureDiagnostic,
    },
  });
  const providerFacts = {
    selectedProviderId: SELECTED_PROVIDER_ID,
    selectedEndpointClass: PROVIDER_LOCK,
    // The ATTEMPTED facts: what was asked of the Provider, whether or not
    // anything was published. A REJECTED attempt still has attempted facts.
    attempted: {
      // The number of Runtime synthesize ENDPOINT invocations of this run.
      attemptCount: observed.runtimeSynthesizeCount ?? 0,
      providerId: SELECTED_PROVIDER_ID,
      endpointClass: PROVIDER_LOCK,
      // The ACTUAL number of outbound Provider HTTP attempts. It is owned by
      // the Runtime (the published receipt or its internal diagnostic) and it
      // stays null when the Runtime reported nothing.
      requestCount: observed.providerOutboundHttpAttempts ?? null,
    },
    // The PUBLISHED facts: the receipt of the derivative that was actually
    // written. An absent publication is never filled with successful values.
    // The FULL internal publication shape: the frozen V2.1 receipt identity
    // of the derivative that was actually published. A partial publication
    // is refused by the aggregate.
    published: publishedReceipt
      ? {
        providerId: publishedReceipt.providerId ?? null,
        modelId: publishedReceipt.modelId ?? null,
        endpointClass: publishedReceipt.endpointClass ?? null,
        structureMode: publishedReceipt.structureMode ?? null,
        attemptId: publishedReceipt.attemptId ?? null,
        requestCount: publishedReceipt.requestCount ?? null,
        latencyMs: publishedReceipt.latencyMs ?? null,
        requestSha256: publishedReceipt.requestSha256 ?? null,
        responseSha256: publishedReceipt.responseSha256 ?? null,
        outboundDerivedTextSha256: publishedReceipt.outboundDerivedTextSha256 ?? null,
        finishReason: publishedReceipt.finishReason ?? null,
        uploadCounters: {
          rawVideoUploadCount: publishedReceipt.rawVideoUploadCount ?? null,
          rawAudioUploadCount: publishedReceipt.rawAudioUploadCount ?? null,
          frameByteUploadCount: publishedReceipt.frameByteUploadCount ?? null,
          cookieUploadCount: publishedReceipt.cookieUploadCount ?? null,
          apiKeyDisclosureCount: publishedReceipt.apiKeyDisclosureCount ?? null,
          localPathUploadCount: publishedReceipt.localPathUploadCount ?? null,
        },
      }
      : null,
  };

  const machineReceipt = merge({
    // The GC-B6H-R durable record gained the Stage A observation, the
    // execution-closure verdict and the execution-root identities: the
    // record version follows its shape.
    schemaVersion: "v3-5.10-b5-3-source-receipt/v3",
    runId: args["run-id"] ?? null,
    order: Number(args.order),
    bvid: args.bvid,
    registrySha256: ACTIVE_REGISTRY_SHA256,
    taskId: observed.taskId,
    taskNamespace: TASK_NAMESPACE,
    taskRevision: observed.taskRevision,
    sourceIdentity: observed.sourceIdentity,
    dependencyGeneration: observed.dependencyGeneration,
    route: observed.route,
    disposition: finalDisposition,
    failureCode: failureCode,
    startedAtUtc,
    finishedAtUtc,
    provider: providerFacts,
    uploadCounters: observed.uploadCounters,
    audioOutputCount: observed.audioOutputCount,
    tabCaptureCount: observed.tabCaptureCount,
    focusEventCount: observed.focusEventCount,
    focusTargetOwned: observed.focusTargetOwned,
    cookieInjectionCount: observed.cookieInjectionCount,
    extensionPermissionMode: observed.extensionPermissionMode,
    muteAudioVerified: muteAudioVerified,
    runtimeDatabaseRef: observed.runtimeDatabaseRef,
    chromeProfileRef: observed.chromeProfileRef,
    derivativeSha256: observed.derivativeSha256,
    receiptSha256: observed.receiptSha256,
    evidenceSha256: observed.evidenceSha256,
    ...(displayMode === "v2" ? {
      semanticGenerationId: observed.semanticGenerationId ?? null,
      reviewDisplay: observed.reviewDisplay ?? null,
      reviewDisplayAccountingKnown: observed.reviewDisplayAccountingKnown,
    } : {}),
    cleanup: cleanupFacts,
    // The redacted chapter diagnostic, when the Runtime produced one.
    chapterDiagnostic: observed.chapterDiagnostic ?? null,
    // The B-6 review capture receipt, when the capture ran.
    reviewCapture: observed.reviewCapture ?? null,
    // Stable codes only. Details can contain evidence identifiers or derived
    // content and therefore never enter the durable machine receipt.
    reviewCaptureFailureCodes: observed.reviewCaptureFailureCodes ?? null,
    // GC-B6M: the capture diagnostic of THIS source.
    captureDiagnostic: observed.captureDiagnostic ?? null,
    // The GC-B6H-R DURABLE diagnostics: the Stage A observation, the
    // execution-closure verdict and the execution-root identities. They are
    // counts, enums, booleans and digests only.
    stageADiagnostic: observed.stageADiagnostic ?? null,
    executionClosure: observed.executionClosure ?? null,
    executionRoots: observed.executionRoots ?? null,
    extensionManifestOriginalSha256: extensionFixture.originalSha ?? null,
    extensionManifestFixtureSha256: extensionFixture.modifiedSha ?? null,
    // The GC-B6L-R2 browser-scratch cleanup facts: booleans only, never a
    // path. They are the retained evidence of the owned removal.
    browserScratchCleanup: observed.browserScratchCleanup ?? null,
    // GC-B6Q: the CAUSAL facts of the terminal failure. They are an
    // operation enum, a stable code, a boolean and a count: never an
    // exception message, a URL, a path, an argv or a response body.
    causalOperation: causalOperations.facts(),
  });

  // 1. the machine receipt
  writeEvidenceJson("b5-source-receipt.json", machineReceipt);
  // 2. the final disposition
  writeEvidenceFile("final_disposition.txt",
    `${finalDisposition}\nreason: ${finishReason}\nbvid: ${args.bvid}\norder: ${args.order}\ntaskId: ${observed.taskId ?? "unknown"}\n`);
  // 3. the isolation fingerprint
  writeEvidenceJson("isolation.json", {
    schemaVersion: "v3-5.10-b5-3-isolation/v2",
    runtimePid: runtime?.pid ?? null,
    // The owned roots are recorded as HASHED references: an absolute runtime,
    // database or profile path may never enter the evidence.
    runtimeDirRef: sha256(runtimeScratch),
    runtimePort,
    databaseRef: sha256(dbPath),
    databaseMode: fs.existsSync(dbPath) ? (fs.statSync(dbPath).mode & 0o777).toString(8) : null,
    chromeProfileDirRef: sha256(profileRoot),
    chromePidList: [chromePid].filter(Boolean),
    chromeCdpPort: null,
    chromeLaunchLineSha256,
    taskIdNamespace: TASK_NAMESPACE,
    providerLock: PROVIDER_LOCK,
    selectedProviderId: SELECTED_PROVIDER_ID,
    derivedTextScope: DERIVED_TEXT_SCOPE,
    muteAudioVerified,
    startedAtUtc,
    finishedAtUtc,
    finalDisposition,
    finishReason,
  });
  // 4. the receipt mirror. The PUBLISHED receipt is present only when a
  //    derivative was actually written.
  writeEvidenceJson("receipt.json", {
    schemaVersion: "v3-5.10-b5-3-receipt-mirror/v2",
    taskId: observed.taskId,
    receipt: publishedReceipt,
    published: Boolean(publishedReceipt),
    derivativeSha256: observed.derivativeSha256,
    taskIdNamespace: TASK_NAMESPACE,
    providerLock: PROVIDER_LOCK,
    selectedProviderId: SELECTED_PROVIDER_ID,
    selectedEndpointClass: PROVIDER_LOCK,
    derivedTextScope: DERIVED_TEXT_SCOPE,
  });
  // 5. the provider lock
  writeEvidenceFile("provider_lock.txt",
    `providerLock=${PROVIDER_LOCK}\nselectedProviderId=${SELECTED_PROVIDER_ID}\nselectedEndpointClass=${PROVIDER_LOCK}\n`
    + `providerIdObserved=${publishedReceipt?.providerId ?? "none"}\n`
    + `endpointClassObserved=${publishedReceipt?.endpointClass ?? "none"}\n`
    + `providerPublished=${Boolean(publishedReceipt)}\ndeepseek.selected=false\n`
    + `derivedTextScope=${DERIVED_TEXT_SCOPE.join(",")}\n`
    + `uploadCounters=${JSON.stringify(observed.uploadCounters)}\n`
    + `startedAtUtc=${startedAtUtc}\nfinishedAtUtc=${finishedAtUtc}\n`);
  // 6. the Chrome launch record
  writeEvidenceFile("chrome_launch.log",
    `pid=${chromePid ?? "none"} cdpPort=null profileRef=${sha256(profileRoot)}\n`
    + `--mute-audio present: ${muteAudioVerified}\n`
    + `chromeLaunchLineSha256=${chromeLaunchLineSha256 ?? "none"}\n`
    // The ESTABLISHED fact, never the presence of a command line: a process
    // that exited before the browser was established is NOT a launch.
    + `chromeLaunched=${Boolean(browserHandle?.established)}\n`
    + `browserLaunchAttempted=${Boolean(browserLaunchAttempted)}\n`
    + `browserTransport=${launchPlan?.identity?.transportClass ?? "none"}\n`
    + `browserPhase=${browserPhases.phase}\n`);
  // 7. the task namespace
  writeEvidenceJson("task_namespace.json", {
    taskIdNamespace: TASK_NAMESPACE,
    bvid: args.bvid,
    order: Number(args.order),
    runId: args["run-id"] ?? null,
  });
  // 8. the published derivative (only when it exists). The EXACT durable
  //    bytes are preserved under the CONTRACTED artifact name, so the
  //    aggregate can hash them and validate them.
  if (publishedDerivativeBytes) {
    writeEvidenceFile(V21_ARTIFACT_FILENAME, publishedDerivativeBytes);
  }
  // 9. the cleanup receipt
  writeEvidenceJson("cleanup.json", {
    schemaVersion: "v3-5.10-b5-3-cleanup/v1",
    bvid: args.bvid,
    order: Number(args.order),
    runtimeScratchDeleted: cleanupFacts.runtimeScratchDeleted,
    profileRootDeleted: cleanupFacts.profileRootDeleted,
    finishedAtUtc,
  });
  // 10. the secret scan of everything that was just written
  const secretScan = [];
  const scanFile = (file) => {
    if (!fs.existsSync(file)) return;
    const stat = fs.statSync(file);
    if (stat.isDirectory()) {
      for (const entry of fs.readdirSync(file)) scanFile(path.join(file, entry));
      return;
    }
    const text = fs.readFileSync(file).toString("utf8");
    for (const pattern of SECRET_PATTERNS) {
      if (pattern.test(text)) {
        // The CLASSIFICATION and the COUNT only. A matched secret character
        // may never enter the evidence.
        secretScan.push({
          fileRef: safeFileReference(path.relative(bvidEvidenceDir, file)),
          classification: `secret-pattern-${SECRET_PATTERNS.indexOf(pattern)}`,
          occurrences: (text.match(new RegExp(pattern.source, "g")) ?? []).length,
        });
      }
    }
  };
  scanFile(bvidEvidenceDir);
  writeEvidenceFile("secret_scan.csv",
    ["file_ref,classification,occurrences"]
      .concat(secretScan.map((row) => `${row.fileRef},${row.classification},${row.occurrences}`))
      .join("\n") + "\n");

  // 11. the privacy gate: the written evidence may carry NO absolute path.
  // A surviving path is REDACTED in place and counted: the evidence is
  // always path-free, and the count is durable.
  let absolutePathCount = 0;
  const privacyFiles = [];
  const auditFile = (file) => {
    if (!fs.existsSync(file)) return;
    const stat = fs.statSync(file);
    if (stat.isDirectory()) {
      for (const entry of fs.readdirSync(file)) auditFile(path.join(file, entry));
      return;
    }
    if (file.endsWith(".tmp")) return;
    const text = fs.readFileSync(file, "utf8");
    const paths = detectAbsolutePaths(text);
    if (!paths.length) return;
    absolutePathCount += paths.length;
    if (path.basename(file) === V21_ARTIFACT_FILENAME) {
      // The published artifact is NEVER rewritten: its BYTES are the
      // evidence. A path inside it is a FAIL-CLOSED condition instead.
      artifactPrivacyViolation = true;
      privacyFiles.push({
        fileRef: safeFileReference(path.relative(bvidEvidenceDir, file)),
        paths: paths.length,
        note: "the published artifact is never rewritten; a path inside it fails the source closed",
      });
      return;
    }
    fs.writeFileSync(file, redactAbsolutePaths(text), { mode: 0o600 });
    privacyFiles.push({ fileRef: safeFileReference(path.relative(bvidEvidenceDir, file)), paths: paths.length });
  };
  auditFile(bvidEvidenceDir);
  writeEvidenceJson("privacy-audit.json", {
    schemaVersion: "v3-5.10-b5-3-privacy-audit/v1",
    absolutePathCount,
    redactedFiles: privacyFiles,
    secretHitCount: secretScan.length,
    note: "The evidence carries no absolute runtime, database, profile or repository path, and no matched secret character.",
  });
  finalizerRan = true;
  return machineReceipt;
}

/**
 * Read the PRIVATE redacted chapter diagnostic the Runtime produced.
 *
 * It is a fact record: shapes, counts, enums and booleans. It never carries
 * a Provider response, a transcript, an evidence text, a title, a Cookie, a
 * key, a private path, raw media or an evidence id.
 *
 * The EXPECTED private profile is EXPLICIT and the task binding is
 * REQUIRED.  A candidate that is refused never shadows the production
 * path: the reader continues with the next owned candidate.
 */
function readChapterDiagnostic() {
  const candidates = [
    path.join(mediaTaskRoot, "product-evidence", "diagnostics", observed.taskId ?? "", "stage-b-diagnostic.json"),
    path.join(mediaTaskRoot, "diagnostics", observed.taskId ?? "", "stage-b-diagnostic.json"),
    path.join(mediaTaskRoot, observed.taskId ?? "", "diagnostics", "stage-b-diagnostic.json"),
  ];
  if (process.env.NAVIA_B5_DIAGNOSTIC_FILE) {
    candidates.unshift(path.resolve(process.env.NAVIA_B5_DIAGNOSTIC_FILE));
  }
  const expected = { profile: chapterProfile, taskId: observed.taskId ?? null };
  for (const candidate of candidates) {
    try {
      if (!fs.existsSync(candidate)) continue;
      const projected = sanitizeChapterDiagnosticSet(
        JSON.parse(fs.readFileSync(candidate, "utf8")), expected,
      );
      // A REFUSED candidate never shadows the production path: the reader
      // continues with the next owned candidate.
      if (projected !== null) return projected;
    } catch { /* the diagnostic is a record, never a gate */ }
  }
  return null;
}

const DIAGNOSTIC_KEYS = new Set([
  "schemaVersion", "stages", "stage", "failureCode", "candidateShape",
  "candidateType", "topLevel", "brief", "present", "presentCount",
  "missingCount", "unknownCount", "claims", "count", "itemShapeClasses",
  "chapters", "containerType", "fieldSetClasses", "invalidChapterIndexes",
  "invalidRelationCount", "conflictFlagType", "shapeViolation",
  "evidenceCapacity", "evidenceCount", "distinctStartCount",
  "duplicateStartGroupCount", "maximumDuplicateStartMultiplicity",
  "firstStartMs", "lastStartMs", "hasTwoStrictlyIncreasingAnchors",
  "anchors", "chapterAnchorCount", "duplicateAnchorCount",
  "nonIncreasingAnchorCount", "unknownEvidenceReference",
  "firstChapterIncludesBoundaryEvidence", "lastChapterIncludesBoundaryEvidence",
  "chapterBalance", "chapterCount", "startConcentration",
  "maximumChapterSpanRatio", "substantiveRegionCount", "violationClass",
  "violationCode", "repair", "repairAttemptCount", "finalOutcome",
  "providerOutboundHttpAttempts",
  // The GC-B6F VALUE-DOMAIN facts: the failing subdomain of a value-domain
  // violation, as enums and counts only.
  "valueDomain", "textType", "textLengthBucket", "evidenceIdsContainer",
  "evidenceIdsItemCount", "evidenceIdsEmptyItemCount",
  "evidenceIdsNonStringItemCount", "unknownEvidenceReferenceCount",
  "itemCount", "textInvalidItemCount", "evidenceIdsInvalidItemCount",
  "chapterNameInvalidItemCount", "chapterStatementInvalidItemCount",
  "textTypeClasses", "textLengthBucketClasses", "evidenceIdsContainerClasses",
  "chapterNameLengthBucketClasses", "chapterStatementLengthBucketClasses",
]);

const DIAGNOSTIC_ARRAY_KEYS = new Set([
  "stages", "present", "itemShapeClasses", "fieldSetClasses", "invalidChapterIndexes",
  "textTypeClasses", "textLengthBucketClasses", "evidenceIdsContainerClasses",
  "chapterNameLengthBucketClasses", "chapterStatementLengthBucketClasses",
]);

const DIAGNOSTIC_NUMBER_KEYS = new Set([
  "presentCount", "missingCount", "unknownCount", "count",
  "invalidChapterIndexes", "invalidRelationCount", "evidenceCount",
  "distinctStartCount", "duplicateStartGroupCount", "maximumDuplicateStartMultiplicity",
  "firstStartMs", "lastStartMs", "chapterAnchorCount", "duplicateAnchorCount",
  "nonIncreasingAnchorCount", "chapterCount", "startConcentration",
  "maximumChapterSpanRatio", "substantiveRegionCount", "repairAttemptCount",
  "providerOutboundHttpAttempts", "evidenceIdsItemCount",
  "evidenceIdsEmptyItemCount", "evidenceIdsNonStringItemCount",
  "unknownEvidenceReferenceCount", "itemCount", "textInvalidItemCount",
  "evidenceIdsInvalidItemCount", "chapterNameInvalidItemCount",
  "chapterStatementInvalidItemCount",
]);

const DIAGNOSTIC_BOOLEAN_KEYS = new Set([
  "present", "hasTwoStrictlyIncreasingAnchors", "unknownEvidenceReference",
  "firstChapterIncludesBoundaryEvidence", "lastChapterIncludesBoundaryEvidence",
]);

// GC-B6B-PROVIDER-SOURCE-CAUSAL-CLOSURE: the private chapter diagnostic
// has EXPLICIT current and historical profiles.  The current v2 set
// contains ONLY v2 stages and the historical v1 set contains ONLY the
// strict v1 stages: a mixed, a missing or an unknown version is refused
// and a historical profile is never upgraded.
const CHAPTER_STAGE_SCHEMA_V2 = "v3-media-grounded-chapter-diagnostic/v2";
const CHAPTER_STAGE_SCHEMA_V1 = "v3-media-grounded-chapter-diagnostic/v1";
const CHAPTER_SET_SCHEMA_V2 = "v3-media-grounded-chapter-diagnostic-set/v2";
const CHAPTER_SET_SCHEMA_V1 = "v3-media-grounded-chapter-diagnostic-set/v1";
const CHAPTER_STAGE_KEYS_V1 = [
  "schemaVersion", "stage", "failureCode", "candidateShape",
  "evidenceCapacity", "anchors", "chapterBalance", "quality", "repair",
  "providerOutboundHttpAttempts",
];
// The CURRENT stage adds the REQUIRED provider transport: the transport
// field is the ONLY placement of those facts.
const CHAPTER_STAGE_KEYS_V2 = [...CHAPTER_STAGE_KEYS_V1, "providerTransport"];
const PROVIDER_TRANSPORT_SCHEMA = "navia-private-provider-transport/v1";
const PROVIDER_TRANSPORT_KEYS = ["schemaVersion", "attemptCountKnown", "attempts"];
const PROVIDER_TRANSPORT_ATTEMPT_KEYS = ["upstreamHttpStatus", "errorFamily"];
const PROVIDER_TRANSPORT_FAMILIES = new Set([
  "none", "http_error", "timeout", "transport_error", "response_invalid", "unknown",
]);
const PROVIDER_TRANSPORT_MAX_ATTEMPTS = 8;

// Checked mirror of the Python diagnostic owner's private adapter vocabulary.
// Public codes come directly from the frozen contract, never a prefix pattern.
const CHAPTER_PRIVATE_ADAPTER_FAILURE_CODES = Object.freeze([
  "V352_ASK_EVIDENCE_UNCLOSED",
  "V352_ASK_RESPONSE_INVALID",
  "V352_ASK_VISUAL_EVIDENCE_INVALID",
  "V352_SYNTHESIS_CREDENTIAL_REGION_MISMATCH",
  "V352_SYNTHESIS_EVIDENCE_UNCLOSED",
  "V352_SYNTHESIS_INPUT_INVALID",
  "V352_SYNTHESIS_PROVIDER_UNAVAILABLE",
  "V352_SYNTHESIS_RESPONSE_INVALID",
  "V352_SYNTHESIS_STYLE_INVALID",
  "V352_SYNTHESIS_TASK_UNSUPPORTED",
  "V352_SYNTHESIS_TIMEOUT",
  "V352_SYNTHESIS_TIME_INVALID"
]);
const CHAPTER_FAILURE_CODES = new Set([
  ...frozenV21Schema().$defs.FailureCode.enum,
  ...CHAPTER_PRIVATE_ADAPTER_FAILURE_CODES,
]);

function isChapterFailureCode(value) {
  return value === null || (typeof value === "string" && CHAPTER_FAILURE_CODES.has(value));
}

// The EXPLICIT expected private profile of the chapter diagnostic.
//
// The CURRENT dispatch reads the CURRENT v2 profile ONLY.  The HISTORICAL
// v1 profile is an EXPLICIT, bounded historical read: it is never inferred
// from the record, it is never mixed with the current profile and it can
// never satisfy the current dispatch's v2 expectation.
const CHAPTER_PROFILE_CURRENT = "current";
const CHAPTER_PROFILE_HISTORICAL_V1 = "historical-v1";
const CHAPTER_PROFILES = new Set([CHAPTER_PROFILE_CURRENT, CHAPTER_PROFILE_HISTORICAL_V1]);

/** The CANONICAL shape of an owned task identity. */
const CHAPTER_TASK_ID_PATTERN = /^media_task_[0-9a-f]{32}$/;

/**
 * Resolve the EXPLICIT expected private profile.
 *
 * An unknown profile is refused BEFORE anything is read: the expected
 * schema is never guessed and it is never taken from the record.
 */
function resolveChapterProfile(value) {
  if (value === undefined || value === null || value === "") return CHAPTER_PROFILE_CURRENT;
  if (!CHAPTER_PROFILES.has(value)) {
    throw new Error(`The unknown chapter diagnostic profile ${value}.`);
  }
  return value;
}

// GC-B6B-PROVIDER-SOURCE-CAUSAL-CLOSURE: the EXPLICIT expected private
// profile of the chapter diagnostic.  The CURRENT dispatch expects the
// CURRENT v2 profile and the explicit historical read expects ONLY the
// strict v1 profile.  The expectation is bound BEFORE anything is read
// and it is never inferred from a record.
const chapterProfile = resolveChapterProfile(args["chapter-diagnostic-profile"]);

const DIAGNOSTIC_ENUMS = Object.freeze({
  stage: new Set([
    "initial_candidate", "bounded_repair", "shape_regeneration", "temporal_repair",
    "chapter_balance_repair", "candidate_enforcement", "provider_attempt",
    "validator_initial", "provider_bounded_repair", "validator_bounded_repair",
  ]),
  candidateType: new Set(["object", "dict", "list", "str", "int", "float", "bool", "NoneType"]),
  present: new Set([
    "brief", "claims", "chapters", "unresolvedEvidenceConflict", "text", "evidenceIds",
  ]),
  itemShapeClasses: new Set(["exact", "has_unknown_fields", "missing_fields", "not_an_object"]),
  fieldSetClasses: new Set(["exact", "has_unknown_fields", "missing_fields", "not_an_object"]),
  containerType: new Set(["list", "absent", "not_a_list"]),
  conflictFlagType: new Set(["boolean", "absent", "not_a_boolean"]),
  shapeViolation: new Set([
    "none", "not_an_object", "top_level_key_set", "brief_shape", "brief_value_domain",
    "claims_shape", "claim_field_set", "claim_value_domain", "chapters_shape",
    "chapter_count", "chapter_field_set", "chapter_value_domain", "relation_enum",
    "conflict_flag",
  ]),
  violationClass: new Set(["chapter_start_concentration", "chapter_span_ratio"]),
  finalOutcome: new Set(["recovering", "recovered", "fail_closed"]),
  textType: new Set(["absent", "null", "string", "not_a_string"]),
  textLengthBucket: new Set(["unknown", "empty", "too_short", "in_range", "too_long"]),
  evidenceIdsContainer: new Set(["absent", "null", "empty_list", "list", "not_a_list"]),
  textTypeClasses: new Set(["absent", "null", "string", "not_a_string"]),
  textLengthBucketClasses: new Set(["unknown", "empty", "too_short", "in_range", "too_long"]),
  evidenceIdsContainerClasses: new Set(["absent", "null", "empty_list", "list", "not_a_list"]),
  chapterNameLengthBucketClasses: new Set(["unknown", "empty", "too_short", "in_range", "too_long"]),
  chapterStatementLengthBucketClasses: new Set(["unknown", "empty", "too_short", "in_range", "too_long"]),
});

/**
 * Project the private diagnostic through its exact public evidence vocabulary.
 *
 * Shape-based string filtering is insufficient: a secret such as `secret`
 * also looks like a short enum. Every retained key and every retained string
 * therefore belongs to an explicit structural vocabulary. Unknown keys and
 * values are dropped instead of being copied into the machine receipt.
 */
// The SEMANTIC BINDING diagnostic of the Runtime: the exact branches of the
// binding decision and the exact structural facts of the source validation.
// It is a CLOSED vocabulary: nothing else is accepted, and no identifier, no
// path, no URL, no Provider or model identity, no title, no text, no media
// and no secret can enter the projection.
// The FROZEN workspace semantic states.  The projection accepts exactly
// these values and it never guesses a state from a missing generation.
const WORKSPACE_SEMANTIC_STATES = new Set([
  "before_publication", "legacy_readonly", "current",
]);

/**
 * The ACTUAL semantic state of ONE workspace response.
 *
 * The value is the frozen workspace enum or NOTHING: an unknown state is
 * unavailable and never an arbitrary string.
 */
function readWorkspaceSemanticState(value) {
  const state = value && typeof value === "object" ? value.semanticState : null;
  return typeof state === "string" && WORKSPACE_SEMANTIC_STATES.has(state) ? state : null;
}

const BINDING_DIAGNOSTIC_SCHEMA = "v3-media-semantic-binding-diagnostic/v1";
const BINDING_DIAGNOSTIC_BRANCHES = new Set([
  "no_head", "missing_semantic_record", "source_unqualified", "bound",
]);
const BINDING_DIAGNOSTIC_FACT_VALUES = new Set([
  "present", "absent", "invalid", "unavailable", "not_applicable", "not_checked",
]);
const BINDING_DIAGNOSTIC_FACT_KEYS = [
  "sourceDocument", "sourceMapping", "sourceExtraction",
  "sourceAsrConsumption", "sourceAudioOrigin", "inputAuthority",
];

/**
 * Project ONE semantic binding diagnostic into the STRICT allowlist.
 *
 * The projection keeps the branch and the structural facts only.  The task
 * identifier, the source identity and every other identifier stay OUT: the
 * outer receipt already binds them.
 */
function sanitizeBindingDiagnostic(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const projected = {};
  if (value.schemaVersion === BINDING_DIAGNOSTIC_SCHEMA) {
    projected.schemaVersion = BINDING_DIAGNOSTIC_SCHEMA;
  }
  if (typeof value.bindingBranch === "string"
      && BINDING_DIAGNOSTIC_BRANCHES.has(value.bindingBranch)) {
    projected.bindingBranch = value.bindingBranch;
  }
  const facts = value.sourceFacts;
  if (facts && typeof facts === "object" && !Array.isArray(facts)) {
    const projectedFacts = {};
    for (const key of BINDING_DIAGNOSTIC_FACT_KEYS) {
      const item = facts[key];
      if (typeof item === "string" && BINDING_DIAGNOSTIC_FACT_VALUES.has(item)) {
        projectedFacts[key] = item;
      }
    }
    if (Object.keys(projectedFacts).length > 0) projected.sourceFacts = projectedFacts;
  }
  return Object.keys(projected).length > 0 ? projected : null;
}

// GC-B6B-PROVIDER-SOURCE-CAUSAL-CLOSURE: the private producer record is
// VERSIONED and v5 is the CURRENT exact contract.  The runner admits the
// current version and the EXPLICIT historical profile, projects each of
// them in its OWN version and refuses an older or an unknown one as
// current evidence.  A historical record is never upgraded.
const SOURCE_PRODUCER_DIAGNOSTIC_SCHEMA = "navia-media-source-producer-diagnostic/v6";
const SOURCE_PRODUCER_PREVIOUS_SCHEMA = "navia-media-source-producer-diagnostic/v5";
const SOURCE_PRODUCER_HISTORICAL_SCHEMA = "navia-media-source-producer-diagnostic/v4";
const SOURCE_PRODUCER_OLDEST_SCHEMA = "navia-media-source-producer-diagnostic/v3";
const SOURCE_PRODUCER_STAGES = [
  "pending_proof", "mapping_finalization", "callback_dispatch",
  "qualification", "write_completion",
];
const SOURCE_PRODUCER_OUTCOMES = new Set(["reached", "refused", "unreached"]);
// The refusal vocabulary of EVERY stage: a stage may only carry a refusal of
// its own vocabulary.
const SOURCE_PRODUCER_STAGE_REFUSALS = {
  pending_proof: new Set([
    "none", "pending_proof_missing", "pending_proof_context_mismatch",
    "pending_proof_cache_entry_mismatch", "pending_proof_selected_representations_missing",
    "pending_proof_unexpected_error",
    "pending_proof_context_unavailable", "pending_proof_lineage_absent",
    "pending_proof_identity_unavailable",
    "pending_proof_cache_entry_absent", "pending_proof_observation_absent",
    "pending_proof_observation_source_mismatch",
    "pending_proof_observation_postprocessor_absent",
    "pending_proof_observation_invalid",
    "pending_proof_observation_transform_unproved",
    "pending_proof_observation_budget_exhausted",
  ]),
  mapping_finalization: new Set(["none", "mapping_proof_failed", "mapping_receipt_not_bound"]),
  callback_dispatch: new Set([
    "none", "callback_not_configured", "callback_no_acquisition_context",
    "callback_no_cache_entry", "callback_no_cache_provenance", "callback_unexpected_error",
  ]),
  qualification: new Set([
    "none", "qualification_observations_mismatch", "qualification_mapping_receipt_rejected",
    "qualification_source_authority_mismatch", "qualification_acquisition_context_mismatch",
    "qualification_dependency_generation_mismatch", "qualification_cache_entry_mismatch",
    "qualification_provenance_mismatch", "qualification_audio_extraction_mismatch",
    "qualification_unexpected_error",
  ]),
  write_completion: new Set([
    "none", "write_local_route_refused", "write_contract_rejected",
    "write_lifetime_rejected", "write_failed", "write_mapping_failed",
  ]),
};
// The EXACT key set of the private producer record.  The v2 record binds the
// STABLE owner tuple of the acquisition: the task, the once-created
// acquisition record and the consumed source identity.  It carries NO outline
// revision: the producer work and the final outline observation are
// different moments.
const SOURCE_PRODUCER_RECORD_KEYS = [
  "schemaVersion", "taskId", "acquisitionRecordId",
  "sourceIdentityDigest", "stages",
];
// The EXACT key set of the HISTORICAL v3 producer record: it has no
// observation object.
const SOURCE_PRODUCER_HISTORICAL_RECORD_KEYS = SOURCE_PRODUCER_RECORD_KEYS;
// The EXACT key set of the v4/v5 producer record: the exact v3
// identity and stage keys PLUS the one exact observation object.
const SOURCE_PRODUCER_CURRENT_RECORD_KEYS = [
  ...SOURCE_PRODUCER_RECORD_KEYS, "observation",
];
// Base v4 observation keys; current v5 additionally requires transport.
const SOURCE_PRODUCER_OBSERVATION_KEYS = [
  "descriptorState", "lastObservationPhase", "exceptionFamily",
  "causeClass", "enteredCount", "completedCount",
];
const SOURCE_PRODUCER_DESCRIPTOR_STATES = new Set([
  "not_checked", "owner_unavailable", "recorder_unconfigured",
  "create_failed", "permission_failed", "ready",
]);
const SOURCE_PRODUCER_OBSERVATION_PHASES = new Set([
  "not_entered", "selection", "postprocessor", "transport_read",
  "budget_import", "video_observation", "audio_observation",
  "serialization", "complete",
]);
const SOURCE_PRODUCER_EXCEPTION_FAMILIES = new Set([
  "none", "attribute", "os", "timeline", "value", "other",
]);
const SOURCE_PRODUCER_CAUSE_CLASSES = new Set([
  "none", "time_exhausted", "size_exhausted", "invalid", "untagged",
]);
// The EXACT key set of one producer stage fact.
const SOURCE_PRODUCER_STAGE_KEYS = ["outcome", "refusal"];
const SOURCE_PRODUCER_TRANSPORT_KEYS = ["readState", "byteCount", "payloadClass", "wrapperFailure"];
// The EXACT key set of the CURRENT wrapper failure facts: the seven
// capsule fields without the schema and without the invocation identity.
const SOURCE_PRODUCER_WRAPPER_KEYS = [
  "operation", "exceptionFamily", "causeClass", "ownerCode", "predicateCode",
  "wrappedExceptionFamily", "catalogSha256",
];
// The EXACT key set of the HISTORICAL v1 wrapper failure facts.
const SOURCE_PRODUCER_WRAPPER_V1_KEYS = ["operation", "exceptionFamily", "causeClass"];
const SOURCE_PRODUCER_WRAPPER_OPERATIONS = new Set([
  "occupied_descriptor", "budget_initialization", "merge_observation", "encoding",
  "owner_revalidation", "transport_write", "final_budget_check",
  "video_observation", "video_serialization", "audio_observation",
  "audio_serialization", "merge_document_encoding",
]);
const SOURCE_PRODUCER_WRAPPER_V1_OPERATIONS = new Set([
  "occupied_descriptor", "budget_initialization", "merge_observation", "encoding",
  "owner_revalidation", "transport_write", "final_budget_check",
]);
const SOURCE_PRODUCER_OWNER_CODES = new Set([
  "DISPLAY_TIME_MAPPING_UNSUPPORTED", "DISPLAY_SOURCE_UNAVAILABLE",
]);
// The SHARED runtime refusal catalog: it is the ONE finite map of the
// refusing conditions.  The Python codec and this runner read the SAME
// file, there is no duplicated tag range and there is no accept-any-tag
// rule.  The load is LAZY and BEST EFFORT: a missing, a malformed or a
// drifted catalog makes the CURRENT diagnostic facts unavailable and it
// never changes the legacy behaviour or the native dispatch.
const REFUSAL_CATALOG_RELATIVE = "services/local-runtime/navia_runtime/modules/media_companion/acquisition/timeline_refusal_predicates.json";
const REFUSAL_CATALOG_SCHEMA = "navia-timeline-refusal-predicates/internal-v1";
// The INDEPENDENTLY FROZEN canonical digest of the shared catalog and the
// INDEPENDENTLY FROZEN digest of the BEFORE source of the owner that owns
// the refusing conditions.  They are the AUTHORITY of the catalog: a
// digest that is recomputed from the rows that were read is self-signing
// and it is never an authority.
const REFUSAL_CATALOG_CANONICAL_SHA256 =
  "3435609908aa34004506aee6227129f1d0eaa2ae3b1f1631a762ae14b984a92b";
const REFUSAL_CATALOG_SOURCE_BEFORE_SHA256 =
  "c082625ef14c3244f040c46c177315b82514d34b1d82feba4c0aa431f77ae8ef";
const REFUSAL_CATALOG_KEYS = ["predicates", "schemaVersion", "sourceBeforeSha256"];
const REFUSAL_CATALOG_ROW_KEYS = [
  "id", "function", "line", "column", "callFamily", "callAstSha256",
  "expectedOwnerCode",
];
let refusalCatalogState;

/** The SHARED refusal catalog, loaded lazily at the diagnostic boundary. */
function loadRefusalCatalog() {
  if (refusalCatalogState !== undefined) return refusalCatalogState;
  refusalCatalogState = null;
  try {
    const raw = fs.readFileSync(path.join(productRoot, ...REFUSAL_CATALOG_RELATIVE.split("/")), "utf8");
    const document = JSON.parse(raw);
    if (!document || typeof document !== "object" || Array.isArray(document)) return null;
    if (!exactKeySet(document, REFUSAL_CATALOG_KEYS)) return null;
    if (document.schemaVersion !== REFUSAL_CATALOG_SCHEMA) return null;
    if (typeof document.sourceBeforeSha256 !== "string"
      || !/^[0-9a-f]{64}$/.test(document.sourceBeforeSha256)) return null;
    if (document.sourceBeforeSha256 !== REFUSAL_CATALOG_SOURCE_BEFORE_SHA256) return null;
    if (!Array.isArray(document.predicates) || document.predicates.length === 0) return null;
    const rows = new Map();
    for (const row of document.predicates) {
      if (!row || typeof row !== "object" || Array.isArray(row)) return null;
      if (!exactKeySet(row, REFUSAL_CATALOG_ROW_KEYS)) return null;
      if (typeof row.id !== "string" || rows.has(row.id)) return null;
      rows.set(row.id, row);
    }
    const digest = sha256(Buffer.from(canonicalJson(document), "utf8"));
    if (digest !== REFUSAL_CATALOG_CANONICAL_SHA256) {
      // The catalog is MUTATED or it is re-signed by its own rows: the
      // frozen digest is the authority and a recomputed one never is.
      refusalCatalogState = null;
      return refusalCatalogState;
    }
    refusalCatalogState = { rows, sha256: digest };
  } catch {
    refusalCatalogState = null;
  }
  return refusalCatalogState;
}
const SOURCE_PRODUCER_PAYLOAD_CLASSES = new Set([
  "empty", "legacy_invalid", "invalid_json", "invalid_envelope", "success_envelope", "failure_envelope",
]);

function sanitizeProducerTransport(value, version, catalog) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  if (!exactKeySet(value, SOURCE_PRODUCER_TRANSPORT_KEYS)) return null;
  if (value.readState === "not_read" || value.readState === "read_failed") {
    if (value.byteCount !== null || value.payloadClass !== "not_checked" || value.wrapperFailure !== null) return null;
    return { readState: value.readState, byteCount: null, payloadClass: "not_checked", wrapperFailure: null };
  }
  if (value.readState !== "read" || !Number.isInteger(value.byteCount)
    || value.byteCount < 0 || value.byteCount > 16 * 1024 ** 2
    || !SOURCE_PRODUCER_PAYLOAD_CLASSES.has(value.payloadClass)) return null;
  if ((value.byteCount === 0) !== (value.payloadClass === "empty")) return null;
  if (value.payloadClass === "legacy_invalid" && value.byteCount !== 7) return null;
  let wrapper = null;
  if (value.payloadClass === "failure_envelope") {
    if (value.byteCount > 512) return null;
    const fact = value.wrapperFailure;
    if (!fact || typeof fact !== "object" || Array.isArray(fact)) return null;
    if (version === SOURCE_PRODUCER_DIAGNOSTIC_SCHEMA) {
      // The CURRENT wrapper facts are the exact seven capsule fields and
      // every relation of the shared catalog is exact.
      if (!exactKeySet(fact, SOURCE_PRODUCER_WRAPPER_KEYS)) return null;
      if (!SOURCE_PRODUCER_WRAPPER_OPERATIONS.has(fact.operation)) return null;
      if (!SOURCE_PRODUCER_EXCEPTION_FAMILIES.has(fact.exceptionFamily) || fact.exceptionFamily === "none") return null;
      if (!SOURCE_PRODUCER_CAUSE_CLASSES.has(fact.causeClass) || fact.causeClass === "none") return null;
      if (fact.exceptionFamily !== "timeline" && fact.causeClass !== "untagged") return null;
      if (fact.ownerCode !== null && !SOURCE_PRODUCER_OWNER_CODES.has(fact.ownerCode)) return null;
      if (fact.exceptionFamily !== "timeline" && fact.ownerCode !== null) return null;
      if (fact.predicateCode !== null && typeof fact.predicateCode !== "string") return null;
      if ((fact.exceptionFamily !== "timeline" || fact.ownerCode === null) && fact.predicateCode !== null) return null;
      if (fact.wrappedExceptionFamily !== null
        && (!SOURCE_PRODUCER_EXCEPTION_FAMILIES.has(fact.wrappedExceptionFamily)
          || fact.wrappedExceptionFamily === "none")) return null;
      if (fact.exceptionFamily !== "timeline" && fact.wrappedExceptionFamily !== null) return null;
      if (typeof fact.catalogSha256 !== "string" || !/^[0-9a-f]{64}$/.test(fact.catalogSha256)) return null;
      // The digest is the digest of the catalog that was really read and a
      // merely well-formed caller hash is refused.
      if (!catalog || fact.catalogSha256 !== catalog.sha256) return null;
      // A predicate is admitted only with the owner code that its own
      // catalog row declares.
      if (fact.predicateCode !== null) {
        const row = catalog.rows.get(fact.predicateCode);
        if (!row || row.expectedOwnerCode !== fact.ownerCode) return null;
      }
      wrapper = {
        operation: fact.operation,
        exceptionFamily: fact.exceptionFamily,
        causeClass: fact.causeClass,
        ownerCode: fact.ownerCode,
        predicateCode: fact.predicateCode,
        wrappedExceptionFamily: fact.wrappedExceptionFamily,
        catalogSha256: fact.catalogSha256,
      };
    } else {
      // The HISTORICAL v1 wrapper facts keep their own exact shape and
      // they are never upgraded.
      if (!exactKeySet(fact, SOURCE_PRODUCER_WRAPPER_V1_KEYS)) return null;
      if (!SOURCE_PRODUCER_WRAPPER_V1_OPERATIONS.has(fact.operation)) return null;
      if (!SOURCE_PRODUCER_EXCEPTION_FAMILIES.has(fact.exceptionFamily) || fact.exceptionFamily === "none") return null;
      if (!SOURCE_PRODUCER_CAUSE_CLASSES.has(fact.causeClass) || fact.causeClass === "none") return null;
      if (fact.exceptionFamily !== "timeline" && fact.causeClass !== "untagged") return null;
      wrapper = { operation: fact.operation, exceptionFamily: fact.exceptionFamily, causeClass: fact.causeClass };
    }
  } else if (value.wrapperFailure !== null) return null;
  return { readState: value.readState, byteCount: value.byteCount,
    payloadClass: value.payloadClass, wrapperFailure: wrapper };
}

/**
 * Project ONE private source producer diagnostic into the STRICT allowlist.
 *
 * The projection keeps the stage outcomes and their fixed refusal enums
 * only.  The task, the acquisition and the source identity digest stay OUT:
 * the outer receipt already binds them.
 */
function sanitizeSourceProducerDiagnostic(value, expected) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const current = value.schemaVersion === SOURCE_PRODUCER_DIAGNOSTIC_SCHEMA;
  const previous = value.schemaVersion === SOURCE_PRODUCER_PREVIOUS_SCHEMA;
  const historical = value.schemaVersion === SOURCE_PRODUCER_HISTORICAL_SCHEMA;
  const oldest = value.schemaVersion === SOURCE_PRODUCER_OLDEST_SCHEMA;
  if (!current && !previous && !historical && !oldest) return null;
  if (!exactKeySet(value, current || previous || historical
    ? SOURCE_PRODUCER_CURRENT_RECORD_KEYS
    : SOURCE_PRODUCER_HISTORICAL_RECORD_KEYS)) return null;
  // The EXPECTED identity is NEVER taken from the record: it is the runner's
  // own observation of the task and of the source, and the acquisition of
  // the task's durable source document.
  if (typeof value.taskId !== "string" || value.taskId !== expected.taskId) return null;
  if (typeof value.sourceIdentityDigest !== "string") return null;
  if (value.sourceIdentityDigest !== expected.sourceIdentityDigest) return null;
  if (typeof value.acquisitionRecordId !== "string") return null;
  if (value.acquisitionRecordId !== expected.acquisitionRecordId) return null;
  const stages = value.stages;
  if (!stages || typeof stages !== "object" || Array.isArray(stages)) return null;
  if (!exactKeySet(stages, SOURCE_PRODUCER_STAGES)) return null;
  const projected = { schemaVersion: value.schemaVersion, stages: {} };
  for (const stage of SOURCE_PRODUCER_STAGES) {
    const fact = stages[stage];
    if (!fact || typeof fact !== "object" || Array.isArray(fact)) return null;
    if (!exactKeySet(fact, SOURCE_PRODUCER_STAGE_KEYS)) return null;
    if (!SOURCE_PRODUCER_OUTCOMES.has(fact.outcome)) return null;
    const allowed = SOURCE_PRODUCER_STAGE_REFUSALS[stage];
    if (!allowed.has(fact.refusal)) return null;
    // An UNREACHED stage cannot carry a refusal.
    if (fact.outcome === "unreached" && fact.refusal !== "none") return null;
    // A REACHED stage cannot hide a refusal.
    if (fact.outcome === "reached" && fact.refusal !== "none") return null;
    // A REFUSED stage must carry an actual refusal.
    if (fact.outcome === "refused" && fact.refusal === "none") return null;
    projected.stages[stage] = { outcome: fact.outcome, refusal: fact.refusal };
  }
  if (current || previous || historical) {
    // v4/v5/v6 carry ONE exact observation object. Only v5/v6 add transport.
    // ACTUAL descriptor and observation boundaries of the download
    // composition.
    const observation = value.observation;
    if (!observation || typeof observation !== "object" || Array.isArray(observation)) return null;
    if (!exactKeySet(observation, current || previous
      ? [...SOURCE_PRODUCER_OBSERVATION_KEYS, "transport"] : SOURCE_PRODUCER_OBSERVATION_KEYS)) return null;
    if (!SOURCE_PRODUCER_DESCRIPTOR_STATES.has(observation.descriptorState)) return null;
    if (!SOURCE_PRODUCER_OBSERVATION_PHASES.has(observation.lastObservationPhase)) return null;
    if (!SOURCE_PRODUCER_EXCEPTION_FAMILIES.has(observation.exceptionFamily)) return null;
    if (!SOURCE_PRODUCER_CAUSE_CLASSES.has(observation.causeClass)) return null;
    const entered = observation.enteredCount;
    const completed = observation.completedCount;
    if (!Number.isInteger(entered) || entered < 0) return null;
    if (!Number.isInteger(completed) || completed < 0 || completed > entered) return null;
    projected.observation = {
      descriptorState: observation.descriptorState,
      lastObservationPhase: observation.lastObservationPhase,
      exceptionFamily: observation.exceptionFamily,
      causeClass: observation.causeClass,
      enteredCount: entered,
      completedCount: completed,
    };
    if (current || previous) {
      const transport = sanitizeProducerTransport(
        observation.transport, value.schemaVersion, loadRefusalCatalog(),
      );
      if (transport === null) return null;
      projected.observation.transport = transport;
    }
  }
  projected.binding = {
    taskIdMatched: true,
    sourceIdentityMatched: true,
    acquisitionMatched: true,
  };
  return projected;
}

/**
 * Read the PRIVATE source producer diagnostic of THIS task.
 *
 * Only the exact task-owned record is read: every component between the
 * owned media root and the record is validated, a LINK is refused and an
 * absent, foreign or malformed record stays explicitly unavailable.
 */
/**
 * The EXPECTED acquisition of THIS task.
 *
 * It is read from the task's DURABLE source document: the receipt that the
 * qualification wrote.  A task without that receipt has NO expected
 * acquisition: the expectation stays unavailable and it is never invented.
 */
/**
 * The EXPECTED owner tuple of THIS acquisition.
 *
 * It comes from the EXISTING authenticated local acquisition GET, with the
 * runner's own issued companion session and the owned extension origin.  It
 * never enumerates a directory, never guesses a filename and never reads the
 * producer record for its own identity.  An owner identity that the route
 * cannot provide stays unresolved: the producer evidence is then
 * unavailable, never partially accepted.
 */
async function expectedOwnerTuple(taskId, headers) {
  // The EXISTING authenticated route needs the ISSUED companion session:
  // without it the expectation is unavailable, never a partial one.
  if (!headers || typeof headers !== "object") return null;
  let response = null;
  try {
    response = await harnessFetch(
      `http://127.0.0.1:${runtimePort}/v1/media/acquisitions/${encodeURIComponent(taskId)}`,
      { method: "GET", headers },
    );
  } catch {
    return null;
  }
  if (!response || response.status !== 200) return null;
  let json = null;
  try {
    json = await response.json();
  } catch {
    return null;
  }
  const task = json?.data?.task ?? null;
  if (!task || typeof task !== "object") return null;
  const ownerTask = task.taskId;
  const acquisition = task.acquisitionRecordId;
  const source = task.sourceIdentity;
  if (typeof ownerTask !== "string" || ownerTask !== taskId) return null;
  if (typeof acquisition !== "string" || !acquisition) return null;
  if (typeof source !== "string" || !source) return null;
  // The owner tuple is cross-checked against the runner's OWN current source
  // UNCONDITIONALLY: an unknown own source is unavailable evidence and it
  // never disables the comparison.
  const own = observed.sourceIdentity;
  if (typeof own !== "string" || !own) return null;
  if (source !== own) return null;
  return {
    taskId: ownerTask,
    acquisitionRecordId: acquisition,
    sourceIdentityDigest: sha256(source),
  };
}

async function readSourceProducerDiagnostic(headers) {
  const taskId = observed.taskId ?? "";
  if (!/^media_task_[0-9a-f]{32}$/.test(taskId)) return null;
  const privateRoot = path.join(mediaTaskRoot, "product-evidence");
  const producerRoot = path.join(privateRoot, "source-producer");
  const directory = path.join(producerRoot, taskId);
  const candidate = path.join(directory, "source-producer-diagnostic.json");
  try {
    for (const component of [privateRoot, producerRoot, directory]) {
      const status = fs.lstatSync(component);
      if (!status.isDirectory()) return null;
    }
    const status = fs.lstatSync(candidate);
    if (!status.isFile()) return null;
    const parsed = JSON.parse(fs.readFileSync(candidate, "utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    // The EXPECTED identity comes from the REAL owner through the existing
    // authenticated route, never from the record that is being checked.
    const expected = await expectedOwnerTuple(taskId, headers);
    if (expected === null) return null;
    return sanitizeSourceProducerDiagnostic(parsed, expected);
  } catch {
    // The producer diagnostic is a record, never a gate.
    return null;
  }
}

/**
 * Read the PRIVATE semantic binding diagnostic of THIS task.
 *
 * Only the exact task/run-owned record is read: the runner never searches a
 * directory, it never reads another task's record and an unavailable or
 * malformed diagnostic stays explicitly unavailable.
 */
function readSemanticBindingDiagnostic() {
  const taskId = observed.taskId ?? "";
  if (!/^media_task_[0-9a-f]{32}$/.test(taskId)) return null;
  const productEvidenceRoot = path.join(mediaTaskRoot, "product-evidence");
  const diagnosticsRoot = path.join(productEvidenceRoot, "diagnostics");
  const directory = path.join(diagnosticsRoot, taskId);
  const candidate = path.join(directory, "semantic-binding-diagnostic.json");
  try {
    // EVERY component between the owned media root and the record is
    // validated and a LINK is refused BEFORE the record is read: a
    // correctly spelled path alone is not ownership.
    for (const component of [mediaTaskRoot, productEvidenceRoot, diagnosticsRoot, directory]) {
      const componentStatus = fs.lstatSync(component);
      if (!componentStatus.isDirectory()) return null;
    }
    const status = fs.lstatSync(candidate);
    if (!status.isFile()) return null;
    const parsed = JSON.parse(fs.readFileSync(candidate, "utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    // A FOREIGN diagnostic is discarded.
    if (parsed.taskId !== taskId) return null;
    // The EXACT schema and the REQUIRED structure are validated before ANY
    // projection: a wrong or missing schema, a missing branch or missing
    // facts and an invalid enum value are EXPLICITLY UNAVAILABLE and never
    // a partially usable record.
    if (parsed.schemaVersion !== BINDING_DIAGNOSTIC_SCHEMA) return null;
    if (typeof parsed.bindingBranch !== "string") return null;
    if (!BINDING_DIAGNOSTIC_BRANCHES.has(parsed.bindingBranch)) return null;
    const facts = parsed.sourceFacts;
    if (!facts || typeof facts !== "object" || Array.isArray(facts)) return null;
    for (const key of BINDING_DIAGNOSTIC_FACT_KEYS) {
      const item = facts[key];
      if (typeof item !== "string" || !BINDING_DIAGNOSTIC_FACT_VALUES.has(item)) return null;
    }
    return sanitizeBindingDiagnostic(parsed);
  } catch {
    // The diagnostic is a record, never a gate.
    return null;
  }
}

function sanitizeDiagnostic(value, key = null) {
  if (value === null || value === undefined) return null;
  if (typeof value === "boolean") return DIAGNOSTIC_BOOLEAN_KEYS.has(key) ? value : null;
  if (typeof value === "number") {
    return DIAGNOSTIC_NUMBER_KEYS.has(key) && Number.isFinite(value) && value >= 0 ? value : null;
  }
  if (typeof value === "string") {
    if (key === "schemaVersion" && /^v3-media-grounded-chapter-diagnostic(?:-set)?\/v[12]$/.test(value)) return value;
    if ((key === "failureCode" || key === "violationCode") && CHAPTER_FAILURE_CODES.has(value)) return value;
    return DIAGNOSTIC_ENUMS[key]?.has(value) ? value : null;
  }
  if (Array.isArray(value)) {
    if (!DIAGNOSTIC_ARRAY_KEYS.has(key)) return null;
    return value.map((item) => sanitizeDiagnostic(item, key)).filter((item) => item !== null);
  }
  if (typeof value === "object") {
    const sanitized = {};
    for (const [childKey, item] of Object.entries(value)) {
      if (!DIAGNOSTIC_KEYS.has(childKey)) continue;
      const clean = sanitizeDiagnostic(item, childKey);
      if (clean !== null) sanitized[childKey] = clean;
    }
    return sanitized;
  }
  return null;
}

/**
 * Sanitize ONE private Provider transport record.
 *
 * The record carries the validated upstream status and the closed error
 * family only.  An UNKNOWN count requires an empty list: it means
 * uninstrumented and it is never a zero physical request count.
 */
function sanitizeProviderTransport(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  if (!exactKeySet(value, PROVIDER_TRANSPORT_KEYS)) return null;
  if (value.schemaVersion !== PROVIDER_TRANSPORT_SCHEMA) return null;
  if (typeof value.attemptCountKnown !== "boolean") return null;
  if (!Array.isArray(value.attempts)) return null;
  if (value.attemptCountKnown === false && value.attempts.length !== 0) return null;
  if (value.attempts.length > PROVIDER_TRANSPORT_MAX_ATTEMPTS) return null;
  const attempts = [];
  for (const attempt of value.attempts) {
    if (!attempt || typeof attempt !== "object" || Array.isArray(attempt)) return null;
    if (!exactKeySet(attempt, PROVIDER_TRANSPORT_ATTEMPT_KEYS)) return null;
    const status = attempt.upstreamHttpStatus;
    if (status !== null && (
      typeof status !== "number" || !Number.isInteger(status) || status < 100 || status > 599
    )) return null;
    if (!PROVIDER_TRANSPORT_FAMILIES.has(attempt.errorFamily)) return null;
    // A successful family REQUIRES an observed status: it is never
    // inferred from an absent one.
    if (attempt.errorFamily === "none" && status === null) return null;
    attempts.push({ upstreamHttpStatus: status, errorFamily: attempt.errorFamily });
  }
  return {
    schemaVersion: PROVIDER_TRANSPORT_SCHEMA,
    attemptCountKnown: value.attemptCountKnown,
    attempts,
  };
}

/**
 * Sanitize ONE private chapter stage of an EXPLICIT profile.
 *
 * The stage of the CURRENT v2 set carries the REQUIRED provider
 * transport and the stage of the HISTORICAL v1 set carries only its own
 * ten fields: a transport field in the wrong place is refused.
 *
 * The CURRENT profile also enforces the COUNT AGREEMENT: a KNOWN
 * transport count is the ACTUAL number of attempts of the stage and it
 * MUST agree with the stage's own outbound attempt count.  An UNKNOWN
 * count carries no attempt and it never contradicts the count: the early
 * no-provider stage keeps its own null count.
 */
function sanitizeChapterStage(value, current) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  if (!exactKeySet(value, current ? CHAPTER_STAGE_KEYS_V2 : CHAPTER_STAGE_KEYS_V1)) return null;
  if (value.schemaVersion !== (current ? CHAPTER_STAGE_SCHEMA_V2 : CHAPTER_STAGE_SCHEMA_V1)) return null;
  if (!isChapterFailureCode(value.failureCode)) return null;
  if (value.chapterBalance && typeof value.chapterBalance === "object"
      && Object.hasOwn(value.chapterBalance, "violationCode")
      && !isChapterFailureCode(value.chapterBalance.violationCode)) return null;
  // The RAW outbound attempt count is validated BEFORE the sanitization:
  // the domain is an exact integer or null, a boolean is not a count, a
  // string is not a count and a malformed value is never coerced and
  // never silently dropped.
  const rawCount = value.providerOutboundHttpAttempts;
  if (rawCount !== null && (
    typeof rawCount !== "number" || !Number.isInteger(rawCount) || rawCount < 0
  )) return null;
  const stage = { ...value };
  let transport = null;
  if (current) {
    transport = sanitizeProviderTransport(value.providerTransport);
    if (transport === null) return null;
    delete stage.providerTransport;
  }
  const sanitized = sanitizeDiagnostic(stage);
  if (!sanitized || typeof sanitized !== "object" || Array.isArray(sanitized)) return null;
  const projected = { ...sanitized, schemaVersion: value.schemaVersion };
  if (current) {
    projected.providerTransport = transport;
    if (transport.attemptCountKnown === true) {
      // The KNOWN count IS the actual number of attempts: a missing or a
      // disagreeing count refuses the stage instead of projecting a
      // partial proof.
      if (rawCount === null) return null;
      if (rawCount !== transport.attempts.length) return null;
    } else if (typeof rawCount === "number" && rawCount > 0) {
      // An UNKNOWN count with a POSITIVE count is a contradiction: the
      // stage claims attempts that it cannot describe.  The refusal is
      // PER STAGE: an earlier known stage never substitutes for it and
      // the terminal stage is never exempt.
      return null;
    }
  }
  return projected;
}

/**
 * Sanitize the private chapter diagnostic set of ONE task.
 *
 * The envelope keys are EXACT and the profiles are STRICT: the current v2
 * set contains ONLY v2 stages and the historical v1 set contains ONLY the
 * strict v1 stages.  A mixed, a missing or an unknown version refuses the
 * WHOLE set and it is never partially usable.
 *
 * The EXPECTED profile is EXPLICIT and it is never inferred from the
 * record.  The task binding is REQUIRED: the record names a CANONICAL
 * task identity and, when this run observed its own task, the record IS
 * the record of that observed task.  The identity itself is REDACTED
 * from the projection: the outer receipt already binds the task.
 */
function sanitizeChapterDiagnosticSet(value, expected) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  if (!exactKeySet(value, ["schemaVersion", "taskId", "stages"])) return null;
  const current = expected.profile === CHAPTER_PROFILE_CURRENT;
  const expectedSchema = current ? CHAPTER_SET_SCHEMA_V2 : CHAPTER_SET_SCHEMA_V1;
  if (value.schemaVersion !== expectedSchema) return null;
  if (typeof value.taskId !== "string" || !CHAPTER_TASK_ID_PATTERN.test(value.taskId)) return null;
  // The EXPECTED task is INDEPENDENT of the record: it is the runner's
  // own observation of THIS run and it is never taken from the record.
  // Its ABSENCE refuses the record BEFORE any projection: a record is
  // never bound to itself and a comparison is never skipped.
  if (typeof expected.taskId !== "string" || !expected.taskId) return null;
  if (value.taskId !== expected.taskId) return null;
  if (!Array.isArray(value.stages)) return null;
  const stages = [];
  for (const stage of value.stages) {
    const clean = sanitizeChapterStage(stage, current);
    if (clean === null) return null;
    stages.push(clean);
  }
  return { schemaVersion: value.schemaVersion, stages };
}

function writeMachineReceipt() {
  const receipt = {
    schemaVersion: "v3-5.10-b5-3-source-receipt/v1",
    runId: args["run-id"],
    order: Number(args.order),
    bvid: args.bvid,
    registrySha256: ACTIVE_REGISTRY_SHA256,
    taskId: observed.taskId,
    taskNamespace: TASK_NAMESPACE,
    taskRevision: observed.taskRevision,
    sourceIdentity: observed.sourceIdentity,
    dependencyGeneration: observed.dependencyGeneration,
    route: observed.route,
    disposition: finalDisposition,
    startedAtUtc,
    finishedAtUtc: new Date().toISOString(),
    providerId: observed.providerId,
    selectedProviderId: SELECTED_PROVIDER_ID,
    endpointClass: observed.endpointClass,
    selectedEndpointClass: PROVIDER_LOCK,
    uploadCounters: observed.uploadCounters,
    audioOutputCount: 0,
    tabCaptureCount: observed.tabCaptureCount,
    focusEventCount: observed.focusEventCount,
    focusTargetOwned: observed.focusTargetOwned,
    cookieInjectionCount: injectedCookieCount.value,
    cookie: {
      requiredNamesPresent: cookieInspection.requiredNamesPresent,
      allowedNameSetSha256: cookieInspection.allowedNameSetSha256,
      usableCookieCount: cookieInspection.usableCookieCount,
    },
    visionProviderId: visionProvider.providerId,
    extensionPermissionMode: "pregranted_test_fixture",
    extensionManifestOriginalSha256: extensionFixture?.originalSha ?? null,
    extensionManifestFixtureSha256: extensionFixture?.modifiedSha ?? null,
    runtimeDatabaseRef: sha256(dbPath),
    chromeProfileRef: sha256(profilePath),
    derivativeSha256: observed.derivativeSha256,
    receiptSha256: observed.receiptSha256,
    evidenceSha256: observed.evidenceSha256,
  };
  writeJson(path.join(bvidEvidenceDir, "b5-source-receipt.json"), receipt);
  return receipt;
}

// --- Helper: free port for runtime --------------------------------------------
async function freePort() {
  return new Promise((resolve, reject) => {
    const server = http.createServer();
    server.listen(0, "127.0.0.1", () => {
      const port = server.address().port;
      server.close(() => resolve(port));
    }).once("error", reject);
  });
}

/** Is the port free? An occupied port is refused, never reused. */
async function isPortFree(port) {
  return new Promise((resolve) => {
    const server = http.createServer();
    server.once("error", () => resolve(false));
    server.listen(port, "127.0.0.1", () => server.close(() => resolve(true)));
  });
}

// --- Per-BVID runtime companion (avoid T01's hardcoded port 17861) -----------
function startIsolatedRuntime(port, extensionId) {
  const child = spawn(runtimePython, [
    "-m", "uvicorn", "navia_runtime.app:app",
    "--host", "127.0.0.1", "--port", String(port),
  ], {
    cwd: runtimeRoot,
    env: {
      ...process.env,
      NAVIA_DB_PATH: dbPath,
      NAVIA_MEDIA_TASK_ROOT: mediaTaskRoot,
      NAVIA_MEDIA_ASR_TASK_ROOT: mediaAsrTaskRoot,
      NAVIA_MEDIA_DOWNLOAD_CACHE_ROOT: mediaDownloadCacheRoot,
      NAVIA_LOCAL_FILES_EXTENSION_ID: extensionId,
      NAVIA_CHAT_PROVIDER: PROVIDER_LOCK,
      // WP-A: the verified managed tools and the ASR installation are the
      // PRODUCT's own roots. The isolated Runtime verifies them itself.
      NAVIA_MEDIA_TOOL_ROOT: ownedProductPaths.managedTools,
      NAVIA_ASR_ROOT: ownedProductPaths.asrRoot,
      // The isolated Runtime reads the Provider METADATA from the owned copy.
      // The secret itself stays in the OS credential store.
      NAVIA_VISION_PROVIDER_DB_PATH: visionProviderDbPath,
      PYTHONPATH: ".",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.naviaClosed = false;
  child.once("close", () => { child.naviaClosed = true; });
  return child;
}

async function waitForIsolatedRuntime(port, timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await harnessFetch(`http://127.0.0.1:${port}/v1/health`);
      if (res.ok) return;
    } catch { /* still starting */ }
    await wait(500);
  }
  throw new Error(`isolated runtime on port ${port} did not become healthy`);
}

let browser = null;
// The owned browser HANDLE of this source and its LAUNCH PLAN. They are
// module level because the finalizer reports their facts.
let browserHandle = null;
let launchPlan = null;
// The browser PHASE state machine. It is monotonic: a phase is never
// cleared, so a post-establishment failure keeps its own code.
const browserPhases = createBrowserPhaseState();
// The OFFICIAL browser scratch of this source. It is owned by the
// preparation and it is removed by this run's finally path.
let browserScratch = null;
// GC-B6L-R2: the CHILD of the batch that THIS source owns. It is the only
// directory this runner may write private browser state into and the only
// directory its finally path may remove.
let browserScratchChild = null;
// GC-B6L-R3: the creation window of the batch and the declared creation
// instant of THIS child. They bound the marker timestamp of the child.
let scratchBatchWindowStartMs = null;
let scratchBatchWindowEndMs = null;
let scratchBatchDeclaredCreatedAtUtc = null;
let chromeCleanup = null;
let runtime = null;
let finalDisposition = "failed";
let sourceReadyForCompletion = false;
let finishReason = "unknown";
const startedAtUtc = new Date().toISOString();
// The facts the single finalizer writes. They are module level so that the
// success path, the failure path and the finally path all publish the SAME
// durable state.
let chromeCmdline = "";
let chromePid = null;
let chromeLaunchLineSha256 = null;
// TRUE while the owned browser process is being launched. A browser-plane
// failure inside this window keeps its own stable code.
let browserLaunchAttempted = false;
let runtimePort = null;  // the test-only Runtime double may set it
// The AUTHENTICATED companion headers of the issued session.  They live in
// the runner scope: the private producer reader is a MODULE function and it
// must never resolve an identifier that is out of its scope.  Before the
// session is issued they stay absent and the producer evidence is
// unavailable, never a crash.
let companionHeaders = null;
let publishedReceipt = null;
let publishedDerivative = null;
let publishedDerivativeBytes = null;
let failureCode = null;
let failureMessage = null;
let muteAudioVerified = false;
let cleanupFacts = { runtimeScratchDeleted: null, profileRootDeleted: null };
let finalizerRan = false;
let cleanupFailure = null;
// GC-B6H-R: the LATCHED execution-closure failure. Once a closure check
// failed, the source fails closed: a later healthy observation never clears
// it.
let closureFailureLatched = false;
// TRUE when the PUBLISHED ARTIFACT carries an absolute path. The artifact is
// never rewritten, so the condition fails the source closed.
let artifactPrivacyViolation = false;
let runtimeFailureCode = null;
let runtimeFailureStatus = null;
// The durable stage action ledger. It is opened BEFORE the first external
// action and finalized in the finally path.
const candidateRunId = args["run-id"] ?? "unknown-run";
const stageRoot = resolveStageRoot({ environment: process.env, repositoryRoot: repoRoot });
const ledger = openStageLedger({ stageRoot, candidateRunId });
// The GC-B6L browser accounting: the launch ATTEMPT, the established
// browser and the visible window are three separate, idempotent facts.
const browserAccounting = createBrowserAccounting({ ledger });

// The owned session inputs. The cookie file is the EXPLICITLY authorized one;
// nothing is searched for and no value is ever printed.
// The product dependency inputs are resolved from the TOOL root: the
// snapshot never holds the private product state.
const ownedProductPaths = resolveOwnedProductPaths({
  environment: process.env,
  repositoryRoot: toolRoot,
});
const cookieResolution = resolveCookieFile({ environment: process.env });
// The cookie file is READ only inside the flow, never at import time.
let cookieInspection = null;
const injectedCookieCount = { value: 0 };
const visionProvider = { providerId: null, dbPath: null };
// MODULE level: `startIsolatedRuntime` is a module-level function and may not
// read a block-scoped declaration.
let visionProviderDbPath = null;
const extensionFixture = { fixturePath: null, originalSha: null, modifiedSha: null, merged: [] };
// The redacted observation lists. They are MODULE level because the failure
// path (outside the try block) reports them.
const resolveResponses = [];
const acquisitionPosts = [];
const runtimeCalls = [];
/**
 * Verify the SEALED SNAPSHOT of THIS candidate.
 *
 * GC-B6H-R: the verification runs against the SNAPSHOT bytes, because the
 * snapshot IS the execution root. It runs BEFORE any external action and
 * again after the owner cleanup, so a byte that changed DURING the source
 * is a defect of the candidate.
 *
 * A candidate path (the required switch is on) without a manifest and a
 * snapshot root is INVALID: the run stops before the grant, before the
 * Cookie read and before Chrome.
 */
function verifyCandidateClosure(stage) {
  const manifestPath = candidateRoots.manifestPath;
  const snapshotRoot = candidateRoots.snapshotRoot;
  // A normal B6 capture is always a candidate path. The order-2 diagnostic
  // canary remains a non-candidate observation and keeps its separate gate.
  const offlineCaptureHarness = process.env.NAVIA_B5_TEST_NO_BROWSER === "1"
    && Boolean(process.env.NAVIA_B5_TEST_RUNTIME_URL)
    && Boolean(process.env.NAVIA_B5_TEST_DB_PATH)
    && Boolean(process.env.NAVIA_B5_TEST_MEDIA_TASK_ROOT);
  const required = candidatePathRequired({
    environment: process.env,
    canary: canaryMode,
    offlineHarness: offlineCaptureHarness,
  });
  const record = (verdict) => {
    observed.executionClosure = {
      stage,
      present: verdict.present,
      ok: verdict.ok,
      codes: verdict.codes,
      fileCount: verdict.fileCount ?? 0,
      driftedCount: verdict.driftedCount ?? 0,
      missingCount: verdict.missingCount ?? 0,
      extraCount: verdict.extraCount ?? 0,
      // GC-B6O: the SAFE identities of the runtime-loaded contracts of the
      // sealed closure. They are a key, a digest and a byte count.
      contractInputs: verdict.contractInputs ?? [],
    };
    return verdict;
  };
  if (!manifestPath || !snapshotRoot) {
    if (!required) {
      return record({ present: false, ok: null, codes: [] });
    }
    return record({
      present: false,
      ok: false,
      codes: [CANDIDATE_STOP_CODE.SNAPSHOT_ABSENT],
    });
  }
  let manifest = null;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  } catch (error) {
    return record({
      present: true,
      ok: false,
      codes: ["EXECUTION_CLOSURE_SCHEMA_INVALID"],
    });
  }
  const verdict = verifyExecutionSnapshot({ manifest, snapshotRoot, toolRoot });
  return record({
    present: true,
    ok: verdict.ok,
    codes: verdict.codes,
    fileCount: Number(manifest.fileCount ?? 0),
    driftedCount: verdict.drifted.length,
    missingCount: verdict.missing.length,
    extraCount: verdict.extra.length,
    contractInputs: contractInputIdentities(manifest),
  });
}

/**
 * The TEST-ONLY snapshot mutation seam.
 *
 * It exists so the offline suite can drive the REAL post-source closure
 * check: the seam changes ONE byte of the sealed snapshot right before the
 * verification, so the verification fails for a REAL reason. It is OFF
 * unless the environment names a file, and it can only CREATE a failure: it
 * never hides one.
 */
function mutateSnapshotForTest() {
  const relative = process.env.NAVIA_B5_TEST_SNAPSHOT_MUTATION || null;
  if (!relative || !candidateRoots.snapshotRoot) return null;
  if (relative.startsWith("/") || relative.includes("..")) return null;
  const target = path.join(candidateRoots.snapshotRoot, relative);
  if (!fs.existsSync(target)) return null;
  fs.appendFileSync(target, "\n// the offline suite changed this byte\n");
  return relative;
}

/**
 * LATCH a closure failure.
 *
 * A failure observed at ANY checkpoint is final: it is never cleared by a
 * later, healthier observation, and it makes the source fail closed even
 * when the bytes were restored before the closeout.
 */
function latchClosureFailure(stage, codes) {
  closureFailureLatched = true;
  finalDisposition = "failed";
  failureCode = "B6_EXECUTION_CLOSURE_INVALID";
  finishReason = `execution_closure_invalid_${stage}: ${codes.join(",")}`;
}

const observed = {
  taskId: null,
  taskRevision: null,
  sourceIdentity: null,
  dependencyGeneration: null,
  route: null,
  providerId: null,
  endpointClass: null,
  uploadCounters: { ...UPLOAD_COUNTER_HARD_ZERO },
  derivativeSha256: null,
  receiptSha256: null,
  evidenceSha256: null,
  audioOutputCount: 0,
  tabCaptureCount: 0,
  focusEventCount: 0,
  focusTargetOwned: true,
  cookieInjectionCount: 0,
  runtimeSynthesizeCount: 0,
  providerOutboundHttpAttempts: null,
  reviewDisplayAccountingKnown: true,
  // The B-6 REVIEW CAPTURE receipt: the bundle hash, the counts, the status
  // and the closure ONLY. It never carries a text, an image byte, a file
  // name or a private path.
  reviewCapture: null,
  reviewCaptureFailureCodes: null,
  captureDiagnostic: null,
  extensionPermissionMode: null,
  runtimeDatabaseRef: null,
  chromeProfileRef: null,
  chapterDiagnostic: null,
  // The ACTUAL semantic state of the workspace response.
  semanticState: null,
  // The STRICT projection of the PRIVATE binding diagnostic.
  semanticBindingDiagnostic: null,
  // The STRICT projection of the PRIVATE source producer diagnostic.
  sourceProducerDiagnostic: null,
  // The GC-B6H Stage A observation: counts, enums and booleans only.
  stageADiagnostic: null,
  // The GC-B6H execution-closure verification of this source.
  executionClosure: null,
  // The GC-B6H-R execution-root identities: WHAT this source really
  // executed. Digests only, never a path.
  executionRoots: null,
};

function canaryActionCounters() {
  const candidate = ledger.totals().candidate ?? {};
  return {
    chromeLaunchCount: Number(candidate.chromeLaunch ?? 0),
    visibleWindowCount: Number(candidate.visibleWindow ?? 0),
    runtimeStartCount: Number(candidate.runtimeStart ?? 0),
    cookieInjectionCount: Number(candidate.cookieInjection ?? 0),
    focusEventCount: Number(candidate.focusEvent ?? 0),
    mediaTaskCount: Number(candidate.mediaTask ?? 0),
    runtimeSynthesizeCount: Number(candidate.runtimeSynthesize ?? 0),
    providerCallCount: Number(candidate.providerCall ?? 0),
    sourceCompletionCount: Number(candidate.sourceCompletion ?? 0),
    audioOutputCount: Number(candidate.audioOutput ?? 0),
    tabCaptureActionCount: Number(candidate.tabCaptureAction ?? 0),
  };
}

function minimalCanaryObservations() {
  const terminal = sanitizeObservedErrorCode(runtimeFailureCode ?? failureCode);
  if (terminal.refusalCode) canaryObservationCodes.push(terminal.refusalCode);
  return {
    schemaVersion: ORDER2_OBSERVATIONS_SCHEMA,
    registryOrder: String(args.order),
    bvid: args.bvid,
    runId: args["run-id"] ?? null,
    taskId: observed.taskId,
    visualObservations: canaryVisualObservations,
    observationCodes: [...new Set(canaryObservationCodes)].sort(),
    taskState: null,
    terminalFailureCode: terminal.errorCode,
    evidenceKindCounts: { transcript: 0, frame: 0, ocr_block: 0, vision_caption: 0 },
    pngConfirmedFrameCount: 0,
    pngFailureCodes: [],
    capture: {
      status: observed.reviewCapture?.status ?? "failed",
      failureCodes: Array.isArray(observed.reviewCaptureFailureCodes)
        ? observed.reviewCaptureFailureCodes
        : [],
      counts: observed.reviewCapture?.counts ?? { evidence: 0, thumbnails: 0, chapters: 0 },
    },
    cleanup: { runtimeScratchDeleted: false, profileRootDeleted: false, cleanupFailure: null },
    ownedLeakSightings: null,
    actionCounters: canaryActionCounters(),
    uploadCounters: { ...observed.uploadCounters },
  };
}

/**
 * Record the ACTUAL number of outbound Provider HTTP attempts.
 *
 * The count comes from the Runtime: the published receipt on the success
 * path, the Runtime's INTERNAL diagnostic on the failure path. It is never
 * guessed and never derived from the number of endpoint invocations.
 */
function recordProviderAttempts(diagnostic) {
  const value = providerAttemptsFromDiagnostic(diagnostic);
  if (!Number.isInteger(value) || value < 0) return;
  observed.providerOutboundHttpAttempts = value;
  if (value > 0) {
    ledger.record("providerCall", value, { stage: "provider_attempted" });
  }
}

/**
 * The DURABLE outbound attempt accounting of THIS source.
 *
 * The count is owned by the production adapters and it is durable: the
 * journal lives in the Runtime's private task diagnostic domain, so it
 * survives a lost synthesize response and a terminated Runtime.
 *
 * The count is recorded EXACTLY ONCE: the durable count and the Runtime's
 * own response diagnostic must AGREE, or the candidate fails closed with the
 * stable accounting-integrity code. An UNKNOWN count is never invented.
 */
function recordDurableProviderAttempts(diagnostic) {
  // GC-B6Q-R: the durable journal is read as an EXPLICIT state: absent,
  // valid or invalid. An invalid journal is TERMINAL and it is never
  // replaced by the Runtime response diagnostic.
  const durable = readDurableProviderState({
    // The Runtime receives `mediaTaskRoot/product-evidence` as its private
    // evidence root and owns the journal below that root. Reading the parent
    // silently classified every real journal as absent while synthetic tests
    // used a different layout.
    privateRoot: path.join(mediaTaskRoot, "product-evidence"),
    // The task id is the OBSERVED one: the block-scoped synthesis id may
    // not be visible here.
    taskId: observed.taskId ?? null,
  });
  const reported = providerAttemptsFromDiagnostic(diagnostic);
  const reconciliation = providerAttemptAccounting.reconcile({ durable, reported });
  if (reconciliation.alreadyRecorded) return;
  if (reconciliation.code) {
    // The two authorities disagree: the accounting is fail-closed.
    observed.providerAttemptsRecorded = true;
    observed.providerOutboundHttpAttempts = null;
    causalOperations.latch(CAUSAL_OPERATION.PROVIDER_RESULT, reconciliation.code);
    failureCode = reconciliation.code;
    finalDisposition = "failed";
    throw new Error("the durable outbound attempt count and the Runtime diagnostic disagree");
  }
  if (reconciliation.count === null) return;
  recordProviderAttempts({ providerOutboundHttpAttempts: reconciliation.count });
}

/**
 * The outbound Provider attempt count of a Runtime diagnostic.
 *
 * The Runtime writes a diagnostic SET: the count of the LAST stage is the
 * final count, and the count only ever grows, so the largest value of the
 * set is the count of the run. A single stage diagnostic is accepted too.
 */
function providerAttemptsFromDiagnostic(diagnostic) {
  if (!diagnostic || typeof diagnostic !== "object") return null;
  const stages = Array.isArray(diagnostic.stages) ? diagnostic.stages : [diagnostic];
  let best = null;
  for (const stage of stages) {
    const value = stage?.providerOutboundHttpAttempts;
    if (!Number.isInteger(value) || value < 0) continue;
    best = best === null ? value : Math.max(best, value);
  }
  return best;
}

try {
  // ---- 0. the SEALED SNAPSHOT (GC-B6H-R) --------------------------------
  //
  // The candidate path runs from a sealed snapshot and the snapshot IS the
  // execution root. The check happens BEFORE the grant, BEFORE the Cookie
  // read and BEFORE Chrome: a run without a valid manifest and snapshot
  // root stops here and performs no external action at all.
  const closureBefore = verifyCandidateClosure("pre-external-action");
  if (closureBefore.ok === false) {
    latchClosureFailure("pre-external-action", closureBefore.codes);
    throw new Error(`The execution closure is invalid: ${closureBefore.codes.join(",")}`);
  }
  log("The sealed snapshot verified before the first external action");
  // The execution-root identities: the digests of the trees this source
  // really executed.
  observed.executionRoots = {
    productRootSource: candidateRoots.snapshotRoot ? "snapshot" : "working-tree",
    ...resolveExecutionRootIdentities({
      productRoot,
      runnerFile: fileURLToPath(import.meta.url),
    }),
  };
  // The Stage A observation is DURABLE from the first moment: the receipt
  // always carries the exact structure, even when the run stops before the
  // Stage A phases.
  observed.stageADiagnostic = { ...newStageADiagnostic() };

  // ---- 0z. the DEPENDENCY PARITY (GC-B6J) --------------------------------
  //
  // The snapshot child must consume the SAME product dependencies that the
  // preparation bound. The check happens BEFORE the grant, BEFORE the Cookie
  // read and BEFORE Chrome, and it fails closed with a STABLE code: a
  // missing, changed or mismatched dependency is an external-input block.
  const offlineCaptureHarness = process.env.NAVIA_B5_TEST_NO_BROWSER === "1"
    && Boolean(process.env.NAVIA_B5_TEST_RUNTIME_URL)
    && Boolean(process.env.NAVIA_B5_TEST_DB_PATH)
    && Boolean(process.env.NAVIA_B5_TEST_MEDIA_TASK_ROOT);
  const dependencyVerdict = candidatePathRequired({
    environment: process.env,
    canary: canaryMode,
    offlineHarness: offlineCaptureHarness,
  })
    ? (() => {
      const dependencyProbeRoot = path.join(bvidEvidenceDir, ".dependency-probe");
      try {
        return verifyCandidateDependencies({
          environment: process.env,
          childRoot: path.resolve(here, "../.."),
          dependencyFile: process.env[CANDIDATE_DEPENDENCY_FILE_ENV] || null,
          // The managed-tools identity excludes product-owned job/staging
          // state, so this remains an identity check and still catches a
          // real active executable substitution between sources.
          mode: "identity",
          ownedRoot: dependencyProbeRoot,
        });
      } finally {
        try {
          fs.rmSync(dependencyProbeRoot, { recursive: true, force: true });
        } catch { /* the dependency probe is an owned temporary artifact */ }
      }
    })()
    : { ok: true, codes: [] };
  if (!dependencyVerdict.ok) {
    failureCode = primaryDependencyCode(dependencyVerdict.codes);
    finishReason = `candidate_dependency_invalid: ${dependencyVerdict.codes.join(",")}`;
    throw new Error("The candidate dependency binding is invalid.");
  }

  // The SEALED browser authority is verified before the grant, Cookie,
  // Runtime or Chrome. The child may not re-decide its transport from an
  // ambient value after the candidate was prepared.
  const browserAuthorityRequired = candidatePathRequired({
    environment: process.env,
    canary: canaryMode,
    offlineHarness: offlineCaptureHarness,
  });
  const browserAuthorityVerdict = browserAuthorityRequired
    ? verifyBrowserTransportAuthority({ environment: process.env })
    : resolveBrowserTransportAuthority({ environment: process.env });
  if (!browserAuthorityVerdict.ok) {
    finalDisposition = "failed";
    failureCode = browserAuthorityVerdict.codes[0] ?? BROWSER_FAILURE.AUTHORITY_INVALID;
    finishReason = `browser_authority_invalid: ${browserAuthorityVerdict.codes.join(",")}`;
    throw new Error("The prepared browser transport authority is invalid.");
  }
  const browserTransportAuthority = browserAuthorityVerdict.authority;
  const scratchEnvironmentPresent = [
    BROWSER_SCRATCH_ENV,
    BROWSER_SCRATCH_IDENTITY_ENV,
    BROWSER_SCRATCH_CHILD_ENV,
  ].some((key) => typeof process.env[key] === "string" && process.env[key].length > 0);
  const earlyScratchBinding = browserScratchBindingFromEnvironment({ environment: process.env });
  if (browserTransportAuthority.scratchRequired === true && !earlyScratchBinding.ok) {
    finalDisposition = "failed";
    failureCode = earlyScratchBinding.codes[0] ?? BROWSER_SCRATCH_FAILURE.MISSING;
    finishReason = `browser_scratch_binding_invalid: ${earlyScratchBinding.codes.join(",")}`;
    throw new Error("The prepared Windows browser scratch binding is unusable.");
  }
  if (browserTransportAuthority.scratchRequired !== true && scratchEnvironmentPresent) {
    finalDisposition = "failed";
    failureCode = BROWSER_FAILURE.AUTHORITY_DRIFTED;
    finishReason = "browser_scratch_unexpected_for_linux_transport";
    throw new Error("The prepared Linux browser authority forbids a browser scratch binding.");
  }

  // ---- 0a. the parent grant ---------------------------------------------
  // The SEQUENCER owns the authorization. This child only VERIFIES the
  // durable grant it was given: a directly invoked run_one_bvid.mjs without
  // a valid parent grant is refused BEFORE the Cookie read and BEFORE
  // Chrome.
  const grant = verifyChildGrant({
    stageRoot,
    grantId: args["grant-id"] || null,
    // The digest the SEQUENCER supplied. It must match the CONSUMPTION
    // MARKER, the grant and the recomputed grant id: a grant is never
    // trusted because of its own, self-computed digest.
    authorizationDigest: args["authorization-digest"] || null,
    runId: args["run-id"] || null,
    registrySha256: ACTIVE_REGISTRY_SHA256,
    order: args.order,
    bvid: args.bvid,
    identities: FROZEN_SIX.map((entry) => ({ order: entry.order, bvid: entry.bvid })),
  });
  if (!grant.ok) {
    finalDisposition = "failed";
    finishReason = `visible_authorization_refused_${grant.reason}`;
    failureCode = "VISIBLE_AUTHORIZATION_REFUSED";
    failureMessage = `The visible run is not authorized: ${grant.reason}.`;
    throw new Error(failureMessage);
  }
  ledger.record("sourceAttempt", 1, { stage: "authorization_granted" });

  // ---- 0b. the owned inputs --------------------------------------------
  // The Cookie file is read here, INSIDE the flow, and only when the visible
  // run is really authorized to read it.
  cookieInspection = externalMilestone("after_chrome", () => inspectCookieFile({
    cookieFile: cookieResolution.path,
  }));
  if (cookieInspection && (!cookieInspection.readable || !cookieInspection.requiredNamesPresent)) {
    finalDisposition = "failed";
    finishReason = `external_input_block_cookie_${cookieInspection.failureCode}`;
    throw new Error(
      `EXTERNAL-INPUT BLOCK: the authorized cookie file is not usable (${cookieInspection.failureCode}). Nothing was launched.`,
    );
  }

  // ---- 1. launch Chrome via launchPersistentContext -------------------
  // T01's connectOverCDP path was unreliable in this WSL environment
  // (Windows chrome.exe + CDP didn't expose the MV3 service worker).
  // We use the same launchPersistentContext pattern as
  // v3-5.1-production-candidate-e2e.mjs (which has been observed running
  // end-to-end here), but inject --mute-audio into the argv.
  //
  // Required argv (verified before any BVID work starts):
  //   --mute-audio, --load-extension=<chrome-mv3-unpacked>,
  //   --disable-extensions-except=<chrome-mv3-unpacked>,
  //   --user-data-dir=<profilePath>,
  //   --disable-features=DisableLoadExtensionCommandLineSwitch,
  //   --enable-unsafe-extension-debugging,
  //   --autoplay-policy=no-user-gesture-required.
  ensure(!process.env.NAVIA_CHROME_MUTE_AUDIO ||
    process.env.NAVIA_CHROME_MUTE_AUDIO !== "0",
    "Runner refusing: NAVIA_CHROME_MUTE_AUDIO=0 would suppress --mute-audio");

  // The pre-granted FIXTURE of the built bundle. The product declares its
  // host permissions and `cookies` as optional, so the product asks for them
  // through a NATIVE prompt that no automation can answer. The canary's
  // frozen promotion is used: the same origins become required and only
  // `cookies` is promoted. The product bundle on disk is never modified.
  // The OFFICIAL browser scratch. The Windows transport keeps the owned
  // profile and the generated fixture under the Windows-local,
  // ACL-restricted, run-bound CHILD that the preparation declared for THIS
  // source; the Linux transport keeps its own WSL-native scratch.
  //
  // The CHILD is bound from the BATCH root and the CHILD id alone: a source
  // runner never learns the path of another source's private browser state,
  // and it may never consume it. The ACL, the reparse state, the marker, the
  // owner and the exact shape are revalidated HERE, before any private
  // browser state is written.
  // The TEST-ONLY browser-scratch boundary doubles: the ACL inspection and
  // the path conversion may be replaced, the rest of the composition stays
  // the production one.
  const injectedScratchAdapters = testScratchAdaptersPath
    ? (await import(pathToFileURL(path.resolve(testScratchAdaptersPath)).href)).scratchAdapters ?? null
    : null;
  const scratchRequired = browserTransportAuthority.scratchRequired === true;
  const scratchBinding = earlyScratchBinding;
  if (!scratchBinding.ok) {
    if (scratchRequired) {
      finalDisposition = "failed";
      failureCode = scratchBinding.codes[0] ?? BROWSER_SCRATCH_FAILURE.MISSING;
      finishReason = `browser_scratch_binding_invalid: ${scratchBinding.codes.join(",")}`;
      throw new Error("The official browser scratch binding is unusable.");
    }
  } else {
    const scratchChild = {
      ...describeScratchChild({
        batchRoot: scratchBinding.binding.batchRoot,
        childId: scratchBinding.binding.childId,
      }),
      kind: BROWSER_SCRATCH_KIND.SOURCE,
      order: String(args.order),
      bvid: String(args.bvid),
    };
    // The creation window of the BATCH and the declared instant of THIS
    // child: the marker of the child must carry exactly the declared one.
    const batchMarker = readScratchMarker({
      markerPath: path.join(scratchBinding.binding.batchRoot, BROWSER_SCRATCH_MARKER),
    });
    const batchCreatedMs = Date.parse(String(batchMarker?.createdAtUtc ?? ""));
    if (Number.isFinite(batchCreatedMs)) {
      scratchBatchWindowStartMs = batchCreatedMs;
      scratchBatchWindowEndMs = Math.min(
        Date.now() + SCRATCH_CLOCK_SKEW_MS,
        batchCreatedMs + SCRATCH_MARKER_WINDOW_MS,
      );
    }
    const declaredChild = (batchMarker?.children ?? [])
      .find((entry) => entry?.childId === scratchBinding.binding.childId) ?? null;
    scratchBatchDeclaredCreatedAtUtc = declaredChild?.createdAtUtc ?? null;
    const scratchVerdict = verifyScratchChild({
      child: scratchChild,
      expected: {
        runId: args["run-id"] ?? null,
        registrySha256: ACTIVE_REGISTRY_SHA256,
        order: String(args.order),
        bvid: String(args.bvid),
        // The creation window of the batch: the marker of this child must
        // carry the instant that the batch declared for it.
        window: { startMs: scratchBatchWindowStartMs, endMs: scratchBatchWindowEndMs },
        declaredCreatedAtUtc: scratchBatchDeclaredCreatedAtUtc,
      },
      phase: BROWSER_SCRATCH_PHASE.PRE_FIXTURE,
      inspectAcl: injectedScratchAdapters?.inspectAcl,
      toWindowsPath: injectedScratchAdapters?.toWindowsPath ?? realAdapters.toWindowsPath,
    });
    if (!scratchVerdict.ok) {
      finalDisposition = "failed";
      failureCode = scratchVerdict.codes[0] ?? BROWSER_SCRATCH_FAILURE.MISSING;
      finishReason = `browser_scratch_child_invalid: ${scratchVerdict.codes.join(",")}`;
      throw new Error("The official browser scratch child is unusable.");
    }
    browserScratch = {
      ...scratchBinding.binding,
      identity: scratchVerdict.identity,
      identityDigest: scratchVerdict.identityDigest,
    };
    browserScratchChild = scratchChild;
  }
  const fixtureParent = browserScratch ? browserScratch.fixtureDir : runtimeScratch;
  const builtFixture = buildPregrantedFixture(extensionRoot, fixtureParent);
  extensionFixture.fixturePath = builtFixture.fixturePath;
  observed.extensionPermissionMode = "pregranted_test_fixture";
  extensionFixture.originalSha = builtFixture.originalSha;
  extensionFixture.modifiedSha = builtFixture.modifiedSha;
  extensionFixture.merged = builtFixture.merged;
  const extensionManifest = inspectPregrantedManifest(
    path.join(extensionFixture.fixturePath, "manifest.json"),
  );
  ensure(extensionManifest.cookiesRequired === true,
    "The pre-granted fixture must carry the cookies permission as required");
  ensure(extensionManifest.optionalHostPermissions === 0,
    "The pre-granted fixture must not ask for a native host prompt");
  // GC-B6L-R3: AFTER the fixture creation, the child is validated against
  // the EXACT shape of the declared generated subtree. The profile
  // directory belongs to the owned browser and is never constrained here.
  if (browserScratchChild) {
    const postFixtureVerdict = verifyScratchChild({
      child: browserScratchChild,
      expected: {
        runId: args["run-id"] ?? null,
        registrySha256: ACTIVE_REGISTRY_SHA256,
        order: String(args.order),
        bvid: String(args.bvid),
        window: { startMs: scratchBatchWindowStartMs, endMs: scratchBatchWindowEndMs },
        declaredCreatedAtUtc: scratchBatchDeclaredCreatedAtUtc,
      },
      phase: BROWSER_SCRATCH_PHASE.POST_FIXTURE,
      generatedSubtree: extensionFixture.fixturePath,
      inspectAcl: injectedScratchAdapters?.inspectAcl,
      toWindowsPath: injectedScratchAdapters?.toWindowsPath ?? realAdapters.toWindowsPath,
    });
    if (!postFixtureVerdict.ok) {
      finalDisposition = "failed";
      failureCode = postFixtureVerdict.codes[0] ?? BROWSER_SCRATCH_FAILURE.SHAPE;
      finishReason = `browser_scratch_shape_invalid: ${postFixtureVerdict.codes.join(",")}`;
      throw new Error("The official browser scratch child does not have the exact shape.");
    }
  }

  // The LAUNCH PLAN is resolved ONCE, by the ONE owner that the production
  // preflight also consumes, so the two can never validate different things.
  //
  // The transport is chosen from EXPLICIT platform facts:
  //   * a Windows `.exe` on a WSL-mounted path uses the SUPPORTED owned CDP
  //     transport (an explicit owned spawn, a PRIVATE CDP port, bounded
  //     endpoint polling, `connectOverCDP` and the browser-level
  //     `Extensions.loadUnpacked`). It is never handed to
  //     `launchPersistentContext` and never to a remote-debugging pipe;
  //   * a Linux executable uses Playwright's own persistent-context transport.
  //
  // A CONFIGURED executable is never silently replaced by another browser.
  // The TEST-ONLY browser adapter seam. It exists so the offline suite can
  // drive the PRODUCTION runner composition with ONLY the OS/CDP boundary
  // doubled: the production spawn, the dynamic endpoint discovery, the CDP
  // connection and the extension verification stay the real ones. It is off
  // unless the environment names a module.
  const injectedAdapters = process.env.NAVIA_B5_TEST_BROWSER_ADAPTERS
    ? (await import(pathToFileURL(path.resolve(process.env.NAVIA_B5_TEST_BROWSER_ADAPTERS)).href)).browserAdapters ?? null
    : null;
  const browserAdapters = injectedAdapters ?? {
    process: realAdapters.createProcessAdapter({ repositoryRoot: repoRoot }),
    browser: realAdapters.createChromeAdapter({ chromium }),
    context: realAdapters.createBrowserContextAdapter(),
    fetch: realAdapters.createFetchAdapter(),
    readDevToolsActivePort: (file) => fs.readFileSync(file, "utf8"),
  };
  launchPlan = resolveBrowserLaunchPlan({
    environment: process.env,
    platform: process.platform,
    repositoryRoot: repoRoot,
    chromium,
    profileDir: browserScratch ? browserScratch.profileDir : profilePath,
    extensionRoot: extensionFixture.fixturePath,
    browserScratch,
    headless: false,
    adapters: browserAdapters,
    buildArgs: ownedChromeHelpers.buildOwnedChromeArgs,
    toWindowsPath: injectedScratchAdapters?.toWindowsPath ?? realAdapters.toWindowsPath,
  });
  observed.browserLaunch = launchPlan.identity;
  if (!launchPlan.ok) {
    finalDisposition = "failed";
    failureCode = launchPlan.codes[0] ?? BROWSER_FAILURE.UNSUPPORTED_EXECUTABLE;
    finishReason = `browser_launch_plan_invalid: ${launchPlan.codes.join(",")}`;
    throw new Error("The browser launch plan is invalid.");
  }

  let context = null;
  if (testNoBrowser) {
    // The TEST-ONLY browser double: no browser is launched. The product
    // boundary is the Runtime double below, and the visible controls are
    // stubbed so the runner reaches the synthesis.
    const locator = () => ({
      waitFor: async () => undefined,
      click: async () => undefined,
      press: async () => undefined,
      isVisible: async () => true,
      isEnabled: async () => true,
    });
    const pageDouble = () => ({
      goto: async () => undefined,
      bringToFront: async () => undefined,
      locator,
      frameLocator: () => ({ locator }),
    });
    context = {
      pages: () => [],
      newPage: async () => pageDouble(),
      on: () => undefined,
      close: async () => undefined,
    };
    browserHandle = {
      transportClass: "test_double",
      established: false,
      extensionId: process.env.NAVIA_B5_TEST_EXTENSION_ID ?? "0".repeat(32),
      nativeContext: context,
      controlContext: context,
      close: async () => undefined,
    };
  } else {
    browserHandle = await externalMilestone("before_chrome", () => {
      // The LAUNCH ATTEMPT is counted BEFORE the process is started: an OS
      // browser launch attempt that exits before the browser is established
      // is still an external action and must never read as zero.
      browserAccounting.recordAttempt();
      browserLaunchAttempted = true;
      return launchOwnedBrowser({ plan: launchPlan.plan, phaseState: browserPhases });
    }, CAUSAL_OPERATION.BROWSER_LAUNCH);
    context = browserHandle?.nativeContext ?? null;
  }
  browser = context;
  chromeCleanup = () => (browserHandle?.close ? browserHandle.close() : undefined);

  // A LIVE owned browser and a visible window. They are DISTINCT facts
  // from the launch attempt above, and a handle that never became live
  // records neither.
  browserAccounting.recordEstablished(browserHandle);

  // The LIVE owned argv is verified AFTER the browser is established. The
  // launch PLAN already proved that --mute-audio was constructed, so a
  // process that never became live is never a mute violation.
  const liveFacts = testNoBrowser
    ? null
    : await resolveLiveBrowserFacts({
      plan: launchPlan.plan,
      handle: browserHandle,
      processLookup: async () => (await waitForOwnedChromeProcess({ profilePath }))?.cmdline ?? null,
      windowsLookup: async (handle) => browserAdapters.process.inspectBrowserMuteFact?.(handle?.child) ?? null,
    });
  chromeCmdline = liveFacts?.cmdline ?? "";
  chromePid = liveFacts?.pid ?? null;
  if (browserHandle?.established) {
    // The live mute and the extension facts are STABLE browser-plane
    // failures: they never fall back to the generic runner failure.
    if (liveFacts?.flags?.muteAudio !== true) {
      browserPhases.fail(BROWSER_FAILURE.MUTE_NOT_VERIFIED);
      finalDisposition = "failed";
      failureCode = BROWSER_FAILURE.MUTE_NOT_VERIFIED;
      finishReason = "browser_live_mute_not_verified";
      throw new Error("The live owned browser argv lacks --mute-audio.");
    }
    if (liveFacts?.flags?.userDataDir !== true) {
      browserPhases.fail(BROWSER_FAILURE.WINDOW_NOT_ESTABLISHED);
      finalDisposition = "failed";
      failureCode = BROWSER_FAILURE.WINDOW_NOT_ESTABLISHED;
      finishReason = "browser_live_profile_missing";
      throw new Error("The live owned browser argv lacks --user-data-dir.");
    }
    if (launchPlan.plan.transportClass === BROWSER_TRANSPORT.LINUX_PLAYWRIGHT) {
      // The persistent-context transport loads the extension from the command
      // line; the CDP transport loads it with the browser-level command.
      if (liveFacts?.flags?.loadExtension !== true
        || liveFacts?.flags?.disableExtensionsExcept !== true) {
        browserPhases.fail(BROWSER_FAILURE.EXTENSION_LOAD_FAILED);
        finalDisposition = "failed";
        failureCode = BROWSER_FAILURE.EXTENSION_LOAD_FAILED;
        finishReason = "browser_live_extension_flags_missing";
        throw new Error("The live owned browser argv lacks the extension flags.");
      }
    }
  }

  chromeLaunchLineSha256 = liveFacts?.argvSha256 ?? null;
  muteAudioVerified = liveFacts?.flags?.muteAudio === true;
  observed.runtimeDatabaseRef = sha256(dbPath);
  observed.chromeProfileRef = sha256(profilePath);
  log(`Owned browser established: transport=${launchPlan.plan.transportClass} pid=${chromePid ?? "none"} mute-audio=verified extension=pregranted-fixture`);

  // ---- 2. extensionWorker ----------------------------------------------
  // The MV3 service worker doesn't activate without an active page event.
  // Open a benign page first (about:blank is enough to trigger registration)
  // then poll for the worker.
  if (!context.pages().length) {
    const bootstrap = await context.newPage();
    await bootstrap.goto("about:blank");
  }
  await wait(1500);
  let extensionId = browserHandle?.extensionId ?? "0".repeat(32);
  if (!testNoBrowser && !browserHandle?.extensionId) {
    const worker = await extensionWorker(context, 30_000);
    extensionId = new URL(worker.url()).host;
  }
  log(`Extension worker: id=${extensionId}`);

  faultAt("after_chrome");

  // ---- 2b. the owned Provider metadata and the cookie -----------------
  // The isolated Provider METADATA comes from the PRODUCT's selected and
  // verified Provider. The secret never leaves the OS credential store: only
  // the metadata row is copied into the owned database.
  let ownedVisionProvider = null;
  try {
    ownedVisionProvider = externalMilestone("after_chrome", () => (
      visionProviderHelper.prepareOwnedVisionProviderMetadata({
        sourceDb: ownedProductPaths.visionProviderSourceDb,
        ownedRoot: runtimeScratch,
      })
    ));
  } catch (providerError) {
    // The PRODUCT refused the input with its own harness error: that is an
    // external-input block and it carries a STABLE code. An injected fault or
    // any other crash is re-thrown unchanged.
    if (!(providerError instanceof productHarnessError)) throw providerError;
    failureCode = CANDIDATE_DEPENDENCY_CODE.MISSING;
    finishReason = "the configured vision Provider dependency is unavailable";
    throw providerError;
  }
  if (ownedVisionProvider) {
    visionProvider.providerId = ownedVisionProvider.providerId;
    visionProvider.dbPath = ownedVisionProvider.dbPath;
    // The isolated Runtime reads the Provider METADATA from the owned copy.
    visionProviderDbPath = ownedVisionProvider.dbPath;
    log(`Owned vision Provider metadata prepared: providerId=${ownedVisionProvider.providerId}`);
  }

  // ---- 3. start isolated runtime companion -----------------------------
  // The extension's Runtime URL is FROZEN at 17861 (src/runtimeClient.ts).
  // The isolated Runtime therefore listens there, and an OCCUPIED port is
  // refused: the runner never reuses, terminates or mutates an existing
  // Runtime.
  if (!testRuntimeUrl) {
    runtimePort = PRODUCT_RUNTIME_PORT;
    ensure(await isPortFree(runtimePort),
      `Port ${runtimePort} already has a Runtime; the runner refuses to reuse or terminate it.`);
  }
  if (testRuntimeUrl) {
    // The TEST-ONLY double: a real HTTP exchange, no media Runtime.
    runtimePort = new URL(testRuntimeUrl).port || "80";
    runtime = { pid: null, testDouble: true };
    await waitForIsolatedRuntime(runtimePort);
    ledger.record("runtimeStart", 1, { stage: "runtime_started" });
  } else {
    runtime = externalMilestone("after_task_creation", () => startIsolatedRuntime(runtimePort, extensionId));
    if (runtime) {
      await waitForIsolatedRuntime(runtimePort);
      ledger.record("runtimeStart", 1, { stage: "runtime_started" });
    }
  }
  log(`Runtime ready on port ${runtimePort} (pid ${runtime.pid})`);

  // The runner's own privileged calls (the outline task and the synthesis)
  // need a COMPANION SESSION, exactly like the extension's calls do. The
  // session is issued by the product for the exact extension origin.
  const sessionRes = await harnessFetch(`http://127.0.0.1:${runtimePort}/v1/companion/sessions`, {
    method: "POST",
    headers: { origin: `chrome-extension://${extensionId}` },
  });
  const sessionJson = await sessionRes.json().catch(() => null);
  const companionToken = sessionJson?.data?.token ?? null;
  ensure(companionToken, "the isolated Runtime issued no companion session");
  companionHeaders = {
    "content-type": "application/json",
    origin: `chrome-extension://${extensionId}`,
    authorization: `Bearer ${companionToken}`,
  };
  log("Companion session issued for the owned extension origin");

  // ---- 3b. inject the authorized cookie into the OWNED profile ---------
  // The values live in memory only. They are never written to the evidence,
  // a log, a screenshot or a receipt.
  const ownedCookies = externalMilestone("after_chrome", () => (
    realAdapters.readSuppliedCookies(cookieResolution.path)
  ));
  if (ownedCookies && typeof context.addCookies === "function") {
    await context.addCookies(ownedCookies);
    injectedCookieCount.value = ownedCookies.length;
    observed.cookieInjectionCount = ownedCookies.length;
    ledger.record("cookieInjection", ownedCookies.length, { stage: "cookie_injected" });
  }
  log(`Owned profile received ${ownedCookies.length} authorized cookies (values never logged)`);

  // ---- 4. navigate to bilibili and trigger Stage A -------------------
  const page = await context.newPage();
  // The ONE focus event of this source: the runner brings its OWN owned
  // window to the front so the product's visible controls can be driven. It
  // never focuses another window.
  await page.bringToFront();
  observed.focusEventCount = 1;
  observed.focusTargetOwned = true;
  ledger.record("focusEvent", 1, { stage: "owned_window_focused" });
  const targetUrl = `https://www.bilibili.com/video/${args.bvid}`;
  // Capture Runtime HTTP responses so we can detect the auth/resolve/create
  // event chain as the extension posts to /v1/media/acquisitions/*.
  // The redacted Runtime call trace: the PATH and the STATUS only. No header,
  // no body, no value. It explains WHY the product did or did not converge.
  context.on("response", async (response) => {
    const url = response.url();
    const runtimeUrl = /^http:\/\/127\.0\.0\.1:\d+(\/.*)$/.exec(url);
    if (runtimeUrl) {
      runtimeCalls.push({
        at: Date.now(),
        method: response.request().method(),
        path: runtimeUrl[1].split("?")[0],
        status: response.status(),
      });
      if (runtimeCalls.length > 60) runtimeCalls.shift();
    }
    if (url.includes("/v1/media/acquisitions/resolve")) {
      try {
        const body = await response.json();
        resolveResponses.push({ at: Date.now(), status: response.status(), disposition: body?.data?.disposition, authoritativeTaskId: body?.data?.authoritativeTaskId, error: body?.error?.code });
      } catch { /* ignore */ }
    } else if (url.includes("/v1/media/acquisitions/") && response.request().method() === "POST") {
      acquisitionPosts.push({ at: Date.now(), path: new URL(url).pathname });
    } else if (canaryMode && /\/v1\/media\/outline-tasks\/[^/]+\/materialize(-visual)?$/.test(runtimeUrl?.[1] ?? "")) {
      // GC-B6C: the PASSIVE observation of the product's OWN visual
      // materialization calls. Only the route CLASS, the HTTP status and an
      // ALLOWLISTED stable error code are kept. The body is read ONLY to
      // extract that code and it is never stored; no header, no token, no
      // Cookie, no path, no Provider identity and no text is ever kept.
      const routeClass = runtimeUrl[1].endsWith("/materialize-visual") ? "materialize-visual" : "materialize";
      let errorCode = null;
      if (response.status() >= 400) {
        try {
          const body = await response.json();
          errorCode = body?.error?.code ?? null;
        } catch { /* the body is absent: the status alone is recorded */ }
      }
      const recorded = recordVisualObservation({
        method: response.request().method(),
        routeClass,
        status: response.status(),
        errorCode,
      });
      if (recorded.ok) {
        canaryVisualObservations.push(recorded.observation);
      } else {
        canaryObservationCodes.push(recorded.code);
      }
    }
  });
  await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: 60_000 });
  log(`Navigated to ${targetUrl}`);

  // The launcher button is the entry point; click it to start acquisition.
  const launcher = page.locator('[data-testid="navia-floating-launcher"]');
  await launcher.waitFor({ timeout: 30_000 });
  await launcher.click();

  // ---- 4a. activate media-companion-enable + permission handling ------
  // After the launcher opens the in-page sidebar (iframe), the user must
  // activate "media-companion-enable" to request chrome.permissions for
  // bilibili.com. The activation owner performs exactly one trusted keyboard
  // action and never retries or dispatches a DOM event.
  // GC-B6M: the CONTROL state and the PRODUCT state are OBSERVED, never
  // inferred. A click is NOT a permission: the product's own consent
  // policy is the only authority for a granted permission.
  let controlState = "not-reached";
  let productState = null;
  const activation = await activateStageAControl(page);
  controlState = activation.controlState;
  log(`media-companion-enable activation: ${activation.code}; attempts=${activation.attemptCount}`);
  // The PRODUCT state: the machine-readable enums of the visible product
  // surface. No title, no URL, no response body and no token is read.
  productState = await observeStageAProductState(page);

  // ---- 4b. wait for stage A convergence -----------------------------
  // Three-phase signal (closes M-1, M-2, M-3):
  //
  //   phase-1 (authority): poll `media_source_authority` for the resolve
  //     signal. `media_source_authority.state ∈ {active, published}` means
  //     the resolve flow produced a row but is NOT a Stage A terminal
  //     state — `media_tasks` may still be empty.
  //   phase-2 (outline-task): call `POST /v1/media/outline-tasks` to
  //     atomically create a `media_tasks` row. This is required by the
  //     synthesize endpoint's `require_current_authority` check
  //     (`task_store.py:148-159`).
  //   phase-3 (media_tasks): poll `media_tasks` for `state ∈ {ready,
  //     degraded}`. Only this is Stage A complete.
  // The runner's own execution budget. The six v2 sources are real videos of
  // 4.5-31 minutes, so the ASR, the download and the frame extraction need a
  // budget that covers the LONGEST source. It is a runner budget, not a
  // product contract, and it is bounded.
  const STAGE_A_AUTHORITY_DEADLINE_MS = STAGE_A_BUDGETS.authorityDeadlineMs;
  const STAGE_A_DEADLINE_MS = STAGE_A_BUDGETS.mediaTaskDeadlineMs;

  // GC-B6H H4: the Stage A codes, the budgets and the privacy-safe
  // observation come from the ONE owner (lib/stage_a_diagnostics.mjs).
  const stageADiagnostic = newStageADiagnostic({ controlState });
  /**
   * The DERIVED summary of the typed Stage A facts.
   *
   * It carries the allowlisted enums and the counts ONLY: never a BVID, a
   * title, a URL, a response body, a raw error, a Cookie, a token or a path.
   */
  const stageAFacts = () => [
    `control_state=${stageADiagnostic.controlState}`,
    `permission_state=${stageADiagnostic.permissionState}`,
    `policy_state=${stageADiagnostic.policyState}`,
    `capability_state=${stageADiagnostic.capabilityState}`,
    `runtime_state=${stageADiagnostic.runtimeState}`,
    `credential_state=${stageADiagnostic.credentialState}`,
    `acquisition_state=${stageADiagnostic.acquisitionState}`,
    `context_state=${stageADiagnostic.contextState}`,
    `authority_state_class=${stageADiagnostic.authorityStateClass}`,
    `authority_row_count=${stageADiagnostic.authorityRowCount}`,
    `media_task_state_class=${stageADiagnostic.mediaTaskStateClass}`,
    `elapsed_bucket=${stageADiagnostic.elapsedBucket}`,
  ].join("; ");
  /**
   * GC-B6M: the product state is RE-SAMPLED at every meaningful
   * transition: the durable diagnostic reflects the LATEST actual product
   * observation associated with the authority convergence, the resolve
   * convergence or the timeout.
   */
  const refreshProductState = async () => {
    const latest = await observeStageAProductState(page);
    if (!latest) return;
    productState = { ...productState, ...latest };
    stageADiagnostic.policyState = derivePolicyState(productState?.policyStatus);
    stageADiagnostic.permissionState = derivePermissionState({
      namedPermissionGranted: productState?.permissionNamed === true
        ? true
        : (productState?.permissionNamed === false ? false : null),
      hostPermissionGranted: productState?.permissionHost === true
        ? true
        : (productState?.permissionHost === false ? false : null),
    });
    stageADiagnostic.capabilityState = deriveCapabilityState(productState?.capabilityStatus);
    stageADiagnostic.runtimeState = deriveRuntimeState(productState?.runtimeStatus);
    stageADiagnostic.credentialState = deriveCredentialState(productState?.credentialState);
    stageADiagnostic.acquisitionState = deriveAcquisitionState(productState?.acquisitionState);
    stageADiagnostic.contextState = deriveContextState(
      productState?.contextErrorCode,
      productState?.acquisitionState,
    );
    // GC-B6T: the PRODUCT observation is SANITIZED at the harness
    // boundary. A missing, an unknown, an extra or a malformed field is a
    // defect and it never repairs itself.
    const sanitized = parseStageAObservationAttribute(productState?.observationRaw ?? null);
    stageADiagnostic.observationState = sanitized.ok ? "valid" : (sanitized.code === "B6_STAGE_A_OBSERVATION_ABSENT" ? "absent" : "invalid");
    stageADiagnostic.productPhase = sanitized.ok ? sanitized.observation.phase : null;
    stageADiagnostic.productFailureCode = sanitized.ok ? sanitized.observation.failureCode : null;
    observed.stageADiagnostic = { ...stageADiagnostic };
  };
  // GC-B6M: the observed PRODUCT state fills the diagnostic. The permission
  // comes from the product's own policy and NEVER from the click.
  stageADiagnostic.policyState = derivePolicyState(productState?.policyStatus);
  // GC-B6M: the browser permission is derived from the product's OWN
  // permission facts (the named and the host permission). The consent
  // policy and a click are NOT a permission authority.
  stageADiagnostic.permissionState = derivePermissionState({
    namedPermissionGranted: productState?.permissionNamed === true
      ? true
      : (productState?.permissionNamed === false ? false : null),
    hostPermissionGranted: productState?.permissionHost === true
      ? true
      : (productState?.permissionHost === false ? false : null),
  });
  stageADiagnostic.capabilityState = deriveCapabilityState(productState?.capabilityStatus);
  stageADiagnostic.runtimeState = deriveRuntimeState(productState?.runtimeStatus);
  stageADiagnostic.credentialState = deriveCredentialState(productState?.credentialState);
  stageADiagnostic.acquisitionState = deriveAcquisitionState(productState?.acquisitionState);
  stageADiagnostic.contextState = deriveContextState(
    productState?.contextErrorCode,
    productState?.acquisitionState,
  );
  observed.stageADiagnostic = { ...stageADiagnostic };

  async function pollAuthorityForBvid() {
    const deadline = Date.now() + STAGE_A_AUTHORITY_DEADLINE_MS;
    const startedAt = Date.now();
    let attempt = 0;
    let rowCount = 0;
    let exactMatchCount = 0;
    while (Date.now() < deadline) {
      attempt += 1;
      stageADiagnostic.authorityPollCount = attempt;
      let rows = [];
      try {
        rows = JSON.parse(execFileSync("sqlite3", ["-json", dbPath,
          `SELECT task_id,source_identity,state,consent_policy_id FROM media_source_authority ORDER BY updated_at DESC LIMIT 5`,
        ], { encoding: "utf8" }) || "[]");
      } catch (pollError) {
        log(`sqlite authority poll error (transient): ${pollError?.message ?? pollError}`);
        await wait(3000);
        continue;
      }
      rowCount = Array.isArray(rows) ? rows.length : 0;
      stageADiagnostic.authorityRowCount = rowCount;
      // GC-B6T: the PRODUCT observation is consulted BEFORE the frozen
      // authority budget expires. A PROVED denial or a PROVED product
      // failure stops the source early with an allowlisted Stage A code. An
      // absent or an ambiguous observation NEVER stops early: the frozen
      // budget decides and no cause is invented.
      await refreshProductState();
      const productTerminal = stageAObservationTerminalCode(
        stageADiagnostic.observationState === "valid" && stageADiagnostic.productPhase
          ? {
            phase: stageADiagnostic.productPhase,
            failureCode: stageADiagnostic.productFailureCode,
          }
          : null,
      );
      if (productTerminal) {
        stageADiagnostic.elapsedBucket = elapsedBucket(Date.now() - startedAt);
        observed.stageADiagnostic = { ...stageADiagnostic };
        return {
          phase: "product-terminal",
          taskId: null,
          sourceIdentity: null,
          state: null,
          productTerminal,
        };
      }
      // GC-B6H H4: the identity is matched by its PARSED components.
      const live = rows.find((row) => matchesFrozenIdentity(row.source_identity, { bvid: args.bvid, portalId: FROZEN_PORTAL_ID }));
      if (live) {
        exactMatchCount += 1;
        stageADiagnostic.exactIdentityMatchCount = exactMatchCount;
        stageADiagnostic.authorityStateClass = stateClass(live.state);
        stageADiagnostic.elapsedBucket = elapsedBucket(Date.now() - startedAt);
        // GC-B6M: the product state is observed at the convergence.
        await refreshProductState();
        stageADiagnostic.elapsedBucket = elapsedBucket(Date.now() - startedAt);
        observed.stageADiagnostic = { ...stageADiagnostic };
        if (AUTHORITY_PENDING_STATES.includes(live.state)) {
          return { phase: "authority-pending", taskId: live.task_id, sourceIdentity: live.source_identity, state: live.state };
        }
        if (AUTHORITY_BLOCKED_STATES.includes(live.state)) {
          return { phase: "authority-blocked", taskId: live.task_id, sourceIdentity: live.source_identity, state: live.state };
        }
        return { phase: "authority-other", taskId: live.task_id, sourceIdentity: live.source_identity, state: live.state };
      }
      // Resolve-responses collected as backup: if the extension HTTP path
      // fires before the SQLite row is observable, surface the response.
      const blockedResponse = resolveResponses.find((row) =>
        row.disposition === "blocked" || (row.error && row.error.startsWith("V3510B_BVID"))
      );
      if (blockedResponse) {
        stageADiagnostic.resolveStatusClass = statusClass(blockedResponse.status);
        stageADiagnostic.elapsedBucket = elapsedBucket(Date.now() - startedAt);
        observed.stageADiagnostic = { ...stageADiagnostic };
        return { phase: "authority-blocked-response", error: blockedResponse.error };
      }
      if (attempt % 10 === 0) {
        log(`authority poll attempt ${attempt} for bvid=${args.bvid}; no row yet`);
        // GC-B6M: the product state is observed AGAIN: the product may have
        // advanced while the authority row was still absent.
        await refreshProductState();
      }
      await wait(3000);
    }
    // GC-B6M: the LAST product observation is bound to the timeout.
    await refreshProductState();
    stageADiagnostic.elapsedBucket = elapsedBucket(Date.now() - startedAt);
    observed.stageADiagnostic = { ...stageADiagnostic };
    return { phase: "timeout" };
  }

  async function postOutlineTasks(sourceIdentity) {
    const url = `http://127.0.0.1:${runtimePort}/v1/media/outline-tasks`;
    const response = await externalMilestone("after_task_creation", () => harnessFetch(url, {
      method: "POST",
      headers: companionHeaders,
      body: JSON.stringify({ sourceIdentity }),
    }));
    if (!response) {
      throw new Error("The task creation milestone was not performed.");
    }
    if (response.status !== 201) {
      const body = await response.text().catch(() => "");
      throw new Error(`outline-task POST failed: HTTP ${response.status} body=${body.slice(0, 500)}`);
    }
    const json = await response.json();
    const taskId = json?.data?.task?.task_id || json?.data?.task?.taskId;
    if (!taskId || !/^media_task_[0-9a-f]{32}$/.test(taskId)) {
      throw new Error(`outline-task POST returned malformed task_id: ${taskId}`);
    }
    return { taskId, revision: json?.data?.task?.revision ?? 1, sourceIdentity };
  }

  async function pollMediaTasksForReady(taskId) {
    const deadline = Date.now() + STAGE_A_DEADLINE_MS;
    const startedAt = Date.now();
    let attempt = 0;
    while (Date.now() < deadline) {
      attempt += 1;
      stageADiagnostic.mediaTaskPollCount = attempt;
      let rows = [];
      try {
        rows = JSON.parse(execFileSync("sqlite3", ["-json", dbPath,
          `SELECT task_id,state,revision FROM media_tasks WHERE task_id='${taskId}'`,
        ], { encoding: "utf8" }) || "[]");
      } catch (pollError) {
        log(`sqlite media_tasks poll error (transient): ${pollError?.message ?? pollError}`);
        await wait(3000);
        continue;
      }
      stageADiagnostic.mediaTaskRowCount = Array.isArray(rows) ? rows.length : 0;
      const row = rows[0];
      if (row) {
        stageADiagnostic.mediaTaskStateClass = stateClass(row.state);
        stageADiagnostic.elapsedBucket = elapsedBucket(Date.now() - startedAt);
        observed.stageADiagnostic = { ...stageADiagnostic };
        if (MEDIA_TASK_TERMINAL_STATES.includes(row.state)) {
          return { phase: "ready", taskId: row.task_id, revision: row.revision, state: row.state };
        }
        if (MEDIA_TASK_BLOCKED_STATES.includes(row.state)) {
          return { phase: "blocked", taskId: row.task_id, state: row.state };
        }
      }
      if (attempt % 10 === 0) {
        log(`media_tasks poll attempt ${attempt} for taskId=${taskId}; no terminal state yet`);
      }
      await wait(3000);
    }
    stageADiagnostic.elapsedBucket = elapsedBucket(Date.now() - startedAt);
    observed.stageADiagnostic = { ...stageADiagnostic };
    return { phase: "timeout", taskId };
  }

  // Phase 1: wait for resolve to produce an authority row.
  const authorityResult = await pollAuthorityForBvid();
  log(`Stage A authority phase: ${JSON.stringify(authorityResult)}`);

  if (typeof authorityResult.sourceIdentity === "string") {
    observed.sourceIdentity = authorityResult.sourceIdentity;
  }

  if (authorityResult.phase === "product-terminal") {
    // GC-B6T: a PROVED product outcome stops the source EARLY. The exact
    // structural facts are retained and the frozen budget is NOT spent.
    const productCode = authorityResult.productTerminal === "B6_STAGE_A_PRODUCT_DENIED"
      ? STAGE_A_CODE.PRODUCT_DENIED
      : STAGE_A_CODE.PRODUCT_FAILED;
    finalDisposition = "blocked";
    causalOperations.latch(CAUSAL_OPERATION.STAGE_A_AUTHORITY, productCode);
    failureCode = productCode;
    stageADiagnostic.code = productCode;
    stageADiagnostic.phase = "product-terminal";
    observed.stageADiagnostic = { ...stageADiagnostic };
    finishReason = `stage_a_product_terminal: ${stageAFacts()}`;
    throw new Error("Stage A stopped on a proved product outcome");
  }
  if (authorityResult.phase === "timeout") {
    finalDisposition = "blocked";
    // GC-B6Q: the Stage A plane LATCHES its own code.
    causalOperations.latch(CAUSAL_OPERATION.STAGE_A_AUTHORITY, STAGE_A_CODE.AUTHORITY_TIMEOUT);
    failureCode = STAGE_A_CODE.AUTHORITY_TIMEOUT;
    stageADiagnostic.code = STAGE_A_CODE.AUTHORITY_TIMEOUT;
    stageADiagnostic.phase = "authority-timeout";
    observed.stageADiagnostic = { ...stageADiagnostic };
    // The prose is DERIVED from the constant: it can never drift from the
    // budget that produced it.
    finishReason = `stage_a_authority_timeout: no media_source_authority row after ${timeoutText(STAGE_A_AUTHORITY_DEADLINE_MS)} (control_state=${stageADiagnostic.controlState}; permission_state=${stageADiagnostic.permissionState}; policy_state=${stageADiagnostic.policyState}; capability_state=${stageADiagnostic.capabilityState}; runtime_state=${stageADiagnostic.runtimeState}; credential_state=${stageADiagnostic.credentialState}; acquisition_state=${stageADiagnostic.acquisitionState}; context_state=${stageADiagnostic.contextState}; elapsed_bucket=${stageADiagnostic.elapsedBucket})`;
    throw new Error(`Stage A authority did not converge within ${timeoutText(STAGE_A_AUTHORITY_DEADLINE_MS)}`);
  }
  if (authorityResult.phase === "authority-blocked" || authorityResult.phase === "authority-blocked-response") {
    finalDisposition = "blocked";
    failureCode = STAGE_A_CODE.AUTHORITY_BLOCKED;
    stageADiagnostic.code = STAGE_A_CODE.AUTHORITY_BLOCKED;
    stageADiagnostic.phase = "authority-blocked";
    observed.stageADiagnostic = { ...stageADiagnostic };
    finishReason = `stage_a_authority_blocked: ${stageAFacts()}`;
    throw new Error(`Stage A blocked at the authority phase (${stageADiagnostic.authorityStateClass})`);
  }
  if (authorityResult.phase !== "authority-pending") {
    finalDisposition = "failed";
    failureCode = STAGE_A_CODE.AUTHORITY_UNEXPECTED;
    stageADiagnostic.code = STAGE_A_CODE.AUTHORITY_UNEXPECTED;
    stageADiagnostic.phase = "authority-unexpected";
    observed.stageADiagnostic = { ...stageADiagnostic };
    finishReason = `stage_a_authority_unexpected: phase=${authorityResult.phase}; ${stageAFacts()}`;
    throw new Error(`Stage A unexpected authority phase: ${authorityResult.phase}`);
  }

  // Phase 2: atomically create media_tasks row via outline-tasks POST.
  let outlineTask;
  try {
    outlineTask = await postOutlineTasks(authorityResult.sourceIdentity);
    log(`outline-task created: taskId=${outlineTask.taskId} revision=${outlineTask.revision}`);
    observed.taskId = outlineTask.taskId;
    observed.taskRevision = outlineTask.revision;
    observed.sourceIdentity = outlineTask.sourceIdentity;
    ledger.record("mediaTask", 1, { stage: "task_created" });
  } catch (outlineError) {
    finalDisposition = "failed";
    failureCode = STAGE_A_CODE.OUTLINE_CREATE_FAILED;
    stageADiagnostic.code = STAGE_A_CODE.OUTLINE_CREATE_FAILED;
    stageADiagnostic.phase = "outline-create-failed";
    observed.stageADiagnostic = { ...stageADiagnostic };
    finishReason = `stage_a_outline_task_failed: ${stageAFacts()}`;
    throw new Error(`outline-task POST failed: ${outlineError?.message ?? outlineError}`);
  }

  // Phase 3: wait for media_tasks to reach ready/degraded.
  const mediaTaskResult = await pollMediaTasksForReady(outlineTask.taskId);
  log(`Stage A media_tasks phase: ${JSON.stringify(mediaTaskResult)}`);

  if (mediaTaskResult.phase === "timeout") {
    finalDisposition = "blocked";
    failureCode = STAGE_A_CODE.MEDIA_TASK_TIMEOUT;
    stageADiagnostic.code = STAGE_A_CODE.MEDIA_TASK_TIMEOUT;
    stageADiagnostic.phase = "media-task-timeout";
    observed.stageADiagnostic = { ...stageADiagnostic };
    // The prose is DERIVED from the constant.
    finishReason = `stage_a_media_tasks_timeout: no ready/degraded media_tasks row within ${timeoutText(STAGE_A_DEADLINE_MS)}; ${stageAFacts()}`;
    throw new Error(`Stage A media_tasks did not reach ready/degraded within ${timeoutText(STAGE_A_DEADLINE_MS)}`);
  }
  if (mediaTaskResult.phase === "blocked") {
    finalDisposition = "blocked";
    failureCode = STAGE_A_CODE.MEDIA_TASK_BLOCKED;
    stageADiagnostic.code = STAGE_A_CODE.MEDIA_TASK_BLOCKED;
    stageADiagnostic.phase = "media-task-blocked";
    observed.stageADiagnostic = { ...stageADiagnostic };
    finishReason = `stage_a_media_tasks_blocked: ${stageAFacts()}`;
    throw new Error(`Stage A blocked at the media_tasks phase (${stageADiagnostic.mediaTaskStateClass})`);
  }

  // Convergence result: real taskId + revision from media_tasks row.
  const convergence = {
    taskId: mediaTaskResult.taskId,
    revision: mediaTaskResult.revision,
    sourceIdentity: authorityResult.sourceIdentity,
  };
  log(`Stage A converged: ${JSON.stringify(convergence)}`);

  observed.taskId = convergence.taskId;
  observed.taskRevision = convergence.revision;
  observed.sourceIdentity = convergence.sourceIdentity;

  faultAt("after_task_creation");

  // ---- 5. trigger Stage B synthesize -----------------------------------
  // Use the runtime API. Auth via x-origin header to satisfy runtime's
  // browser-extension origin guard.
  //
  // The synthesize endpoint (`app.py:1428-1456`) calls
  // `media_outline_task_store.require_current_authority(task_id)`; the
  // outline-task POST above guarantees that `media_tasks` has a row at
  // this point. expectedRevision comes from the live `media_tasks.revision`
  // column (M-3 closed).
  const synthesizeTaskId = convergence.taskId;
  const synthesizeBody = JSON.stringify({
    expectedRevision: convergence.revision,
    consent: true,
    style: "structured",
  });
  // The Provider attempt is recorded AT THE BOUNDARY: a rejected synthesis
  // is an attempt, and it must never be counted only after a publication.
  // The Runtime synthesize ENDPOINT invocation. It is NOT the number of
  // outbound Provider HTTP attempts: the Runtime may retry, regenerate or
  // reject, and the actual number of attempts is reported by the Runtime
  // itself (the published receipt or its internal diagnostic).
  observed.runtimeSynthesizeCount = (observed.runtimeSynthesizeCount ?? 0) + 1;
  ledger.record("runtimeSynthesize", 1, { stage: "synthesis_invoked" });
  // GC-B6Q: the Runtime SYNTHESIZE TRANSPORT is its own plane. A fetch
  // failure here is a Runtime transport failure and NEVER a browser
  // failure: the browser phase is history, not provenance.
  const synthesizeRes = await externalMilestone("provider_rejection", () => harnessFetch(
    `http://127.0.0.1:${runtimePort}/v1/media/tasks/${synthesizeTaskId}/comprehension/synthesize`,
    {
      method: "POST",
      headers: companionHeaders,
      body: synthesizeBody,
    },
  ), CAUSAL_OPERATION.RUNTIME_SYNTHESIZE);
  faultAt("provider_rejection");
  if (!synthesizeRes) {
    throw new Error("The synthesis milestone was not performed.");
  }
  if (!synthesizeRes.ok) {
    const errBody = await synthesizeRes.text().catch(() => "");
    // The response BODY is never stored. Only an allowlisted frozen code and
    // the HTTP status may be recorded.
    const classified = classifyRuntimeFailure(synthesizeRes.status, errBody);
    runtimeFailureCode = classified.failureCode;
    runtimeFailureStatus = classified.httpStatus;
    // The Runtime's INTERNAL diagnostic owns the ACTUAL number of outbound
    // Provider HTTP attempts. The runner never guesses one attempt per
    // endpoint invocation.
    recordDurableProviderAttempts(readChapterDiagnostic());
    throw new Error(
      `Stage B synthesize rejected: HTTP ${synthesizeRes.status}`
      + (classified.failureCode ? ` code=${classified.failureCode}` : " code=unclassified"),
    );
  }
  const synthesizeJson = await synthesizeRes.json();
  const projection = synthesizeJson?.data?.projection;
  ensure(projection, "Stage B synthesize returned no projection");
  // The projection does NOT carry the receipt: the authoritative receipt is
  // the one inside the PUBLISHED V2.1 derivative. It is validated below, once
  // the derivative has been read from disk.

  // ---- 7. the V2.1 derivative ------------------------------------------
  //
  // The v2 acceptance mode READS the exact bytes through the AUTHENTICATED
  // generation bytes route: it never scans a directory for a file and never
  // picks the first candidate it finds.  The legacy mode keeps its exact
  // historical behaviour.
  let derivativeBytes;
  if (displayMode === "v2") {
    const displayWorkspace = await readDisplayWorkspace({
      runtimePort,
      headers: companionHeaders,
      taskId: synthesizeTaskId
    });
    // This is the FIRST workspace consumer of the source: the ACTUAL
    // semantic state of THIS response is recorded here, using the frozen
    // workspace enum only.  It is never guessed from a missing generation.
    observed.semanticState = readWorkspaceSemanticState(displayWorkspace);
    // The PRIVATE structural diagnostic of the binding decision is preserved
    // BEFORE the normal cleanup of this failure.
    observed.semanticBindingDiagnostic = readSemanticBindingDiagnostic();
    // The PRIVATE source producer diagnostic is collected HERE, at the FIRST
    // workspace consumer and BEFORE the normal cleanup of this source.
    observed.sourceProducerDiagnostic = await readSourceProducerDiagnostic(companionHeaders);
    const semanticGenerationId = displayWorkspace?.binding?.semanticGenerationId ?? null;
    if (!semanticGenerationId) {
      // A missing binding or generation is the EXISTING stable harness
      // refusal and never a generic ensure.
      failureCode = "B6_DISPLAY_SOURCE_UNAVAILABLE";
      throw new Error("The display workspace carries no semantic generation.");
    }
    observed.semanticGenerationId = semanticGenerationId;
    const fetched = await readSemanticDerivative({
      runtimePort,
      headers: companionHeaders,
      taskId: synthesizeTaskId,
      generationId: semanticGenerationId
    });
    derivativeBytes = fetched.bytes;
  } else {
    const derivativePaths = [];
    const v2Root = path.join(mediaTaskRoot, "product-evidence", "grounded-comprehension-v2.1", synthesizeTaskId);
    if (fs.existsSync(v2Root)) {
      for (const entry of fs.readdirSync(v2Root, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const revDir = path.join(v2Root, entry.name);
        for (const f of fs.readdirSync(revDir)) {
          if (f.endsWith(".json")) derivativePaths.push(path.join(revDir, f));
        }
      }
    }
    ensure(derivativePaths.length >= 1, `V2.1 derivative not found under ${v2Root}`);
    derivativeBytes = fs.readFileSync(derivativePaths[0]);
  }
  const derivative = JSON.parse(derivativeBytes.toString("utf8"));
  ensure(derivative.schemaVersion === "v3-media-grounded-comprehension/v2.1",
    `V2.1 derivative has wrong schema: ${derivative.schemaVersion}`);

  // ---- 6b. the authoritative V2.1 receipt ------------------------------
  // The receipt lives in the published derivative. Its field names are the
  // frozen V2.1 schema's names.
  const receipt = derivative.receipt ?? null;
  ensure(receipt, "The published V2.1 derivative carries no receipt");
  const requiredReceiptFields = [
    "providerId", "modelId", "outboundDerivedTextSha256", "requestCount",
    "rawVideoUploadCount", "rawAudioUploadCount", "frameByteUploadCount",
    "cookieUploadCount", "apiKeyDisclosureCount", "localPathUploadCount",
    "endpointClass", "structureMode", "attemptId", "latencyMs",
    "requestSha256", "responseSha256", "finishReason",
  ];
  const missingReceipt = requiredReceiptFields.filter((k) => !(k in receipt));
  ensure(missingReceipt.length === 0, `Receipt missing fields: ${missingReceipt.join(",")}`);
  // GC-B5R O05: the task holds exactly ONE Provider. Zero Providers and two
  // Providers are both refusals, and a Provider outside the lock is refused.
  const providerOffenders = providerLockOffenders(receipt);
  ensure(providerOffenders.length === 0,
    `Provider lock violation: ${providerOffenders.join(",")}`);
  for (const [counter, expected] of Object.entries(UPLOAD_COUNTER_HARD_ZERO)) {
    ensure(receipt[counter] === expected, `Upload counter non-zero: ${counter}=${receipt[counter]}`);
  }

  // The disposition is the FROZEN quality status of the published derivative.
  const qualityStatus = derivative.quality?.status ?? null;
  // The PRODUCTION mapping is the single rule: the runner and the aggregate
  // share it.
  finalDisposition = dispositionForQualityStatus(qualityStatus) ?? "failed";
  finishReason = `final=${finalDisposition}; quality=${qualityStatus}; derivativeSha=${sha256(derivativeBytes).slice(0, 16)}`;

  // ---- 6b. the machine observations ------------------------------------
  // The route and the dependency generation are PRODUCT facts. They are read
  // from the product's own status routes, never invented here.
  observed.taskId = synthesizeTaskId;
  observed.taskRevision = convergence.revision;
  observed.sourceIdentity = convergence.sourceIdentity;
  observed.providerId = receipt.providerId;
  observed.endpointClass = receipt.endpointClass;
  // The published receipt owns the ACTUAL number of outbound Provider HTTP
  // attempts of this synthesis (the extraction, the candidate, the
  // regenerations and the retries are all counted).
  recordDurableProviderAttempts({ providerOutboundHttpAttempts: receipt.requestCount });
  observed.uploadCounters = {
    rawVideoUploadCount: receipt.rawVideoUploadCount,
    rawAudioUploadCount: receipt.rawAudioUploadCount,
    frameByteUploadCount: receipt.frameByteUploadCount,
    cookieUploadCount: receipt.cookieUploadCount,
    apiKeyDisclosureCount: receipt.apiKeyDisclosureCount,
    localPathUploadCount: receipt.localPathUploadCount,
  };
  observed.derivativeSha256 = sha256(derivativeBytes);
  // tabCapture is deferred and default-off. The count is derived from the
  // PRODUCT's own route, never assumed.
  observed.tabCaptureCount = observed.route === "trusted_tab_capture_asr" ? 1 : 0;
  try {
    const transcriptRes = await harnessFetch(
      `http://127.0.0.1:${runtimePort}/v1/media/transcripts/${synthesizeTaskId}`,
      { headers: { origin: `chrome-extension://${extensionId}` } },
    );
    if (transcriptRes.ok) {
      const transcriptJson = await transcriptRes.json();
      observed.route = transcriptJson?.data?.task?.route ?? null;
    }
  } catch { /* the route stays null: the receipt records the absence */ }
  try {
    const sessionRes = await harnessFetch(`http://127.0.0.1:${runtimePort}/v1/companion/sessions`, {
      method: "POST",
      headers: { origin: `chrome-extension://${extensionId}` },
    });
    if (sessionRes.ok) {
      const sessionJson = await sessionRes.json();
      const token = sessionJson?.data?.token;
      if (token) {
        const depsRes = await harnessFetch(`http://127.0.0.1:${runtimePort}/v1/media/dependencies`, {
          headers: {
            origin: `chrome-extension://${extensionId}`,
            authorization: `Bearer ${token}`,
          },
        });
        if (depsRes.ok) {
          const depsJson = await depsRes.json();
          observed.dependencyGeneration = depsJson?.data?.generation ?? null;
        }
      }
    }
  } catch { /* the generation stays null: the receipt records the absence */ }

  // ---- 8. publish the facts and the audit set --------------------------
  // The receipt hash uses the PRODUCTION canonical serialization, so the
  // aggregate can recompute it from the artifact bytes.
  observed.receiptSha256 = sha256(canonicalJson(receipt));
  observed.evidenceSha256 = sha256(derivativeBytes);
  publishedReceipt = receipt;
  publishedDerivative = derivative;
  publishedDerivativeBytes = derivativeBytes;
  if (artifactPrivacyViolation) {
    throw new Error("The published artifact carries an absolute path; the source fails closed.");
  }

  // ---- 8b. the B-6 REVIEW CAPTURE (acceptance harness only) -----------
  // The capture happens AFTER the durable V2.1 publication has been
  // validated and BEFORE the runner owner cleanup, so the captured evidence
  // is provably the evidence the machine gate saw.
  //
  // It is OPTIONAL: without an explicit private root no capture happens and
  // the B-5 behaviour is unchanged. A capture FAILURE fails the candidate
  // closed, and the owner cleanup in the finally path still runs.
  const b6PrivateRoot = process.env.NAVIA_B6_PRIVATE_ROOT || null;
  if (b6PrivateRoot && displayMode !== "v2") {
    const capture = await causalOperations.run(CAUSAL_OPERATION.CAPTURE_PUBLICATION, () => captureFromRuntime({
      runtimePort,
      companionHeaders,
      taskId: synthesizeTaskId,
      artifactBytes: derivativeBytes,
      source: {
        order: String(args.order),
        bvid: args.bvid,
        taskId: synthesizeTaskId,
        taskRevision: convergence.revision,
        sourceIdentity: convergence.sourceIdentity,
        dependencyGeneration: observed.dependencyGeneration,
        registrySha256: ACTIVE_REGISTRY_SHA256,
      },
      privateEvidenceRoot: path.join(mediaTaskRoot, "product-evidence"),
      privateRootDirectory: b6PrivateRoot,
    }));
    // The PUBLIC marker of the capture: the hashes, the counts, the status
    // and the closure ONLY. It never carries a text, a byte or a path.
    observed.reviewCapture = capture.receipt ?? {
      schemaVersion: CAPTURE_RECEIPT_SCHEMA,
      counts: { evidence: 0, thumbnails: 0, chapters: 0 },
      digests: {
        artifactSha256: null,
        evidenceCatalogSha256: null,
        bundleSha256: null,
        reviewBindingSha256: null,
      },
      closure: {
        identityClosed: false,
        catalogClosed: false,
        thumbnailsClosed: false,
        seekClosed: false,
      },
      status: "failed",
    };
    observed.reviewCaptureFailureCodes = capture.ok
      ? []
      : [...new Set(capture.diagnosticCodes ?? [capture.code].filter(Boolean))].sort();
    // GC-B6M: the privacy-safe capture diagnostic. It carries counts and
    // allowlisted enums ONLY: never an evidence id, a chapter id, a title, a
    // path, a URL or a response body.
    observed.captureDiagnostic = capture.diagnostic ?? null;
    if (!capture.ok) {
      const decision = captureGateDecision({ captureRequested: true, capture });
      failureCode = decision.failureCode;
      if (canaryMode) {
        // The canary is a DIAGNOSTIC: a capture refusal is a BLOCKED
        // diagnostic outcome, not a crash of the owner. The source did not
        // close, so the disposition is failed and the completion accounting
        // stays zero. The observations are still collected and the owner
        // cleanup still runs.
        finalDisposition = "failed";
        finishReason = `order2_diagnostic_capture_refused_${decision.failureCode}`;
      } else {
        throw new Error(`The review capture failed: ${capture.code}.`);
      }
    } else {
      log(`BVID ${args.bvid} review capture closed`);
    }
  }

  // ---- 8b-2. the GC-B6AE DISPLAY GENERATION (explicit v2 dispatch) ------
  //
  // The display generation is a NEW version family.  It is dispatched
  // EXPLICITLY by the sealed candidate lock: the sequencer passes the mode
  // in the ARGUMENT VECTOR and an ambient environment switch can never
  // select the family.
  //
  // The runner performs exactly ONE display POST, polls the operation with
  // the bounded wait, and then READS the committed generation through the
  // authenticated product routes.  It never scans a directory for a file and
  // it never opens the raw media.
  if (displayMode === "v2") {
    // GC-B6AE-C (H03): the display accounting is projected from the
    // DURABLE JOURNAL of the operation, and it is projected even when the
    // operation FAILED: an accepted operation that never published still
    // carries its reservation.
    let displayOperationId = null;
    try {
    const displayIdempotencyKey = deriveDisplayIdempotencyKey({
      order: args.order,
      bvid: args.bvid,
      taskId: synthesizeTaskId,
    });
    const workspace = await readDisplayWorkspace({
      runtimePort,
      headers: companionHeaders,
      taskId: synthesizeTaskId,
    });
    // The ACTUAL semantic state of the workspace response is a fact of this
    // run, whether or not the binding is present.  It is never guessed from
    // a missing generation.
    observed.semanticState = readWorkspaceSemanticState(workspace);
    if (!workspace?.binding) {
      failureCode = "B6_DISPLAY_SOURCE_UNAVAILABLE";
      throw new Error("The display workspace carries no authoritative binding.");
    }
    observed.dependencyGeneration = workspace.binding.dependencyGeneration;
    const semanticProjection = workspace.semanticProjection ?? null;
    if (!semanticProjection) {
      failureCode = "B6_DISPLAY_SOURCE_UNAVAILABLE";
      throw new Error("The display workspace carries no semantic projection.");
    }
    observed.reviewDisplayAccountingKnown = false;
    const display = await runDisplayGeneration({
      runtimePort,
      headers: companionHeaders,
      taskId: synthesizeTaskId,
      binding: workspace.binding,
      idempotencyKey: displayIdempotencyKey,
    });
    displayOperationId = display.operation?.operationId ?? display.operation?.operation?.operationId ?? null;
    if (!display.ok) {
      failureCode = display.failureCode ?? "B6_DISPLAY_OPERATION_NOT_COMMITTED";
      throw new Error(`The display generation failed: ${failureCode}`);
    }
    if (!b6PrivateRoot) {
      // The display acceptance mode needs its OWN private root, exactly like
      // the existing capture: without it the source fails closed instead of
      // writing a bundle somewhere else.
      failureCode = "B6_DISPLAY_CAPTURE_ROOT_INVALID";
      throw new Error("The display capture needs an explicit private root.");
    }
    const evidenceRecords = (semanticProjection.evidenceCatalog ?? []).map((record) => {
      const metadata = readRuntimeDerivedText(path.join(mediaTaskRoot, "product-evidence"),
        record.relativeArtifactRef, DISPLAY_BODY_LIMITS.derivative);
      if (!metadata || typeof metadata.text !== "string"
          || sha256(Buffer.from(normalizeEvidenceText(metadata.text), "utf8")) !== record.contentSha256) {
        failureCode = CAPTURE_FAILURE.EVIDENCE;
        throw new Error("The declared derived evidence is unavailable or changed.");
      }
      return {
      evidenceId: record.evidenceId,
      taskId: record.taskId,
      kind: record.kind,
      timestampStartMs: record.timestampStartMs,
      timestampEndMs: record.timestampEndMs,
      contentSha256: record.contentSha256,
      text: metadata.text,
      thumbnailAvailable: Boolean(record.thumbnailAvailable)
      };
    });
    const thumbnails = [];
    for (const record of evidenceRecords) {
      if (!record.thumbnailAvailable) continue;
      // The thumbnail is read with a BOUNDED request: it is aborted when
      // its deadline passes and its body is read with a byte cap.
      let bytes = null;
      try {
        bytes = await fetchBounded({
          url: `http://127.0.0.1:${runtimePort}/v1/media/tasks/${encodeURIComponent(synthesizeTaskId)}/evidence/${encodeURIComponent(record.evidenceId)}/thumbnail`,
          init: { headers: companionHeaders },
          timeoutMs: 20000,
          maxBytes: DISPLAY_BODY_LIMITS.thumbnail
        });
      } catch (error) {
        failureCode = error?.code ?? "B6_DISPLAY_CAPTURE_UNREADABLE";
        throw new Error(`The thumbnail of ${record.evidenceId} is not available.`);
      }
      thumbnails.push({ evidenceId: record.evidenceId, bytes });
    }
    // The prepared interpreter comes from the SEALED prepared dependency
    // object of this candidate: the working tree is never resolved again.
    // A missing prepared object is a refusal, never a skipped validation.
    const preparedDependency = readPreparedDependencyObject({ environment: process.env });
    const preparedPython = preparedDependency?.paths?.[CANDIDATE_DEPENDENCY_KIND.RUNTIME_PYTHON] ?? null;
    if (!preparedPython) {
      failureCode = "B6_DEPENDENCY_INPUT_MISSING";
      throw new Error("The sealed prepared dependency object is absent.");
    }
    const displayProtocolResult = reviewProtocolForFamily({
      family: displayMode === "v2" ? "v2" : "v1",
      contractRoot: path.join(repoRoot, "docs/active/project/contracts/gc-b6ae/acceptance"),
      v1: {
        version: REVIEW_PROTOCOL_SCHEMA,
        rubricSha256: REVIEW_PROTOCOL_FROZEN.rubric.sha256,
        promptSha256: REVIEW_PROTOCOL_FROZEN.prompt.sha256
      }
    });
    if (!displayProtocolResult.ok) {
      failureCode = displayProtocolResult.code ?? "B6_PROTOCOL_PACKAGE_MISSING";
      throw new Error("The sealed review protocol of this family is unavailable.");
    }
    const displayProtocol = displayProtocolResult.protocol;
    const displayCapture = await captureDisplayGeneration({
      source: {
        runId: args["run-id"],
        registrySha256: ACTIVE_REGISTRY_SHA256,
        order: String(args.order),
        bvid: args.bvid,
        taskId: synthesizeTaskId,
        taskRevision: convergence.revision,
        sourceIdentity: convergence.sourceIdentity,
        dependencyGeneration: observed.dependencyGeneration,
        sourceBindingId: display.manifest.binding.sourceBindingId,
        displayGenerationId: display.operation.displayGenerationId,
      },
      manifest: display.manifest,
      frames: display.frames,
      derivativeBytes,
      semanticProjection,
      evidence: evidenceRecords,
      thumbnails,
      operation: display.operation,
      // The protocol of the FAMILY: the v2 family uses the SEALED v2
      // rubric and prompt of the acceptance package.  The v1 digests are
      // never relabelled as v2.
      protocol: displayProtocol,
      privateRootDirectory: b6PrivateRoot,
      preparedPythonPath: preparedPython,
      contractRoot: path.join(repoRoot, "docs/active/project/contracts/gc-b6ae"),
      repoRoot,
    });
    if (!displayCapture.ok) {
      failureCode = displayCapture.code ?? "B6_DISPLAY_CAPTURE_INCOMPLETE";
      throw new Error(`The display capture failed: ${failureCode}`);
    }
    // The PUBLIC marker: counts, digests and states ONLY.
    observed.reviewDisplay = {
      schemaVersion: DISPLAY_SCHEMA_VERSIONS.captureReceipt,
      displayGenerationId: display.operation.displayGenerationId,
      displayManifestSha256: displayCapture.bundle.displayManifestSha256,
      captureManifestSha256: displayCapture.bundle.captureManifestSha256,
      seekMapSha256: displayCapture.bundle.seekMapSha256,
      bundleSha256: displayCapture.bundle.bundleSha256,
      reviewBindingSha256: displayCapture.bundle.reviewBindingSha256,
      counts: displayCapture.receipt.counts,
      digests: displayCapture.receipt.digests,
      // The DISPLAY closure. The catalog and the thumbnail predicates are
      // closed by the composed v2 receipt.
      closure: displayCapture.receipt.closure,
      status: displayCapture.ok ? "captured" : "failed",
      displayActions: { displayOperation: 0, decodeAttempt: 0, pngPublished: 0 },
      captureReceipt: displayCapture.receipt,
    };
    log(`BVID ${args.bvid} display generation closed`);
    } finally {
      // The durable journal is the ONLY source of the display events.  It
      // is read AFTER the attempt, so a failed attempt is accounted too.
      const journal = displayOperationId
        ? readDisplayJournal({
          privateRoot: path.join(mediaTaskRoot, "product-evidence"),
          taskId: synthesizeTaskId,
          operationId: displayOperationId
        })
        : [];
      // An absent or a corrupt journal is a refusal: the display facts are
      // UNKNOWN and they are never projected as a proved zero.
      const displayEvents = projectDisplayLedgerEvents({
        journal,
        order: String(args.order),
        operationId: displayOperationId
      });
      for (const event of displayEvents) {
        ledger.record(event.event, event.count, event.detail, { schemaVersion: LEDGER_SCHEMA_V3 });
      }
      const displayActions = { displayOperation: 0, decodeAttempt: 0, pngPublished: 0 };
      for (const event of displayEvents) {
        if (event.event in displayActions) displayActions[event.event] += Number(event.count ?? 0);
      }
      if (observed.reviewDisplay) {
        observed.reviewDisplay.displayActions = displayActions;
      }
      observed.reviewDisplayAccountingKnown = Boolean(displayOperationId)
        && journal.state === "valid" && Array.isArray(journal.rows) && journal.rows.length > 0;
    }
  }

  // ---- 8c. the ORDER-2 DIAGNOSTIC CANARY observations ------------------
  //
  // The canary observes the product's NORMAL calls passively and reads the
  // AUTHENTICATED public routes of the owned Runtime. It records COUNTS, a
  // STATE and STABLE CODES: never a body, a header, a token, a Cookie, a
  // path, the Provider identity or any text.
  //
  // The PNG is confirmed through the AUTHENTICATED thumbnail route and the
  // STRICT PNG validation: a frame ROW is never the proof of a PNG.
  if (canaryMode) {
    const kindCounts = { transcript: 0, frame: 0, ocr_block: 0, vision_caption: 0 };
    const frameEvidenceIds = [];
    let taskState = null;
    let terminalFailureCode = null;
    let pngConfirmedFrameCount = 0;
    const pngFailureCodes = [];
    try {
      const taskRes = await harnessFetch(
        `http://127.0.0.1:${runtimePort}/v1/media/outline-tasks/${synthesizeTaskId}`,
        { headers: companionHeaders },
      );
      const taskJson = taskRes.ok ? await taskRes.json().catch(() => null) : null;
      taskState = taskJson?.data?.task?.state ?? null;
      const terminalCode = sanitizeObservedErrorCode(taskJson?.data?.task?.terminalFailureCode ?? null);
      terminalFailureCode = terminalCode.errorCode;
      if (terminalCode.refusalCode) canaryObservationCodes.push(terminalCode.refusalCode);
    } catch { /* the state stays null: the canary records the absence */ }
    try {
      const workspaceRes = await harnessFetch(
        `http://127.0.0.1:${runtimePort}/v1/media/tasks/${synthesizeTaskId}/comprehension`,
        { headers: companionHeaders },
      );
      const workspaceJson = workspaceRes.ok ? await workspaceRes.json().catch(() => null) : null;
      for (const item of workspaceJson?.data?.projection?.evidenceCatalog ?? []) {
        const kind = String(item?.kind ?? "");
        if (Object.prototype.hasOwnProperty.call(kindCounts, kind)) kindCounts[kind] += 1;
        if (kind === "frame") frameEvidenceIds.push(String(item?.evidenceId ?? ""));
      }
    } catch { /* the counts stay zero: the canary records the absence */ }
    for (const evidenceId of frameEvidenceIds) {
      try {
        const thumbRes = await harnessFetch(
          `http://127.0.0.1:${runtimePort}/v1/media/tasks/${synthesizeTaskId}/evidence/${evidenceId}/thumbnail`,
          { headers: companionHeaders },
        );
        if (!thumbRes.ok) {
          pngFailureCodes.push("CANARY_PNG_ROUTE_ERROR");
          continue;
        }
        const bytes = Buffer.from(await thumbRes.arrayBuffer());
        if (!isStrictPng(bytes)) {
          pngFailureCodes.push("CANARY_PNG_INVALID");
          continue;
        }
        pngConfirmedFrameCount += 1;
      } catch {
        pngFailureCodes.push("CANARY_PNG_ROUTE_ERROR");
      }
    }
    canaryObservations = {
      schemaVersion: ORDER2_OBSERVATIONS_SCHEMA,
      registryOrder: String(args.order),
      bvid: args.bvid,
      runId: args["run-id"] ?? null,
      taskId: synthesizeTaskId,
      visualObservations: canaryVisualObservations,
      observationCodes: [...new Set(canaryObservationCodes)].sort(),
      taskState,
      terminalFailureCode,
      evidenceKindCounts: kindCounts,
      pngConfirmedFrameCount,
      pngFailureCodes: [...new Set(pngFailureCodes)].sort(),
      capture: {
        status: observed.reviewCapture?.status ?? "failed",
        failureCodes: observed.reviewCaptureFailureCodes ?? [],
        counts: observed.reviewCapture?.counts ?? { evidence: 0, thumbnails: 0, chapters: 0 },
      },
      cleanup: { runtimeScratchDeleted: false, profileRootDeleted: false, cleanupFailure: null },
      ownedLeakSightings: null,
      // The AUTHORITATIVE action accounting is the stage action ledger: the
      // same owner the candidate run uses. Nothing here is guessed.
      actionCounters: canaryActionCounters(),
      uploadCounters: observed.uploadCounters ?? {},
    };
  }

  // ---- 8c. the SOURCE COMPLETION accounting ---------------------------
  // The `sourceCompletion` accounting is recorded AFTER the review capture:
  // a capture failure must never leave a completed-source accounting behind.
  // The audit set is written after it as well, so the durable machine
  // receipt may never be interpretable as a COMPLETE source before the
  // capture closed.
  //
  // GC-B6C: the ORDER-2 DIAGNOSTIC CANARY is NOT a candidate. It never
  // records a source completion, so a diagnostic run can never be counted
  // as a completed candidate source.
  sourceReadyForCompletion = !canaryMode;

} catch (error) {
  const disposition = finalDisposition === "blocked" ? "blocked" : "failed";
  if (finalDisposition !== "blocked") {
    finalDisposition = disposition;
    // An already-assigned finish reason is NEVER erased: the refusal reasons
    // of the runner are set BEFORE the throw and they must survive the catch.
    if (!finishReason) {
      finishReason = error instanceof Error ? error.message.slice(0, 500) : String(error);
    }
  }
  // The failure keeps the allowlisted frozen code of the structured Runtime
  // response and NEVER stores the response body.
  // An already-assigned failure code is NEVER erased: the refusal codes of
  // the runner (for example the authorization refusal) are set BEFORE the
  // throw and they must survive the catch.
  // The terminal code is ALWAYS a stable, allowlisted code. An exception
  // name is never a final code: the detail stays in the private failure
  // diagnostic and the public projection carries the stable code only.
  // A BROWSER-PLANE failure keeps its own allowlisted code: a transport
  // refusal, a CDP startup failure and an extension-load failure are never
  // collapsed into the generic runner failure.
  // GC-B6Q: the DURABLE outbound attempt count is recovered even when the
  // synthesize response was LOST or the Runtime died after an outbound send.
  try {
    recordDurableProviderAttempts(readChapterDiagnostic());
  } catch (accountingError) {
    const latched = causalOperations.latched;
    if (latched?.code) failureCode = latched.code;
  }
  // GC-B6Q: the CAUSAL resolution. A plane-specific terminal code comes
  // ONLY from a code latched by that plane's owner or from an exception
  // that escaped an explicit scoped operation boundary. The DELETED rule
  // was: "a browser was launched, so any later exception is a browser
  // failure". The browser phase is HISTORY and never provenance.
  failureCode = runtimeFailureCode
    ?? failureCode
    ?? (error instanceof Error && /^V(?:3510B|352)_[A-Z0-9_]+$/.test(error.message)
      ? error.message.match(/^V(?:3510B|352)_[A-Z0-9_]+/)[0]
      : causalOperations.resolveCode({
        error,
        browserCode: browserPhases.failureCode,
      }));
  // A DEPENDENCY refusal never carries the exception text, the database
  // name, the path or any other product detail: it carries its stable code
  // and a fixed phrase.
  const dependencyRefusal = typeof failureCode === "string"
    && failureCode.startsWith("B6_DEPENDENCY_");
  failureMessage = dependencyRefusal
    ? "the candidate dependency is unavailable"
    : redactAbsolutePaths(
      error instanceof Error ? error.message.slice(0, 2000) : String(error),
    );
  if (canaryMode) {
    // A normal owner failure is itself a diagnostic fact. Latch it before
    // finally builds the minimal observation so an early failure can never
    // disappear as OBSERVATIONS_MISSING or be interpreted as READY.
    canaryObservationCodes.push(CANARY_CODE.OWNER_FAILED);
  }
  // The redacted chapter diagnostic the Runtime produced, when there is one.
  observed.chapterDiagnostic = readChapterDiagnostic();
  // The PRIVATE structural diagnostic of the binding decision, when there is
  // one.  It is read BEFORE the owner cleanup and it carries the strict
  // allowlist only.  A diagnostic that was already preserved at the failing
  // consumer is never replaced by a later read.
  if (observed.semanticBindingDiagnostic === null) {
    observed.semanticBindingDiagnostic = readSemanticBindingDiagnostic();
  }
  if (observed.sourceProducerDiagnostic === null) {
    observed.sourceProducerDiagnostic = await readSourceProducerDiagnostic(companionHeaders);
  }
  writeEvidenceJson("failure-diagnostic.json", {
    schemaVersion: "v3-5.10-b5-3-failure/v2",
    bvid: args.bvid, order: args.order,
    finalDisposition, finishReason,
    failureCode,
    error: error instanceof Error ? {
      name: dependencyRefusal ? "DependencyRefusal" : error.name,
      message: failureMessage,
      stack: dependencyRefusal
        ? "the candidate dependency is unavailable"
        : redactAbsolutePaths(error.stack?.slice(0, 4000) ?? ""),
    } : redactAbsolutePaths(String(error)),
    runtimeFailureStatus,
    // The ACTUAL semantic state of the workspace response.
    semanticState: observed.semanticState ?? null,
    // The STRICT projection of the private binding diagnostic: the branch and
    // the structural facts only.
    semanticBindingDiagnostic: observed.semanticBindingDiagnostic ?? null,
    // The STRICT projection of the private source producer diagnostic: the
    // stage outcomes and their fixed refusal enums only.
    sourceProducerDiagnostic: observed.sourceProducerDiagnostic ?? null,
    // The redacted resolve observations: the status and the failure code
    // only. No URL, no header, no body, no value.
    resolveObservations: resolveResponses.slice(0, 10),
    // The redacted Runtime call trace.
    runtimeCalls: runtimeCalls.slice(-40),
    startedAtUtc, finishedAtUtc: new Date().toISOString(),
  });
  // The SAME audit set as the success path: a failure never loses the
  // evidence of what DID happen.
  try {
    finalizeAuditEvidence();
  } catch (finalizeError) {
    log(`finalizer error (ignored): ${finalizeError?.message ?? finalizeError}`);
  }
  log(`BVID ${args.bvid} FAILED: ${error instanceof Error ? error.message : String(error)}`);
  // M-5: explicit non-zero exit so the sequencer can detect failure.
  // `blocked` is a runner-state-machine disposition that signals "BVID
  // access path did not converge in 7 minutes", NOT a runtime crash.
  if (finalDisposition !== "blocked") {
    process.exitCode = 1;
  }
  // Don't rethrow — the sequencer collects per-BVID dispositions.
} finally {
  // Cleanup regardless of outcome. An injected cleanup fault is CAUGHT: the
  // cleanup continues and the finalizer still writes the audit set.
  try {
    faultAt("during_cleanup");
  } catch (cleanupFault) {
    cleanupFailure = String(cleanupFault?.message ?? cleanupFault);
    log(`injected cleanup fault: ${cleanupFailure}`);
  }
  // GC-B6M: the cleanup PHASE BUCKETS. They are allowlisted enums: no
  // path, no argv, no stderr and no process name ever enters the receipt.
  const cleanupPhases = {
    chrome: "unknown",
    runtime: "unknown",
    sourceScratch: "unknown",
    batchScratch: "unknown",
  };
  const chromeCleanupStarted = Date.now();
  try {
    if (chromeCleanup) await chromeCleanup();
  } catch (cleanupError) {
    cleanupFailure = cleanupFailure ?? "owned_browser_cleanup_failed";
    log("Owned browser cleanup failed");
  }
  cleanupPhases.chrome = cleanupDurationBucket(Date.now() - chromeCleanupStarted);
  // The OFFICIAL browser scratch CHILD of THIS source is removed and its
  // absence is PROVED. It is never a broad removal: only this source's own
  // child is touched and the BATCH root belongs to the preparation. A
  // cleanup failure is TERMINAL: the child may hold Cookie state, so the
  // disposition becomes `failed`, the code is the canonical scratch cleanup
  // code and the exit is non-zero.
  if (browserScratchChild) {
    // The LIFECYCLE authority: the consumption state moves to `closing`
    // BEFORE the removal, so a crash between the two steps still leaves a
    // child that may never be recreated or reused.
    const begun = beginScratchChildConsumption({
      batchRoot: browserScratch.batchRoot,
      childId: browserScratch.childId,
      runId: args["run-id"] ?? null,
      registrySha256: ACTIVE_REGISTRY_SHA256,
    });
    // The TEST-ONLY cleanup fault: it makes the owned removal fail, so the
    // TERMINAL cleanup semantics can be proved offline. The production
    // removal is the real one.
    const removal = testScratchCleanupFault
      ? { ok: false, removed: false, reason: "the injected scratch cleanup fault" }
      : removeScratchChild({ child: browserScratchChild });
    const completed = completeScratchChildConsumption({
      batchRoot: browserScratch.batchRoot,
      childId: browserScratch.childId,
      runId: args["run-id"] ?? null,
      registrySha256: ACTIVE_REGISTRY_SHA256,
      removed: removal.ok === true && removal.removed === true,
    });
    const cleanupOk = removal.ok === true && begun.ok === true && completed.ok === true;
    observed.browserScratchCleanup = { ok: cleanupOk, removed: removal.removed === true };
    const cleanupVerdict = scratchCleanupDisposition({
      removal: { ok: cleanupOk, removed: removal.removed === true },
    });
    if (!cleanupVerdict.ok) {
      browserPhases.fail(BROWSER_FAILURE.CLEANUP_FAILED);
      cleanupFailure = cleanupFailure ?? "browser_scratch_cleanup_failed";
      finalDisposition = cleanupVerdict.disposition;
      failureCode = cleanupVerdict.failureCode;
      process.exitCode = cleanupVerdict.exitCode;
      log("the owned browser scratch child could not be removed: the cleanup is a terminal failure");
    }
  }
  const runtimeCleanupStarted = Date.now();
  try {
    if (runtime && runtime.naviaClosed === false) {
      const awaitClosed = () => new Promise((resolve) => {
        const finish = (value) => { clearTimeout(timer); runtime.removeListener("close", closed); resolve(value); };
        const closed = () => finish(true);
        const timer = setTimeout(() => finish(false), 4000);
        runtime.once("close", closed);
      });
      let close = awaitClosed();
      if (runtime.exitCode === null && runtime.signalCode == null) runtime.kill("SIGINT");
      if (!await close) {
        close = awaitClosed();
        if (runtime.exitCode === null && runtime.signalCode == null) runtime.kill("SIGKILL");
        if (!await close) cleanupFailure = cleanupFailure ?? "owned_runtime_cleanup_failed";
      }
    }
  } catch (cleanupError) {
    cleanupFailure = cleanupFailure ?? "owned_runtime_cleanup_failed";
    log("Owned Runtime cleanup failed");
  }
  cleanupPhases.runtime = cleanupDurationBucket(Date.now() - runtimeCleanupStarted);
  // Wipe per-BVID scratch (sqlite/profile/tmp) on exit.
  const scratchCleanupStarted = Date.now();
  for (const dir of [runtimeScratch, profileRoot]) {
    if (dir === runtimeScratch && runtime?.naviaClosed === false) continue;
    try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
    catch (cleanupError) { log(`scratch rm failed ${dir}: ${cleanupError?.message ?? cleanupError}`); }
  }
  cleanupPhases.sourceScratch = cleanupDurationBucket(Date.now() - scratchCleanupStarted);
  cleanupFacts = {
    runtimeScratchDeleted: !fs.existsSync(runtimeScratch),
    profileRootDeleted: !fs.existsSync(profileRoot),
    cleanupFailure,
    // GC-B6M: the bounded cleanup phase buckets.
    phases: cleanupPhases,
  };
  if (!cleanupFacts.runtimeScratchDeleted || !cleanupFacts.profileRootDeleted) {
    cleanupFailure = cleanupFailure ?? "owned_source_scratch_cleanup_failed";
    cleanupFacts.cleanupFailure = cleanupFailure;
  }
  if (cleanupFailure !== null) {
    finalDisposition = "failed";
    failureCode = failureCode === "B6_BROWSER_SCRATCH_CLEANUP_FAILED"
      ? failureCode : CAUSAL_OPERATION_CODE[CAUSAL_OPERATION.CLEANUP];
    process.exitCode = 1;
  }
  // GC-B6C: the ORDER-2 DIAGNOSTIC CANARY observations are written HERE, in
  // the finally path, so the OWNER cleanup facts are part of them. The file
  // carries counts, a state and stable codes ONLY: never a body, a header, a
  // token, a Cookie, a path, the Provider identity or any text.
  if (canaryMode) {
    try {
      if (!canaryObservations) canaryObservations = minimalCanaryObservations();
      canaryObservations.observationCodes = [...new Set([
        ...(canaryObservations.observationCodes ?? []),
        ...canaryObservationCodes,
      ])].sort();
      canaryObservations.actionCounters = canaryActionCounters();
      canaryObservations.uploadCounters = { ...observed.uploadCounters };
      canaryObservations.cleanup = { ...cleanupFacts };
      writeEvidenceJson("order2-diagnostic-observations.json", canaryObservations);
    } catch (observationError) {
      log(`canary observation write error (ignored): ${observationError?.message ?? observationError}`);
    }
  }
  // GC-B6H-R: the SEALED SNAPSHOT is verified AGAIN after the owner
  // cleanup, so a byte that changed DURING the source is a defect of the
  // candidate. The failure is LATCHED: restoring the bytes afterwards never
  // clears it.
  try {
    const mutated = mutateSnapshotForTest();
    if (mutated) {
      log("the offline suite changed one byte of the sealed snapshot before the post-source verification");
    }
    const closureAfter = verifyCandidateClosure("post-source");
    if (closureAfter.ok === false) {
      latchClosureFailure("post-source", closureAfter.codes);
      log(`the execution closure is invalid after the source: ${closureAfter.codes.join(",")}`);
    }
  } catch (closureError) {
    log(`closure verification error (ignored): ${closureError?.message ?? closureError}`);
  }
  // The finalizer runs ONCE more in the finally path. It is idempotent: it
  // merges the facts and never overwrites a stronger durable fact with null.
  try {
    finalizeAuditEvidence();
    if (sourceReadyForCompletion && cleanupFailure === null
        && (finalDisposition === "complete" || (displayMode !== "v2" && finalDisposition === "limited"))) {
      ledger.record("sourceCompletion", 1, { stage: "synthesis_published" });
    }
  } catch (finalizeError) {
    finalDisposition = "failed";
    failureCode = failureCode ?? "B6_RUNNER_UNEXPECTED_FAILURE";
    finishReason = "The final audit evidence could not be durably closed.";
    process.exitCode = 1;
    log("final audit evidence failed");
    try { finalizeAuditEvidence(); } catch { /* The nonzero exit remains authoritative. */ }
  }
  // The durable stage ledger is finalized here.
  try {
    ledger.finalize();
  } catch {
    finalDisposition = "failed";
    failureCode = failureCode ?? "B6_RUNNER_UNEXPECTED_FAILURE";
    finishReason = "The action ledger could not be durably finalized.";
    process.exitCode = 1;
    try { finalizeAuditEvidence(); } catch { /* Keep the failed process disposition. */ }
  }
}

function writeText(target, text) {
  fs.writeFileSync(target, text, { mode: 0o600 });
}

process.stdout.write(`${JSON.stringify({ bvid: args.bvid, order: args.order, finalDisposition, finishReason }, null, 2)}\n`);
