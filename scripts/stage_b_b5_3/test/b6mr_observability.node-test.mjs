// GC-B6M — the Stage A and capture OBSERVABILITY corrective matrix.
//
// The five groups of this file:
//
//   M1 the typed Stage A diagnostic owner: the exact key set, the
//      allowlisted enums and the rule that a CLICK is never a permission;
//   M2 the privacy-safe capture diagnostic: the order-2 shape, the exact
//      counts and the ONE allowlisted class;
//   M3 the cleanup phase buckets and their exact validation;
//   M4 the projection: the finalizer merge, the source rows and the
//      deterministic public publisher preserve the new facts on the failed
//      and the blocked rows and reject a missing or an extra field;
//   M5 the privacy mutations: no response body, no media or title text, no
//      evidence id, no BVID-derived string, no Cookie, token or key, no
//      Provider identity, no local path and no unknown diagnostic key.
//
// No Chrome, no Cookie, no Runtime, no Provider, no download, no real BVID,
// no review, no sentinel and no authorization is created or consumed.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  CLEANUP_DURATION_BUCKETS,
  CLEANUP_PHASE_KEYS,
  STAGE_A_DIAGNOSTIC_KEYS,
  cleanupDurationBucket,
  deriveContextState,
  derivePermissionState,
  newStageADiagnostic,
  validateCleanupPhases,
  validateStageADiagnostic,
} from "../lib/stage_a_diagnostics.mjs";
import {
  CAPTURE_DIAGNOSTIC_CLASS,
  CAPTURE_DIAGNOSTIC_KEYS,
  CAPTURE_FAILURE,
  buildCaptureDiagnostic,
  buildSeekMap,
  validateCaptureDiagnostic,
} from "../lib/review_capture.mjs";
import { mergeMachineReceipt, mergeTypedDiagnostic } from "../lib/audit_finalizer.mjs";
import { PUBLIC_EVIDENCE_FAILURE } from "../lib/public_evidence.mjs";
import {
  buildPackage,
  syntheticRows,
  validatePackage,
} from "./_fixtures/b6hr_public_evidence.mjs";
import { detectAbsolutePaths } from "../lib/privacy.mjs";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ---------------------------------------------------------------------------
// M1 — the typed Stage A diagnostic owner
// ---------------------------------------------------------------------------

test("M1: the Stage A diagnostic carries the EXACT key set", () => {
  const diagnostic = newStageADiagnostic();
  assert.deepEqual(Object.keys(diagnostic).sort(), [...STAGE_A_DIAGNOSTIC_KEYS].sort());
  const verdict = validateStageADiagnostic(diagnostic);
  assert.equal(verdict.ok, true, verdict.codes.join(","));
});

test("M1: a missing or an extra diagnostic field fails closed", () => {
  const diagnostic = newStageADiagnostic();
  const { controlState: _controlState, ...without } = diagnostic;
  assert.equal(validateStageADiagnostic(without).ok, false);
  assert.equal(validateStageADiagnostic({ ...diagnostic, extraField: "hand written" }).ok, false);
  assert.equal(validateStageADiagnostic(null).ok, false);
  assert.equal(validateStageADiagnostic({ ...diagnostic, permissionState: "maybe" }).ok, false);
  assert.equal(validateStageADiagnostic({ ...diagnostic, authorityPollCount: -1 }).ok, false);
  assert.equal(validateStageADiagnostic({ ...diagnostic, authorityPollCount: 1.5 }).ok, false);
});

test("M1: a CLICK is never recorded as a granted permission", () => {
  // The product's own permission state is the only authority.
  assert.equal(derivePermissionState({ namedPermissionGranted: true, hostPermissionGranted: true }), "granted");
  assert.equal(derivePermissionState({ namedPermissionGranted: true, hostPermissionGranted: false }), "denied");
  assert.equal(derivePermissionState({ namedPermissionGranted: false, hostPermissionGranted: true }), "denied");
  assert.equal(derivePermissionState({}), "unknown");
  // The CONSENT POLICY is NOT a browser permission authority: the product's
  // own permission facts are.
  assert.equal(derivePermissionState({ namedPermissionGranted: null, hostPermissionGranted: null }), "unknown");
  assert.equal(derivePermissionState({ namedPermissionGranted: false, hostPermissionGranted: null }), "denied");
  // The CLICK state is its own enum and it never implies a permission.
  const clicked = newStageADiagnostic({ controlState: "clicked" });
  assert.equal(clicked.controlState, "clicked");
  assert.equal(clicked.permissionState, "unknown");
  assert.equal(validateStageADiagnostic(clicked).ok, true);
});

test("M1: the context state distinguishes the unavailable page context", () => {
  assert.equal(deriveContextState("V3_MEDIA_PAGE_CONTEXT_UNAVAILABLE", "idle"), "unavailable");
  assert.equal(deriveContextState("", "succeeded"), "collected");
  assert.equal(deriveContextState("", "idle"), "absent");
});

test("M1: the diagnostic carries NO content, only counts, booleans and enums", () => {
  const diagnostic = {
    ...newStageADiagnostic({ controlState: "clicked" }),
    policyState: "granted",
    permissionState: "granted",
    capabilityState: "available",
    runtimeState: "connected",
    credentialState: "ready",
    acquisitionState: "succeeded",
    contextState: "collected",
    resolveStatusClass: "2xx",
    authorityPollCount: 12,
    authorityRowCount: 1,
  };
  const serialized = JSON.stringify(diagnostic);
  for (const forbidden of ["/mnt/", "/tmp/", "http", "BV1", "SESSDATA", "sk-", "bilibili", "navia"]) {
    assert.equal(serialized.includes(forbidden), false, `the diagnostic may not carry ${forbidden}`);
  }
  assert.equal(detectAbsolutePaths(serialized).length, 0);
  assert.equal(validateStageADiagnostic(diagnostic).ok, true);
});

// ---------------------------------------------------------------------------
// M2 — the capture diagnostic
// ---------------------------------------------------------------------------

/** The order-2 shape: a catalog with frame records but NO thumbnails. */
function order2Shape() {
  const evidence = [
    {
      evidenceId: "mtr_0000000000000000000000000000frame",
      kind: "frame",
      timestampStartMs: 1000,
      timestampEndMs: 2000,
      thumbnailAvailable: false,
    },
  ];
  const derivative = {
    chapters: [
      { chapterId: "chapter_1", order: 1, startMs: 900, endMs: 2500, evidenceIds: [evidence[0].evidenceId] },
    ],
  };
  return { evidence, derivative };
}

test("M2: the order-2 shape refuses the seek and identifies ONE class", () => {
  const { evidence, derivative } = order2Shape();
  const thumbnails = [];
  const seek = buildSeekMap({ derivative, evidence, thumbnails, mediaDurationMs: 5000 });
  assert.equal(seek.ok, false);
  assert.equal(seek.code, CAPTURE_FAILURE.SEEK, "the seek closure stays fail-closed");
  const diagnostic = buildCaptureDiagnostic({
    catalog: [{ evidenceId: evidence[0].evidenceId, kind: "frame" }],
    evidence,
    thumbnails,
    thumbnailFetchFailures: [],
    derivative,
  });
  assert.equal(validateCaptureDiagnostic(diagnostic).ok, true);
  assert.equal(diagnostic.catalogRecordCount, 1);
  assert.equal(diagnostic.frameRecordCount, 1);
  assert.equal(diagnostic.thumbnailDeclaredCount, 0);
  assert.equal(diagnostic.thumbnailFetchSuccessCount, 0);
  assert.equal(diagnostic.validPngCount, 0);
  assert.equal(diagnostic.chapterCount, 1);
  assert.equal(diagnostic.unrepresentedChapterCount, 1);
  assert.equal(diagnostic.unrepresentedChapterClass, "no_thumbnail_declarations");
});

test("M2: the capture diagnostic distinguishes the absence classes", () => {
  const frame = {
    evidenceId: "mtr_1",
    kind: "frame",
    timestampStartMs: 0,
    timestampEndMs: 1000,
    thumbnailAvailable: true,
  };
  const chapter = {
    chapterId: "chapter_1",
    order: 1,
    startMs: 0,
    endMs: 1000,
    evidenceIds: ["mtr_1"],
  };
  // An absent catalog.
  const noCatalog = buildCaptureDiagnostic({
    catalog: [],
    evidence: [],
    thumbnails: [],
    derivative: { chapters: [chapter] },
  });
  assert.equal(noCatalog.unrepresentedChapterClass, "no_catalog_records");
  // A catalog WITHOUT a frame record.
  const noFrame = buildCaptureDiagnostic({
    catalog: [{ evidenceId: "mtr_2", kind: "transcript" }],
    evidence: [{ evidenceId: "mtr_2", kind: "transcript", thumbnailAvailable: false }],
    thumbnails: [],
    derivative: { chapters: [chapter] },
  });
  assert.equal(noFrame.unrepresentedChapterClass, "no_frame_records");
  // A frame without a declared thumbnail.
  const noDeclaration = buildCaptureDiagnostic({
    catalog: [frame],
    evidence: [{ ...frame, thumbnailAvailable: false }],
    thumbnails: [],
    derivative: { chapters: [chapter] },
  });
  assert.equal(noDeclaration.unrepresentedChapterClass, "no_thumbnail_declarations");
  // A declared thumbnail that is not a valid PNG.
  const noPng = buildCaptureDiagnostic({
    catalog: [frame],
    evidence: [frame],
    thumbnails: [],
    thumbnailFetchFailures: ["mtr_1"],
    derivative: { chapters: [chapter] },
  });
  assert.equal(noPng.unrepresentedChapterClass, "no_valid_png");
  assert.equal(noPng.thumbnailFetchFailureCount, 1);
});

test("M2: the POSITIVE control closes and the diagnostic reports no unrepresented chapter", () => {
  const evidence = [{
    evidenceId: "mtr_1",
    kind: "frame",
    timestampStartMs: 100,
    timestampEndMs: 200,
    thumbnailAvailable: true,
  }];
  const derivative = {
    chapters: [{ chapterId: "chapter_1", order: 1, startMs: 0, endMs: 1000, evidenceIds: ["mtr_1"] }],
  };
  const thumbnails = [{ evidenceId: "mtr_1", sha256: "a".repeat(64) }];
  const seek = buildSeekMap({ derivative, evidence, thumbnails, mediaDurationMs: 5000 });
  assert.equal(seek.ok, true, "the positive control still closes");
  assert.equal(seek.seekMap.chapters.length, 1);
  const diagnostic = buildCaptureDiagnostic({
    catalog: [evidence[0]],
    evidence,
    thumbnails,
    derivative,
  });
  assert.equal(diagnostic.unrepresentedChapterCount, 0);
  assert.equal(diagnostic.unrepresentedChapterClass, "none");
  assert.equal(diagnostic.validPngCount, 1);
  assert.equal(validateCaptureDiagnostic(diagnostic).ok, true);
});

test("M2: the capture diagnostic rejects a missing or an extra field", () => {
  const diagnostic = buildCaptureDiagnostic({
    catalog: [],
    evidence: [],
    thumbnails: [],
    derivative: { chapters: [] },
  });
  assert.equal(validateCaptureDiagnostic(diagnostic).ok, true);
  assert.equal(validateCaptureDiagnostic({ ...diagnostic, extra: 1 }).ok, false);
  const { validPngCount: _count, ...without } = diagnostic;
  assert.equal(validateCaptureDiagnostic(without).ok, false);
  assert.equal(validateCaptureDiagnostic({ ...diagnostic, unrepresentedChapterClass: "other" }).ok, false);
  assert.ok(CAPTURE_DIAGNOSTIC_CLASS.includes("none"));
});

// ---------------------------------------------------------------------------
// M3 — the cleanup phase buckets
// ---------------------------------------------------------------------------

test("M3: the cleanup buckets are bounded enums", () => {
  assert.equal(cleanupDurationBucket(0), "under-1s");
  assert.equal(cleanupDurationBucket(999), "under-1s");
  assert.equal(cleanupDurationBucket(1_000), "1s-10s");
  assert.equal(cleanupDurationBucket(9_999), "1s-10s");
  assert.equal(cleanupDurationBucket(10_000), "10s-1m");
  assert.equal(cleanupDurationBucket(59_999), "10s-1m");
  assert.equal(cleanupDurationBucket(60_000), "1m-5m");
  assert.equal(cleanupDurationBucket(299_999), "1m-5m");
  assert.equal(cleanupDurationBucket(300_000), "over-5m");
  assert.equal(cleanupDurationBucket(-1), "unknown");
  assert.equal(cleanupDurationBucket("x"), "unknown");
  for (const bucket of CLEANUP_DURATION_BUCKETS) {
    assert.equal(typeof bucket, "string");
  }
});

test("M3: the cleanup phases carry the exact key set", () => {
  const phases = {
    chrome: "under-1s",
    runtime: "1s-10s",
    sourceScratch: "10s-1m",
    batchScratch: "1m-5m",
  };
  assert.deepEqual(Object.keys(phases).sort(), [...CLEANUP_PHASE_KEYS].sort());
  assert.equal(validateCleanupPhases(phases).ok, true);
  assert.equal(validateCleanupPhases({ ...phases, extra: "x" }).ok, false);
  const { chrome: _chrome, ...without } = phases;
  assert.equal(validateCleanupPhases(without).ok, false);
  assert.equal(validateCleanupPhases({ ...phases, chrome: "ages" }).ok, false);
});

// ---------------------------------------------------------------------------
// M4 — the projection
// ---------------------------------------------------------------------------

test("M4: the finalizer keeps the EXACT diagnostics and refuses a malformed one", () => {
  const diagnostic = newStageADiagnostic({ controlState: "clicked" });
  const merged = mergeMachineReceipt({
    previous: null,
    next: { schemaVersion: "v3-5.10-b5-3-source-receipt/v3", disposition: "blocked", failureCode: "B6_STAGE_A_AUTHORITY_TIMEOUT", stageADiagnostic: diagnostic },
    diagnosticValidators: { stageADiagnostic: validateStageADiagnostic },
  });
  assert.deepEqual(merged.stageADiagnostic, diagnostic);

  // A malformed diagnostic is never published.
  const malformed = mergeMachineReceipt({
    previous: null,
    next: { schemaVersion: "v3-5.10-b5-3-source-receipt/v3", disposition: "blocked", stageADiagnostic: { ...diagnostic, extra: 1 } },
    diagnosticValidators: { stageADiagnostic: validateStageADiagnostic },
  });
  assert.equal(malformed.stageADiagnostic, null);

  // The previous exact value survives a later malformed one.
  const kept = mergeMachineReceipt({
    previous: { stageADiagnostic: diagnostic },
    next: { stageADiagnostic: { ...diagnostic, extra: 1 } },
    diagnosticValidators: { stageADiagnostic: validateStageADiagnostic },
  });
  assert.deepEqual(kept.stageADiagnostic, diagnostic);
  assert.equal(mergeTypedDiagnostic({ previous: null, next: null, validate: validateStageADiagnostic }), null);
});

test("M4: the deterministic public publisher refuses a malformed diagnostic", () => {
  const repoRoot = path.resolve(__dirname, "../../..");
  // The POSITIVE control: the exact diagnostic is published.
  const exactRows = syntheticRows({ dispositions: ["failed", "limited", "limited", "limited", "limited", "limited"] });
  exactRows[0].receipt.stageADiagnostic = { ...newStageADiagnostic({ controlState: "clicked" }) };
  const exact = buildPackage({ repoRoot, aggregateRows: exactRows });
  const exactVerdict = validatePackage(exact, { repoRoot });
  assert.equal(exactVerdict.ok, true, JSON.stringify(exactVerdict.codes));

  // A MISSING field.
  const missingRows = syntheticRows({ dispositions: ["failed", "limited", "limited", "limited", "limited", "limited"] });
  const { controlState: _controlState, ...without } = newStageADiagnostic();
  missingRows[0].receipt.stageADiagnostic = without;
  const missing = validatePackage(buildPackage({ repoRoot, aggregateRows: missingRows }), { repoRoot });
  assert.equal(missing.ok, false);
  assert.ok(missing.codes.includes(PUBLIC_EVIDENCE_FAILURE.SCHEMA));

  // An EXTRA field.
  const extraRows = syntheticRows({ dispositions: ["failed", "limited", "limited", "limited", "limited", "limited"] });
  extraRows[0].receipt.stageADiagnostic = { ...newStageADiagnostic(), extraField: "hand written" };
  const extra = validatePackage(buildPackage({ repoRoot, aggregateRows: extraRows }), { repoRoot });
  assert.equal(extra.ok, false);
  assert.ok(extra.codes.includes(PUBLIC_EVIDENCE_FAILURE.SCHEMA));

  // A malformed CAPTURE diagnostic.
  const captureRows = syntheticRows({ dispositions: ["failed", "limited", "limited", "limited", "limited", "limited"] });
  captureRows[0].receipt.captureDiagnostic = { ...newStageADiagnostic(), extraField: 1 };
  const capture = validatePackage(buildPackage({ repoRoot, aggregateRows: captureRows }), { repoRoot });
  assert.equal(capture.ok, false);
  assert.ok(capture.codes.includes(PUBLIC_EVIDENCE_FAILURE.SCHEMA));
});

// ---------------------------------------------------------------------------
// M5 — the privacy mutations
// ---------------------------------------------------------------------------

test("M5: the diagnostics reject every forbidden content class", () => {
  const forbidden = {
    "a response body": "{\"html\":\"<html>\"}",
    "media or title text": " bilibili video title ",
    "an evidence id": "mtr_0000000000000000000000000000abcd",
    "a BVID-derived string": "BV11t8w6oEtP",
    "a Cookie": "SESSDATA=abc",
    "a token": "eyJhbGciOiJIUzI1NiJ9.token",
    "a key": "sk-live-abcdef",
    "a Provider identity": "minimax-cn-openai-vision",
    "a local path": "/mnt/c/Users/Administrator/private",
  };
  for (const [reason, value] of Object.entries(forbidden)) {
    const diagnostic = { ...newStageADiagnostic(), title: value };
    // The validator REFUSES the unknown key.
    assert.equal(validateStageADiagnostic(diagnostic).ok, false, `${reason} must be refused`);
    // And the projection never publishes it.
    assert.equal(
      JSON.stringify(mergeMachineReceipt({
        previous: null,
        next: { stageADiagnostic: diagnostic },
        diagnosticValidators: { stageADiagnostic: validateStageADiagnostic },
      }).stageADiagnostic),
      "null",
      `${reason} must never be published`,
    );
  }
});

test("M5: the capture diagnostic never carries an evidence id, a chapter id or a path", () => {
  const diagnostic = buildCaptureDiagnostic({
    catalog: [{ evidenceId: "mtr_1", kind: "frame", title: "a video title" }],
    evidence: [{ evidenceId: "mtr_1", kind: "frame", thumbnailAvailable: true }],
    thumbnails: [{ evidenceId: "mtr_1", sha256: "a".repeat(64) }],
    derivative: { chapters: [{ chapterId: "chapter_1", startMs: 0, endMs: 1 }] },
  });
  const serialized = JSON.stringify(diagnostic);
  for (const forbidden of ["mtr_1", "chapter_1", "a video title", "/mnt/", "http"]) {
    assert.equal(serialized.includes(forbidden), false, `the capture diagnostic may not carry ${forbidden}`);
  }
  assert.equal(detectAbsolutePaths(serialized).length, 0);
});
