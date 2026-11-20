// The DETERMINISTIC PUBLIC EVIDENCE BUILDER.
//
// The public package of a candidate is GENERATED from the RAW production
// authorities: the aggregate rows, the candidate authority, the private
// review bundles, the action ledger, the scan and the retention records.
//
// NO CALLER BOOLEAN DECIDES A GATE. The machine gate is RECOMPUTED from the
// aggregate rows with the production aggregate, the review authority is
// recomputed with the production semantic aggregate, the bundles are re-read
// and re-validated with the production bundle reader, the ledger is
// reconciled against the receipts and the scan is re-read.
//
// The generated package is validated against strict schemas BEFORE the
// payload manifest is signed.

import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";

import { AGGREGATE_POSITIVE, evaluateAggregate } from "./aggregate.mjs";
import { buildCandidateAuthority, candidateAuthorityDefects } from "./b6_authority.mjs";
import { validatePublicDisplayProjection } from "./display_v2.mjs";
import { candidateAuthorityV2Defects } from "./b6_authority_v2.mjs";
import { evaluateB6AggregateV2 } from "./b6_aggregate_v2.mjs";
import {
  B6_SEMANTIC_NO_GO_FAILURES,
  evaluateB6Aggregate,
  isPublishableSemanticNoGo,
} from "./b6_aggregate.mjs";
import {
  CAPTURE_DIAGNOSTIC_KEYS as CAPTURE_DIAGNOSTIC_KEY_SET,
  readReviewBundle,
  validateCaptureDiagnostic,
} from "./review_capture.mjs";
import { readDisplayReviewBundle } from "./display_capture.mjs";
import {
  CLEANUP_PHASE_KEYS as CLEANUP_PHASE_KEY_SET,
  STAGE_A_DIAGNOSTIC_KEYS,
  validateCleanupPhases,
  validateStageADiagnostic,
} from "./stage_a_diagnostics.mjs";
import { validateReviewBundle } from "./review_bundle.mjs";
import { reviewPrecommitDefects } from "./review_protocol.mjs";
import { reviewPrecommitDefectsV2 } from "./review_protocol_v2.mjs";
import { publicRetentionDefects, publicRetentionProjection } from "./retention_ledger.mjs";
import {
  CANDIDATE_DEPENDENCY_IDENTITY_KEYS,
  CANDIDATE_DEPENDENCY_SCHEMA,
} from "./candidate_dependencies.mjs";
import { publicFailureCodeDefect } from "./stable_failure_codes.mjs";
import {
  EXECUTION_CLOSURE_FILES,
  EXECUTION_CLOSURE_SCHEMA,
  EXECUTION_CLOSURE_TOOL_IDENTITY_KEYS,
} from "./execution_closure.mjs";
import { FROZEN_SIX, RESERVE_SOURCES } from "./registry.mjs";
import { publicBrowserTransportAuthorityDefects } from "./browser_launch.mjs";

/** The public evidence schema version. */
export const PUBLIC_EVIDENCE_SCHEMA = "v3-5.10-b6-public-evidence/v3";

/** The stable public-evidence defect codes. */
export const PUBLIC_EVIDENCE_FAILURE = Object.freeze({
  SCHEMA: "PUBLIC_EVIDENCE_SCHEMA_INVALID",
  RUN_BINDING: "PUBLIC_EVIDENCE_RUN_ID_MISMATCH",
  SOURCE_BINDING: "PUBLIC_EVIDENCE_SOURCE_BINDING_MISMATCH",
  COUNT: "PUBLIC_EVIDENCE_COUNT_MISMATCH",
  DISPOSITION: "PUBLIC_EVIDENCE_DISPOSITION_INVALID",
  ORDER: "PUBLIC_EVIDENCE_ORDER_INVALID",
  NARRATIVE: "PUBLIC_EVIDENCE_NARRATIVE_SUPPLIES_A_MACHINE_FACT",
  MACHINE_GATE: "PUBLIC_EVIDENCE_MACHINE_GATE_MISMATCH",
  AUTHORITY: "PUBLIC_EVIDENCE_CANDIDATE_AUTHORITY_INVALID",
  BUNDLE_MISSING: "PUBLIC_EVIDENCE_BUNDLE_MISSING",
  BUNDLE_INVALID: "PUBLIC_EVIDENCE_BUNDLE_INVALID",
  LEDGER: "PUBLIC_EVIDENCE_LEDGER_INVALID",
  SCAN: "PUBLIC_EVIDENCE_SCAN_NOT_CLEAN",
  PRECOMMIT: "PUBLIC_EVIDENCE_PRECOMMIT_INVALID",
  LOCK: "PUBLIC_EVIDENCE_CANDIDATE_LOCK_INVALID",
  REVIEW: "PUBLIC_EVIDENCE_REVIEW_INVALID",
  RETENTION: "PUBLIC_EVIDENCE_RETENTION_INVALID",
  FAILURE_CODE: "PUBLIC_EVIDENCE_FAILURE_CODE_NOT_ALLOWLISTED",
});

const MACHINE_ROW_KEYS = Object.freeze([
  "order", "bvid", "attempted", "disposition", "failureCode", "providerOutboundHttpAttempts",
  "publishedRequestCount", "derivativeSha256", "reviewCaptureStatus",
  "reviewCaptureFailureCodes", "uploadCounters", "cleanup", "muteAudioVerified",
  "quality", "stageADiagnostic", "captureDiagnostic", "executionClosure",
]);

const QUALITY_KEYS = Object.freeze([
  "qualityStatus", "qualityFailureCodes", "maxChapterStartConcentration",
  "maxChapterSpanRatio", "sourceCoverageRatio", "claimCount", "chapterCount",
  "regionCount",
]);

const UPLOAD_COUNTER_KEYS = Object.freeze([
  "rawVideoUploadCount", "rawAudioUploadCount", "frameByteUploadCount",
  "cookieUploadCount", "apiKeyDisclosureCount", "localPathUploadCount",
]);

// GC-B6M: the EXACT key sets come from their ONE owners. A missing or an
// extra field fails the package closed.
const STAGE_A_KEYS = Object.freeze([...STAGE_A_DIAGNOSTIC_KEYS]);
const CAPTURE_DIAGNOSTIC_KEYS = Object.freeze([...CAPTURE_DIAGNOSTIC_KEY_SET]);
const CLEANUP_PHASE_KEYS = Object.freeze([...CLEANUP_PHASE_KEY_SET]);

const CLOSURE_KEYS = Object.freeze([
  "stage", "present", "ok", "codes", "fileCount", "driftedCount", "missingCount",
  "extraCount", "contractInputs",
]);

// GC-B6O: the SAFE identity of a runtime-loaded contract. It is a KEY, a
// digest and a byte count: never a path, never a byte, never an exception.
const CONTRACT_INPUT_KEYS = Object.freeze(["key", "sha256", "byteCount"]);

/**
 * The MANDATORY contract identity key set.
 *
 * It is derived from the PRODUCTION OWNER (`EXECUTION_CLOSURE_FILES`), never
 * from a duplicated list: a package may carry exactly the identities of the
 * declared runtime-loaded contracts, one of each, and nothing else.
 */
const OWNER_CONTRACT_IDENTITY_KEYS = Object.freeze(
  [...EXECUTION_CLOSURE_FILES.map((entry) => entry.key)].sort(),
);

// GC-B6O: the booleans of the snapshot-native contract probe.
const CONTRACT_PROBE_KEYS = Object.freeze(["ok", "underSnapshot", "keywordSupport", "exitCode"]);

const BUNDLE_KEYS = Object.freeze([
  "order", "bvid", "present", "validationOk", "manifestOk", "captureStatus",
  "captureCounts", "captureClosure", "bundleSha256", "reviewBindingSha256",
  "artifactSha256", "evidenceCount", "thumbnailCount", "chapterCount", "code",
]);

const RETENTION_RECORD_KEYS = Object.freeze([
  "schemaVersion", "runId", "artifactKind", "diagnosisOnly",
  "eligibleAsCandidateRow", "eligibleAsBlindReviewInput", "eligibleAsSentinel",
  "eligibleAsFutureMachineGateEvidence", "impliesB7Authorization",
  "owner", "deadlineUtc", "deletionReceiptRequired", "deletionReceiptState",
  "rootReference", "digestCount", "digests",
]);

const SCAN_KEYS = Object.freeze([
  "secretHits", "absolutePathHits", "rawMediaPayloadHits",
]);

const SCAN_PAYLOAD_KEYS = Object.freeze([
  "schemaVersion", "kind", "runId", ...SCAN_KEYS,
]);

function sha256(text) {
  return createHash("sha256").update(text).digest("hex");
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function hasExactKeys(value, keys) {
  if (!isPlainObject(value)) return false;
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  return actual.length === expected.length && actual.every((key, index) => key === expected[index]);
}

/**
 * The defects of a set of contract identities.
 *
 * GC-B6O: an identity is a KEY, a digest and a byte count, and the SET is
 * the EXACT owner key set: one identity per declared runtime-loaded
 * contract, no missing, no extra, no unknown, no duplicate. An EMPTY set is
 * a defect: the frozen contracts are never optional.
 */
function contractInputDefects(value) {
  if (!Array.isArray(value)) return true;
  if (value.length !== OWNER_CONTRACT_IDENTITY_KEYS.length) return true;
  const seen = new Set();
  for (const entry of value) {
    if (!hasExactKeys(entry, CONTRACT_INPUT_KEYS)) return true;
    if (typeof entry.key !== "string" || !entry.key.trim()) return true;
    if (seen.has(entry.key)) return true;
    seen.add(entry.key);
    if (!OWNER_CONTRACT_IDENTITY_KEYS.includes(entry.key)) return true;
    if (typeof entry.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(entry.sha256)) return true;
    if (!Number.isInteger(entry.byteCount) || entry.byteCount <= 0) return true;
  }
  for (const key of OWNER_CONTRACT_IDENTITY_KEYS) {
    if (!seen.has(key)) return true;
  }
  return false;
}

/**
 * The identity map of a set of contract identities.
 */
function contractIdentityMap(value) {
  const map = new Map();
  for (const entry of value ?? []) {
    if (!entry || typeof entry.key !== "string") continue;
    map.set(entry.key, { sha256: entry.sha256, byteCount: entry.byteCount });
  }
  return map;
}

/**
 * The defects of the BINDING between the contract identities of a machine
 * row and the identities of the candidate lock.
 *
 * GC-B6O: an ATTEMPTED row carries the SAME identities as the lock, with
 * the same digest and the same byte count. A row may not substitute, omit
 * or weaken a frozen contract identity.
 */
function contractBindingDefects(rowIdentities, lockIdentities) {
  if (contractInputDefects(rowIdentities)) return true;
  if (contractInputDefects(lockIdentities)) return true;
  const rows = contractIdentityMap(rowIdentities);
  const lock = contractIdentityMap(lockIdentities);
  if (rows.size !== lock.size) return true;
  for (const [key, identity] of lock) {
    const observed = rows.get(key);
    if (!observed) return true;
    if (observed.sha256 !== identity.sha256) return true;
    if (observed.byteCount !== identity.byteCount) return true;
  }
  return false;
}

/**
 * The machine gate of a set of public machine rows.
 *
 * It is the FROZEN threshold of the production aggregate, applied to the
 * dispositions. It is a NECESSARY condition: a package may never claim a
 * positive gate that its own rows do not support.
 */
export function machineGateFromRows(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const counts = {
    complete: list.filter((row) => row.disposition === "complete").length,
    limited: list.filter((row) => row.disposition === "limited").length,
    blocked: list.filter((row) => row.disposition === "blocked").length,
    failed: list.filter((row) => row.disposition === "failed").length,
    notAttempted: list.filter((row) => row.disposition === "not_attempted").length,
    total: list.length,
  };
  const positive = counts.total === AGGREGATE_POSITIVE.requiredSources
    && counts.complete >= AGGREGATE_POSITIVE.completeMinimum
    && counts.blocked <= AGGREGATE_POSITIVE.blockedMaximum
    && counts.limited <= AGGREGATE_POSITIVE.limitedMaximum
    && counts.failed <= AGGREGATE_POSITIVE.failedMaximum
    && counts.notAttempted === 0;
  return { positive, counts };
}

/**
 * The public quality block of a source.
 *
 * It is derived from the PUBLISHED artifact bytes, never from a caller.
 */
function publicQuality(artifactBytes) {
  if (!artifactBytes) return null;
  let derivative = null;
  try {
    derivative = JSON.parse(Buffer.from(artifactBytes).toString("utf8"));
  } catch {
    return null;
  }
  const quality = derivative?.quality ?? null;
  if (!isPlainObject(quality)) return null;
  return {
    qualityStatus: quality.status ?? null,
    qualityFailureCodes: Array.isArray(quality.failureCodes) ? quality.failureCodes : [],
    maxChapterStartConcentration: quality.maxChapterStartConcentration ?? null,
    maxChapterSpanRatio: quality.maxChapterSpanRatio ?? null,
    sourceCoverageRatio: quality.sourceCoverageRatio ?? null,
    claimCount: Array.isArray(derivative.claims) ? derivative.claims.length : null,
    chapterCount: Array.isArray(derivative.chapters) ? derivative.chapters.length : null,
    regionCount: Array.isArray(derivative.regions) ? derivative.regions.length : null,
  };
}

/**
 * The public machine row of ONE raw aggregate row.
 */
function publicMachineRow(row) {
  const receipt = row.receipt ?? {};
  const wasAttempted = row.attempted !== false;
  const published = receipt.provider?.published ?? null;
  const attempted = receipt.provider?.attempted ?? null;
  return {
    order: String(row.order ?? ""),
    bvid: String(row.bvid ?? ""),
    attempted: wasAttempted,
    disposition: wasAttempted ? String(row.disposition ?? "unknown") : "not_attempted",
    failureCode: receipt.failureCode ?? null,
    providerOutboundHttpAttempts: attempted?.requestCount ?? null,
    publishedRequestCount: published?.requestCount ?? null,
    derivativeSha256: receipt.derivativeSha256 ?? null,
    reviewCaptureStatus: receipt.reviewCapture?.status ?? null,
    reviewCaptureFailureCodes: Array.isArray(receipt.reviewCaptureFailureCodes)
      ? receipt.reviewCaptureFailureCodes
      : [],
    uploadCounters: receipt.uploadCounters ?? {
      rawVideoUploadCount: 0,
      rawAudioUploadCount: 0,
      frameByteUploadCount: 0,
      cookieUploadCount: 0,
      apiKeyDisclosureCount: 0,
      localPathUploadCount: 0,
    },
    cleanup: receipt.cleanup ?? null,
    muteAudioVerified: receipt.muteAudioVerified ?? null,
    quality: publicQuality(row.artifact?.bytes ?? null),
    // The GC-B6H-R durable diagnostics: the Stage A observation and the
    // execution-closure verdict of THIS source.
    stageADiagnostic: receipt.stageADiagnostic ?? null,
    // GC-B6M: the capture diagnostic of THIS source.
    captureDiagnostic: receipt.captureDiagnostic ?? null,
    executionClosure: receipt.executionClosure ?? null,
  };
}

/**
 * Re-read and re-validate ONE private review bundle.
 *
 * The production reader and the production validator decide: a missing or a
 * malformed bundle is a defect of the candidate, never a row that claims to
 * be present.
 */
function verifyBundle({ directory, order, bvid }) {
  const base = {
    order: String(order ?? ""),
    bvid: String(bvid ?? ""),
    present: false,
    validationOk: false,
    manifestOk: false,
    captureStatus: null,
    captureCounts: null,
    captureClosure: null,
    bundleSha256: null,
    reviewBindingSha256: null,
    artifactSha256: null,
    evidenceCount: null,
    thumbnailCount: null,
    chapterCount: null,
    code: null,
    authorityFacts: null,
  };
  if (!directory) {
    return { ...base, code: PUBLIC_EVIDENCE_FAILURE.BUNDLE_MISSING };
  }
  if (!existsSync(directory)) {
    return { ...base, code: PUBLIC_EVIDENCE_FAILURE.BUNDLE_MISSING };
  }
  let bundle = null;
  try {
    bundle = readReviewBundle(directory);
  } catch (error) {
    // The bundle IS there and it does NOT read: it is MALFORMED, never
    // absent.
    return { ...base, present: true, code: PUBLIC_EVIDENCE_FAILURE.BUNDLE_INVALID };
  }
  const verdict = validateReviewBundle(bundle);
  const receipt = bundle?.captureReceipt ?? null;
  const source = bundle?.source ?? null;
  const identityMatches = String(source?.order ?? "") === String(order)
    && source?.bvid === bvid;
  return {
    ...base,
    present: true,
    validationOk: verdict.ok === true && identityMatches,
    manifestOk: verdict.ok === true,
    captureStatus: receipt?.status ?? null,
    captureCounts: receipt?.counts ?? null,
    captureClosure: receipt?.closure ?? null,
    bundleSha256: receipt?.digests?.bundleSha256 ?? null,
    reviewBindingSha256: receipt?.digests?.reviewBindingSha256 ?? null,
    artifactSha256: receipt?.digests?.artifactSha256 ?? null,
    evidenceCount: receipt?.counts?.evidence ?? null,
    thumbnailCount: receipt?.counts?.thumbnails ?? null,
    chapterCount: receipt?.counts?.chapters ?? null,
    code: verdict.ok === true && identityMatches ? null : PUBLIC_EVIDENCE_FAILURE.BUNDLE_INVALID,
    authorityFacts: verdict.ok === true && identityMatches ? {
      taskId: source.taskId,
      taskRevision: source.taskRevision,
      sourceIdentity: source.sourceIdentity,
      dependencyGeneration: source.dependencyGeneration,
      captureArtifactSha256: receipt?.digests?.artifactSha256 ?? null,
      bundleSha256: receipt?.digests?.bundleSha256 ?? null,
      reviewBindingSha256: receipt?.digests?.reviewBindingSha256 ?? null,
      captureStatus: receipt?.status ?? null,
      captureCounts: receipt?.counts ?? null,
      captureClosure: receipt?.closure ?? null,
    } : null,
  };
}

/**
 * Re-read and re-validate ONE private DISPLAY bundle of the v2 family.
 *
 * The production display reader decides: a missing, a drifted or an
 * incomplete display bundle is a defect of the candidate, never a row that
 * claims to be present.  The public shape is the one of the v1 bundle
 * projection, so the package carries the same facts for both families.
 */
function verifyDisplayBundle({ directory, order, bvid, admittedBundle }) {
  const base = {
    order: String(order ?? ""),
    bvid: String(bvid ?? ""),
    present: false,
    validationOk: false,
    manifestOk: false,
    captureStatus: null,
    captureCounts: null,
    captureClosure: null,
    bundleSha256: null,
    reviewBindingSha256: null,
    artifactSha256: null,
    evidenceCount: null,
    thumbnailCount: null,
    chapterCount: null,
    code: null,
    authorityFacts: null,
  };
  if (!directory || !existsSync(directory)) {
    return { ...base, code: PUBLIC_EVIDENCE_FAILURE.BUNDLE_MISSING };
  }
  const bundle = admittedBundle;
  if (!bundle?.ok) {
    // The bundle IS there and it does NOT read: it is MALFORMED, never
    // absent.
    return { ...base, present: true, code: PUBLIC_EVIDENCE_FAILURE.BUNDLE_INVALID };
  }
  const receipt = bundle.receipt ?? null;
  const source = bundle.bundle?.source ?? null;
  const identityMatches = String(source?.order ?? "") === String(order)
    && source?.bvid === bvid;
  const validationOk = receipt?.status === "captured" && identityMatches;
  return {
    ...base,
    present: true,
    validationOk,
    manifestOk: validationOk,
    captureStatus: receipt?.status ?? null,
    captureCounts: receipt?.counts ?? null,
    captureClosure: receipt?.closure ?? null,
    bundleSha256: receipt?.digests?.bundleSha256 ?? null,
    reviewBindingSha256: receipt?.digests?.reviewBindingSha256 ?? null,
    artifactSha256: receipt?.digests?.artifactSha256 ?? null,
    evidenceCount: receipt?.counts?.evidence ?? null,
    thumbnailCount: receipt?.counts?.thumbnails ?? null,
    chapterCount: receipt?.counts?.chapters ?? null,
    code: validationOk ? null : PUBLIC_EVIDENCE_FAILURE.BUNDLE_INVALID,
    authorityFacts: validationOk ? {
      taskId: bundle.bundle?.reviewBinding?.binding?.taskId ?? null,
      taskRevision: bundle.bundle?.reviewBinding?.binding?.taskRevision ?? null,
      sourceIdentity: bundle.bundle?.reviewBinding?.binding?.sourceIdentity ?? null,
      dependencyGeneration: bundle.bundle?.reviewBinding?.binding?.dependencyGeneration ?? null,
      captureArtifactSha256: receipt?.digests?.artifactSha256 ?? null,
      bundleSha256: receipt?.digests?.bundleSha256 ?? null,
      reviewBindingSha256: receipt?.digests?.reviewBindingSha256 ?? null,
      captureStatus: receipt?.status ?? null,
      captureCounts: receipt?.counts ?? null,
      captureClosure: receipt?.closure ?? null,
    } : null,
  };
}

/**
 * Build the public evidence package from the RAW production authorities.
 *
 * Every payload is derived. The narrative is GENERATED from the machine
 * facts, so it can never contradict them.
 */
export const PUBLIC_DISPLAY_PROJECTION_FILENAME = "08-display-projection.json";

const admittedV2BundleSets = new WeakSet();

export async function buildPublicEvidenceAsync(options = {}) {
  if (options.reviewFamily !== "v2") return buildPublicEvidence(options);
  const admitted = new Map();
  for (const order of options.registryOrder ?? []) {
    admitted.set(String(order), await readDisplayReviewBundle({
      directory: options.bundleDirectories?.[String(order)] ?? null,
      preparedPythonPath: options.preparedPythonPath,
      contractRoot: options.frozenContractRoot,
    }));
  }
  admittedV2BundleSets.add(admitted);
  return buildPublicEvidence({ ...options, _admittedDisplayBundles: admitted });
}

export function buildPublicEvidence({
  runId,
  registrySha256 = null,
  registryOrder = [],
  aggregateRows = [],
  ledgerTotals = {},
  authority = null,
  bundleDirectories = {},
  reviewRows = null,
  sentinelReviews = null,
  precommit = null,
  lock = null,
  retentionRecords = [],
  scan = null,
  displayProjection = null,
  v2Authority = null,
  repoRoot = null,
  // GC-B6AE-C (H01): the REVIEW FAMILY of the candidate.  The v1 precommit
  // is validated against the v1 canonical protocol and the v2 precommit
  // against the SEALED v2 package of the frozen acceptance contract.  The
  // v1 validator is never called on a v2 document.
  reviewFamily = "v1",
  reviewContractRoot = null,
  _admittedDisplayBundles = null,
} = {}) {
  const codes = [];
  if (reviewFamily !== "v1" && reviewFamily !== "v2") codes.push(PUBLIC_EVIDENCE_FAILURE.SCHEMA);
  const v2AdmissionKnown = _admittedDisplayBundles !== null
    && admittedV2BundleSets.has(_admittedDisplayBundles);
  if (reviewFamily === "v2" && !v2AdmissionKnown) codes.push(PUBLIC_EVIDENCE_FAILURE.BUNDLE_INVALID);

  // 1. The MACHINE GATE is recomputed by the production aggregate.
  const aggregateVerdict = evaluateAggregate({
    rows: aggregateRows,
    runId,
    registrySha256,
    ledgerIntegrityOk: ledgerTotals.integrityOk === true,
    candidateLedgerTotals: {
      runtimeSynthesize: Number(ledgerTotals.candidate?.runtimeSynthesize ?? 0),
      providerCall: Number(ledgerTotals.candidate?.providerCall ?? 0),
    },
  });
  const machineGatePositive = aggregateVerdict.positive === true;

  // 2. The private bundles are re-read and re-validated.
  const bundles = [];
  const bundleAuthority = new Map();
  for (const order of registryOrder) {
    const bvid = (aggregateRows.find((row) => String(row.order) === String(order))?.bvid)
      ?? (registryOrder.find?.((entry) => String(entry.order) === String(order))?.bvid)
      ?? "";
    // GC-B6AE-C (H02): the bundle of the candidate's OWN family is
    // re-read: the v1 review bundle for the v1 family and the DISPLAY
    // bundle for the v2 family.  The v1 reader is never called on a v2
    // document and a v2 bundle is never read as a v1 one.
    const verified = reviewFamily === "v2"
      ? verifyDisplayBundle({
        directory: bundleDirectories?.[String(order)] ?? null,
        order,
        bvid,
        admittedBundle: v2AdmissionKnown ? _admittedDisplayBundles.get(String(order)) : null,
      })
      : verifyBundle({
        directory: bundleDirectories?.[String(order)] ?? null,
        order,
        bvid,
      });
    if (verified.authorityFacts) bundleAuthority.set(String(order), verified.authorityFacts);
    const { authorityFacts: _authorityFacts, ...publicBundle } = verified;
    bundles.push(publicBundle);
  }
  for (const bundle of bundles) {
    if (!bundle.present && machineGatePositive) codes.push(PUBLIC_EVIDENCE_FAILURE.BUNDLE_MISSING);
    else if (bundle.present && !bundle.validationOk) codes.push(PUBLIC_EVIDENCE_FAILURE.BUNDLE_INVALID);
  }

  // 3. Candidate authority is rebuilt from the raw machine receipts and the
  //    bundles that were just re-read. The summary copy is only a mirror and
  //    must equal this derived authority exactly.
  const derivedSources = aggregateRows.map((row) => {
    const receipt = row.receipt ?? {};
    const captured = bundleAuthority.get(String(row.order)) ?? {};
    return {
      order: String(row.order),
      bvid: String(row.bvid),
      taskId: receipt.taskId ?? null,
      taskRevision: receipt.taskRevision ?? null,
      sourceIdentity: receipt.sourceIdentity ?? null,
      dependencyGeneration: receipt.dependencyGeneration ?? null,
      derivativeSha256: receipt.derivativeSha256 ?? null,
      captureArtifactSha256: captured.captureArtifactSha256 ?? null,
      bundleSha256: captured.bundleSha256 ?? null,
      reviewBindingSha256: captured.reviewBindingSha256 ?? null,
      captureStatus: captured.captureStatus ?? null,
      captureCounts: captured.captureCounts ?? null,
      captureClosure: captured.captureClosure ?? null,
    };
  });
  const derivedAuthority = buildCandidateAuthority({
    runId,
    registrySha256,
    machineGatePositive,
    sources: derivedSources,
    captureStatus: derivedSources.length === 6
      && derivedSources.every((source) => source.captureStatus === "captured")
      ? "captured"
      : "failed",
    closureCounts: {
      evidence: derivedSources.reduce((sum, source) => sum + Number(source.captureCounts?.evidence ?? 0), 0),
      thumbnails: derivedSources.reduce((sum, source) => sum + Number(source.captureCounts?.thumbnails ?? 0), 0),
      chapters: derivedSources.reduce((sum, source) => sum + Number(source.captureCounts?.chapters ?? 0), 0),
    },
  });
  const authorityDefects = candidateAuthorityDefects(derivedAuthority, { registrySha256 });
  // GC-B6AE-C (H01): the authority MIRROR is compared with the authority
  // of the candidate's OWN family.  A v2 candidate is compared with the
  // RECOMPUTED v2 authority and a v1 candidate with the unchanged v1
  // authority: a v1 authority is never used as a v2 surrogate.
  const authorityIsV2 = Boolean(v2Authority);
  const authorityMirrorMatches = authorityIsV2
    ? JSON.stringify(authority) === JSON.stringify(v2Authority)
    : JSON.stringify(authority) === JSON.stringify(derivedAuthority);
  const authorityFamilyDefects = authorityIsV2
    ? candidateAuthorityV2Defects(v2Authority, { registrySha256 })
    : authorityDefects;
  if (machineGatePositive && (authorityFamilyDefects.length > 0 || !authorityMirrorMatches)) {
    codes.push(PUBLIC_EVIDENCE_FAILURE.AUTHORITY);
  }

  // 4. The machine rows are derived from the raw receipts.
  const rows = aggregateRows.map((row) => publicMachineRow(row));
  const counts = machineGateFromRows(rows).counts;

  // 5. The LEDGER is reconciled against the receipts.
  const providerCallsInReceipts = rows.reduce(
    (sum, row) => sum + (Number.isInteger(row.providerOutboundHttpAttempts)
      ? row.providerOutboundHttpAttempts
      : 0),
    0,
  );
  const providerCallsInLedger = Number(ledgerTotals.candidate?.providerCall ?? 0);
  const ledgerIntegrityOk = ledgerTotals.integrityOk === true
    && (reviewFamily !== "v2" || aggregateRows.every((row) => row.attempted === false
      || row.receipt?.reviewDisplayAccountingKnown === true));
  if (!ledgerIntegrityOk) codes.push(PUBLIC_EVIDENCE_FAILURE.LEDGER);
  if (providerCallsInLedger !== providerCallsInReceipts) codes.push(PUBLIC_EVIDENCE_FAILURE.LEDGER);

  // 6. The SCAN must be clean.
  const scanFacts = {
    secretHits: Number(scan?.secretHits ?? 0),
    absolutePathHits: Number(scan?.absolutePathHits ?? 0),
    rawMediaPayloadHits: Number(scan?.rawMediaPayloadHits ?? 0),
  };
  if (scanFacts.secretHits > 0 || scanFacts.absolutePathHits > 0 || scanFacts.rawMediaPayloadHits > 0) {
    codes.push(PUBLIC_EVIDENCE_FAILURE.SCAN);
  }

  // 7. The PRECOMMIT is validated against the protocol of its OWN family.
  const precommitVerdict = reviewFamily === "v2"
    ? reviewPrecommitDefectsV2(precommit, {
      contractRoot: reviewContractRoot,
      expectedRegistryOrder: registryOrder,
    })
    : reviewPrecommitDefects(precommit, {
      repoRoot,
      expectedRegistryOrder: registryOrder,
    });
  if (!precommitVerdict.ok) codes.push(PUBLIC_EVIDENCE_FAILURE.PRECOMMIT);

  // 8. The LOCK must bind the run and the registry.
  const lockVerdict = validateCandidateLock(lock, { runId, registrySha256 });
  if (!lockVerdict.ok) codes.push(PUBLIC_EVIDENCE_FAILURE.LOCK);

  // 9. The REVIEW is authorized by the machine gate and recomputed by the
  //    production semantic aggregate.
  const reviewAuthorized = machineGatePositive;
  let reviewVerdict = null;
  // The blind review was PERFORMED only when it was authorized AND it
  // happened: the rows are the evidence, never the intent.
  let blindReviewPerformed = false;
  if (reviewAuthorized) {
    const rubricSha256 = precommit?.protocol?.rubric?.sha256 ?? null;
    const promptSha256 = precommit?.protocol?.prompt?.sha256 ?? null;
    // GC-B6AE-C (H01): the aggregate is DISPATCHED by the family of the
    // authority.  The v1 aggregate is never invoked on a v2 authority and
    // the v2 adapter is never invoked on a v1 authority.
    // The v2 family uses ITS OWN authority: it is recomputed from the
    // re-read display bundles and the unchanged machine gate.  The v1
    // authority is never used as a v2 surrogate.
    const reviewAuthority = authorityIsV2 ? v2Authority : derivedAuthority;
    reviewVerdict = authorityIsV2
      ? evaluateB6AggregateV2({
        precommit,
        rows: Array.isArray(reviewRows) ? reviewRows : [],
        sentinel: Array.isArray(sentinelReviews)
          ? { reviews: sentinelReviews }
          : null,
        authority: reviewAuthority,
        expected: { rubricSha256, promptSha256 }
      })
      : evaluateB6Aggregate({
        rows: Array.isArray(reviewRows) ? reviewRows : [],
        sentinel: Array.isArray(sentinelReviews)
          ? { reviews: sentinelReviews }
          : null,
        authority: derivedAuthority,
        expected: { rubricSha256, promptSha256 }
      });
    // The two aggregates answer with different shapes: the v1 verdict is
    // POSITIVE, the v2 verdict is OK.
    const reviewPositive = authorityIsV2
      ? reviewVerdict.ok === true
      : reviewVerdict.positive === true;
    reviewVerdict = authorityIsV2
      ? { positive: reviewPositive, failures: reviewVerdict.failures, counts: reviewVerdict.counts }
      : reviewVerdict;
    blindReviewPerformed = Array.isArray(reviewRows) && reviewRows.length === 6
      && Array.isArray(sentinelReviews) && sentinelReviews.length === 2;
    const reviewEvidenceValid = reviewVerdict.positive
      || isPublishableSemanticNoGo(reviewVerdict.failures);
    if (!blindReviewPerformed || !reviewEvidenceValid) {
      codes.push(PUBLIC_EVIDENCE_FAILURE.REVIEW);
    }
  } else if ((Array.isArray(reviewRows) && reviewRows.length > 0)
    || (Array.isArray(sentinelReviews) && sentinelReviews.length > 0)) {
    // A review without a positive machine gate is a FORGERY.
    codes.push(PUBLIC_EVIDENCE_FAILURE.REVIEW);
  }

  // 10. The RETENTION records are projected into their public form.
  const retention = [];
  for (const record of retentionRecords) {
    const projection = publicRetentionProjection(record);
    const verdict = publicRetentionDefects(projection);
    if (!verdict.ok) codes.push(PUBLIC_EVIDENCE_FAILURE.RETENTION);
    retention.push(projection);
  }

  const payloads = [
    {
      name: "00-review-precommit.json",
      content: `${JSON.stringify(precommit ?? null, null, 2)}\n`,
    },
    {
      name: "01-candidate-lock.json",
      content: `${JSON.stringify(lock ?? null, null, 2)}\n`,
    },
    {
      name: "02-six-source-machine-results.json",
      content: `${JSON.stringify({
        schemaVersion: PUBLIC_EVIDENCE_SCHEMA,
        kind: "machine-results",
        runId: runId ?? null,
        registrySha256: registrySha256 ?? null,
        machineGate: { positive: machineGatePositive, counts },
        sources: rows,
      }, null, 2)}\n`,
    },
    {
      name: "03-bundle-verification.json",
      content: `${JSON.stringify({
        schemaVersion: PUBLIC_EVIDENCE_SCHEMA,
        kind: "bundle-verification",
        runId: runId ?? null,
        bundles,
        summary: {
          present: bundles.filter((bundle) => bundle.present).length,
          validated: bundles.filter((bundle) => bundle.validationOk).length,
          manifestVerified: bundles.filter((bundle) => bundle.manifestOk).length,
          captureClosed: bundles.filter((bundle) => bundle.captureStatus === "captured").length,
        },
      }, null, 2)}\n`,
    },
    {
      name: "04-action-ledger-reconciliation.json",
      content: `${JSON.stringify({
        schemaVersion: PUBLIC_EVIDENCE_SCHEMA,
        kind: "action-ledger-reconciliation",
        runId: runId ?? null,
        integrityOk: ledgerIntegrityOk,
        malformedLines: Number(ledgerTotals.malformedLines ?? 0),
        eventCount: Number(ledgerTotals.eventCount ?? 0),
        candidateTotals: ledgerTotals.candidate ?? {},
        eventTally: ledgerTotals.eventTally ?? ledgerTotals.stage ?? {},
        providerCallsInLedger,
        providerCallsInReceipts,
      }, null, 2)}\n`,
    },
    {
      name: "05-review-decision.json",
      content: `${JSON.stringify({
        schemaVersion: PUBLIC_EVIDENCE_SCHEMA,
        kind: "review-decision",
        runId: runId ?? null,
        machineGatePositive,
        counts,
        reviewAuthorized,
        blindReviewPerformed,
        reviewRows: Array.isArray(reviewRows) ? reviewRows.length : 0,
        sentinelReceipts: Array.isArray(sentinelReviews) ? sentinelReviews.length : 0,
        aggregateFailures: aggregateVerdict.failures.map((failure) => failure.code),
        reviewFailures: reviewVerdict ? reviewVerdict.failures.map((failure) => failure.code) : [],
        // The narrative is GENERATED from the machine facts.
        summary: machineGatePositive
          ? (reviewVerdict?.positive
            ? "The machine gate and semantic review are positive."
            : "The machine gate is positive; the completed blind review is a semantic NO-GO.")
          : `The machine gate is negative (${counts.complete} complete, ${counts.limited} limited, ${counts.blocked} blocked, ${counts.failed} failed of ${counts.total}); no blind review is performed.`,
      }, null, 2)}\n`,
    },
    {
      name: "06-retention-ledger.json",
      content: `${JSON.stringify({
        schemaVersion: PUBLIC_EVIDENCE_SCHEMA,
        kind: "retention-ledger",
        runId: runId ?? null,
        records: retention,
      }, null, 2)}\n`,
    },
    {
      name: "07-scan.json",
      content: `${JSON.stringify({
        schemaVersion: PUBLIC_EVIDENCE_SCHEMA,
        kind: "scan",
        runId: runId ?? null,
        ...scanFacts,
      }, null, 2)}\n`,
    },
  ];
  if (displayProjection) {
    // The GC-B6AE display projection is emitted as a SEPARATELY named
    // document of its own family. The v1 publisher never rewrites one of its
    // own payloads to carry it.
    payloads.push({
      name: PUBLIC_DISPLAY_PROJECTION_FILENAME,
      content: `${JSON.stringify(displayProjection, null, 2)}\n`,
    });
  }
  return {
    payloads,
    counts,
    machineGatePositive,
    bundles,
    rows,
    codes: [...new Set(codes)].sort(),
    ok: codes.length === 0,
    aggregateVerdict,
    reviewVerdict,
  };
}

/**
 * The defects of a candidate lock.
 *
 * The lock binds the run and the registry: an arbitrary lock is a refusal.
 */
export function validateCandidateLock(lock, {
  runId = null,
  registrySha256 = null,
  expectedRegistryOrder = FROZEN_SIX,
  expectedReserves = RESERVE_SOURCES.map((entry) => entry.bvid),
} = {}) {
  const codes = [];
  if (!isPlainObject(lock)) {
    return { ok: false, codes: [PUBLIC_EVIDENCE_FAILURE.LOCK] };
  }
  if (!hasExactKeys(lock, [
    "schemaVersion", "batch", "lockedBeforeAnyExternalAction", "lockedAtUtc",
    "runId", "registry", "harness", "executionClosure", "dependencies", "browserAuthority",
    "displayMode",
  ]) || lock.schemaVersion !== "v3-5.10-b6-candidate-lock/v3") {
    codes.push(PUBLIC_EVIDENCE_FAILURE.LOCK);
  }
  // The SEALED acceptance family of the candidate: it is dispatched to
  // every runner and an ambient switch can never select it.
  if (lock.displayMode !== null && lock.displayMode !== "v1" && lock.displayMode !== "v2") {
    codes.push(PUBLIC_EVIDENCE_FAILURE.LOCK);
  }
  if (!publicBrowserTransportAuthorityDefects(lock.browserAuthority).ok) {
    codes.push(PUBLIC_EVIDENCE_FAILURE.LOCK);
  }
  if (typeof lock.runId !== "string" || !lock.runId.trim()) {
    codes.push(PUBLIC_EVIDENCE_FAILURE.LOCK);
  } else if (runId && lock.runId !== runId) {
    codes.push(PUBLIC_EVIDENCE_FAILURE.RUN_BINDING);
  }
  const digest = lock.registry?.activeRegistrySha256 ?? null;
  if (typeof digest !== "string" || !/^[0-9a-f]{64}$/.test(digest)) {
    codes.push(PUBLIC_EVIDENCE_FAILURE.LOCK);
  } else if (registrySha256 && digest !== registrySha256) {
    codes.push(PUBLIC_EVIDENCE_FAILURE.LOCK);
  }
  if (lock.lockedBeforeAnyExternalAction !== true) {
    codes.push(PUBLIC_EVIDENCE_FAILURE.LOCK);
  }
  // The DEPENDENCY IDENTITIES of the lock: the safe identities only. A path,
  // a database name, a credential and a Provider identity are never a lock
  // detail.
  const lockDependencies = lock.dependencies ?? null;
  if (!isPlainObject(lockDependencies)
    || !hasExactKeys(lockDependencies, ["schemaVersion", "identities"])
    || lockDependencies.schemaVersion !== CANDIDATE_DEPENDENCY_SCHEMA
    || !isPlainObject(lockDependencies.identities)) {
    codes.push(PUBLIC_EVIDENCE_FAILURE.LOCK);
  } else {
    for (const kind of Object.keys(CANDIDATE_DEPENDENCY_IDENTITY_KEYS)) {
      const identity = lockDependencies.identities[kind] ?? null;
      if (!hasExactKeys(identity, CANDIDATE_DEPENDENCY_IDENTITY_KEYS[kind])) {
        codes.push(PUBLIC_EVIDENCE_FAILURE.LOCK);
        break;
      }
      for (const [key, value] of Object.entries(identity)) {
        if (typeof value === "string" && (path.isAbsolute(value) || value.includes("/"))) {
          codes.push(PUBLIC_EVIDENCE_FAILURE.LOCK);
          break;
        }
      }
    }
  }
  const lockedAt = lock.lockedAtUtc;
  if (typeof lockedAt !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(lockedAt)
    || !Number.isFinite(Date.parse(lockedAt))) {
    codes.push(PUBLIC_EVIDENCE_FAILURE.LOCK);
  }
  const registry = lock.registry;
  if (!hasExactKeys(registry, [
    "activeRegistryPath", "activeRegistrySha256", "expectedRegistrySha256",
    "digestMatches", "order", "reserves", "substitutionAllowed",
  ])) {
    codes.push(PUBLIC_EVIDENCE_FAILURE.LOCK);
  } else {
    const expectedOrder = expectedRegistryOrder.map((entry) => ({
      order: String(typeof entry === "object" ? entry.order : entry),
      bvid: typeof entry === "object"
        ? entry.bvid
        : FROZEN_SIX.find((source) => source.order === String(entry))?.bvid ?? null,
    }));
    if (!Array.isArray(registry.order)
      || JSON.stringify(registry.order) !== JSON.stringify(expectedOrder)
      || !Array.isArray(registry.reserves)
      || JSON.stringify(registry.reserves) !== JSON.stringify(expectedReserves)
      || registry.digestMatches !== true
      || registry.substitutionAllowed !== false
      || typeof registry.activeRegistryPath !== "string"
      || !registry.activeRegistryPath
      || path.isAbsolute(registry.activeRegistryPath)
      || registry.expectedRegistrySha256 !== registrySha256) {
      codes.push(PUBLIC_EVIDENCE_FAILURE.LOCK);
    }
  }
  const harness = lock.harness;
  if (!Array.isArray(harness) || harness.length === 0) {
    codes.push(PUBLIC_EVIDENCE_FAILURE.LOCK);
  } else {
    const seen = new Set();
    for (const entry of harness) {
      if (!hasExactKeys(entry, ["file", "sha256"])
        || typeof entry.file !== "string"
        || !entry.file.startsWith("scripts/stage_b_b5_3/")
        || path.isAbsolute(entry.file)
        || !/^[0-9a-f]{64}$/.test(entry.sha256)
        || seen.has(entry.file)) {
        codes.push(PUBLIC_EVIDENCE_FAILURE.LOCK);
        break;
      }
      seen.add(entry.file);
    }
  }
  const closure = lock.executionClosure;
  if (!hasExactKeys(closure, ["schemaVersion", "fileCount", "toolIdentities", "contractInputs", "contractProbe"])
    || closure.schemaVersion !== EXECUTION_CLOSURE_SCHEMA
    || !Number.isInteger(closure.fileCount)
    || closure.fileCount <= 0
    || !hasExactKeys(closure.toolIdentities, EXECUTION_CLOSURE_TOOL_IDENTITY_KEYS)
    || EXECUTION_CLOSURE_TOOL_IDENTITY_KEYS.some((key) => closure.toolIdentities?.[key] === null
      || closure.toolIdentities?.[key] === undefined
      || closure.toolIdentities?.[key] === "")) {
    codes.push(PUBLIC_EVIDENCE_FAILURE.LOCK);
  }
  // GC-B6O: the RUNTIME-LOADED CONTRACT identities of the lock and the
  // booleans of the snapshot-native probe. They carry no path and no byte.
  // The identities are the EXACT owner key set: an empty set, a missing
  // contract, an unknown key or a duplicate is a defect.
  if (contractInputDefects(closure?.contractInputs)) {
    codes.push(PUBLIC_EVIDENCE_FAILURE.LOCK);
  }
  // The PROBE is MANDATORY: a lock that does not carry the proof that the
  // snapshot loaded its own frozen contract is refused. A null probe is a
  // defect, never an exemption.
  const probe = closure?.contractProbe ?? null;
  if (probe === null
    || !hasExactKeys(probe, CONTRACT_PROBE_KEYS)
    || probe.ok !== true
    || probe.underSnapshot !== true
    || probe.keywordSupport !== true
    || probe.exitCode !== 0) {
    codes.push(PUBLIC_EVIDENCE_FAILURE.LOCK);
  }
  return { ok: codes.length === 0, codes: [...new Set(codes)].sort() };
}

/**
 * Validate a generated public evidence package.
 *
 * The validation binds the run and the sources, recomputes the counts from
 * the rows, refuses a machine gate that the rows do not support, refuses a
 * blind review without a positive gate, refuses an invalid ledger, a dirty
 * scan, an arbitrary lock or precommit and a public retention record that
 * carries a path.
 */
export function validatePublicEvidence(payloads, {
  runId = null,
  expectedRegistryOrder = null,
  registrySha256 = null,
  repoRoot = null,
  displayProjection = null,
  // GC-B6AE-C (H01): the review family of the validated package.
  reviewFamily = "v1",
  reviewContractRoot = null,
} = {}) {
  const codes = [];
  const byName = new Map((payloads ?? []).map((payload) => [payload.name, payload]));
  if (reviewFamily !== "v1" && reviewFamily !== "v2") codes.push(PUBLIC_EVIDENCE_FAILURE.SCHEMA);
  // The v1 publisher accepts EXACTLY its own payload set. The GC-B6AE
  // display projection is a NEW document of a NEW family: the v1 publisher
  // must not silently accept it, and it never guesses a shape.
  const KNOWN_PAYLOAD_NAMES = Object.freeze([
    "00-review-precommit.json",
    "01-candidate-lock.json",
    "02-six-source-machine-results.json",
    "03-bundle-verification.json",
    "04-action-ledger-reconciliation.json",
    "05-review-decision.json",
    "06-retention-ledger.json",
    "07-scan.json",
  ]);
  for (const payload of payloads ?? []) {
    if (!KNOWN_PAYLOAD_NAMES.includes(payload?.name)) {
      // The v2 acceptance mode adds ONE separately named document of its
      // own family.  It is accepted only when the caller passed it and the
      // v2 validator accepts it; the v1 publisher never guesses a shape.
      if (
        payload?.name === PUBLIC_DISPLAY_PROJECTION_FILENAME
        && displayProjection
        && validatePublicDisplayProjection(payload.content ? JSON.parse(payload.content) : null).ok
      ) {
        continue;
      }
      codes.push(PUBLIC_EVIDENCE_FAILURE.SCHEMA);
    }
  }
  const parse = (name) => {
    const payload = byName.get(name);
    if (!payload) {
      codes.push(PUBLIC_EVIDENCE_FAILURE.SCHEMA);
      return null;
    }
    try {
      return JSON.parse(payload.content);
    } catch {
      codes.push(PUBLIC_EVIDENCE_FAILURE.SCHEMA);
      return null;
    }
  };
  const precommit = parse("00-review-precommit.json");
  const lock = parse("01-candidate-lock.json");
  const machine = parse("02-six-source-machine-results.json");
  const bundles = parse("03-bundle-verification.json");
  const ledger = parse("04-action-ledger-reconciliation.json");
  const decision = parse("05-review-decision.json");
  const retention = parse("06-retention-ledger.json");
  const scan = parse("07-scan.json");
  if (!precommit || !lock || !machine || !bundles || !ledger || !decision || !retention || !scan) {
    return { ok: false, codes: [...new Set(codes)].sort() };
  }
  for (const payload of [machine, bundles, ledger, decision, retention, scan]) {
    if (payload.schemaVersion !== PUBLIC_EVIDENCE_SCHEMA) codes.push(PUBLIC_EVIDENCE_FAILURE.SCHEMA);
    // The RUN BINDING is mandatory: an absent run id is a defect, never a
    // reason to skip the check.
    if (typeof payload.runId !== "string" || !payload.runId.trim()) {
      codes.push(PUBLIC_EVIDENCE_FAILURE.RUN_BINDING);
      continue;
    }
    if (runId && payload.runId !== runId) codes.push(PUBLIC_EVIDENCE_FAILURE.RUN_BINDING);
  }
  if (typeof precommit.runId !== "string" || !precommit.runId.trim()
    || (runId && precommit.runId !== runId)) {
    codes.push(PUBLIC_EVIDENCE_FAILURE.RUN_BINDING);
  }
  if (typeof lock.runId !== "string" || !lock.runId.trim()
    || (runId && lock.runId !== runId)) {
    codes.push(PUBLIC_EVIDENCE_FAILURE.RUN_BINDING);
  }

  // GC-B6O: the contract identities of the CANDIDATE LOCK are the
  // authority of the row identities: every attempted row must carry exactly
  // the same identities, with the same digest and the same byte count.
  const lockContractIdentities = lock.executionClosure?.contractInputs ?? null;

  const rows = machine.sources ?? [];
  for (const row of rows) {
    if (!hasExactKeys(row, MACHINE_ROW_KEYS)) {
      codes.push(PUBLIC_EVIDENCE_FAILURE.SCHEMA);
      continue;
    }
    if (!["complete", "limited", "blocked", "failed", "unknown", "not_attempted"].includes(row.disposition)) {
      codes.push(PUBLIC_EVIDENCE_FAILURE.DISPOSITION);
    }
    if ((row.attempted === false) !== (row.disposition === "not_attempted")) {
      codes.push(PUBLIC_EVIDENCE_FAILURE.DISPOSITION);
    }
    if (row.attempted === false) {
      const zeroUploads = UPLOAD_COUNTER_KEYS.every((key) => row.uploadCounters?.[key] === 0);
      if (row.failureCode !== null
        || row.providerOutboundHttpAttempts !== null
        || row.publishedRequestCount !== null
        || row.derivativeSha256 !== null
        || row.reviewCaptureStatus !== null
        || row.reviewCaptureFailureCodes.length !== 0
        || row.cleanup !== null
        || row.muteAudioVerified !== null
        || row.quality !== null
        || row.stageADiagnostic !== null
        || row.captureDiagnostic !== null
        || row.executionClosure !== null
        || !zeroUploads) {
        codes.push(PUBLIC_EVIDENCE_FAILURE.SCHEMA);
      }
    }
    // The terminal code is a STABLE, allowlisted code. A generic `Error`, an
    // exception name, an exception message, a path, a database name, a
    // credential and a Provider identity are never published.
    if (!publicFailureCodeDefect(row.failureCode, { reviewFamily }).ok) {
      codes.push(PUBLIC_EVIDENCE_FAILURE.FAILURE_CODE);
    }
    if (!hasExactKeys(row.uploadCounters ?? {}, UPLOAD_COUNTER_KEYS)) {
      codes.push(PUBLIC_EVIDENCE_FAILURE.SCHEMA);
    }
    if (row.quality !== null && !hasExactKeys(row.quality, QUALITY_KEYS)) {
      codes.push(PUBLIC_EVIDENCE_FAILURE.SCHEMA);
    }
    if (row.captureDiagnostic !== null && !hasExactKeys(row.captureDiagnostic, CAPTURE_DIAGNOSTIC_KEYS)) {
      codes.push(PUBLIC_EVIDENCE_FAILURE.SCHEMA);
    }
    if (row.captureDiagnostic !== null && !validateCaptureDiagnostic(row.captureDiagnostic).ok) {
      codes.push(PUBLIC_EVIDENCE_FAILURE.SCHEMA);
    }
    if (row.cleanup !== null && row.cleanup.phases !== undefined) {
      if (!hasExactKeys(row.cleanup.phases, CLEANUP_PHASE_KEYS)
        || !validateCleanupPhases(row.cleanup.phases).ok) {
        codes.push(PUBLIC_EVIDENCE_FAILURE.SCHEMA);
      }
    }
    if (row.stageADiagnostic !== null && !validateStageADiagnostic(row.stageADiagnostic).ok) {
      codes.push(PUBLIC_EVIDENCE_FAILURE.SCHEMA);
    }
    if (row.executionClosure !== null && !hasExactKeys(row.executionClosure, CLOSURE_KEYS)) {
      codes.push(PUBLIC_EVIDENCE_FAILURE.SCHEMA);
    } else if (row.executionClosure !== null
      && contractInputDefects(row.executionClosure.contractInputs)) {
      // GC-B6O: the contract identities of a row are exact-shaped.
      codes.push(PUBLIC_EVIDENCE_FAILURE.SCHEMA);
    }
    // GC-B6O: an ATTEMPTED row carries the SAME contract identities as the
    // candidate lock, with the same digest and the same byte count. A row
    // may not substitute, omit or weaken a frozen contract identity.
    // A NOT-ATTEMPTED row keeps the null semantics.
    if (row.attempted === true) {
      if (row.executionClosure === null) {
        codes.push(PUBLIC_EVIDENCE_FAILURE.SCHEMA);
      } else if (contractBindingDefects(
        row.executionClosure.contractInputs,
        lockContractIdentities,
      )) {
        codes.push(PUBLIC_EVIDENCE_FAILURE.SCHEMA);
      }
    } else if (row.executionClosure !== null
      && contractInputDefects(row.executionClosure.contractInputs)) {
      codes.push(PUBLIC_EVIDENCE_FAILURE.SCHEMA);
    }
  }
  if (expectedRegistryOrder) {
    const observed = rows.map((row) => row.order);
    if (JSON.stringify(observed) !== JSON.stringify(expectedRegistryOrder.map(String))) {
      codes.push(PUBLIC_EVIDENCE_FAILURE.ORDER);
    }
  }
  const counts = decision.counts ?? {};
  const recomputed = machineGateFromRows(rows).counts;
  for (const key of Object.keys(recomputed)) {
    if (Number(counts[key]) !== recomputed[key]) codes.push(PUBLIC_EVIDENCE_FAILURE.COUNT);
  }
  // The MACHINE GATE is an exact derived fact, in both directions.
  const declaredGate = machine.machineGate?.positive === true;
  const rowGate = machineGateFromRows(rows);
  if (declaredGate !== rowGate.positive) codes.push(PUBLIC_EVIDENCE_FAILURE.MACHINE_GATE);
  if (declaredGate !== (decision.machineGatePositive === true)) {
    codes.push(PUBLIC_EVIDENCE_FAILURE.MACHINE_GATE);
  }
  // A BLIND REVIEW without a positive machine gate is a forgery.
  if (decision.reviewAuthorized !== declaredGate) {
    codes.push(PUBLIC_EVIDENCE_FAILURE.REVIEW);
  }
  if (declaredGate) {
    const reviewFailuresAreSemantic = Array.isArray(decision.reviewFailures)
      && decision.reviewFailures.every((code) => B6_SEMANTIC_NO_GO_FAILURES.includes(code));
    if (decision.blindReviewPerformed !== true
      || Number(decision.reviewRows ?? 0) !== 6
      || Number(decision.sentinelReceipts ?? 0) !== 2
      || !Array.isArray(decision.reviewFailures)
      || !reviewFailuresAreSemantic
      || !Array.isArray(decision.aggregateFailures)
      || decision.aggregateFailures.length !== 0) {
      codes.push(PUBLIC_EVIDENCE_FAILURE.REVIEW);
    }
  } else if (decision.blindReviewPerformed !== false
    || Number(decision.reviewRows ?? 0) !== 0
    || Number(decision.sentinelReceipts ?? 0) !== 0) {
    codes.push(PUBLIC_EVIDENCE_FAILURE.REVIEW);
  }
  // The LEDGER must be intact and reconciled.
  if (ledger.integrityOk !== true) codes.push(PUBLIC_EVIDENCE_FAILURE.LEDGER);
  const providerCallsLedger = Number(ledger.providerCallsInLedger ?? 0);
  const providerCallsReceipts = Number(ledger.providerCallsInReceipts ?? 0);
  if (providerCallsLedger !== providerCallsReceipts) codes.push(PUBLIC_EVIDENCE_FAILURE.LEDGER);
  // The SCAN must be clean.
  if (!hasExactKeys(scan, SCAN_PAYLOAD_KEYS)) {
    codes.push(PUBLIC_EVIDENCE_FAILURE.SCHEMA);
  } else {
    for (const key of SCAN_KEYS) {
      if (Number(scan[key] ?? 0) !== 0) codes.push(PUBLIC_EVIDENCE_FAILURE.SCAN);
    }
  }
  // The BUNDLES must be well formed and bound to a source.
  for (const bundle of bundles.bundles ?? []) {
    if (!hasExactKeys(bundle, BUNDLE_KEYS)) {
      codes.push(PUBLIC_EVIDENCE_FAILURE.SCHEMA);
      continue;
    }
    const row = rows.find((candidate) => candidate.order === bundle.order);
    if (!row) {
      codes.push(PUBLIC_EVIDENCE_FAILURE.SOURCE_BINDING);
      continue;
    }
    if (row.bvid !== bundle.bvid) codes.push(PUBLIC_EVIDENCE_FAILURE.SOURCE_BINDING);
    if (bundle.present === true && bundle.validationOk !== true) {
      codes.push(PUBLIC_EVIDENCE_FAILURE.BUNDLE_INVALID);
    }
  }
  // A POSITIVE machine gate requires a CLOSED bundle for EVERY source: a
  // package that claims a positive gate without the bundles is refused.
  if (declaredGate) {
    const bundleRows = bundles.bundles ?? [];
    if (bundleRows.length !== rows.length) {
      codes.push(PUBLIC_EVIDENCE_FAILURE.BUNDLE_MISSING);
    }
    for (const bundle of bundleRows) {
      if (bundle.present !== true || bundle.validationOk !== true) {
        codes.push(PUBLIC_EVIDENCE_FAILURE.BUNDLE_MISSING);
      }
    }
  }
  // The LOCK must bind the run and the registry.
  const lockVerdict = validateCandidateLock(lock, { runId, registrySha256 });
  if (!lockVerdict.ok) codes.push(PUBLIC_EVIDENCE_FAILURE.LOCK);
  // The PRECOMMIT must be the canonical one OF ITS FAMILY.
  const precommitVerdict = reviewFamily === "v2"
    ? reviewPrecommitDefectsV2(precommit, {
      contractRoot: reviewContractRoot,
      expectedRegistryOrder,
    })
    : reviewPrecommitDefects(precommit, {
      repoRoot,
      expectedRegistryOrder,
    });
  if (!precommitVerdict.ok) codes.push(PUBLIC_EVIDENCE_FAILURE.PRECOMMIT);
  // The PUBLIC RETENTION records may never carry a path.
  for (const record of retention.records ?? []) {
    if (!hasExactKeys(record, RETENTION_RECORD_KEYS)) {
      codes.push(PUBLIC_EVIDENCE_FAILURE.RETENTION);
      continue;
    }
    if (!publicRetentionDefects(record).ok) codes.push(PUBLIC_EVIDENCE_FAILURE.RETENTION);
  }
  return { ok: codes.length === 0, codes: [...new Set(codes)].sort() };
}

/**
 * The manifest text of a generated package.
 */
export function publicEvidenceManifest(payloads) {
  return `${payloads
    .map((payload) => `${sha256(payload.content)}  ${payload.name}`)
    .join("\n")}\n`;
}
