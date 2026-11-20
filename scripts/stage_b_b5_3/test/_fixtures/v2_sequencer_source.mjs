// Offline source boundary for the real sequencer process-composition test.
// Captures come from owned real Runtimes; Provider and machine inputs are authored.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { appendLedgerEvent, readLedgerEvents } from "../../lib/action_ledger.mjs";
import { verifyChildGrant } from "../../lib/authorization.mjs";
import { ACTIVE_REGISTRY_SHA256, FROZEN_SIX } from "../../lib/registry.mjs";

const SCHEMA = "navia-offline-v2-sequencer-input/v1";
const MUTATIONS = ["none", "semanticGenerationId", "reviewDisplay", "reviewDisplayAccountingKnown"];

function contained(root, target) {
  const relative = path.relative(path.resolve(root), path.resolve(target));
  return relative !== "" && relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

function copyRegularDirectory(source, destination) {
  fs.mkdirSync(destination, { mode: 0o700, recursive: false });
  for (const name of fs.readdirSync(source)) {
    const origin = path.join(source, name);
    const target = path.join(destination, name);
    const stat = fs.lstatSync(origin);
    assert.equal(stat.isFile(), true, "the source boundary accepts regular machine evidence only");
    assert.equal(stat.nlink, 1, "the source boundary never aliases machine evidence");
    fs.copyFileSync(origin, target, fs.constants.COPYFILE_EXCL);
    fs.chmodSync(target, 0o600);
  }
}

export function writeV2SequencerInput(composition) {
  const inputRoot = path.join(composition.root, "handoff-authored-sources");
  fs.mkdirSync(inputRoot, { mode: 0o700 });
  const ledger = readLedgerEvents({ stageRoot: composition.stageRoot });
  assert.equal(ledger.malformed, 0);
  const eventsByOrder = Object.fromEntries(FROZEN_SIX.map((source) => [source.order, []]));
  let currentOrder = null;
  // The existing composition writes each source's journal, then its authored
  // synthesis/Provider facts, serially. Never infer display counts from PNGs.
  for (const event of ledger.events) {
    assert.equal(event.candidateRunId, composition.lock.runId);
    if (event.detail?.order !== undefined) currentOrder = String(event.detail.order);
    assert.ok(eventsByOrder[currentOrder], "every original ledger event must have a source owner");
    eventsByOrder[currentOrder].push(event);
  }
  for (const source of FROZEN_SIX) {
    const name = `bvid-${source.order}-${source.bvid}`;
    const destination = path.join(inputRoot, name);
    copyRegularDirectory(path.join(composition.evidenceRoot, name), destination);
    const capture = composition.captures.find((entry) => entry.order === source.order);
    assert.ok(capture?.capture.ok, "the source must have a real successful capture");
    const actions = { displayOperation: 0, decodeAttempt: 0, pngPublished: 0 };
    for (const event of eventsByOrder[source.order]) {
      if (Object.hasOwn(actions, event.event)) actions[event.event] += event.count;
    }
    const receiptFile = path.join(destination, "b5-source-receipt.json");
    const receipt = JSON.parse(fs.readFileSync(receiptFile, "utf8"));
    assert.ok(receipt.semanticGenerationId);
    assert.equal(receipt.reviewDisplayAccountingKnown, true);
    // This is the authored runner boundary, not a substitute actual-runner
    // proof. T23 independently exercises production finalizer retention.
    receipt.reviewDisplay = {
      schemaVersion: capture.capture.receipt.schemaVersion,
      status: capture.capture.receipt.status,
      displayGenerationId: capture.captureInput.operation.displayGenerationId,
      counts: capture.capture.receipt.counts,
      digests: capture.capture.receipt.digests,
      closure: capture.capture.receipt.closure,
      captureReceipt: capture.capture.receipt,
      displayActions: actions,
    };
    fs.writeFileSync(receiptFile, `${JSON.stringify(receipt, null, 2)}\n`, { mode: 0o600 });
  }
  const input = { schemaVersion: SCHEMA, ownedRoot: composition.root,
    inputRoot, runId: composition.lock.runId, eventsByOrder };
  const file = path.join(composition.root, "handoff-input.json");
  fs.writeFileSync(file, `${JSON.stringify(input)}\n`, { mode: 0o600 });
  return { file, input };
}

async function main() {
  const argv = process.argv.slice(2);
  const get = (name) => {
    const entries = argv.filter((arg) => arg.startsWith(`--${name}=`));
    assert.equal(entries.length, 1, `exactly one explicit ${name} is required`);
    return entries[0].slice(name.length + 3);
  };
  const inputFile = process.env.NAVIA_TEST_V2_HANDOFF_INPUT;
  assert.ok(inputFile, "this source is only an explicitly owned offline fixture");
  const input = JSON.parse(fs.readFileSync(inputFile, "utf8"));
  assert.equal(input.schemaVersion, SCHEMA);
  assert.equal(contained(input.ownedRoot, inputFile), true);
  assert.equal(contained(input.ownedRoot, input.inputRoot), true);
  const caseRoot = process.env.NAVIA_TEST_V2_HANDOFF_CASE;
  assert.ok(caseRoot);
  assert.equal(contained(input.ownedRoot, caseRoot), true);
  const evidenceRoot = get("evidence-root");
  const stageRoot = process.env.NAVIA_B5_STAGE_ROOT;
  assert.equal(path.resolve(evidenceRoot), path.join(caseRoot, "evidence"));
  assert.equal(path.resolve(stageRoot), path.join(caseRoot, "stage"));
  const order = get("order");
  const bvid = get("bvid");
  const runId = get("run-id");
  const displayMode = get("display-mode");
  assert.equal(displayMode, "v2", "only the explicit sequencer argv selects the family");
  assert.equal(runId, input.runId);
  assert.ok(FROZEN_SIX.some((source) => source.order === order && source.bvid === bvid));
  const grantId = get("grant-id");
  const grant = verifyChildGrant({ stageRoot, grantId,
    authorizationDigest: get("authorization-digest"), runId,
    registrySha256: ACTIVE_REGISTRY_SHA256, order, bvid, identities: FROZEN_SIX });
  assert.equal(grant.ok, true, `the synthetic grant must verify and consume: ${grant.reason}`);

  const name = `bvid-${order}-${bvid}`;
  const destination = path.join(evidenceRoot, name);
  copyRegularDirectory(path.join(input.inputRoot, name), destination);
  const mutation = process.env.NAVIA_TEST_V2_HANDOFF_MUTATION ?? "none";
  assert.ok(MUTATIONS.includes(mutation));
  if (mutation !== "none" && order === "1") {
    const receiptFile = path.join(destination, "b5-source-receipt.json");
    const receipt = JSON.parse(fs.readFileSync(receiptFile, "utf8"));
    delete receipt[mutation];
    fs.writeFileSync(receiptFile, `${JSON.stringify(receipt, null, 2)}\n`, { mode: 0o600 });
  }
  for (const event of input.eventsByOrder[order]) {
    appendLedgerEvent({ stageRoot, candidateRunId: runId, event: event.event,
      count: event.count, detail: event.detail ?? null, schemaVersion: event.schemaVersion });
  }
  fs.writeFileSync(path.join(destination, "handoff-argv.json"), `${JSON.stringify({
    order, bvid, runId, displayMode, grantId, grantConsumed: grant.ok,
    ambientDisplayMode: process.env.NAVIA_B6_DISPLAY_MODE ?? null,
  }, null, 2)}\n`, { mode: 0o600 });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    process.stderr.write(`${error.stack ?? error}\n`);
    process.exitCode = 1;
  });
}
