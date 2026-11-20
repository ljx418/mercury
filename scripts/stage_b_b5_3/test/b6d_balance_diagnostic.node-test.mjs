// GC-B6D — the runner boundary of the chapter-balance diagnostic.
//
// The stable failure code `V3510B_CHAPTER_IMBALANCE` crosses the runner
// boundary: the PRODUCT writes the INTERNAL redacted diagnostic and the
// RUNNER must be able to retrieve it, without any content, without a public
// endpoint and without a second owner path.
//
// The REAL runner is driven against the OFFLINE Runtime double of the
// shared harness: the offline case never launches Chrome, starts a real
// Runtime, reads a Cookie, calls a Provider or downloads media.  The
// double OBSERVES the task of this run, so the runner's own task binding
// is INDEPENDENT of the injected diagnostic.

import test from "node:test";
import assert from "node:assert/strict";

import {
  TASK_ID as HARNESS_TASK_ID,
  driveRunner as driveRunnerHarness,
} from "./_fixtures/attempt_harness.mjs";

/**
 * Drive the REAL runner with the fault seam and an INTERNAL diagnostic.
 *
 * The diagnostic is the product's redacted record: it carries the balance
 * FACTS and it never carries a title, a thesis, a claim text, an evidence
 * id, a Provider identity, a path, a prompt, a response, a secret or raw
 * media.
 */
async function driveRunnerWithDiagnostic(diagnostic) {
  const attempts = Number(diagnostic?.stages?.[0]?.providerOutboundHttpAttempts ?? 0);
  const run = await driveRunnerHarness({
    mode: "rejected",
    requestCount: attempts,
    diagnostic,
  });
  return {
    completed: run.completed,
    receipt: run.receipt,
    evidenceRoot: run.evidenceRoot,
    stageRoot: run.stageRoot,
  };
}

/** The product's redacted diagnostic of a persistent chapter imbalance. */
function balanceDiagnostic() {
  return {
    schemaVersion: "v3-media-grounded-chapter-diagnostic-set/v2",
    // The task of the OWNED run: the double observes it and the runner
    // binds the record to its OWN observation of this run.
    taskId: HARNESS_TASK_ID,
    stages: [
      {
        schemaVersion: "v3-media-grounded-chapter-diagnostic/v2",
        stage: "provider_bounded_repair",
        failureCode: "V3510B_CHAPTER_IMBALANCE",
        candidateShape: {
          candidateType: "object",
          topLevel: { present: ["brief", "claims", "chapters", "unresolvedEvidenceConflict"], presentCount: 4, missingCount: 0, unknownCount: 0 },
          brief: { present: ["evidenceIds", "text"], presentCount: 2, missingCount: 0, unknownCount: 0 },
          claims: { count: 5, itemShapeClasses: ["exact", "exact", "exact", "exact", "exact"] },
          chapters: { containerType: "list", count: 6, fieldSetClasses: ["exact", "exact", "exact", "exact", "exact", "exact"], invalidChapterIndexes: [], invalidRelationCount: 0 },
          conflictFlagType: "boolean",
          shapeViolation: "none",
          // FORBIDDEN values: the sanitizer must drop them.  They live
          // INSIDE an allowed structure because the stage key set of the
          // CURRENT profile is EXACT: an unknown key of the stage itself
          // is refused and never projected.
          leaked: "这是绝不能进入证据的章节原文 /home/administrator/secret",
          token: "secret",
          title: "private_title",
          providerIdentity: "minimax-cn-openai-vision",
          evidenceIds: ["mtr_" + "a".repeat(32)],
        },
        evidenceCapacity: {
          evidenceCount: 96,
          distinctStartCount: 84,
          duplicateStartGroupCount: 12,
          maximumDuplicateStartMultiplicity: 3,
          firstStartMs: 0,
          lastStartMs: 3_600_000,
          hasTwoStrictlyIncreasingAnchors: true,
        },
        anchors: {
          chapterAnchorCount: 6,
          duplicateAnchorCount: 0,
          nonIncreasingAnchorCount: 0,
          unknownEvidenceReference: false,
          firstChapterIncludesBoundaryEvidence: true,
          lastChapterIncludesBoundaryEvidence: true,
        },
        chapterBalance: {
          chapterCount: 6,
          startConcentration: 0.833333,
          maximumChapterSpanRatio: 0.998914,
          substantiveRegionCount: 3,
          violationClass: "chapter_start_concentration",
          violationCode: "V3510B_CHAPTER_IMBALANCE",
        },
        repair: { repairAttemptCount: 6, finalOutcome: "fail_closed" },
        quality: { status: "unknown", failureCodes: [] },
        providerOutboundHttpAttempts: 8,
        // The REQUIRED provider transport of the CURRENT v2 stage.  The
        // count is KNOWN and it agrees with the attempts of this stage:
        // a KNOWN count with a positive attempt count is the only shape
        // the strict reader admits.
        providerTransport: {
          schemaVersion: "navia-private-provider-transport/v1",
          attemptCountKnown: true,
          attempts: Array.from(
            { length: 8 },
            () => ({ upstreamHttpStatus: 502, errorFamily: "http_error" }),
          ),
        },
      },
    ],
  };
}

test("B6D runner: the balance diagnostic survives into the machine receipt", async () => {
  const { completed, receipt } = await driveRunnerWithDiagnostic(balanceDiagnostic());
  assert.notEqual(completed.status, 0, "the injected failure must exit nonzero");
  const diagnostic = receipt.chapterDiagnostic;
  assert.ok(diagnostic, "the diagnostic must survive the failed finalization");
  // The product writes a diagnostic SET; the runner retrieves the whole
  // (sanitized) set.
  const stage = diagnostic.stages?.[0] ?? diagnostic;
  assert.equal(stage.stage, "provider_bounded_repair");
  assert.equal(stage.failureCode, "V3510B_CHAPTER_IMBALANCE");
  assert.equal(stage.providerOutboundHttpAttempts, 8);
  // The BALANCE FACTS cross the boundary.
  const balance = stage.chapterBalance;
  assert.ok(balance, "the balance facts must be retrievable");
  assert.equal(balance.chapterCount, 6);
  assert.equal(balance.startConcentration, 0.833333);
  assert.equal(balance.maximumChapterSpanRatio, 0.998914);
  assert.equal(balance.substantiveRegionCount, 3);
  assert.equal(balance.violationClass, "chapter_start_concentration");
  assert.equal(balance.violationCode, "V3510B_CHAPTER_IMBALANCE");
});

test("B6D runner: the balance diagnostic carries NO content, NO id and NO Provider identity", async () => {
  const { completed, receipt } = await driveRunnerWithDiagnostic(balanceDiagnostic());
  assert.notEqual(completed.status, 0);
  const serialized = JSON.stringify(receipt);
  for (const forbidden of [
    "绝不能进入证据",
    "/home/administrator",
    "leaked",
    '"token":"secret"',
    "private_title",
    "providerIdentity",
    "mtr_",
  ]) {
    assert.ok(!serialized.includes(forbidden), `the receipt must not carry ${forbidden}`);
  }
  // The PUBLIC receipt of the source still carries only the frozen keys.
  assert.equal(receipt.provider.published, null);
  assert.equal(receipt.disposition, "failed");
});
