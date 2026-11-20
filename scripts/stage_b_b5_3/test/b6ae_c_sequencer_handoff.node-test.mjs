// Sealed normal-context sequencer handoff over six owned Runtime/capture facts.
// Runner and dependency artifacts are authored before sealing/identity checks;
// media-tool/model capability and actual-runner T23 proof are separate.
// This is not an untouched candidate or independent semantic review.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";

import { CANDIDATE_ENV } from "../lib/candidate_prepare.mjs";
import { BROWSER_AUTHORITY_ENV } from "../lib/browser_launch.mjs";
import { BROWSER_SCRATCH_ENV, BROWSER_SCRATCH_IDENTITY_ENV, BROWSER_SCRATCH_CHILD_ENV,
  BROWSER_SCRATCH_BASE_ENV } from "../lib/browser_scratch.mjs";
import { ACTIVE_REGISTRY_SHA256, FROZEN_SIX } from "../lib/registry.mjs";
import { readLedgerEvents, readStageTotals } from "../lib/action_ledger.mjs";
import { candidateAuthorityV2Defects } from "../lib/b6_authority_v2.mjs";
import { REVIEW_PRECOMMIT_V2_SCHEMA, reviewPrecommitDefectsV2 } from "../lib/review_protocol_v2.mjs";
import { DISPLAY_SCHEMA_VERSIONS } from "../lib/display_v2.mjs";
import { buildSixSourceComposition, publisherEntryProbe, RUNTIME_PYTHON, RUN_ID } from "./_fixtures/six_source_composition.mjs";
import { writeV2SequencerInput } from "./_fixtures/v2_sequencer_source.mjs";
import { prepareSealedV2Handoff } from "./_fixtures/sealed_v2_handoff.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, "../../..");
const ACCEPTANCE_ROOT = path.join(REPO_ROOT, "docs/active/project/contracts/gc-b6ae/acceptance");
const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const writeJson = (file, value) => fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });

function processEnvironment(composition) {
  const environment = { ...process.env, ...composition.environment };
  // Start clean, then bind only this test's genuinely prepared snapshot.
  for (const key of Object.values(CANDIDATE_ENV)) delete environment[key];
  for (const key of ["NAVIA_BILIBILI_COOKIE_FILE", "NAVIA_V3_BILIBILI_COOKIE_FILE", "NAVIA_B5_AUTHORIZATION_ID",
    BROWSER_AUTHORITY_ENV, BROWSER_SCRATCH_ENV, BROWSER_SCRATCH_IDENTITY_ENV,
    BROWSER_SCRATCH_CHILD_ENV, BROWSER_SCRATCH_BASE_ENV]) {
    delete environment[key];
  }
  return environment;
}

function recordProcess(composition, name, script, args, environment) {
  const result = spawnSync(process.execPath, [script, ...args], {
    cwd: REPO_ROOT, env: environment, encoding: "utf8", timeout: 180_000,
    maxBuffer: 16 * 1024 * 1024,
  });
  composition.logger.write(name, {
    command: `node ${path.basename(script)} ${args.join(" ")}`,
    exitCode: result.status, signal: result.signal,
    stdout: result.stdout, stderr: result.stderr,
  });
  assert.equal(result.error, undefined, `${name} must terminate normally: ${result.error}`);
  assert.equal(result.signal, null, `${name} must not depend on an outer kill`);
  return result;
}

function scheduledReviews(composition, precommit) {
  const rows = precommit.reviewOrder.map((order) => {
    const original = composition.reviewRows.find((row) => row.order === order);
    assert.ok(original);
    return { ...structuredClone(original), reviewSessionId: precommit.firstPass.sessionId };
  });
  const primary = rows.find((row) => row.order === precommit.sentinel.registryOrder);
  assert.ok(primary);
  const sentinel = [
    [precommit.firstPass.sessionId, precommit.sentinel.firstPassPosition],
    [precommit.secondPass.sessionId, precommit.sentinel.secondPassPosition],
  ].map(([reviewSessionId, position]) => ({
    order: primary.order, reviewSessionId, position,
    rubricSha256: primary.rubricSha256, promptSha256: primary.promptSha256,
    axes: structuredClone(primary.axes), criticalErrors: [], thesisVerdict: primary.thesisVerdict,
    materialClaimVerdicts: structuredClone(primary.materialClaimVerdicts),
    reviewBindingSha256: primary.reviewBindingSha256,
  }));
  return { rows, sentinel };
}

test("explicit v2 lock survives real sequencer children, emitted schedule and publisher handoff", async (t) => {
  const composition = await buildSixSourceComposition({ onCleanup: (cleanup) => t.after(cleanup) });
  assert.equal(composition.isolatedSources.length, 6);
  for (const source of composition.isolatedSources) {
    assert.equal(source.closed, true);
    assert.equal(source.rootsDeleted, true);
  }
  const authored = writeV2SequencerInput(composition);
  const sequencer = prepareSealedV2Handoff({ repoRoot: REPO_ROOT, composition,
    environment: processEnvironment(composition), preparedPythonPath: RUNTIME_PYTHON,
    onCleanup: (cleanup) => t.after(cleanup) });

  const runCase = (name, mutation = "none") => {
    const caseRoot = path.join(composition.root, `handoff-${name}`);
    const evidenceRoot = path.join(caseRoot, "evidence");
    const stageRoot = path.join(caseRoot, "stage");
    fs.mkdirSync(evidenceRoot, { recursive: true, mode: 0o700 });
    fs.mkdirSync(stageRoot, { mode: 0o700 });
    const lockFile = path.join(evidenceRoot, "00-candidate-lock.json");
    writeJson(lockFile, sequencer.lock);
    assert.equal(readJson(lockFile).displayMode, "v2");
    const lockBytes = fs.readFileSync(lockFile);
    const environment = { ...sequencer.environment(stageRoot),
      NAVIA_B5_AUTHORIZATION_ID: `offline-v2-handoff-${randomUUID()}`,
      NAVIA_CHROME_MUTE_AUDIO: "1",
      NAVIA_B6_DISPLAY_MODE: "v1",
      NAVIA_B6_PRIVATE_ROOT: composition.privateRoot,
      NAVIA_TEST_V2_HANDOFF_INPUT: authored.file,
      NAVIA_TEST_V2_HANDOFF_CASE: caseRoot,
      NAVIA_TEST_V2_HANDOFF_MUTATION: mutation,
    };
    const completed = recordProcess(composition, `handoff-${name}-sequencer`, sequencer.path,
      [`--run-id=${RUN_ID}`, `--evidence-root=${evidenceRoot}`], environment);
    sequencer.verify();
    const summaryFile = path.join(evidenceRoot, "sequencer-summary.json");
    assert.equal(fs.existsSync(summaryFile), true,
      `the real sequencer must persist its terminal receipt: exit=${completed.status}\n${completed.stdout}\n${completed.stderr}`);
    const summary = readJson(summaryFile);
    const processFacts = `exit=${completed.status} stop=${summary.stopReason ?? "none"}\n${completed.stdout}\n${completed.stderr}`;
    assert.equal(summary.executionClosure?.present, true, processFacts);
    assert.equal(summary.executionClosure?.ok, true, processFacts);
    assert.deepEqual(summary.executionClosure.codes, [], processFacts);
    assert.deepEqual(summary.contractProbe, { ok: true, code: null }, processFacts);
    assert.deepEqual(summary.dependencies, { ok: true, codes: [] }, processFacts);
    assert.equal(summary.authorization?.consumed, true, processFacts);
    assert.equal(summary.authorization?.grantCount, 6, processFacts);
    assert.equal(fs.existsSync(path.join(evidenceRoot, "00-review-precommit.json")), true,
      `all real preparation guards must precede the emitted schedule: ${processFacts}`);
    const precommit = readJson(path.join(evidenceRoot, "00-review-precommit.json"));
    assert.equal(precommit.schemaVersion, REVIEW_PRECOMMIT_V2_SCHEMA);
    assert.deepEqual(reviewPrecommitDefectsV2(precommit, { contractRoot: ACCEPTANCE_ROOT,
      expectedRegistryOrder: FROZEN_SIX.map((source) => source.order) }), { ok: true, codes: [] });
    assert.equal(summary.bvids.length, 6, "all six lightweight children must actually run");
    assert.equal(summary.processAudit.ok, true);
    assert.equal(summary.processAudit.stillAliveAtCloseout, 0);
    for (const source of FROZEN_SIX) {
      const directory = path.join(evidenceRoot, `bvid-${source.order}-${source.bvid}`);
      const argv = readJson(path.join(directory, "handoff-argv.json"));
      assert.equal(argv.displayMode, "v2");
      assert.equal(argv.ambientDisplayMode, "v1");
      assert.equal(argv.grantConsumed, true);
      assert.ok(fs.existsSync(path.join(stageRoot, "grants", `${argv.grantId}.used`)));
      for (const filename of fs.readdirSync(path.join(authored.input.inputRoot, path.basename(directory)))) {
        if (mutation !== "none" && source.order === "1" && filename === "b5-source-receipt.json") continue;
        assert.deepEqual(fs.readFileSync(path.join(directory, filename)),
          fs.readFileSync(path.join(authored.input.inputRoot, path.basename(directory), filename)),
          `${name}/${source.order}/${filename} must retain the authored evidence bytes`);
      }
    }
    const replay = readLedgerEvents({ stageRoot });
    assert.equal(replay.malformed, 0);
    assert.deepEqual(replay.events.map(({ at: _at, ...event }) => event),
      FROZEN_SIX.flatMap((source) => authored.input.eventsByOrder[source.order])
        .map(({ at: _at, ...event }) => event), "real appendLedgerEvent must preserve every authored event exactly once");
    // A sequencer must not erase preparation's explicit family. No test
    // repair of this emitted lock or summary is allowed before publication.
    assert.deepEqual(fs.readFileSync(lockFile), lockBytes, "the sequencer must preserve the genuine prepared v2 lock bytes");
    return { caseRoot, evidenceRoot, stageRoot, environment, completed, summary, precommit };
  };

  const runPublisher = (name, run, withReviews) => {
    const reviews = scheduledReviews(composition, run.precommit);
    const rowsFile = path.join(run.caseRoot, "scheduled-review-rows.json");
    const sentinelFile = path.join(run.caseRoot, "scheduled-sentinel.json");
    if (withReviews) {
      writeJson(rowsFile, reviews.rows);
      writeJson(sentinelFile, reviews.sentinel);
    }
    const outputRoot = path.join(run.caseRoot, "public");
    const summaryFile = path.join(run.evidenceRoot, "sequencer-summary.json");
    const precommitFile = path.join(run.evidenceRoot, "00-review-precommit.json");
    const beforeSummary = fs.readFileSync(summaryFile);
    const beforePrecommit = fs.readFileSync(precommitFile);
    const probe = publisherEntryProbe(composition.root, `handoff-${name}`);
    const completed = recordProcess(composition, `handoff-${name}-publisher`, probe.arguments[0],
      [...probe.arguments.slice(1), path.join(HERE, "../publish_public_evidence.mjs"),
        `--run-id=${RUN_ID}`, `--evidence-root=${run.evidenceRoot}`,
        `--private-root=${composition.privateRoot}`, `--stage-root=${run.stageRoot}`,
        `--output-root=${outputRoot}`,
        ...(withReviews ? [`--review-rows=${rowsFile}`, `--sentinel-reviews=${sentinelFile}`] : [])],
      sequencer.environment(run.stageRoot));
    assert.deepEqual(fs.readFileSync(summaryFile), beforeSummary);
    assert.deepEqual(fs.readFileSync(precommitFile), beforePrecommit);
    return { completed, outputRoot, entries: probe.read() };
  };

  await t.test("positive emitted v2 authority and schedule reach the real publisher", () => {
    const run = runCase("positive");
    assert.equal(run.completed.status, 0, `${run.completed.stdout}\n${run.completed.stderr}`);
    assert.equal(run.summary.stopped, false);
    assert.equal(run.summary.verdict.positive, true);
    assert.equal(run.summary.candidateAuthorityV2.schemaVersion, DISPLAY_SCHEMA_VERSIONS.authority);
    assert.deepEqual(candidateAuthorityV2Defects(run.summary.candidateAuthorityV2,
      { runId: RUN_ID, registrySha256: ACTIVE_REGISTRY_SHA256 }), []);
    assert.deepEqual(run.summary.candidateAuthorityV2, composition.authority);
    for (const source of FROZEN_SIX) {
      const receipt = readJson(path.join(authored.input.inputRoot,
        `bvid-${source.order}-${source.bvid}`, "b5-source-receipt.json"));
      const row = run.summary.displayRows.find((entry) => entry.order === source.order);
      assert.deepEqual(row.displayActions, receipt.reviewDisplay.displayActions);
      assert.deepEqual(row.digests, receipt.reviewDisplay.digests);
    }
    const published = runPublisher("positive", run, true);
    assert.equal(published.completed.status, 0, `${published.completed.stdout}\n${published.completed.stderr}`);
    const result = JSON.parse(published.completed.stdout.trim());
    assert.equal(result.published, true);
    assert.equal(result.machineGatePositive, true);
    assert.equal(result.manifestVerified, true);
    const projection = readJson(path.join(published.outputRoot, "08-display-projection.json"));
    assert.equal(projection.machineGatePositive, true);
    assert.equal(projection.summary.captured, 6);
    assert.deepEqual(projection.ledger.candidateTotals,
      Object.fromEntries(["displayOperation", "decodeAttempt", "pngPublished"]
        .map((event) => [event, readStageTotals({ stageRoot: run.stageRoot, candidateRunId: RUN_ID }).candidate[event]])));
    assert.ok(published.entries.some((entry) => entry.review > 0 && entry.sentinel === 2));
  });

  for (const field of ["semanticGenerationId", "reviewDisplay", "reviewDisplayAccountingKnown"]) {
    await t.test(`missing ${field} cannot publish positive v2 evidence`, () => {
      const run = runCase(`missing-${field}`, field);
      if (field === "reviewDisplayAccountingKnown") {
        assert.equal(run.summary.displayRows.find((row) => row.order === "1").displayActions, null);
      } else {
        assert.ok(run.summary.candidateAuthorityV2Defects.length > 0);
        assert.equal(run.summary.stopped, true);
        assert.notEqual(run.completed.status, 0, "a v2 authority defect must fail the sequencer process");
      }
      // Keep the otherwise-valid authored review inputs so a missing review
      // cannot accidentally be the only reason this mutation is refused.
      const published = runPublisher(`missing-${field}`, run, true);
      assert.notEqual(published.completed.status, 0, "a missing handoff field cannot yield a positive publication");
      assert.equal(fs.existsSync(path.join(published.outputRoot, "05-review-decision.json")), false);
    });
  }
});
