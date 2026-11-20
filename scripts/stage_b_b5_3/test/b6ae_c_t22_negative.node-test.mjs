// GC-B6AE-C T22: disk-backed negative inputs, production reread/capture,
// machine aggregation and publisher gates. Judgment rows are synthetic;
// no actual reviewer, sentinel, Provider, browser or authorization is entered.
// Each isolated real Runtime uses its own explicit authored input facts;
// these cases do not establish real ASR or managed-tool readiness.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { evaluateAggregate } from "../lib/aggregate.mjs";
import { LEDGER_DISPLAY_EVENTS, LEDGER_SCHEMA_V3, appendLedgerEvent, readLedgerEvents, readStageTotals }
  from "../lib/action_ledger.mjs";
import { buildAuthorityV2FromDisplaySources, candidateAuthorityV2Defects } from "../lib/b6_authority_v2.mjs";
import { captureDisplayGeneration, DISPLAY_CAPTURE_FAILURE, readDisplayBundle } from "../lib/display_capture.mjs";
import { collectSourceRows, readAttemptedSources } from "../lib/source_rows.mjs";
import { FROZEN_SIX } from "../lib/registry.mjs";
import { PUBLIC_EVIDENCE_FAILURE } from "../lib/public_evidence.mjs";
import { REGISTRY_SHA256, RUN_ID, buildSixSourceComposition, publisherEntryProbe } from "./_fixtures/six_source_composition.mjs";
import { preparedGateway } from "./_fixtures/complete_display_capture_fixture.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, "../../..");
const PUBLISHER = path.join(HERE, "..", "publish_public_evidence.mjs");
const first = FROZEN_SIX[0];
const sourceDirectory = `bvid-${first.order}-${first.bvid}`;
const bundleDirectory = `display-${first.order}-${first.bvid}`;
const writeJson = (file, value) => fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

test("all four real negative inputs refuse publication before synthetic review/sentinel evaluation", async (t) => {
  const composition = await buildSixSourceComposition({ onCleanup: (cleanup) => t.after(cleanup) });
  const { root, environment, evidenceRoot, privateRoot, stageRoot, logger,
    reviewRowsFile, sentinelFile, preparedDependencyFile } = composition;
  const totals = readStageTotals({ stageRoot, candidateRunId: RUN_ID });
  const readRows = (directory) => collectSourceRows({
    evidenceRoot: directory,
    entries: readAttemptedSources({ evidenceRoot: directory, sources: FROZEN_SIX })
  });
  const aggregate = (rows) => evaluateAggregate({
    rows, runId: RUN_ID, registrySha256: REGISTRY_SHA256,
    ledgerIntegrityOk: totals.integrityOk === true,
    candidateLedgerTotals: {
      runtimeSynthesize: Number(totals.candidate?.runtimeSynthesize ?? 0),
      providerCall: Number(totals.candidate?.providerCall ?? 0)
    }
  });
  const baseline = aggregate(readRows(evidenceRoot));
  assert.equal(baseline.positive, true, JSON.stringify(baseline.failures));
  assert.deepEqual(candidateAuthorityV2Defects(composition.authority, { registrySha256: REGISTRY_SHA256 }), []);

  const runPublisher = (name, caseEvidence, casePrivate, caseStage = stageRoot) => {
    const output = path.join(root, `public-${name}`);
    const probe = publisherEntryProbe(root, name);
    const result = spawnSync(process.execPath, [
      ...probe.arguments, PUBLISHER, `--run-id=${RUN_ID}`,
      `--evidence-root=${caseEvidence}`, `--private-root=${casePrivate}`,
      `--output-root=${output}`, `--stage-root=${caseStage}`,
      `--review-rows=${reviewRowsFile}`, `--sentinel-reviews=${sentinelFile}`
    ], {
      cwd: REPO_ROOT, encoding: "utf8", timeout: 120_000,
      env: { ...process.env, ...environment, NAVIA_B6_CANDIDATE_DEPENDENCIES: preparedDependencyFile }
    });
    const entries = probe.read();
    logger.write(name, {
      command: "node --import owned-entry-probe publish_public_evidence.mjs (synthetic judgment fixtures)",
      exitCode: result.status, signal: result.signal, stdout: result.stdout, stderr: result.stderr
    });
    writeJson(path.join(logger.root, `${name}-entries.json`), entries);
    assert.equal(result.error, undefined, `the publisher must terminate normally: ${result.error}`);
    assert.equal(result.signal, null);
    return { ...result, output, entries, text: `${result.stdout}\n${result.stderr}` };
  };

  // Calibrate the observational seam on the same positive composition. This
  // evaluates supplied synthetic judgments, never invokes a human reviewer.
  const control = runPublisher("t22-positive-control", evidenceRoot, privateRoot);
  assert.equal(control.status, 0, control.text);
  assert.ok(control.entries.some((entry) => entry.review === 1 && entry.sentinel === 2),
    "the entry probe must observe real positive-path judgment evaluation");

  const currentDisplayRows = readLedgerEvents({ stageRoot }).events.filter((event) =>
    event.schemaVersion === LEDGER_SCHEMA_V3 && event.candidateRunId === RUN_ID && LEDGER_DISPLAY_EVENTS.includes(event.event));
  assert.ok(currentDisplayRows.length > 0);
  await t.test("A15/A17 prior-run display history and exact replay cannot change current-run publication", () => {
    const before = readStageTotals({ stageRoot, candidateRunId: RUN_ID });
    const file = path.join(stageRoot, "stage-actions.jsonl"), original = fs.readFileSync(file);
    const priorRun = "gc-b6b-20251231T235959Z", operationId = "99999999-aaaa-4bbb-8ccc-dddddddddddd";
    assert.notEqual(priorRun, RUN_ID);
    assert.equal(currentDisplayRows.some((row) => row.detail.operationId === operationId), false);
    const priorRows = [["displayOperation", 1, "display_operation_reserved"],
      ["decodeAttempt", 1, "display_decode_attempted"], ["decodeAttempt", 1, "display_decode_attempted"],
      ["pngPublished", 2, "display_png_published"]];
    priorRows.forEach(([event, count, stage], index) => appendLedgerEvent({ stageRoot, schemaVersion: LEDGER_SCHEMA_V3,
      candidateRunId: priorRun, event, count, at: "2026-01-01T00:00:00.123Z",
      detail: { order: first.order, operationId, sequence: index + 1, stage } }));
    for (const row of currentDisplayRows) appendLedgerEvent({ stageRoot, ...row, at: "2026-11-06T00:00:01.456Z" });
    const after = readStageTotals({ stageRoot, candidateRunId: RUN_ID });
    assert.equal(after.integrityOk, true);
    assert.deepEqual(after.candidate, before.candidate);
    assert.equal(after.stage.displayOperation, before.stage.displayOperation + 1);
    assert.equal(after.stage.decodeAttempt, before.stage.decodeAttempt + 2);
    assert.equal(after.stage.pngPublished, before.stage.pngPublished + 2);
    for (const event of ["runtimeSynthesize", "providerCall"]) assert.equal(after.stage[event], before.stage[event]);
    assert.deepEqual(fs.readFileSync(file).subarray(0, original.length), original,
      "the retained physical ledger is append-only, never normalized or truncated");
    const published = runPublisher("t22-retained-display-history", evidenceRoot, privateRoot);
    assert.equal(published.status, 0, published.text);
    const oldProjection = readJson(path.join(control.output, "08-display-projection.json"));
    const projection = readJson(path.join(published.output, "08-display-projection.json"));
    assert.deepEqual(projection.sources, oldProjection.sources);
    assert.deepEqual(projection.ledger.candidateTotals, oldProjection.ledger.candidateTotals);
    assert.equal(projection.ledger.stageTotals, null, "older coverage must not become a fabricated lifetime zero");
    assert.equal(projection.ledger.legacyDisplayCoverage, oldProjection.ledger.legacyDisplayCoverage);
    for (const event of LEDGER_DISPLAY_EVENTS) {
      assert.equal(projection.sources.reduce((sum, row) => sum + row.displayActions[event], 0),
        projection.ledger.candidateTotals[event]);
    }
  });

  await t.test("A17 retained conflict and gap refuse the actual publisher before judgment evaluation", () => {
    for (const kind of ["conflict", "gap"]) {
      const caseStage = path.join(root, `stage-ledger-${kind}`);
      fs.mkdirSync(caseStage, { mode: 0o700 });
      fs.copyFileSync(path.join(stageRoot, "stage-actions.jsonl"), path.join(caseStage, "stage-actions.jsonl"));
      if (kind === "conflict") {
        const row = currentDisplayRows.find((event) => event.event === "pngPublished");
        assert.ok(row);
        appendLedgerEvent({ stageRoot: caseStage, ...row, count: row.count === 12 ? 11 : row.count + 1 });
      } else {
        const operationId = "88888888-9999-4aaa-8bbb-cccccccccccc";
        for (const [event, count, stage, sequence] of [["displayOperation", 1, "display_operation_reserved", 1],
          ["pngPublished", 2, "display_png_published", 3]]) appendLedgerEvent({ stageRoot: caseStage,
          schemaVersion: LEDGER_SCHEMA_V3, candidateRunId: RUN_ID, event, count, at: "2026-01-01T00:00:00.123Z",
          detail: { order: first.order, operationId, sequence, stage } });
      }
      assert.equal(readStageTotals({ stageRoot: caseStage, candidateRunId: RUN_ID }).integrityOk, false);
      const published = runPublisher(`t22-ledger-${kind}`, evidenceRoot, privateRoot, caseStage);
      assert.equal(published.status, 1, published.text);
      assert.match(published.text, new RegExp(PUBLIC_EVIDENCE_FAILURE.LEDGER));
      assert.deepEqual(published.entries, []);
      assert.equal(fs.existsSync(published.output), false, "invalid accounting cannot publish even an intermediate projection");
    }
    assert.equal(readStageTotals({ stageRoot, candidateRunId: RUN_ID }).integrityOk, true,
      "invalid branch copies must not corrupt the shared append-only positive fixture");
  });

  const copyCase = (name) => {
    const caseRoot = path.join(root, name);
    fs.mkdirSync(caseRoot, { mode: 0o700 });
    const evidence = path.join(caseRoot, "evidence");
    const privateDirectory = path.join(caseRoot, "private");
    fs.cpSync(evidenceRoot, evidence, { recursive: true });
    fs.cpSync(privateRoot, privateDirectory, { recursive: true });
    return { name, root: caseRoot, evidence, privateDirectory,
      row: path.join(evidence, sourceDirectory), bundle: path.join(privateDirectory, bundleDirectory) };
  };
  const setDisposition = (fixture, disposition, failureCode = null) => {
    const file = path.join(fixture.row, "b5-source-receipt.json");
    const receipt = readJson(file);
    receipt.disposition = disposition;
    receipt.failureCode = failureCode;
    writeJson(file, receipt);
    fs.writeFileSync(path.join(fixture.row, "final_disposition.txt"), `${disposition}\nreason: owned synthetic ${fixture.name}\n`, { mode: 0o600 });
    const isolationFile = path.join(fixture.row, "isolation.json");
    writeJson(isolationFile, { ...readJson(isolationFile), finalDisposition: disposition });
  };
  const assertRefused = (fixture, refusal) => {
    const published = runPublisher(fixture.name, fixture.evidence, fixture.privateDirectory);
    assert.equal(published.status, 1, published.text);
    assert.match(published.text, refusal, published.text);
    assert.deepEqual(published.entries, [], "negative evidence must not enter either real judgment evaluator or its sentinel inputs");
    const written = fs.existsSync(published.output) ? fs.readdirSync(published.output) : [];
    assert.deepEqual(written.filter((name) => name !== "08-display-projection.json"), [],
      "no machine-positive package or review decision may be published");
    if (written.includes("08-display-projection.json")) {
      const projection = readJson(path.join(published.output, "08-display-projection.json"));
      assert.equal(projection.machineGatePositive, false, "even an intermediate display projection cannot promote negative evidence");
    }
    assert.equal(fs.existsSync(path.join(published.output, "05-review-decision.json")), false);
  };

  // Limited quality cannot be promoted by a complete re-read display.
  const limited = copyCase("t22-limited");
  setDisposition(limited, "limited");
  const limitedDisplay = readDisplayBundle({ directory: limited.bundle, ...preparedGateway() });
  assert.equal(limitedDisplay.ok, true);
  assert.equal(limitedDisplay.receipt.status, "captured");
  const limitedGate = aggregate(readRows(limited.evidence));
  assert.equal(limitedGate.positive, false);
  assert.ok(limitedGate.failures.some((failure) => failure.code === "AGG_LIMITED_SOURCE"));
  assertRefused(limited, new RegExp(PUBLIC_EVIDENCE_FAILURE.REVIEW));

  // A complete machine row with an actually removed PNG: no status/closure
  // flags are supplied to the reader, and no failed receipt masks the cause.
  const missingImage = copyCase("t22-missing-image");
  const completeBundle = readDisplayBundle({ directory: missingImage.bundle, ...preparedGateway() });
  assert.equal(completeBundle.ok, true);
  const missingRelative = `display/${completeBundle.bundle.displayManifest.frames[0].frameId}.png`;
  fs.unlinkSync(path.join(missingImage.bundle, missingRelative));
  const missingRead = readDisplayBundle({ directory: missingImage.bundle, ...preparedGateway() });
  assert.equal(missingRead.ok, false);
  assert.equal(missingRead.code, "B6_DISPLAY_BUNDLE_INVALID");
  assert.equal(missingRead.detail, `the bundle is missing ${missingRelative}`);
  assert.equal(readRows(missingImage.evidence)[0].disposition, "complete");
  assertRefused(missingImage, /display bundle of source 1 exists and cannot be re-read: B6_DISPLAY_BUNDLE_INVALID/);

  // A real non-directory destination is rejected by the production root gate
  // before any atomic directory publication can replace the blocker.
  const captureFailure = copyCase("t22-capture-failure");
  fs.rmSync(captureFailure.bundle, { recursive: true });
  fs.writeFileSync(captureFailure.bundle, "owned capture destination blocker\n", { mode: 0o600 });
  const rejectedCapture = await captureDisplayGeneration({
    ...composition.captures[0].captureInput,
    privateRootDirectory: captureFailure.privateDirectory
  });
  writeJson(path.join(logger.root, "t22-capture-failure-capture-result.json"), rejectedCapture);
  assert.equal(rejectedCapture.ok, false);
  assert.equal(rejectedCapture.code, DISPLAY_CAPTURE_FAILURE.ROOT);
  assert.equal(rejectedCapture.receipt, null);
  assert.equal(fs.statSync(captureFailure.bundle).isFile(), true, "failed publication must not replace the blocker");
  fs.unlinkSync(captureFailure.bundle);
  const captureRead = readDisplayBundle({ directory: captureFailure.bundle, ...preparedGateway() });
  assert.equal(captureRead.code, "B6_DISPLAY_BUNDLE_MISSING");
  setDisposition(captureFailure, "failed", rejectedCapture.code);
  const captureGate = aggregate(readRows(captureFailure.evidence));
  assert.equal(captureGate.positive, false);
  assert.ok(captureGate.failures.some((failure) => failure.code === "AGG_FAILED_SOURCE"));
  assertRefused(captureFailure, new RegExp(PUBLIC_EVIDENCE_FAILURE.REVIEW));

  // Real retained owned scratch after an unsuccessful filesystem removal.
  // Display capture stays complete; source cleanup independently closes the
  // machine gate through collectSourceRows' real cleanup-receipt reader.
  const cleanupFailure = copyCase("t22-cleanup-failure");
  const failedCleanupCaptureRoot = path.join(cleanupFailure.root, "failed-cleanup-capture");
  fs.mkdirSync(failedCleanupCaptureRoot, { mode: 0o700 });
  const input = composition.captures[0].captureInput;
  const cleanupCapture = await captureDisplayGeneration({
    ...input, operation: { ...input.operation, cleanupState: "incomplete" },
    privateRootDirectory: failedCleanupCaptureRoot
  });
  writeJson(path.join(logger.root, "t22-cleanup-failure-capture-result.json"), cleanupCapture);
  assert.equal(cleanupCapture.ok, false);
  assert.equal(cleanupCapture.code, DISPLAY_CAPTURE_FAILURE.BUNDLE);
  assert.equal(cleanupCapture.bundle, null);
  assert.equal(cleanupCapture.receipt, null, "the capture owner must not fabricate a failed receipt into authority");
  assert.equal(readDisplayBundle({ directory: path.join(failedCleanupCaptureRoot, bundleDirectory), ...preparedGateway() }).code,
    "B6_DISPLAY_BUNDLE_MISSING");
  assert.deepEqual(fs.readdirSync(failedCleanupCaptureRoot), [], "failed capture must remove its owned staging");
  const scratch = path.join(cleanupFailure.root, "retained-source-scratch");
  fs.mkdirSync(scratch, { mode: 0o700 });
  fs.writeFileSync(path.join(scratch, "owned-marker"), "synthetic fixture\n", { mode: 0o600 });
  assert.throws(() => fs.rmdirSync(scratch), { code: "ENOTEMPTY" });
  const cleanupFile = path.join(cleanupFailure.row, "cleanup.json");
  writeJson(cleanupFile, { ...readJson(cleanupFile), runtimeScratchDeleted: !fs.existsSync(scratch) });
  setDisposition(cleanupFailure, "failed", "B6_CLEANUP_FAILED");
  const cleanupReceiptFile = path.join(cleanupFailure.row, "b5-source-receipt.json");
  const cleanupReceipt = readJson(cleanupReceiptFile);
  cleanupReceipt.cleanup.runtimeScratchDeleted = false;
  writeJson(cleanupReceiptFile, cleanupReceipt);
  const cleanupRows = readRows(cleanupFailure.evidence);
  assert.equal(cleanupRows[0].audits.cleanupComplete, false);
  assert.equal(readDisplayBundle({ directory: cleanupFailure.bundle, ...preparedGateway() }).receipt.status, "captured");
  const cleanupGate = aggregate(cleanupRows);
  assert.equal(cleanupGate.positive, false);
  assert.ok(cleanupGate.failures.some((failure) => failure.code === "AGG_AUDIT_FAILED" && /did not clean its resources/.test(failure.detail)));
  assertRefused(cleanupFailure, new RegExp(PUBLIC_EVIDENCE_FAILURE.REVIEW));

  // No positive authority can be constructed from the re-read negative
  // machine/capture facts. An absent bundle remains absent, never a fake
  // failed capture receipt supplied by this test.
  for (const fixture of [limited, missingImage, captureFailure, cleanupFailure]) {
    const rows = readRows(fixture.evidence);
    const machineGate = aggregate(rows);
    const bundles = FROZEN_SIX.map((source) => readDisplayBundle({
      directory: path.join(fixture.privateDirectory, `display-${source.order}-${source.bvid}`),
      ...preparedGateway()
    }));
    const machineGatePositive = machineGate.positive && bundles.every((bundle) => bundle.ok);
    assert.equal(machineGatePositive, false, fixture.name);
    assert.throws(() => buildAuthorityV2FromDisplaySources({
      runId: RUN_ID, registrySha256: REGISTRY_SHA256, protocol: composition.protocol.protocol,
      machineGatePositive,
      sources: FROZEN_SIX.map((source, index) => ({
        order: String(source.order), bvid: source.bvid, bundle: bundles[index], machineRow: rows[index]
      }))
    }), (error) => error.code === "B6_AUTHORITY_INVALID", fixture.name);
  }
});
