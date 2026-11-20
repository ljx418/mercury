// GC-B6AE-C (F4): the six source positive machine, authority and review wiring.
//
// The composition is the REAL one of the shared fixture: six seeded tasks,
// six ISOLATED Runtimes, six REAL display generations, six REAL frozen bundles,
// six REAL machine rows and one REAL durable ledger.  The proof drives the
// PRODUCTION publisher CLI over them.
// Input dependency facts are authored doubles, not ASR/tool-readiness proof.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { DISPLAY_SCHEMA_VERSIONS } from "../lib/display_v2.mjs";
import { FROZEN_SIX } from "../lib/registry.mjs";
import {
  RUN_ID,
  buildSixSourceComposition,
  publisherEntryProbe
} from "./_fixtures/six_source_composition.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, "../../..");
const PUBLISHER = path.join(HERE, "..", "publish_public_evidence.mjs");

test("the six source positive machine, authority and review wiring", async (t) => {
  const composition = await buildSixSourceComposition({
    onCleanup: (cleanup) => t.after(cleanup)
  });
  const {
    root,
    environment,
    evidenceRoot,
    outputRoot,
    stageRoot,
    privateRoot,
    logger,
    captures
  } = composition;
  const { isolatedSources, reviewRows, preparedDependencyFile, reviewRowsFile, sentinelFile } = composition;
  assert.equal(isolatedSources.length, 6);
  for (const key of ["root", "runtimeInstanceId", "sessionSha256", "taskId"]) {
    assert.equal(new Set(isolatedSources.map((source) => source[key])).size, 6, `each source must own a distinct ${key}`);
  }
  for (const key of ["NAVIA_DB_PATH", "NAVIA_MEDIA_TASK_ROOT", "NAVIA_MEDIA_ASR_TASK_ROOT",
    "NAVIA_MEDIA_DOWNLOAD_CACHE_ROOT", "NAVIA_VISION_PROVIDER_DB_PATH", "NAVIA_B6_AUTHORED_INPUT_FILE"]) {
    assert.equal(new Set(isolatedSources.map((source) => source.environment[key])).size, 6, `each source must own a distinct ${key}`);
  }
  for (const source of isolatedSources) {
    assert.ok(Number.isInteger(source.runtime.pid) && source.runtime.pid > 0);
    assert.deepEqual(source.databaseTaskIds, [source.taskId]);
    assert.equal(source.authoredInputFacts.taskId, source.taskId);
    assert.equal(source.authoredInputFacts.sourceIdentity, source.binding.sourceIdentity);
    assert.equal(source.authoredInputFacts.dependencyGeneration, source.binding.dependencyGeneration);
    assert.equal(source.closed, true);
    assert.equal(source.rootsDeleted, true);
    assert.equal(fs.existsSync(source.root), false);
    if (source.order !== "1") assert.equal(source.foreignSessionRefused, true);
    const bundle = composition.displayBundles[source.order];
    assert.deepEqual(bundle.bundle.reviewBinding.binding, source.binding);
    assert.equal(bundle.bundle.source.bvid, source.bvid);
    const isolation = JSON.parse(fs.readFileSync(path.join(evidenceRoot, `bvid-${source.order}-${source.bvid}`, "isolation.json"), "utf8"));
    assert.equal(isolation.runtimePid, source.runtime.pid);
    assert.equal(isolation.runtimePort, source.port);
    assert.equal(isolation.databaseMode, source.databaseMode);
  }

  const runPublisher = (name, output, extraArguments = []) => {
    const probe = publisherEntryProbe(root, name);
    const result = spawnSync(
      process.execPath,
      [
        ...probe.arguments,
        PUBLISHER,
        `--run-id=${RUN_ID}`,
        `--evidence-root=${evidenceRoot}`,
        `--private-root=${privateRoot}`,
        `--output-root=${output}`,
        `--stage-root=${stageRoot}`,
        ...extraArguments
      ],
      {
        cwd: REPO_ROOT,
        encoding: "utf8",
        timeout: 120_000,
        env: {
          ...process.env,
          ...environment,
          NAVIA_B6_CANDIDATE_DEPENDENCIES: preparedDependencyFile
        }
      }
    );
    const receipt = logger.write(name, {
      command: `node publish_public_evidence.mjs --run-id=${RUN_ID} --output-root=${output}`,
      exitCode: result.status,
      signal: result.signal,
      stdout: result.stdout,
      stderr: result.stderr
    });
    const entries = probe.read();
    fs.writeFileSync(path.join(logger.root, `${name}-entries.json`), `${JSON.stringify(entries, null, 2)}\n`, { mode: 0o600 });
    assert.equal(result.error, undefined, `the publisher must terminate normally: ${result.error}`);
    assert.equal(result.signal, null);
    return { ...result, receipt, entries };
  };

  // 15. The REAL publisher CLI: the machine positive package.
  const published = runPublisher("publisher-positive", outputRoot, [
    `--review-rows=${reviewRowsFile}`,
    `--sentinel-reviews=${sentinelFile}`
  ]);
  assert.equal(published.status, 0, `the publisher must succeed: ${published.stdout}\n${published.stderr}`);
  assert.ok(published.entries.some((entry) => entry.review > 0 && entry.sentinel === 2), "the positive control must enter the real synthetic judgment evaluator");
  const summary = JSON.parse(String(published.stdout).trim());
  assert.equal(summary.published, true);
  assert.equal(summary.machineGatePositive, true, "the machine gate must be positive");
  assert.equal(summary.counts.complete, 6);
  assert.equal(summary.scan.secretHits, 0);
  assert.equal(summary.scan.absolutePathHits, 0);
  assert.equal(summary.scan.rawMediaPayloadHits, 0);
  assert.equal(summary.manifestVerified, true);

  // 15a. The PUBLIC display projection: six captured rows.
  const projection = JSON.parse(
    fs.readFileSync(path.join(outputRoot, "08-display-projection.json"), "utf8")
  );
  assert.equal(projection.schemaVersion, DISPLAY_SCHEMA_VERSIONS.publicProjection);
  assert.equal(projection.sources.length, 6);
  assert.equal(projection.machineGatePositive, true);
  assert.equal(projection.summary.captured, 6);
  assert.equal(projection.summary.complete, 6);
  for (const source of FROZEN_SIX) {
    const row = projection.sources.find((entry) => entry.order === String(source.order));
    assert.ok(row, `the projection must carry the order ${source.order}`);
    assert.equal(row.attempted, true);
    assert.equal(row.disposition, "complete");
    assert.equal(row.displayState, "captured");
    assert.equal(row.failureCode, null);
    assert.equal(row.cleanupState, "complete");
    const captured = captures.find((entry) => entry.order === String(source.order));
    assert.deepEqual(row.counts, captured.capture.receipt.counts);
    assert.deepEqual(row.digests, captured.capture.receipt.digests);
    assert.deepEqual(row.closure, captured.capture.receipt.closure);
    assert.equal(row.displayActions.displayOperation, 1);
    assert.ok(row.displayActions.decodeAttempt >= 1);
    assert.ok(row.displayActions.pngPublished >= 1);
  }

  // 15b. Synthetic judgment fixtures exercise the production decision
  //      wiring. This is not an independent semantic review.
  const decision = JSON.parse(
    fs.readFileSync(path.join(outputRoot, "05-review-decision.json"), "utf8")
  );
  assert.equal(decision.reviewAuthorized, true);
  assert.equal(decision.blindReviewPerformed, true);
  assert.equal(decision.reviewRows, 6);
  assert.equal(decision.sentinelReceipts, 2);
  assert.deepEqual(decision.aggregateFailures, []);

  // 16. The NEGATIVE: a review row of ANOTHER identity is refused.  The
  //     machine gate stays positive and the semantic aggregate is negative,
  //     so the publisher must refuse to publish a positive package.
  const foreignRows = reviewRows.map((row, index) => (
    index === 0 ? { ...row, taskId: `media_task_${"0".repeat(32)}` } : row
  ));
  const foreignRowsFile = path.join(root, "foreign-review-rows.json");
  fs.writeFileSync(foreignRowsFile, `${JSON.stringify(foreignRows, null, 2)}\n`, { mode: 0o600 });
  const refused = runPublisher("publisher-negative-foreign-row", path.join(root, "public-negative"), [
    `--review-rows=${foreignRowsFile}`,
    `--sentinel-reviews=${sentinelFile}`
  ]);
  assert.notEqual(refused.status, 0, "a review row of another identity must be refused");
  assert.ok(
    /review/i.test(`${refused.stdout}\n${refused.stderr}`),
    `the refusal must name the review: ${refused.stdout}\n${refused.stderr}`
  );
});
