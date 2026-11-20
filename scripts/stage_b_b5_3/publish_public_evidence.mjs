#!/usr/bin/env node
// The GC-B6H-R PUBLIC EVIDENCE PUBLISHER.
//
// It publishes the public package of a candidate from the RAW production
// authorities:
//
//   1. the machine rows are collected from the evidence root by the SHARED
//      collector (the same one the sequencer used);
//   2. the machine gate is RECOMPUTED by the production aggregate;
//   3. the private bundles are re-read and re-validated with the production
//      bundle reader;
//   4. the action ledger is reconciled against the receipts;
//   5. the generated package is SCANNED for secrets, absolute paths and raw
//      media BEFORE it is written;
//   6. the package is written ATOMICALLY, re-read, validated again, and only
//      then is the payload manifest generated and verified.
//
// Usage:
//   node scripts/stage_b_b5_3/publish_public_evidence.mjs \
//     --run-id=<id> --evidence-root=<dir> --private-root=<dir> \
//     --output-root=<dir> [--stage-root=<dir>] [--retention-ledger=<file>] \
//     [--review-rows=<file>] [--sentinel-reviews=<file>]
//
// Exit 0 when the package is published and verified, 1 otherwise.

import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

import { ACTIVE_REGISTRY_SHA256, FROZEN_SIX } from "./lib/registry.mjs";
import { LEDGER_DISPLAY_EVENTS, LEDGER_SCHEMA_V3, readStageAccounting } from "./lib/action_ledger.mjs";
import { readDisplayReviewBundle } from "./lib/display_capture.mjs";
import { buildAuthorityV2FromDisplaySources } from "./lib/b6_authority_v2.mjs";
import { reviewProtocolForFamily } from "./lib/review_protocol_v2.mjs";
import { evaluateAggregate } from "./lib/aggregate.mjs";
import { parseStrictJson } from "./lib/strict_json.mjs";
import { collectSourceRows, readAttemptedSources } from "./lib/source_rows.mjs";
import {
  buildPublicEvidenceAsync,
  publicEvidenceManifest,
  validatePublicEvidence,
  PUBLIC_EVIDENCE_FAILURE,
} from "./lib/public_evidence.mjs";
import {
  buildPublicDisplayProjection,
  displayIdentityBindingDefects,
  validatePublicDisplayProjection,
} from "./lib/display_v2.mjs";
import { V2_SCHEMA_IDS, validateFrozenDocument } from "./lib/schema_validator.mjs";
import {
  CANDIDATE_DEPENDENCY_KIND,
  readPreparedDependencyObject
} from "./lib/candidate_dependencies.mjs";
import { SECRET_PATTERNS } from "./lib/contracts.mjs";
import { detectAbsolutePaths } from "./lib/privacy.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../..");

function parseArgs(argv) {
  const out = {};
  for (const arg of argv) {
    if (!arg.startsWith("--")) continue;
    const eq = arg.indexOf("=");
    if (eq === -1) out[arg.slice(2)] = "1";
    else out[arg.slice(2, eq)] = arg.slice(eq + 1);
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
const runId = args["run-id"] || null;
const evidenceRoot = path.resolve(args["evidence-root"] || "");
const privateRoot = path.resolve(args["private-root"] || "");
const outputRoot = path.resolve(args["output-root"] || "");
const stageRoot = path.resolve(args["stage-root"] || path.join(repoRoot, ".navia/b5-stage"));

if (!runId || !evidenceRoot || !privateRoot || !outputRoot) {
  console.error("Usage: publish_public_evidence.mjs --run-id=<id> --evidence-root=<dir> --private-root=<dir> --output-root=<dir>");
  process.exit(1);
}

const registryOrder = FROZEN_SIX.map((entry) => String(entry.order));
const sources = FROZEN_SIX.map((entry) => ({ order: String(entry.order), bvid: entry.bvid }));
const attempted = readAttemptedSources({ evidenceRoot, sources });
const rows = collectSourceRows({ evidenceRoot, entries: attempted });
const { ledger: ledgerRead, totals: ledgerTotals } = readStageAccounting({ stageRoot, candidateRunId: runId });

/**
 * Read one JSON document with the STRICT reader.
 *
 * The publisher never normalises a document before it reads it: a
 * duplicate key, a negative zero or a broken UTF-8 sequence in the
 * published evidence is refused, not repaired.
 */
const readJson = (file, fallback) => {
  if (!file || !fs.existsSync(file)) return fallback;
  try {
    return parseStrictJson(fs.readFileSync(file));
  } catch {
    return fallback;
  }
};

const precommit = readJson(path.join(evidenceRoot, "00-review-precommit.json"), null);
const lock = readJson(path.join(evidenceRoot, "00-candidate-lock.json"), null);
// GC-B6AE-C (H01): the REVIEW FAMILY of the candidate is the family that
// the SEALED candidate lock declares.  The v1 precommit is validated
// against the v1 canonical protocol and the v2 precommit against the
// SEALED v2 package: the v1 validator is never called on a v2 document.
//
// An UNKNOWN or a MIXED mode is a REFUSAL: it is never downgraded to the
// v1 family, because a downgrade would apply the v1 rules to a candidate
// that asked for the v2 ones.
const declaredMode = lock?.displayMode ?? null;
if (declaredMode !== null && declaredMode !== "v1" && declaredMode !== "v2") {
  console.error(`The candidate lock declares the unknown display mode ${String(declaredMode)}.`);
  process.exit(1);
}
const reviewFamily = declaredMode === "v2" ? "v2" : "v1";
const reviewContractRoot = path.join(repoRoot, "docs/active/project/contracts/gc-b6ae/acceptance");
const frozenContractRoot = path.join(repoRoot, "docs/active/project/contracts/gc-b6ae");
const preparedObject = reviewFamily === "v2" ? readPreparedDependencyObject({ environment: process.env }) : null;
const preparedPythonPath = preparedObject?.paths?.[CANDIDATE_DEPENDENCY_KIND.RUNTIME_PYTHON] ?? null;
const summary = readJson(path.join(evidenceRoot, "sequencer-summary.json"), null);
const authority = reviewFamily === "v2"
  ? summary?.candidateAuthorityV2 ?? null : summary?.candidateAuthority ?? null;
const retentionRecords = readJson(args["retention-ledger"] ? path.resolve(args["retention-ledger"]) : null, []);
const reviewRows = readJson(args["review-rows"] ? path.resolve(args["review-rows"]) : null, null);
const sentinelReviews = readJson(args["sentinel-reviews"] ? path.resolve(args["sentinel-reviews"]) : null, null);

// GC-B6AE-C (H02): the bundle directory of the candidate's OWN family.
// The v1 family carries the v1 review bundle and the v2 family carries the
// DISPLAY bundle.  The publisher never reads one family as the other.
const bundleDirectories = {};
for (const source of sources) {
  bundleDirectories[source.order] = reviewFamily === "v2"
    ? path.join(privateRoot, `display-${source.order}-${source.bvid}`)
    : path.join(privateRoot, `${source.order}-${source.bvid}`);
}

/**
 * The scan of the GENERATED package.
 *
 * The scan runs over the payload bytes BEFORE they are written: a secret, an
 * absolute path or a raw media payload refuses the publication.
 */
function scanPayloads(payloads) {
  const secretPatterns = SECRET_PATTERNS;
  let secretHits = 0;
  let absolutePathHits = 0;
  let rawMediaPayloadHits = 0;
  for (const payload of payloads) {
    if (payload.name === "07-scan.json") continue;
    const text = payload.content;
    for (const pattern of secretPatterns) {
      if (pattern.test(text)) secretHits += 1;
    }
    absolutePathHits += detectAbsolutePaths(text).length;
    if (/[A-Za-z0-9+/]{512,}={0,2}/.test(text) || text.includes("PK\u0003\u0004")) {
      rawMediaPayloadHits += 1;
    }
  }
  return { secretHits, absolutePathHits, rawMediaPayloadHits };
}

// GC-B6AE-C (H02): the DISPLAY family of the candidate.
//
// The whole display block belongs to the EXPLICIT v2 family: the v1
// candidate keeps its original path and its original package shape, and
// the v1 bytes are never measured against the v2 schema, the v2
// dependency or the v2 sidecar.  The v2 work below is entered ONLY when
// the sealed candidate lock declares the v2 mode.
//
// The rows are DERIVED from the ACTUAL display bundle directories: every
// bundle is re-read, its outer inventory is proven and its capture receipt
// is the only source of the counts, the digests and the closure.  The
// summary is never trusted.
let displayProjection = null;
let v2Authority = null;
if (reviewFamily === "v2") {
  if (!ledgerTotals.integrityOk) {
    console.error(`The retained stage ledger is invalid: ${PUBLIC_EVIDENCE_FAILURE.LEDGER}`);
    process.exit(1);
  }
  //
  // The rows are DERIVED from the ACTUAL display bundle directories: every
  // bundle is re-read, its outer inventory is proven and its capture receipt
  // is the only source of the counts, the digests and the closure.  The
  // summary is never trusted.
  const displayBundles = {};
  for (const source of sources) {
    displayBundles[source.order] = await readDisplayReviewBundle({
      directory: path.join(privateRoot, `display-${source.order}-${source.bvid}`),
      preparedPythonPath, contractRoot: frozenContractRoot,
    });
  }
  // The display actions come from the DURABLE LEDGER, grouped per source.
  const ledgerEvents = ledgerRead.events ?? [];
  const displayActionsByOrder = new Map();
  for (const event of ledgerEvents) {
    if (event.schemaVersion !== LEDGER_SCHEMA_V3 || event.candidateRunId !== runId
      || !LEDGER_DISPLAY_EVENTS.includes(event.event)) continue;
    const order = event.detail?.order;
    if (!order) continue;
    const current = displayActionsByOrder.get(String(order)) ?? { displayOperation: 0, decodeAttempt: 0, pngPublished: 0 };
    current[event.event] += event.count;
    displayActionsByOrder.set(String(order), current);
  }
  const machineRowsByOrder = new Map(rows.map((row) => [String(row.order), row]));
  const displayAccountingKnown = rows.every((row) => row.attempted === false
    || row.receipt?.reviewDisplayAccountingKnown === true);

  // GC-B6AE-C (H02): the IDENTITY BINDING between a re-read display bundle
  // and the machine row of the same source.
  //
  // The bundle is the private evidence of ONE source attempt.  It may only be
  // published as the evidence of that source when it names the SAME run, the
  // SAME registry, the SAME order, the SAME source and the SAME product task
  // as the machine row.  A bundle that names another identity is refused:
  // the publisher never binds the evidence of one attempt to the row of
  // another.
  //
  // A bundle that EXISTS but cannot be re-read is a CORRUPTED evidence set,
  // not a failed capture: the publisher refuses it as well.  A bundle that is
  // simply ABSENT is the honest fact of a source that produced no capture,
  // and it is published as such.
  for (const source of sources) {
    const bundle = displayBundles[source.order];
    if (!bundle) continue;
    const machineRow = machineRowsByOrder.get(source.order);
    // A source with NO machine row was NOT attempted: it never produced a
    // bundle, so there is nothing to bind.
    if (!machineRow || machineRow.attempted === false) continue;
    if (bundle.ok !== true) {
      if (bundle.code === "B6_DISPLAY_BUNDLE_MISSING") continue;
      console.error(
        `The display bundle of source ${source.order} exists and cannot be re-read: ${bundle.code}`
      );
      process.exit(1);
    }
    const defects = displayIdentityBindingDefects({
      bundle: {
        source: bundle.bundle?.source ?? null,
        binding: bundle.bundle?.reviewBinding?.binding ?? null,
        displayGenerationId: bundle.bundle?.reviewBinding?.displayGenerationId ?? null,
        displayOperation: bundle.bundle?.displayOperation ?? null,
      },
      machineRow,
      expected: {
        runId,
        registrySha256: ACTIVE_REGISTRY_SHA256,
        order: source.order,
        bvid: source.bvid,
      },
    });
    if (defects.length > 0) {
      console.error(
        `The display bundle of source ${source.order} does not bind to its machine row: ${defects.join("; ")}`
      );
      process.exit(1);
    }
  }
  /**
   * The DISPLAY failure code of a source that was not captured.
   *
   * The frozen projection carries a PRODUCT display error or null.  The
   * Stage B terminal code of the source (a `V3510B_*` code) belongs to a
   * different vocabulary and it never enters the display projection: it
   * stays in the public machine row.  A bundle that cannot be re-read
   * carries no proved display error, so the code is null (UNKNOWN) and never
   * an invented one.
   */
  function displayFailureCode(bundle) {
    const operationCode = bundle?.bundle?.displayOperation?.failureCode ?? null;
    return typeof operationCode === "string" && operationCode ? operationCode : null;
  }

  const displayRows = sources.map((source) => {
    const bundle = displayBundles[source.order];
    const machineRow = machineRowsByOrder.get(source.order);
    // A source with NO machine row was NOT attempted: it is never an
    // attempted row with a proved zero.
    const attempted = Boolean(machineRow) && machineRow.attempted !== false;
    const captured = bundle?.ok === true;
    return {
      order: source.order,
      bvid: source.bvid,
      attempted,
      disposition: attempted ? String(machineRow?.disposition ?? "failed") : "not_attempted",
      displayState: !attempted
        ? "not_attempted"
        : !bundle
          ? "unavailable"
          : captured
            ? "captured"
            : "failed",
      // A source that was NOT attempted has NO failure code: it never
      // happened.
      failureCode: !attempted ? null : (captured ? null : displayFailureCode(bundle)),
      cleanupState: !attempted ? "not_started" : captured ? "complete" : "unknown",
      counts: captured ? bundle.counts : null,
      digests: captured ? bundle.digests : null,
      closure: captured ? bundle.closure : null,
      displayActions: attempted && machineRow?.receipt?.reviewDisplayAccountingKnown !== true
        ? null : displayActionsByOrder.get(source.order)
          ?? { displayOperation: 0, decodeAttempt: 0, pngPublished: 0 }
    };
  });
  // The v2 candidate authority is RECOMPUTED here from the re-read display
  // bundles and the UNCHANGED machine gate.  It exists only when both hold.
  const machineGate = evaluateAggregate({
    rows,
    runId,
    registrySha256: ACTIVE_REGISTRY_SHA256,
    ledgerIntegrityOk: ledgerTotals.integrityOk === true,
    candidateLedgerTotals: {
      runtimeSynthesize: Number(ledgerTotals.candidate?.runtimeSynthesize ?? 0),
      providerCall: Number(ledgerTotals.candidate?.providerCall ?? 0)
    }
  });
  const v2Protocol = reviewProtocolForFamily({
    family: "v2",
    contractRoot: path.join(repoRoot, "docs/active/project/contracts/gc-b6ae/acceptance")
  });
  // GC-B6AE-C (H01): the v2 authority exists ONLY when the candidate is a v2
  // candidate, the UNCHANGED machine gate is positive and EVERY display
  // capture closed.  Six captured displays alone are never sufficient, and a
  // v1 candidate never receives a v2 authority.
  const v2CapturesClosed = displayRows.every((row) => row.displayState === "captured");
  v2Authority = v2Protocol.ok && machineGate.positive === true && v2CapturesClosed
    ? buildAuthorityV2FromDisplaySources({
      runId,
      registrySha256: ACTIVE_REGISTRY_SHA256,
      protocol: v2Protocol.protocol,
      machineGatePositive: true,
      captureStatus: "captured",
      sources: displayRows.map((row) => ({
        order: row.order,
        bvid: row.bvid,
        bundle: displayBundles[row.order],
        machineRow: machineRowsByOrder.get(row.order) ?? null
      }))
    })
    : null;
  if (displayRows.length === 6) {
    const candidateTotals = {
      displayOperation: Number(ledgerTotals.candidate?.displayOperation ?? 0),
      decodeAttempt: Number(ledgerTotals.candidate?.decodeAttempt ?? 0),
      pngPublished: Number(ledgerTotals.candidate?.pngPublished ?? 0)
    };
    displayProjection = buildPublicDisplayProjection({
      runId,
      registrySha256: ACTIVE_REGISTRY_SHA256,
      // The machine gate of the PROJECTION is the RECOMPUTED gate of this
    // run: the machine rows, the durable ledger and the closed display
    // captures.  The candidate summary is a mirror of an earlier
    // computation and it never decides the gate of the new document.
    machineGatePositive: machineGate.positive === true,
      sources: displayRows,
      ledger: {
        integrityOk: ledgerTotals.integrityOk === true && displayAccountingKnown,
        candidateTotals: displayAccountingKnown ? candidateTotals : null,
        // The earlier ledger epochs cannot prove a complete display event
        // coverage: the stage totals stay unknown before v3.
        stageTotals: null,
        legacyDisplayCoverage: "unknown_before_v3"
      },
      summary: {}
    });
    const verdict = validatePublicDisplayProjection(displayProjection);
    if (!verdict.ok) {
      console.error(`The display projection is not exact: ${verdict.codes.join(",")}`);
      process.exit(1);
    }
    // The projection is validated against the FROZEN schema by the prepared
    // Python child.  The interpreter comes from the SEALED prepared dependency
    // object of this candidate: the working tree is never resolved again.
    // A missing prepared object is a refusal, never a skipped validation.
    const prepared = readPreparedDependencyObject({ environment: process.env });
    const preparedPython = prepared?.paths?.[CANDIDATE_DEPENDENCY_KIND.RUNTIME_PYTHON] ?? null;
    if (!preparedPython) {
      console.error("The sealed prepared dependency object is absent; the display projection is not validated.");
      process.exit(1);
    }
    const frozen = await validateFrozenDocument({
      bytes: Buffer.from(`${JSON.stringify(displayProjection, null, 2)}\n`, "utf8"),
      schemaId: V2_SCHEMA_IDS.publicProjection,
      preparedPythonPath: preparedPython,
      contractRoot: path.join(repoRoot, "docs/active/project/contracts/gc-b6ae")
    });
    if (!frozen.ok) {
      console.error(`The display projection does not satisfy the frozen schema: ${frozen.categories.join(",")}`);
      process.exit(1);
    }
  }
}


const build = (scan) => buildPublicEvidenceAsync({
  runId,
  registrySha256: ACTIVE_REGISTRY_SHA256,
  registryOrder,
  aggregateRows: rows,
  ledgerTotals,
  authority,
  bundleDirectories,
  reviewRows,
  sentinelReviews,
  precommit,
  lock,
  retentionRecords,
  scan,
  displayProjection,
  v2Authority,
  repoRoot,
  reviewFamily,
  reviewContractRoot,
  preparedPythonPath,
  frozenContractRoot,
});

// The FIRST pass computes the scan facts; the SECOND pass publishes them.
const provisional = await build(null);
const scan = scanPayloads(provisional.payloads);
const built = await build(scan);
if (built.payloads.length !== provisional.payloads.length) {
  console.error("The generated package is not stable.");
  process.exit(1);
}
if (!built.ok) {
  console.error(`The generated public package is not authoritative: ${built.codes.join(", ")}`);
  process.exit(1);
}
const verdict = validatePublicEvidence(built.payloads, {
  runId,
  expectedRegistryOrder: registryOrder,
  registrySha256: ACTIVE_REGISTRY_SHA256,
  repoRoot,
  displayProjection,
  reviewFamily,
  reviewContractRoot,
});
if (!verdict.ok) {
  console.error(`The generated public package is invalid: ${verdict.codes.join(", ")}`);
  process.exit(1);
}
if (scan.secretHits > 0 || scan.absolutePathHits > 0 || scan.rawMediaPayloadHits > 0) {
  console.error(`The generated public package is not clean: ${JSON.stringify(scan)}`);
  process.exit(1);
}

// The ATOMIC write: a temporary sibling plus a rename.
fs.mkdirSync(outputRoot, { recursive: true, mode: 0o700 });
for (const payload of built.payloads) {
  const target = path.join(outputRoot, payload.name);
  const temporary = path.join(outputRoot, `${payload.name}.tmp`);
  fs.writeFileSync(temporary, payload.content, { mode: 0o600 });
  fs.renameSync(temporary, target);
}

// The RE-READ and the SECOND validation: the written bytes are the truth.
const written = built.payloads.map((payload) => ({
  name: payload.name,
  content: fs.readFileSync(path.join(outputRoot, payload.name), "utf8"),
}));
const revalidated = validatePublicEvidence(written, {
  runId,
  expectedRegistryOrder: registryOrder,
  registrySha256: ACTIVE_REGISTRY_SHA256,
  repoRoot,
  displayProjection,
  reviewFamily,
  reviewContractRoot,
});
if (!revalidated.ok) {
  console.error(`The written public package is invalid: ${revalidated.codes.join(", ")}`);
  process.exit(1);
}

// The MANIFEST is generated LAST and it is verified.
const manifestText = publicEvidenceManifest(written);
const manifestPath = path.join(outputRoot, "PAYLOAD_MANIFEST.sha256");
fs.writeFileSync(manifestPath, manifestText, { mode: 0o600 });
let verified = true;
for (const line of manifestText.split("\n")) {
  if (!line.trim()) continue;
  const match = /^([0-9a-f]{64})  (.+)$/.exec(line);
  if (!match) {
    verified = false;
    break;
  }
  const bytes = fs.readFileSync(path.join(outputRoot, match[2]));
  if (createHash("sha256").update(bytes).digest("hex") !== match[1]) {
    verified = false;
    break;
  }
}
if (!verified) {
  console.error("The payload manifest does not verify.");
  process.exit(1);
}

console.log(JSON.stringify({
  published: true,
  runId,
  payloadCount: written.length,
  machineGatePositive: built.machineGatePositive,
  counts: built.counts,
  scan,
  builderCodes: built.codes,
  validatorCodes: revalidated.codes,
  manifestVerified: verified,
}, null, 2));
