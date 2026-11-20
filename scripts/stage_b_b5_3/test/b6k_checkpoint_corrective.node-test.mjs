// GC-B6K checkpoint correction: regressions for the three defects observed
// by the fresh sealed machine-negative run. This suite is offline only.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

import { chromeLaunchAudit } from "../lib/chrome_launch_audit.mjs";
import { readAttemptedSources, collectSourceRows } from "../lib/source_rows.mjs";
import { machineGateFromRows } from "../lib/public_evidence.mjs";
import { FROZEN_SIX } from "../lib/registry.mjs";
import { makeTempRoot } from "../lib/temp_roots.mjs";
import {
  buildPackage,
  RUN_ID,
  syntheticLock,
  syntheticPrecommit,
  validatePackage,
  syntheticRows,
} from "./_fixtures/b6hr_public_evidence.mjs";

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../../..");
const ZERO_UPLOADS = {
  rawVideoUploadCount: 0,
  rawAudioUploadCount: 0,
  frameByteUploadCount: 0,
  cookieUploadCount: 0,
  apiKeyDisclosureCount: 0,
  localPathUploadCount: 0,
};

test("K1: a pre-launch closeout log is not a mute violation", () => {
  assert.deepEqual(chromeLaunchAudit(
    "pid=none cdpPort=null profileRef=ref\n--mute-audio present: false\nchromeLaunched=false\n",
  ), { ok: true, launched: false, muted: null, code: null });
});

test("K1: an observed Chrome launch without mute remains fatal", () => {
  assert.deepEqual(chromeLaunchAudit(
    "pid=123 cdpPort=null profileRef=ref\n--mute-audio present: false\nchromeLaunched=true\n",
  ), { ok: false, launched: true, muted: false, code: "CHROME_MUTE_NOT_VERIFIED" });
});

test("K1: an observed muted Chrome launch passes", () => {
  assert.equal(chromeLaunchAudit(
    "pid=123 cdpPort=null profileRef=ref\n--mute-audio present: true\nchromeLaunched=true\n",
  ).ok, true);
});

test("K2: the collector represents every frozen row and marks absent rows unattempted", () => {
  const evidenceRoot = makeTempRoot("navia-b6k-rows-");
  const first = FROZEN_SIX[0];
  fs.mkdirSync(path.join(evidenceRoot, `bvid-${first.order}-${first.bvid}`), { recursive: true });
  fs.writeFileSync(
    path.join(evidenceRoot, `bvid-${first.order}-${first.bvid}`, "final_disposition.txt"),
    "blocked\n",
  );
  const entries = readAttemptedSources({ evidenceRoot, sources: FROZEN_SIX });
  assert.equal(entries.length, 6);
  assert.equal(entries[0].attempted, true);
  assert.equal(entries[0].disposition, "blocked");
  assert.ok(entries.slice(1).every((entry) => entry.attempted === false));
  assert.ok(entries.slice(1).every((entry) => entry.disposition === "not_attempted"));
  const rows = collectSourceRows({ evidenceRoot, entries });
  assert.equal(rows.length, 6);
});

test("K2: a valid negative public package truthfully carries four unattempted rows", () => {
  const rows = syntheticRows({ dispositions: ["blocked", "failed", "failed", "failed", "failed", "failed"] });
  for (let index = 2; index < rows.length; index += 1) {
    rows[index] = {
      ...rows[index],
      attempted: false,
      disposition: "not_attempted",
      receipt: null,
      artifact: null,
    };
  }
  rows[0].attempted = true;
  rows[1].attempted = true;
  const built = buildPackage({
    repoRoot,
    aggregateRows: rows,
    ledger: {
      integrityOk: true,
      malformedLines: 0,
      eventCount: 4,
      candidate: { providerCall: 2, runtimeSynthesize: 2 },
      stage: { providerCall: 2, runtimeSynthesize: 2 },
    },
  });
  assert.equal(built.ok, true, JSON.stringify(built.codes));
  assert.equal(built.machineGatePositive, false);
  assert.equal(built.counts.notAttempted, 4);
  assert.equal(built.rows.length, 6);
  for (const row of built.rows.slice(2)) {
    assert.equal(row.attempted, false);
    assert.equal(row.disposition, "not_attempted");
    assert.deepEqual(row.uploadCounters, ZERO_UPLOADS);
    assert.equal(row.failureCode, null);
  }
  assert.equal(validatePackage(built, { repoRoot }).ok, true);
});

test("K2: an unattempted row cannot carry invented execution facts", () => {
  const rows = syntheticRows();
  rows[0] = { ...rows[0], attempted: false, disposition: "not_attempted", receipt: null };
  const built = buildPackage({
    repoRoot,
    aggregateRows: rows,
    ledger: {
      integrityOk: true,
      malformedLines: 0,
      eventCount: 5,
      candidate: { providerCall: 5, runtimeSynthesize: 5 },
      stage: { providerCall: 5, runtimeSynthesize: 5 },
    },
  });
  const payloads = built.payloads.map((payload) => {
    if (payload.name !== "02-six-source-machine-results.json") return payload;
    const value = JSON.parse(payload.content);
    value.sources[0].failureCode = "B6_RUNNER_UNEXPECTED_FAILURE";
    value.sources[0].uploadCounters.rawVideoUploadCount = 1;
    return { ...payload, content: `${JSON.stringify(value, null, 2)}\n` };
  });
  const verdict = validatePackage({ payloads }, { repoRoot });
  assert.equal(verdict.ok, false);
  assert.ok(verdict.codes.includes("PUBLIC_EVIDENCE_SCHEMA_INVALID"));
});

test("K2: five complete rows plus one not-attempted row cannot satisfy the machine gate", () => {
  const rows = FROZEN_SIX.map((entry, index) => ({
    order: entry.order,
    bvid: entry.bvid,
    attempted: index !== 5,
    disposition: index === 5 ? "not_attempted" : "complete",
  }));
  const gate = machineGateFromRows(rows);
  assert.equal(gate.positive, false);
  assert.equal(gate.counts.complete, 5);
  assert.equal(gate.counts.notAttempted, 1);
});

test("K3: the real publisher emits a signed no-go package for an incomplete attempt set", () => {
  const evidenceRoot = makeTempRoot("navia-b6k-publisher-evidence-");
  const privateRoot = makeTempRoot("navia-b6k-publisher-private-");
  const outputRoot = makeTempRoot("navia-b6k-publisher-output-");
  const stageRoot = makeTempRoot("navia-b6k-publisher-stage-");
  fs.writeFileSync(
    path.join(evidenceRoot, "00-candidate-lock.json"),
    `${JSON.stringify(syntheticLock(), null, 2)}\n`,
    { mode: 0o600 },
  );
  fs.writeFileSync(
    path.join(evidenceRoot, "00-review-precommit.json"),
    `${JSON.stringify(syntheticPrecommit({ repoRoot }), null, 2)}\n`,
    { mode: 0o600 },
  );
  fs.writeFileSync(path.join(stageRoot, "stage-actions.jsonl"), "", { mode: 0o600 });

  const attempted = syntheticRows({ dispositions: ["blocked", "failed", "failed", "failed", "failed", "failed"] });
  attempted[0].receipt.failureCode = "B6_STAGE_A_AUTHORITY_TIMEOUT";
  attempted[1].receipt.failureCode = "B6_DEPENDENCY_INPUT_DRIFTED";
  for (const row of attempted.slice(0, 2)) {
    row.receipt.provider.attempted.attemptCount = 0;
    row.receipt.provider.attempted.requestCount = 0;
    const directory = path.join(evidenceRoot, `bvid-${row.order}-${row.bvid}`);
    fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
    fs.writeFileSync(
      path.join(directory, "b5-source-receipt.json"),
      `${JSON.stringify(row.receipt, null, 2)}\n`,
      { mode: 0o600 },
    );
    fs.writeFileSync(path.join(directory, "final_disposition.txt"), `${row.disposition}\n`, { mode: 0o600 });
  }

  const completed = spawnSync(process.execPath, [
    path.join(repoRoot, "scripts/stage_b_b5_3/publish_public_evidence.mjs"),
    `--run-id=${RUN_ID}`,
    `--evidence-root=${evidenceRoot}`,
    `--private-root=${privateRoot}`,
    `--output-root=${outputRoot}`,
    `--stage-root=${stageRoot}`,
  ], { cwd: repoRoot, encoding: "utf8", timeout: 60_000 });
  assert.equal(completed.status, 0, completed.stderr);
  const report = JSON.parse(completed.stdout);
  assert.equal(report.machineGatePositive, false);
  assert.equal(report.counts.notAttempted, 4);
  assert.equal(report.manifestVerified, true);
  const machine = JSON.parse(
    fs.readFileSync(path.join(outputRoot, "02-six-source-machine-results.json"), "utf8"),
  );
  assert.equal(machine.sources.length, 6);
  assert.deepEqual(machine.sources.slice(2).map((row) => row.attempted), [false, false, false, false]);
});
