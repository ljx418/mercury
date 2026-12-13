// GC-B6B: the OFFLINE semantic binding diagnostic of the runner.
//
// The oracle is the REAL runner process.  It is driven against the
// ESTABLISHED external boundaries only: the Runtime double of the existing
// composition and the display workspace route, which answers with a
// workspace that has NO binding.
//
// The cases prove that the FIRST workspace consumer records the ACTUAL
// semantic state, classifies the missing binding with the EXISTING stable
// harness code, projects the private structural diagnostic of the owned task
// through the STRICT allowlist, refuses a foreign, malformed or LINKED
// record, completes its cleanup and never attempts a display publication.
//
// Every owned root and every owned listener is closed from the FIRST
// acquisition: the setup, the seeding, the prerequisites, the listeners and
// the grant all live inside ONE ownership-aware try/finally.
//
// No Chrome, no Provider, no network, no real Runtime and no real BVID: the
// double serves the routes and the owned roots are temporary.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

import { consumeAuthorization } from "../lib/authorization.mjs";
import { ACTIVE_REGISTRY_SHA256, FROZEN_SIX } from "../lib/registry.mjs";
import { makeTempRoot, removeTempRoot } from "../lib/temp_roots.mjs";
import { parseStrictJson } from "../lib/strict_json.mjs";
import { canonicalJson } from "../lib/v21_artifact.mjs";
import { createOwnedPrerequisiteState } from "./_fixtures/sealed_v2_handoff.mjs";
import { TASK_ID, startDouble, runRunner } from "./_fixtures/b6_runtime_double.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../..");
const runnerPath = path.join(repoRoot, "scripts/stage_b_b5_3/run_one_bvid.mjs");

const BVID = FROZEN_SIX[0].bvid;
const SOURCE_IDENTITY = `portal:bilibili:${BVID}:41828944992:p1`;

const DIAGNOSTIC_RELATIVE = path.join(
  "product-evidence", "diagnostics", TASK_ID, "semantic-binding-diagnostic.json",
);

const WELL_FORMED_RECORD = {
  schemaVersion: "v3-media-semantic-binding-diagnostic/v1",
  taskId: TASK_ID,
  bindingBranch: "source_unqualified",
  sourceFacts: {
    sourceDocument: "absent",
    sourceMapping: "not_checked",
    sourceExtraction: "not_checked",
    sourceAsrConsumption: "not_checked",
    sourceAudioOrigin: "not_checked",
    inputAuthority: "present"
  }
};

/**
 * The display workspace WITHOUT a binding: the first consumer of the source.
 */
const WORKSPACE_WITHOUT_BINDING = {
  schemaVersion: "navia-media-workspace/v2",
  semanticState: "legacy_readonly",
  binding: null,
  semanticProjection: null,
  display: { state: "unavailable", operationId: null, generationId: null, manifestSha256: null }
};

/**
 * Write the private diagnostic of the owned task.
 *
 * `kind` selects the OWNED file shape: a record, a malformed record, a
 * foreign record or a LINK that points at a VALID matching record.
 */
function writeOwnedDiagnostic(mediaTaskRoot, kind) {
  const directory = path.join(mediaTaskRoot, "product-evidence", "diagnostics", TASK_ID);
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  const target = path.join(directory, "semantic-binding-diagnostic.json");
  if (kind === "malformed") {
    fs.writeFileSync(target, JSON.stringify({
      schemaVersion: "v3-media-semantic-binding-diagnostic/v2",
      taskId: TASK_ID,
      bindingBranch: "source_unqualified",
      sourceFacts: {}
    }), { mode: 0o600 });
    return target;
  }
  if (kind === "foreign") {
    fs.writeFileSync(target, JSON.stringify({
      ...WELL_FORMED_RECORD,
      taskId: `media_task_${"0".repeat(32)}`
    }), { mode: 0o600 });
    return target;
  }
  if (kind === "link") {
    // The link target is a VALID matching record: the refusal can never be
    // an accident of the parse.
    const authority = path.join(mediaTaskRoot, "linked-valid-diagnostic.json");
    fs.writeFileSync(authority, JSON.stringify(WELL_FORMED_RECORD), { mode: 0o600 });
    fs.symlinkSync(authority, target);
    return target;
  }
  fs.writeFileSync(target, JSON.stringify(WELL_FORMED_RECORD), { mode: 0o600 });
  return target;
}

const PRODUCER_STAGES = [
  "pending_proof", "mapping_finalization", "callback_dispatch",
  "qualification", "write_completion",
];
//: The STABLE owner tuple of the owned acquisition: the task, the
//: once-created acquisition record and the consumed source identity.
const PRODUCER_ACQUISITION_ID = `mar_${"1".repeat(32)}`;
const PRODUCER_SOURCE_IDENTITY = `portal:bilibili:${BVID}:41828944992:p1`;
//: The REAL issued synthetic companion session of the owned Runtime double.
const COMPANION_SESSION_TOKEN = "offline-test-token";

//: The ONE shared runtime refusal catalog.  It is the finite map of the
//: refusing conditions and the runner reads the SAME file as the Python
//: codec.  Its canonical digest and its BEFORE source are FROZEN: a
//: digest that is recomputed from the rows that were read is self-signing
//: and it is never an authority.
const PRODUCER_CATALOG_RELATIVE = path.join(
  "services", "local-runtime", "navia_runtime", "modules", "media_companion",
  "acquisition", "timeline_refusal_predicates.json",
);
const PRODUCER_CATALOG_FROZEN_SHA256 =
  "73f2c68c93dfbb0efbbcebe3baf54e5ea94202e753becf0bc4821f78c9006f95";
const PRODUCER_CATALOG_SOURCE_BEFORE_SHA256 =
  "c082625ef14c3244f040c46c177315b82514d34b1d82feba4c0aa431f77ae8ef";

/** The shared catalog of the repository, with its canonical digest. */
function readProducerCatalog() {
  const raw = fs.readFileSync(path.join(repoRoot, PRODUCER_CATALOG_RELATIVE), "utf8");
  const document = JSON.parse(raw);
  return {
    document,
    digest: createHash("sha256").update(Buffer.from(canonicalJson(document), "utf8")).digest("hex"),
  };
}

/**
 * Mirror the product root into an OWNED root.
 *
 * Every entry is a LINK to the real product bytes and only the ONE shared
 * catalog file is replaced by the given content, so a missing or a
 * re-signed catalog is exercised against the REAL runner without the
 * repository file ever changing.
 *
 * EVERY spine directory from the owned root through the acquisition
 * package is a REAL owned directory: a link there would make the next
 * level land inside the repository and would write through it.  Only the
 * OFF-SPINE entries are links and only the ONE catalog leaf is replaced
 * or omitted.
 */
const PRODUCER_CATALOG_SPINE = [
  "services", "local-runtime", "navia_runtime", "modules", "media_companion", "acquisition",
];

function mirrorProductRoot(target, catalogContent) {
  fs.mkdirSync(target, { recursive: true });
  fs.symlinkSync(path.join(repoRoot, "apps"), path.join(target, "apps"));
  fs.symlinkSync(path.join(repoRoot, "scripts"), path.join(target, "scripts"));
  let source = repoRoot;
  let destination = target;
  for (let index = 0; index < PRODUCER_CATALOG_SPINE.length; index += 1) {
    const part = PRODUCER_CATALOG_SPINE[index];
    source = path.join(source, part);
    destination = path.join(destination, part);
    // EVERY spine directory is a REAL owned directory: a link here would
    // make the next level land inside the repository.
    fs.mkdirSync(destination, { recursive: true });
    for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
      const to = path.join(destination, entry.name);
      if (index === PRODUCER_CATALOG_SPINE.length - 1) {
        // The LAST spine directory owns the ONE catalog leaf.
        if (entry.name === "timeline_refusal_predicates.json") {
          if (catalogContent !== null) fs.writeFileSync(to, catalogContent, { mode: 0o600 });
          continue;
        }
      } else if (entry.name === PRODUCER_CATALOG_SPINE[index + 1]) {
        // The NEXT spine component is a REAL owned directory and never a
        // link: a link would make the descent land inside the repository.
        fs.mkdirSync(to, { recursive: true });
        continue;
      }
      // Every OFF-SPINE entry is a link to the real product bytes.
      fs.symlinkSync(path.join(source, entry.name), to);
    }
  }
}

/**
 * Write the PRIVATE source producer diagnostic of the owned task.
 *
 * `kind` selects the OWNED file shape: a valid record, a malformed record,
 * a FOREIGN record or a record whose identity or stage facts contradict the
 * expected owner values.
 */
function writeOwnedProducerDiagnostic(mediaTaskRoot, kind) {
  const directory = path.join(mediaTaskRoot, "product-evidence", "source-producer", TASK_ID);
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  const target = path.join(directory, "source-producer-diagnostic.json");
  if (kind === "malformed") {
    fs.writeFileSync(target, "{not json", { mode: 0o600 });
    return target;
  }
  const record = {
    // GC-B6B-PROVIDER-SOURCE-CAUSAL-CLOSURE: the CURRENT private record
    // is v5 and it carries exact observation and transport objects.
    schemaVersion: "navia-media-source-producer-diagnostic/v5",
    taskId: TASK_ID,
    acquisitionRecordId: PRODUCER_ACQUISITION_ID,
    sourceIdentityDigest: createHash("sha256").update(PRODUCER_SOURCE_IDENTITY).digest("hex"),
    observation: {
      descriptorState: "ready",
      lastObservationPhase: "complete",
      exceptionFamily: "none",
      causeClass: "none",
      enteredCount: 1,
      completedCount: 1,
      transport: { readState: "not_read", byteCount: null, payloadClass: "not_checked", wrapperFailure: null },
    },
    stages: {},
  };
  for (const stage of PRODUCER_STAGES) {
    record.stages[stage] = { outcome: "reached", refusal: "none" };
  }
  if (kind.startsWith("authority-")) {
    record.schemaVersion = "navia-media-source-producer-diagnostic/v6";
    record.stages.qualification = { outcome: "refused", refusal: "qualification_authority_" + kind.slice(10) };
    record.stages.write_completion = { outcome: "unreached", refusal: "none" };
    if (kind === "authority-cross-stage") {
      record.stages.qualification = { outcome: "refused", refusal: "qualification_authority_state" };
      record.stages.mapping_finalization = { outcome: "refused", refusal: "qualification_authority_state" };
    }
  }
  if (["transport-failure", "transport-fake-cause", "transport-failure-512", "transport-failure-513",
    "transport-legacy-6", "transport-legacy-7", "transport-legacy-8"].includes(kind)) {
    Object.assign(record.observation, {
      lastObservationPhase: "transport_read", exceptionFamily: "value", causeClass: "untagged", completedCount: 0,
      transport: { readState: "read", byteCount: 180, payloadClass: "failure_envelope",
        wrapperFailure: { operation: "merge_observation", exceptionFamily: "timeline", causeClass: "time_exhausted" } },
    });
    for (const stage of PRODUCER_STAGES) record.stages[stage] = { outcome: "unreached", refusal: "none" };
    record.stages.pending_proof = { outcome: "refused", refusal: "pending_proof_observation_absent" };
    if (kind === "transport-fake-cause") record.observation.transport.wrapperFailure.exceptionFamily = "value";
    if (kind === "transport-failure-512") record.observation.transport.byteCount = 512;
    if (kind === "transport-failure-513") record.observation.transport.byteCount = 513;
    if (kind.startsWith("transport-legacy-")) {
      record.observation.transport = { readState: "read", byteCount: Number(kind.slice(-1)),
        payloadClass: "legacy_invalid", wrapperFailure: null };
    }
  }
  if (kind === "transport-missing") delete record.observation.transport;
  if (kind === "transport-extra") record.observation.transport.stderr = "SYNTHETIC";
  if (kind === "transport-counter") {
    record.observation.transport = { readState: "read", byteCount: true,
      payloadClass: "success_envelope", wrapperFailure: null };
  }
  if (kind === "transport-inconsistent") record.observation.transport.byteCount = 1;
  if (kind === "transport-unknown") {
    record.observation.transport = { readState: "read", byteCount: 1,
      payloadClass: "guessed", wrapperFailure: null };
  }
  if (["v6-current", "v6-null-predicate", "v6-drift-digest", "v6-resigned-digest",
    "v6-foreign-owner", "v6-old-wrapper"].includes(kind)) {
    // The CURRENT v6 record carries the EXACT seven wrapper facts and
    // every relation of the shared catalog is exact.
    const catalog = readProducerCatalog();
    const row = catalog.document.predicates[0];
    record.schemaVersion = "navia-media-source-producer-diagnostic/v6";
    Object.assign(record.observation, {
      lastObservationPhase: "transport_read", exceptionFamily: "value",
      causeClass: "untagged", completedCount: 0,
      transport: {
        readState: "read", byteCount: 180, payloadClass: "failure_envelope",
        wrapperFailure: {
          operation: "merge_observation", exceptionFamily: "timeline",
          causeClass: "untagged", ownerCode: row.expectedOwnerCode,
          predicateCode: row.id, wrappedExceptionFamily: null,
          catalogSha256: catalog.digest,
        },
      },
    });
    for (const stage of PRODUCER_STAGES) record.stages[stage] = { outcome: "unreached", refusal: "none" };
    record.stages.pending_proof = { outcome: "refused", refusal: "pending_proof_observation_absent" };
    if (kind === "v6-null-predicate") {
      // The digest is the authority even without a predicate.
      record.observation.transport.wrapperFailure.predicateCode = null;
    }
    if (kind === "v6-drift-digest") {
      record.observation.transport.wrapperFailure.catalogSha256 = "0".repeat(64);
    }
    if (kind === "v6-resigned-digest") {
      // The catalog is MUTATED and rehashed by its own rows: the frozen
      // digest is the authority and the recomputed one never is.
      const mutated = JSON.parse(JSON.stringify(catalog.document));
      mutated.predicates[0].expectedOwnerCode = "DISPLAY_SOURCE_UNAVAILABLE";
      record.observation.transport.wrapperFailure.catalogSha256 = createHash("sha256")
        .update(Buffer.from(canonicalJson(mutated), "utf8")).digest("hex");
    }
    if (kind === "v6-foreign-owner") {
      record.observation.transport.wrapperFailure.ownerCode = "DISPLAY_SOURCE_UNAVAILABLE";
    }
    if (kind === "v6-old-wrapper") {
      // The HISTORICAL v1 wrapper facts are never the CURRENT contract.
      record.observation.transport.wrapperFailure = {
        operation: "merge_observation", exceptionFamily: "timeline", causeClass: "untagged",
      };
    }
  }
  if (kind === "v4-record" || kind === "v4-mixed") {
    record.schemaVersion = "navia-media-source-producer-diagnostic/v4";
    if (kind === "v4-record") delete record.observation.transport;
  }
  if (kind === "foreign") {
    record.taskId = `media_task_${"8".repeat(32)}`;
  }
  if (kind === "v1") {
    // A v1 record carries the moving outline revision: it is rejected, never
    // accepted by a fallback.
    record.schemaVersion = "navia-media-source-producer-diagnostic/v1";
    record.taskRevision = 3;
  }
  if (kind === "v2-record") {
    // The previous record version is NOT the current contract: it is
    // refused as current evidence and its historical bytes are never
    // redefined.
    record.schemaVersion = "navia-media-source-producer-diagnostic/v2";
  }
  if (kind === "v3-record") {
    // The HISTORICAL v3 record keeps its own meaning: it is never read as
    // the current v5 contract.
    record.schemaVersion = "navia-media-source-producer-diagnostic/v3";
    delete record.observation;
  }
  if (kind === "observation-unknown") {
    record.observation = { ...record.observation, descriptorState: "guessed" };
  }
  if (kind === "observation-counter") {
    record.observation = { ...record.observation, enteredCount: 0, completedCount: 1 };
  }
  if (kind === "wrong-acquisition") {
    record.acquisitionRecordId = `mar_${"2".repeat(32)}`;
  }
  if (kind === "wrong-source") {
    record.sourceIdentityDigest = "c".repeat(64);
  }
  if (kind === "extra-keys") {
    record.unexpected = "value";
  }
  if (kind === "contradictory-stage") {
    record.stages.pending_proof = { outcome: "unreached", refusal: "pending_proof_missing" };
  }
  if (kind === "hidden-refusal") {
    record.stages.qualification = { outcome: "reached", refusal: "qualification_unexpected_error" };
  }
  if (kind === "creation-refusal") {
    // The versioned creation predicate of the pending proof.
    record.stages.pending_proof = {
      outcome: "refused", refusal: "pending_proof_context_unavailable",
    };
  }
  if (kind === "observation-refusal") {
    // The versioned transport-observation predicate of the pending proof.
    record.stages.pending_proof = {
      outcome: "refused", refusal: "pending_proof_observation_source_mismatch",
    };
  }
  if (kind === "cross-stage-refusal") {
    // A refusal of ANOTHER stage is never admitted.
    record.stages.pending_proof = {
      outcome: "refused", refusal: "callback_no_cache_provenance",
    };
  }
  if (kind === "refused-without-refusal") {
    record.stages.pending_proof = { outcome: "refused", refusal: "none" };
  }
  if (kind === "unknown-refusal") {
    record.stages.pending_proof = { outcome: "refused", refusal: "pending_proof_unknown" };
  }
  fs.writeFileSync(target, JSON.stringify(record), { mode: 0o600 });
  return target;
}

//: The EXACT private chapter stage of the CURRENT v2 profile.  The
//: transport is REQUIRED on every current stage and it is the ONLY place
//: where the Provider transport facts live.
const CHAPTER_STAGE_V2 = {
  schemaVersion: "v3-media-grounded-chapter-diagnostic/v2",
  stage: "provider_attempt",
  failureCode: "V3510B_PROVIDER_RESPONSE_INVALID",
  candidateShape: {
    candidateType: "object",
    topLevel: {
      present: ["brief", "claims", "chapters", "unresolvedEvidenceConflict"],
      presentCount: 4, missingCount: 0, unknownCount: 0,
    },
    brief: { present: ["evidenceIds", "text"], presentCount: 2, missingCount: 0, unknownCount: 0 },
    claims: { count: 2, itemShapeClasses: ["exact", "exact"] },
    chapters: {
      containerType: "list", count: 3,
      fieldSetClasses: ["exact", "exact", "exact"], invalidChapterIndexes: [], invalidRelationCount: 0,
    },
    conflictFlagType: "boolean",
    shapeViolation: "none",
  },
  evidenceCapacity: {
    evidenceCount: 12, distinctStartCount: 12, duplicateStartGroupCount: 0,
    maximumDuplicateStartMultiplicity: 1, firstStartMs: 0, lastStartMs: 90000,
    hasTwoStrictlyIncreasingAnchors: true,
  },
  anchors: {
    chapterAnchorCount: 3, duplicateAnchorCount: 0, nonIncreasingAnchorCount: 0,
    unknownEvidenceReference: false, firstChapterIncludesBoundaryEvidence: true,
    lastChapterIncludesBoundaryEvidence: true,
  },
  chapterBalance: {
    chapterCount: 3, startConcentration: 0.33, maximumChapterSpanRatio: 0.5,
    substantiveRegionCount: 3, violationClass: "none", violationCode: null,
  },
  quality: { status: "unknown", failureCodes: [] },
  repair: { repairAttemptCount: 1, finalOutcome: "fail_closed" },
  providerOutboundHttpAttempts: 1,
  providerTransport: {
    schemaVersion: "navia-private-provider-transport/v1",
    attemptCountKnown: true,
    attempts: [{ upstreamHttpStatus: 502, errorFamily: "http_error" }],
  },
};

//: The EXACT private chapter stage of the HISTORICAL v1 profile: the same
//: ten fields and NO transport.  Its bytes keep their own meaning and they
//: are never upgraded.
const { providerTransport: _V2_TRANSPORT, ...CHAPTER_STAGE_V1_FIELDS } = CHAPTER_STAGE_V2;
const CHAPTER_STAGE_V1 = {
  ...CHAPTER_STAGE_V1_FIELDS,
  schemaVersion: "v3-media-grounded-chapter-diagnostic/v1",
};

/**
 * Write the private chapter diagnostic set of the OWNED task.
 *
 * `kind` selects the OWNED shape: the CURRENT v2 set, the HISTORICAL v1
 * set, a MIXED set, a foreign task and the transport oracles that the
 * strict reader refuses.
 */
function writeOwnedChapterDiagnostic(mediaTaskRoot, kind) {
  const directory = path.join(mediaTaskRoot, "product-evidence", "diagnostics", TASK_ID);
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  const target = path.join(directory, "stage-b-diagnostic.json");
  const stage = structuredClone(CHAPTER_STAGE_V2);
  const set = {
    schemaVersion: "v3-media-grounded-chapter-diagnostic-set/v2",
    taskId: TASK_ID,
    stages: [stage],
  };
  if (kind === "historical" || kind?.profile === "historical-v1") {
    set.schemaVersion = "v3-media-grounded-chapter-diagnostic-set/v1";
    set.stages = [structuredClone(CHAPTER_STAGE_V1)];
  }
  if (kind === "mixed") {
    set.stages = [structuredClone(CHAPTER_STAGE_V1)];
  }
  if (kind === "foreign-task") {
    set.taskId = `media_task_${"0".repeat(32)}`;
  }
  if (kind === "count-disagreement") {
    stage.providerOutboundHttpAttempts = 3;
  }
  if (kind === "boolean-status") {
    stage.providerTransport.attempts[0].upstreamHttpStatus = true;
  }
  if (kind === "unknown-family") {
    stage.providerTransport.attempts[0].errorFamily = "guessed";
  }
  if (kind === "none-without-status") {
    stage.providerTransport.attempts[0].upstreamHttpStatus = null;
    stage.providerTransport.attempts[0].errorFamily = "none";
  }
  if (kind === "too-many-attempts") {
    stage.providerTransport.attempts = Array.from(
      { length: 9 },
      () => ({ upstreamHttpStatus: 502, errorFamily: "http_error" }),
    );
  }
  if (kind === "unknown-count") {
    stage.providerTransport.attemptCountKnown = false;
  }
  if (kind === "raw-boolean-count") {
    // A BOOLEAN is not a count: the RAW value is validated before the
    // sanitization and it is never coerced.
    stage.providerOutboundHttpAttempts = true;
  }
  if (kind === "raw-string-count") {
    // A STRING is not a count either.
    stage.providerOutboundHttpAttempts = "1";
  }
  if (kind && typeof kind === "object") {
    if (Array.isArray(kind.codes)) {
      const template = set.stages[0];
      set.stages = kind.codes.map((code) => ({
        ...structuredClone(template),
        failureCode: code,
        chapterBalance: { ...template.chapterBalance, violationCode: code },
      }));
    } else {
      // A valid first stage must not salvage a poisoned later stage.
      const poisoned = structuredClone(set.stages[0]);
      if (kind.location === "failureCode") poisoned.failureCode = kind.value;
      else poisoned.chapterBalance.violationCode = kind.value;
      set.stages.push(poisoned);
    }
  }
  fs.writeFileSync(target, JSON.stringify(set), { mode: 0o600 });
  return target;
}

/**
 * Drive the REAL runner process against the established boundaries.
 *
 * ONE ownership-aware try/finally covers the SQLite seeding, the
 * prerequisite preparation, both owned listeners and the synthetic grant.
 * The diagnostic and cleanup facts are captured BEFORE the exact owned roots
 * are removed, and the roots themselves are asserted gone AFTER this helper
 * returns.
 */
async function driveRunner({
  diagnostic = "record", producer = "missing", chapter = null, chapterProfile = null,
  productRoot = null,
} = {}) {
  const ownedRoots = [];
  const servers = [];
  let captured = null;
  try {
    const evidenceRoot = makeTempRoot("navia-b6b-binding-evidence-");
    const stageRoot = makeTempRoot("navia-b6b-binding-stage-");
    const mediaTaskRoot = makeTempRoot("navia-b6b-binding-media-");
    ownedRoots.push(evidenceRoot, stageRoot, mediaTaskRoot);
    const dbPath = path.join(mediaTaskRoot, "runtime.sqlite3");
    fs.writeFileSync(dbPath, "");
    const sql = [
      "CREATE TABLE media_source_authority(task_id TEXT, source_identity TEXT, state TEXT, consent_policy_id TEXT, updated_at TEXT);",
      `INSERT INTO media_source_authority VALUES('${TASK_ID}', '${SOURCE_IDENTITY}', 'active', 'bilibili-media-consent/v1', '2026-10-25T00:00:00Z');`,
      "CREATE TABLE media_tasks(task_id TEXT, state TEXT, revision INTEGER);",
      `INSERT INTO media_tasks VALUES('${TASK_ID}', 'ready', 7);`,
    ].join(" ");
    const seeded = spawnSync("sqlite3", [dbPath, sql], { encoding: "utf8" });
    if (seeded.status !== 0) throw new Error(`sqlite3 failed: ${seeded.stderr}`);

    // The OWNED prerequisites of the runner.  The Provider metadata SOURCE
    // is an OWNED file with the genuine metadata-only SQLite fixture of the
    // existing helper: the resolver never falls back to the repository
    // database and no Provider is qualified.
    const prerequisites = createOwnedPrerequisiteState({
      repoRoot,
      environment: process.env,
    });
    ownedRoots.push(prerequisites.root);
    const providerDatabase = prerequisites.database;
    const preparedPython = prerequisites.environment.NAVIA_RUNTIME_PYTHON;

    // The SYNTHETIC cookie file. No real Cookie material is read.
    const cookieFile = path.join(mediaTaskRoot, "synthetic-cookies.txt");
    fs.writeFileSync(
      cookieFile,
      ".bilibili.com\tTRUE\t/\tTRUE\t0\tSESSDATA\tsynthetic-offline-value\n",
      { mode: 0o600 },
    );
    const diagnosticPath = writeOwnedDiagnostic(mediaTaskRoot, diagnostic);
    let chapterPath = null;
    if (chapter !== null) {
      chapterPath = writeOwnedChapterDiagnostic(mediaTaskRoot, chapter);
    }
    if (producer !== "missing") {
      // The EXPECTED side of the consumer is the REAL owner tuple that the
      // EXISTING authenticated acquisition GET returns.  The producer record
      // itself is never the source of its own identity.
      writeOwnedProducerDiagnostic(mediaTaskRoot, producer);
    }
    // The LINK target is a VALID matching record and it is captured BEFORE
    // the runner: the refusal can never be an accident of the parse.  Its
    // ACTUAL BYTES are read again after the run and before the cleanup.
    const linkTargetPath = diagnostic === "link"
      ? path.join(mediaTaskRoot, "linked-valid-diagnostic.json")
      : null;
    const linkTargetBytesBefore = linkTargetPath
      ? fs.readFileSync(linkTargetPath)
      : null;
    const { server, url } = await startDouble({
      mediaTaskRoot,
      bvid: BVID,
      sourceIdentity: SOURCE_IDENTITY
    });
    servers.push(server);
    const requests = [];
    // The display workspace route is an ESTABLISHED boundary: it answers with
    // a workspace that has NO binding.  Every other route is the existing
    // Runtime double.
    // The EXACT owned extension origin of the real issued companion session.
    let ownedOrigin = null;
    const proxy = http.createServer((request, response) => {
      requests.push(`${request.method} ${request.url}`);
      if (request.url.startsWith("/v2/media/tasks/") && request.url.endsWith("/workspace")) {
        response.writeHead(200, { "content-type": "application/json" });
        response.end(JSON.stringify({ ok: true, data: { workspace: WORKSPACE_WITHOUT_BINDING }, error: null }));
        return;
      }
      if (request.method === "GET" && request.url.startsWith("/v1/media/acquisitions/")) {
        // The EXISTING authenticated acquisition GET.  Its ACTUAL contract is
        // enforced here: the real issued companion session and the exact
        // owned extension origin are required, a missing or foreign
        // authentication is refused, and only the owner tuple survives.
        const authorization = request.headers.authorization ?? "";
        const origin = request.headers.origin ?? null;
        if (ownedOrigin === null && typeof origin === "string") ownedOrigin = origin;
        if (authorization !== `Bearer ${COMPANION_SESSION_TOKEN}`) {
          response.writeHead(401, { "content-type": "application/json" });
          response.end(JSON.stringify({ ok: false, data: null, error: { code: "V3_MEDIA_RUNTIME_AUTH_REQUIRED" } }));
          return;
        }
        if (origin !== ownedOrigin) {
          response.writeHead(403, { "content-type": "application/json" });
          response.end(JSON.stringify({ ok: false, data: null, error: { code: "V3_MEDIA_RUNTIME_ORIGIN_MISMATCH" } }));
          return;
        }
        response.writeHead(200, { "content-type": "application/json" });
        response.end(JSON.stringify({
          ok: true,
          data: {
            task: {
              taskId: TASK_ID,
              acquisitionRecordId: PRODUCER_ACQUISITION_ID,
              sourceIdentity: PRODUCER_SOURCE_IDENTITY,
              state: "created",
            },
          },
          error: null,
        }));
        return;
      }
      const upstream = http.request(
        `${url}${request.url}`,
        { method: request.method, headers: request.headers },
        (answer) => {
          response.writeHead(answer.statusCode ?? 502, answer.headers);
          answer.pipe(response);
        }
      );
      upstream.on("error", () => {
        response.writeHead(502, { "content-type": "application/json" });
        response.end("{}");
      });
      request.pipe(upstream);
    });
    await new Promise((resolve) => proxy.listen(0, "127.0.0.1", resolve));
    servers.push(proxy);
    const proxyUrl = `http://127.0.0.1:${proxy.address().port}`;
    const consumed = consumeAuthorization({
      stageRoot,
      authorizationId: `b6b-binding-${Math.random().toString(36).slice(2)}`,
      runId: "b6b-binding-run",
      registrySha256: ACTIVE_REGISTRY_SHA256,
      identities: FROZEN_SIX
    });
    const grant = consumed.grants.find((item) => item.order === "1");
    const completed = await runRunner([
      "--order=1",
      `--bvid=${BVID}`,
      "--run-id=b6b-binding-run",
      `--evidence-root=${evidenceRoot}`,
      `--grant-id=${grant.grantId}`,
      `--authorization-digest=${consumed.digest}`,
      "--display-mode=v2",
      // The EXPLICIT expected private profile: the current dispatch reads
      // the current v2 profile and the historical read is a bounded,
      // explicit mode.
      ...(chapterProfile ? [`--chapter-diagnostic-profile=${chapterProfile}`] : []),
    ], {
      // The OWNED prerequisite roots come FIRST: the Provider metadata
      // SOURCE and the other owned dependencies never fall back to the
      // repository state.
      ...prerequisites.environment,
      // The EXPLICIT synthetic and offline bindings come LAST: they always
      // win over the prepared prerequisite environment.
      NAVIA_B5_STAGE_ROOT: stageRoot,
      NAVIA_B5_TEST_RUNTIME_URL: proxyUrl,
      NAVIA_B5_TEST_DB_PATH: dbPath,
      NAVIA_B5_TEST_MEDIA_TASK_ROOT: mediaTaskRoot,
      ...(chapterPath ? { NAVIA_B5_DIAGNOSTIC_FILE: chapterPath } : {}),
      NAVIA_B5_TEST_NO_BROWSER: "1",
      NAVIA_BILIBILI_COOKIE_FILE: cookieFile,
      NAVIA_WP_B_VISION_PROVIDER_DB: providerDatabase,
      NAVIA_RUNTIME_PYTHON: preparedPython,
      // The OWNED product root of a catalog case: it redirects the ONE
      // shared catalog of the runner and it never changes the repository.
      ...(productRoot ? { NAVIA_B6_SNAPSHOT_ROOT: productRoot } : {}),
    }, { runnerPath, repoRoot });
    const bvidDir = path.join(evidenceRoot, `bvid-1-${BVID}`);
    const failurePath = path.join(bvidDir, "failure-diagnostic.json");
    const failure = fs.existsSync(failurePath)
      ? JSON.parse(fs.readFileSync(failurePath, "utf8"))
      : null;
    // The MACHINE RECEIPT of the run: the chapter diagnostic is
    // published there and nowhere else.
    const receiptPath = path.join(bvidDir, "b5-source-receipt.json");
    const receipt = fs.existsSync(receiptPath)
      ? JSON.parse(fs.readFileSync(receiptPath, "utf8"))
      : null;
    captured = {
      completed,
      failure,
      receipt,
      requests,
      diagnosticPath,
      linkTargetPath,
      linkTargetBytesBefore,
      ownedRoots: [...ownedRoots],
      evidenceRoot,
      stageRoot,
      mediaTaskRoot
    };
  } finally {
    // BOTH owned listeners are closed and the EXACT owned roots are removed.
    for (const server of servers) {
      await new Promise((resolve) => server.close(resolve));
    }
    // The diagnostic and cleanup facts are captured BEFORE the deletion: a
    // deleted record is never required to exist afterwards.
    if (captured) {
      captured.diagnosticPresentBeforeCleanup = fs.existsSync(captured.diagnosticPath);
      // The ACTUAL bytes of the link target are captured BEFORE the
      // deletion: the target is never read through the link and it never
      // changes.
      captured.linkTargetBytesAfter = captured.linkTargetPath
        ? fs.readFileSync(captured.linkTargetPath)
        : null;
    }
    for (const root of ownedRoots) {
      fs.rmSync(root, { recursive: true, force: true });
    }
  }
  return captured;
}

/**
 * The EXPLICIT pinned carrier of ONE Python payload.
 *
 * The pinned `isolated_entry.py` is the reviewed trampoline: it takes ONE
 * envelope with the EXACT keys kind/payload/tail/origArgv and it loads
 * the bound guard itself.  An ALLOWED Node test calls it EXPLICITLY: the
 * Node guard does NOT intercept it, no automatic Node journal exists and
 * nothing here claims an automatic interception.  The real argv, the real
 * flags, the exact envelope and the honest origArgv are asserted here and
 * the child's own identity, exit and termination are returned.
 */
function sha256File(file) {
  try {
    return createHash("sha256").update(fs.readFileSync(file)).digest("hex");
  } catch {
    return null;
  }
}

function guardedCarrierSpawn({
  binding, source, tail = [], env = process.env, stopRequest = null, onRunning = null,
}) {
  assert.ok(binding, "the reviewed parent Node carrier must be bound");
  // The PREPARED interpreter: its LOGICAL path is the bound one and its
  // content identity is the reviewed one.  Its resolved system binary is
  // NOT required to live below the runtime source root.
  assert.equal(sha256File(binding.python), binding.pythonSha256);
  assert.equal(sha256File(binding.carrier), binding.carrierSha256);
  assert.equal(sha256File(binding.guard), binding.guardSha256);
  const argv = ["-I", "-B", binding.carrier, JSON.stringify({
    kind: "code", payload: source, tail,
    origArgv: [binding.python, "-I", "-B", binding.carrier, source, ...tail],
  })];
  const child = spawn(binding.python, argv, { env, stdio: ["ignore", "pipe", "pipe"] });
  // The SAME returned ChildProcess latch: it is registered IMMEDIATELY
  // after the spawn and BEFORE any polling.  The actual terminal
  // notification settles every waiter of this helper and no waiter tail
  // survives the child.
  let terminalState = null;
  let settleTerminal = null;
  const terminal = new Promise((resolve) => { settleTerminal = resolve; });
  const latch = {
    promise: terminal,
    state: () => terminalState,
  };
  let stdout = "";
  let stderr = "";
  const limit = 1_000_000;
  let bounded = false;
  let timedOut = false;
  child.stdout.on("data", (chunk) => {
    if (stdout.length + chunk.length > limit) { bounded = true; return; }
    stdout += chunk;
  });
  child.stderr.on("data", (chunk) => {
    if (stderr.length + chunk.length > limit) { bounded = true; return; }
    stderr += chunk;
  });
  // The ACTUAL hook promise and its settlement: the result object
  // exposes the real promise and the helper joins its own settlement.
  let hookPromise = null;
  let hookSettled = null;
  if (typeof onRunning === "function") {
    // The BOUNDED hook of the running child: it never changes the child's
    // result, it never extends the envelope and it never claims a cleanup.
    let settleHook = null;
    hookSettled = new Promise((resolve) => { settleHook = resolve; });
    Promise.resolve()
      .then(() => {
        hookPromise = onRunning(child, latch);
        child.hookPromise = hookPromise;
        return hookPromise;
      })
      .then((value) => settleHook(value))
      .catch(() => settleHook(null));
  }
  // The DEADLINE of the child: it is terminated and the terminal state is
  // reported instead of waiting forever.
  // The SINGLE 120-second envelope of the helper: the controlled stop is
  // REQUESTED at 110 seconds and the child is settled by 120 seconds.
  // There is no second grace budget and the deadline is never reset.
  const stop = stopRequest ? setTimeout(() => {
    try {
      writeStopRequest(stopRequest);
    } catch {
      // A failed stop request is never a stop: the child is settled by
      // the deadline and the custody stays unknown.
    }
  }, 110_000) : null;
  const deadline = setTimeout(() => {
    timedOut = true;
    // The ROOT kill stays its bound ChildProcess owner: the direct child
    // is the only process this helper signals.  The DETACHED fixture
    // transports are closed by their OWN owners and their custody is the
    // evidence: no guessed pid, no sampled group and no arbitrary signal.
    try { child.kill("SIGKILL"); } catch { /* the child is already gone */ }
    // The inherited pipes must not hold the bounded cleanup open.
    try { child.stdout.destroy(); } catch { /* the stream is already closed */ }
    try { child.stderr.destroy(); } catch { /* the stream is already closed */ }
  }, 120_000);
  return new Promise((resolve) => {
    child.once("error", (error) => {
      clearTimeout(deadline);
      if (stop) clearTimeout(stop);
      terminalState = { kind: "error", code: null, signal: null };
      settleTerminal(terminalState);
      // The REAL hook settlement is joined INSIDE this helper lifecycle
      // and AFTER the terminal latch: no new grace and no reset.
      Promise.resolve(hookSettled).then(() => resolve({
        pid: child.pid, code: null, signal: null, stdout, stderr, argv,
        error, bounded, outcome: "spawn-error", hookPromise,
      }));
    });
    child.once("close", (code, signal) => {
      clearTimeout(deadline);
      if (stop) clearTimeout(stop);
      terminalState = { kind: "close", code, signal };
      settleTerminal(terminalState);
      // The REAL hook settlement is joined INSIDE this helper lifecycle
      // and AFTER the terminal latch: no new grace and no reset.
      Promise.resolve(hookSettled).then(() => resolve({
        pid: child.pid, code, signal, stdout, stderr, argv, error: null, bounded,
        outcome: timedOut
          ? "timeout"
          : (bounded ? "bounded-capture" : (code === 0 ? "exit" : "failed-exit")),
        hookPromise,
      }));
    });
  });
}

/**
 * The ownership facts of ONE owned location.
 *
 * The requested LEAF is classified SEPARATELY from its parent
 * DIRECTORIES: a database leaf may be absent or an actual regular file
 * and a root leaf may be absent or an actual directory, while EVERY
 * existing parent component must be a real directory and never a link.
 *
 * The walk is LSTAT based: a dangling link, a wrong-type leaf, a
 * wrong-type ancestor, a path outside the bound root and an unreadable
 * state are REFUSED and never read as a fresh absence.  The lexical
 * containment is unchanged.
 */
function ownedLocationFacts(target, ownedRoot, kind) {
  const lexical = path.resolve(target);
  const insideOwned = lexical.startsWith(path.resolve(ownedRoot) + path.sep);
  const problems = [];
  const leaf = { path: lexical, present: false, kind: "missing", link: false };
  const ancestors = [];
  const components = [];
  let cursor = lexical;
  while (true) {
    components.push(cursor);
    const parent = path.dirname(cursor);
    if (parent === cursor) break;
    cursor = parent;
  }
  for (const [index, component] of components.entries()) {
    let status = null;
    try {
      status = fs.lstatSync(component);
    } catch (error) {
      if (error && error.code === "ENOENT") {
        if (index === 0) continue;
        problems.push(`missing_ancestor:${component}`);
        break;
      }
      problems.push(`unreadable:${component}`);
      break;
    }
    const link = status.isSymbolicLink();
    const directory = status.isDirectory();
    const file = status.isFile();
    if (index === 0) {
      leaf.present = true;
      leaf.link = link;
      leaf.kind = link ? "link" : directory ? "directory" : file ? "file" : "other";
      if (link) problems.push(`linked_leaf:${component}`);
      else if (kind === "file" && !file) problems.push(`wrong_leaf_type:${component}`);
      else if (kind === "directory" && !directory) problems.push(`wrong_leaf_type:${component}`);
      continue;
    }
    ancestors.push({ path: component, link, directory });
    if (link) problems.push(`linked_ancestor:${component}`);
    else if (!directory) problems.push(`ancestor_not_a_directory:${component}`);
  }
  return { lexical, insideOwned, leaf, ancestors, problems };
}

/**
 * The PRIVATE attempt scope of ONE bounded attempt.
 *
 * The scope is a FRESH 0700 directory under the already bound owned root.
 * It carries the attempt, the run and the input binding of the attempt and
 * NOTHING else: no credential, no raw argv, no path and no content.
 */
function createAttemptScope(ownedRoot, attemptId, runId, inputBindingSha256) {
  const scope = path.join(path.resolve(ownedRoot), "s5-custody", attemptId);
  fs.mkdirSync(scope, { recursive: true, mode: 0o700 });
  fs.chmodSync(scope, 0o700);
  return { scope, attemptId, runId, inputBindingSha256 };
}

/**
 * The FRESH exclusive mutable state of ONE bounded case.
 *
 * The work root is a SEPARATE child of the attempt scope: the custody,
 * result and final records remain its SIBLINGS and are never deleted as
 * work.  Only the DB PARENTS and the directories are created: no DB
 * content is ever authored, no prior Provider metadata is copied and no
 * model or tool root is touched.
 */
function prepareCaseMutableState(scope) {
  const work = path.join(scope, "work");
  const runtimeParent = path.join(work, "runtime");
  const providerParent = path.join(work, "provider");
  const map = {
    NAVIA_DB_PATH: path.join(runtimeParent, "navia.sqlite3"),
    NAVIA_VISION_PROVIDER_DB_PATH: path.join(providerParent, "vision-provider.sqlite3"),
    NAVIA_WP_B_VISION_PROVIDER_DB: path.join(providerParent, "vision-provider.sqlite3"),
    NAVIA_MEDIA_TASK_ROOT: path.join(work, "media-task"),
    NAVIA_MEDIA_DOWNLOAD_CACHE_ROOT: path.join(work, "download-cache"),
    NAVIA_MEDIA_ASR_TASK_ROOT: path.join(work, "asr-task"),
    NAVIA_ASR_TASK_ROOT: path.join(work, "asr-task"),
  };
  for (const directory of [
    runtimeParent,
    providerParent,
    map.NAVIA_MEDIA_TASK_ROOT,
    map.NAVIA_MEDIA_DOWNLOAD_CACHE_ROOT,
    map.NAVIA_MEDIA_ASR_TASK_ROOT,
  ]) {
    fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  }
  return { work, map };
}

/**
 * The ACTUAL early-exit payload of the SAME pinned carrier.
 *
 * The child really exits nonzero BEFORE any fixture transport and before
 * any handoff: it is the actual early refusal of the carrier itself and
 * never an abrupt pre-handoff kill.
 */
function earlyExitPayload() {
  return [
    "import sys",
    "print(\"navia-b6b-s5-early-exit\", flush=True)",
    "raise SystemExit(3)",
  ].join("\n");
}

/**
 * Wait for the REAL custody birth of ONE attempt.
 *
 * The birth is the ACTUAL published spawn of an owned resource: the
 * controlled stop is requested only after it exists, so it is never a
 * pre-handoff fault.
 */
function waitForCustodyBirth(scope, attempt, latch) {
  return new Promise((resolve) => {
    const timer = setInterval(() => {
      const records = readCustody(scope);
      if (records) {
        for (const record of records) {
          if (record.event !== "spawned") continue;
          if (record.attemptId !== attempt.attemptId) continue;
          if (record.runId !== attempt.runId) continue;
          clearInterval(timer);
          resolve(true);
          return;
        }
      }
    }, 50);
    // The SAME ChildProcess terminal latch settles the waiter: the
    // polling timer is cleared, NO birth is ever invented and no waiter
    // tail survives the child.
    latch.promise.then(() => {
      clearInterval(timer);
      resolve(false);
    });
  });
}

/**
 * The REAL payload of the readiness composition.
 *
 * It runs the EXISTING readiness composition with the real dependency and
 * model managers and the real task/acquisition context, and it reports the
 * ACTUAL kernel startup facts and the ACTUAL delegation facts of the known
 * downloader-tool spawns.
 */
function readinessPayload(binding, controlledStop, map, work) {
  const route = controlledStop ? "readiness-stop" : "readiness";
  return [
    "import hashlib, json, os, sys, tempfile",
    "from pathlib import Path",
    `sys.path.insert(0, ${JSON.stringify(binding.runtimeRoot)})`,
    `sys.path.insert(0, ${JSON.stringify(path.join(binding.runtimeRoot, "tests"))})`,
    "import binding_acquisition_fixture as fixture",
    // The EXPLICIT synthetic session prerequisites of the REAL session
    // and configuration owner.  ONLY these two values are set: the bound
    // roots and the owned assets are never replaced, no host value is
    // read and no vault or Cookie is touched.
    "os.environ[\"NAVIA_LOCAL_FILES_TOKEN\"] = fixture.SYNTHETIC_MASTER_TOKEN",
    "os.environ[\"NAVIA_LOCAL_FILES_EXTENSION_ID\"] = fixture.SYNTHETIC_EXTENSION_ID",
    // The FRESH exclusive mutable state of THIS case is bound BEFORE the
    // application is imported: the REAL session, configuration and
    // credential owners consume it.  The two Provider aliases and the two
    // ASR-task aliases are the SAME fresh path.
    `os.environ["NAVIA_DB_PATH"] = ${JSON.stringify(map.NAVIA_DB_PATH)}`,
    `os.environ["NAVIA_VISION_PROVIDER_DB_PATH"] = ${JSON.stringify(map.NAVIA_VISION_PROVIDER_DB_PATH)}`,
    `os.environ["NAVIA_WP_B_VISION_PROVIDER_DB"] = ${JSON.stringify(map.NAVIA_WP_B_VISION_PROVIDER_DB)}`,
    `os.environ["NAVIA_MEDIA_TASK_ROOT"] = ${JSON.stringify(map.NAVIA_MEDIA_TASK_ROOT)}`,
    `os.environ["NAVIA_MEDIA_DOWNLOAD_CACHE_ROOT"] = ${JSON.stringify(map.NAVIA_MEDIA_DOWNLOAD_CACHE_ROOT)}`,
    `os.environ["NAVIA_MEDIA_ASR_TASK_ROOT"] = ${JSON.stringify(map.NAVIA_MEDIA_ASR_TASK_ROOT)}`,
    `os.environ["NAVIA_ASR_TASK_ROOT"] = ${JSON.stringify(map.NAVIA_ASR_TASK_ROOT)}`,
    "bound_roots = {",
    "    \"NAVIA_DB_PATH\": os.environ.get(\"NAVIA_DB_PATH\"),",
    "    \"NAVIA_VISION_PROVIDER_DB_PATH\": os.environ.get(\"NAVIA_VISION_PROVIDER_DB_PATH\"),",
    "    \"NAVIA_WP_B_VISION_PROVIDER_DB\": os.environ.get(\"NAVIA_WP_B_VISION_PROVIDER_DB\"),",
    "    \"NAVIA_MEDIA_TASK_ROOT\": os.environ.get(\"NAVIA_MEDIA_TASK_ROOT\"),",
    "    \"NAVIA_MEDIA_DOWNLOAD_CACHE_ROOT\": os.environ.get(\"NAVIA_MEDIA_DOWNLOAD_CACHE_ROOT\"),",
    "    \"NAVIA_MEDIA_ASR_TASK_ROOT\": os.environ.get(\"NAVIA_MEDIA_ASR_TASK_ROOT\"),",
    "    \"NAVIA_ASR_TASK_ROOT\": os.environ.get(\"NAVIA_ASR_TASK_ROOT\"),",
    "}",
    // The SAME known mutable work of THIS case: the ORIGINAL fixture
    // finality removes it before the closed scope and no separate
    // temporary allocation ever exists.
    `route = fixture.child_drive(${JSON.stringify(route)}, work=Path(${JSON.stringify(work)}))`,
    "effective_roots = {",
    "    \"NAVIA_DB_PATH\": os.environ.get(\"NAVIA_DB_PATH\"),",
    "    \"NAVIA_VISION_PROVIDER_DB_PATH\": os.environ.get(\"NAVIA_VISION_PROVIDER_DB_PATH\"),",
    "    \"NAVIA_WP_B_VISION_PROVIDER_DB\": os.environ.get(\"NAVIA_WP_B_VISION_PROVIDER_DB\"),",
    "    \"NAVIA_MEDIA_TASK_ROOT\": os.environ.get(\"NAVIA_MEDIA_TASK_ROOT\"),",
    "    \"NAVIA_MEDIA_DOWNLOAD_CACHE_ROOT\": os.environ.get(\"NAVIA_MEDIA_DOWNLOAD_CACHE_ROOT\"),",
    "    \"NAVIA_MEDIA_ASR_TASK_ROOT\": os.environ.get(\"NAVIA_MEDIA_ASR_TASK_ROOT\"),",
    "    \"NAVIA_ASR_TASK_ROOT\": os.environ.get(\"NAVIA_ASR_TASK_ROOT\"),",
    "}",
    "app = sys.modules[\"navia_runtime.app\"]",
    "def digest(path):",
    "    return hashlib.sha256(Path(path).read_bytes()).hexdigest()",
    "def descendants():",
    "    table = {}",
    "    for entry in os.listdir(\"/proc\"):",
    "        if not entry.isdigit():",
    "            continue",
    "        try:",
    "            fields = Path(\"/proc/\" + entry + \"/stat\").read_text().split(\") \", 1)[1].split()",
    "            table[int(entry)] = int(fields[1])",
    "        except Exception:",
    "            continue",
    "    found = set()",
    "    changed = True",
    "    while changed:",
    "        changed = False",
    "        for pid, ppid in table.items():",
    "            if pid == os.getpid() or pid in found:",
    "                continue",
    "            if ppid == os.getpid() or ppid in found:",
    "                found.add(pid)",
    "                changed = True",
    "    return sorted(found)",
    "print(json.dumps({",
    '    "dependencyStates": [',
    '        {"dependencyId": entry.dependency_id, "state": entry.state,',
    '         "failureCode": entry.failure_code}',
    "        for entry in app.media_dependency_manager.dependency_states()",
    "    ],",
    '    "coordinatorContext": route.get("coordinatorContext"),',
    '    "routeStages": route.get("stages"),',
    '    "executeRefusal": route.get("executeRefusal"),',
    '    "materializeRefusal": route.get("materializeRefusal"),',
    '    "sourceDocumentCount": len(route.get("sourceDocumentDigests") or {}),',
    '    "workspaceBindingPresent": (route.get("workspace") or {}).get("bindingPresent"),',
    '    "producerStages": (route.get("sourceProducerDiagnostic") or {}).get("stages"),',
    '    "downloaderToolSpawns": route.get("downloaderToolSpawns"),',
    '    "attemptFinality": route.get("attemptFinality"),',
    '    "boundRoots": bound_roots,',
    '    "effectiveRoots": effective_roots,',
    '    "cmdline": [item.decode("utf-8", "replace") for item in Path("/proc/self/cmdline").read_bytes().split(b"\\0") if item],',
    '    "executable": os.path.realpath(sys.executable),',
    '    "interpreterDigest": digest(sys.executable),',
    '    "appDigest": digest(app.__file__),',
    '    "fixtureDigest": digest(fixture.__file__),',
    '    "descendants": descendants(),',
    "}))",
  ].join("\n");
}

/**
 * Write the Node-owned ATOMIC stop request of ONE attempt.
 *
 * The request carries the EXACT keys and it is written only into the bound
 * scope of THIS attempt.  A foreign or a malformed request is never a
 * stop.
 */
function writeStopRequest(request) {
  const target = path.join(request.scope, "owner-stop.json");
  if (fs.existsSync(target)) {
    // The EXACT stop request is written ONCE.
    return;
  }
  const temporary = `${target}.partial`;
  fs.writeFileSync(temporary, `${JSON.stringify({
    schemaVersion: "navia-s5-stop/v1",
    attemptId: request.attemptId,
    runId: request.runId,
    inputBindingSha256: request.inputBindingSha256,
    requested: true,
  })}\n`, { mode: 0o600 });
  fs.renameSync(temporary, target);
}

/**
 * The PRIVATE custody records of ONE attempt.
 *
 * A missing or an unreadable custody is NEVER an empty closed custody.
 */
function readCustody(scope) {
  let bytes;
  try {
    bytes = fs.readFileSync(path.join(scope, "owner-custody.jsonl"));
  } catch {
    return null;
  }
  const records = [];
  for (const line of bytes.toString("utf8").split("\n")) {
    if (!line.trim()) continue;
    try {
      // The STRICT duplicate-rejecting reader parses every record: a
      // document with a duplicated key is refused BEFORE its keys are
      // compared and it is never repaired.
      records.push(parseStrictJson(line));
    } catch {
      return null;
    }
  }
  return records;
}

/**
 * The PRIVATE atomic stop acknowledgement of ONE attempt.
 */
function readStopAck(scope) {
  try {
    return parseStrictJson(fs.readFileSync(path.join(scope, "owner-stop-ack.json")));
  } catch {
    return null;
  }
}

/**
 * The PRIVATE final qualification of ONE attempt.
 */
function readFinalQualification(scope) {
  try {
    return parseStrictJson(fs.readFileSync(path.join(scope, "owner-final.json")));
  } catch {
    return null;
  }
}

const CUSTODY_KEYS = [
  "attemptId", "cleanupState", "event", "identity", "inputBindingSha256",
  "originalExitCode", "owner", "reason", "runId", "schemaVersion", "sequence",
].sort();
const CUSTODY_EVENTS = new Set(["scope_opened", "spawned", "terminal", "scope_closed"]);
const CUSTODY_SCOPE_OWNERS = new Set(["scope"]);
const CUSTODY_RESOURCE_OWNERS = new Set(["fixture_transport", "downloader_tool"]);
const CUSTODY_STATES = new Set(["pending", "closed", "failed", "unknown"]);
const CUSTODY_REASONS = new Set([
  "none", "identity_unreadable", "custody_missing", "custody_invalid",
  "cleanup_failed", "forced_before_closeout",
]);
const CUSTODY_IDENTITY_KEYS = ["pgid", "pid", "startToken"].sort();

/**
 * Reconcile the custody of ONE attempt against the EXACT schema.
 *
 * The scope is reconciled closed ONLY when it was opened once, every birth
 * has exactly one real terminal with the SAME identity and the scope
 * itself closed with its real state.  Anything else is a failure or an
 * unknown: a missing state is never defaulted to closed.
 */
function reconcileCustody(records, attempt) {
  const refused = (reason, extra = {}) => ({
    reconciled: false, reason, births: 0, terminals: 0, ...extra,
  });
  if (!records || records.length === 0) return refused("custody_missing");
  const births = new Map();
  const birthOwners = new Map();
  const terminals = new Map();
  let scopeOpened = 0;
  let scopeClosed = 0;
  for (const [index, record] of records.entries()) {
    if (JSON.stringify(Object.keys(record).sort()) !== JSON.stringify(CUSTODY_KEYS)) {
      return refused("custody_invalid");
    }
    if (record.schemaVersion !== "navia-s5-owner-custody/v1") return refused("custody_invalid");
    if (record.sequence !== index) return refused("custody_invalid");
    if (record.attemptId !== attempt.attemptId || record.runId !== attempt.runId) {
      return refused("custody_invalid");
    }
    if (record.inputBindingSha256 !== attempt.inputBindingSha256) return refused("custody_invalid");
    if (!CUSTODY_EVENTS.has(record.event)) {
      return refused("custody_invalid");
    }
    if (!CUSTODY_STATES.has(record.cleanupState) || !CUSTODY_REASONS.has(record.reason)) {
      return refused("custody_invalid");
    }
    if (record.event === "scope_opened" || record.event === "scope_closed") {
      // A scope event carries the SCOPE owner, a null identity and it
      // happens ONCE: the opening is the FIRST record and the closing is
      // the LAST one.  An interior scope event is never a scope.
      if (!CUSTODY_SCOPE_OWNERS.has(record.owner)) return refused("custody_invalid");
      if (record.identity !== null) return refused("custody_invalid");
      if (record.originalExitCode !== null) return refused("custody_invalid");
      if (record.event === "scope_opened") {
        scopeOpened += 1;
        if (scopeOpened > 1 || index !== 0) return refused("custody_invalid");
      } else {
        scopeClosed += 1;
        if (scopeClosed > 1 || index !== records.length - 1) return refused("custody_invalid");
      }
      continue;
    }
    if (!CUSTODY_RESOURCE_OWNERS.has(record.owner)) return refused("custody_invalid");
    const identity = record.identity;
    if (!identity || typeof identity !== "object") return refused("custody_invalid");
    if (JSON.stringify(Object.keys(identity).sort()) !== JSON.stringify(CUSTODY_IDENTITY_KEYS)) {
      return refused("custody_invalid");
    }
    if (!Number.isInteger(identity.pid) || identity.pid <= 0) return refused("custody_invalid");
    if (!Number.isInteger(identity.pgid) || identity.pgid <= 0) return refused("custody_invalid");
    if (identity.startToken !== null && !/^(0|[1-9][0-9]*)$/.test(String(identity.startToken))) {
      return refused("custody_invalid");
    }
    if (record.event === "spawned") {
      if (births.has(identity.pid)) return refused("custody_invalid");
      births.set(identity.pid, identity);
      birthOwners.set(identity.pid, record.owner);
      continue;
    }
    // A terminal repeats the SAME captured identity and it happens ONCE.
    const birth = births.get(identity.pid);
    if (!birth || terminals.has(identity.pid)) return refused("custody_invalid");
    if (birth.pgid !== identity.pgid || birth.startToken !== identity.startToken) {
      return refused("custody_invalid");
    }
    // The terminal carries the OWNER of its birth.
    if (birthOwners.get(identity.pid) !== record.owner) return refused("custody_invalid");
    terminals.set(identity.pid, record);
  }
  if (scopeOpened !== 1 || scopeClosed !== 1) return refused("custody_invalid");
  const last = records[records.length - 1];
  if (terminals.size !== births.size) {
    // A birth without its terminal closeout: the custody is NOT closed.
    return {
      reconciled: false, reason: "forced_before_closeout", births: births.size, terminals: terminals.size,
    };
  }
  for (const [pid, record] of terminals) {
    const birth = births.get(pid);
    // A terminal qualifies closed ONLY with a KNOWN canonical start
    // token, a REAL integer exit, the closed state and the none reason.
    const qualified = record.cleanupState === "closed" && record.reason === "none"
      && Number.isInteger(record.originalExitCode)
      && typeof birth.startToken === "string"
      && /^(0|[1-9][0-9]*)$/.test(birth.startToken);
    if (!qualified) {
      return {
        reconciled: false, reason: "terminal_not_closed", births: births.size, terminals: terminals.size,
      };
    }
  }
  if (last.cleanupState !== "closed" || last.reason !== "none") {
    return {
      reconciled: false, reason: last.reason, births: births.size, terminals: terminals.size,
    };
  }
  return {
    reconciled: true, reason: "none", births: births.size, terminals: terminals.size,
  };
}

/**
 * Admit the atomic stop acknowledgement of ONE attempt.
 *
 * The task binding is EXACT and it is UNCONDITIONALLY equal to the same
 * returned actual coordinator context.  A null event is allowed ONLY
 * before a task exists: an HTTP 409 and a terminal cancel return are
 * never a cleanup proof.
 */
function admitStopAck(ack, attempt, coordinatorContext) {
  const refused = (reason) => ({ admitted: false, reason });
  if (!ack) return refused("ack_missing");
  if (ack.schemaVersion !== "navia-s5-stop-ack/v1") return refused("ack_invalid");
  if (ack.attemptId !== attempt.attemptId || ack.runId !== attempt.runId) {
    return refused("ack_invalid");
  }
  if (ack.inputBindingSha256 !== attempt.inputBindingSha256) return refused("ack_invalid");
  if (!["before_task", "executing_acquisition", "after_acquisition", "route_finished"]
    .includes(ack.phase)) return refused("ack_invalid");
  if (typeof ack.callbackRegisteredBeforeExecution !== "boolean") return refused("ack_invalid");
  if (typeof ack.stopRequested !== "boolean") return refused("ack_invalid");
  if (typeof ack.stopThreadJoined !== "boolean") return refused("ack_invalid");
  if (ack.eventSet !== null && typeof ack.eventSet !== "boolean") return refused("ack_invalid");
  if (ack.stopReason !== null && typeof ack.stopReason !== "string") return refused("ack_invalid");
  const binding = ack.taskBinding;
  if (binding === null) {
    // No task exists: a null event is the only admitted value.  A REAL
    // task never waives its tuple: the null helper semantics never
    // admit an S5 route.
    if (ack.eventSet !== null) return refused("ack_invalid");
    if (coordinatorContext) return refused("ack_unbound");
    return { admitted: true, reason: "none" };
  }
  if (typeof binding !== "object" || Array.isArray(binding)) return refused("ack_invalid");
  if (JSON.stringify(Object.keys(binding).sort()) !== JSON.stringify([
    "acquisitionRecordId", "dependencyGeneration", "sourceIdentity", "taskId",
  ].sort())) return refused("ack_invalid");
  for (const key of ["taskId", "sourceIdentity", "acquisitionRecordId", "dependencyGeneration"]) {
    if (typeof binding[key] !== "string" || !binding[key]) return refused("ack_invalid");
  }
  if (!coordinatorContext) return refused("ack_unbound");
  if (binding.taskId !== coordinatorContext.taskId) return refused("ack_mismatch");
  if (binding.acquisitionRecordId !== coordinatorContext.acquisitionRecordId) {
    return refused("ack_mismatch");
  }
  if (binding.dependencyGeneration !== coordinatorContext.dependencyGeneration) {
    return refused("ack_mismatch");
  }
  if (binding.sourceIdentity !== coordinatorContext.sourceIdentity) return refused("ack_mismatch");
  if (typeof ack.eventSet !== "boolean") return refused("ack_invalid");
  return { admitted: true, reason: "none" };
}

/**
 * Admit the FINAL qualification of ONE attempt.
 *
 * The parent requires BOTH the raw custody reconciliation AND the child's
 * ACTUAL final qualification facts after the final writes: a readable
 * closed scope and a pre-write in-memory success object are not enough.
 */
function admitFinalQualification(final, attempt, reconciled) {
  const refused = (reason) => ({ admitted: false, reason });
  if (!final) return refused("final_missing");
  if (final.schemaVersion !== "navia-s5-final-qualification/v1") return refused("final_invalid");
  if (final.attemptId !== attempt.attemptId || final.runId !== attempt.runId) {
    return refused("final_invalid");
  }
  if (final.inputBindingSha256 !== attempt.inputBindingSha256) return refused("final_invalid");
  if (final.resultPersisted !== true) return refused("result_not_persisted");
  if (final.workRootRemoved !== true) return refused("work_root_not_removed");
  if (final.ackWritten !== true) return refused("ack_missing");
  if (final.custodyState !== "closed" || final.custodyReason !== "none") {
    return refused("custody_not_closed");
  }
  if (final.custodyFailure !== null) return refused("custody_latched");
  if (final.birthCount !== reconciled.births) return refused("final_mismatch");
  if (final.terminalCount !== reconciled.terminals) return refused("final_mismatch");
  if (final.qualifiedTerminals !== final.terminalCount) return refused("final_mismatch");
  if (final.unclosedBirths !== 0) return refused("final_mismatch");
  return { admitted: true, reason: "none" };
}

/**
 * The REAL readiness composition through the EXPLICIT pinned carrier.
 *
 * The SAME route and the SAME owners serve the normal composition and the
 * controlled stop: only the EXISTING synthetic transport wait boundary and
 * the ONE stop request differ.  No new private tool and no new framework
 * is involved.
 */
async function runReadinessComposition({ controlledStop = false, earlyExit = false } = {}) {
  const readinessRoot = process.env.NAVIA_TEST_PREFLIGHT_ASR_ROOT;
  assert.ok(readinessRoot, "the required S5 readiness domain needs the verified owned readiness assets");
  assert.ok(fs.existsSync(readinessRoot), "the owned readiness assets must exist");
  const binding = JSON.parse(process.env.NAVIA_OPERATOR_NODE_BINDING ?? "null");
  assert.ok(binding, "the reviewed parent Node carrier must be bound");
  const ownedRoot = path.resolve(binding.ownedRoot);
  // The OWNED locations are proved LEXICALLY and by their ACTUAL existing
  // ancestors.  A fresh absent leaf is allowed and its ownership is still
  // proved: it is never skipped.
  // All THREE expected environment bindings are REQUIRED: a missing value
  // is never skipped.
  for (const binding of [
    { name: "NAVIA_DB_PATH", kind: "file" },
    { name: "NAVIA_MEDIA_TASK_ROOT", kind: "directory" },
    { name: "NAVIA_ASR_ROOT", kind: "directory" },
  ]) {
    const { name, kind } = binding;
    const value = process.env[name];
    assert.ok(value, `${name} must be bound`);
    const facts = ownedLocationFacts(value, ownedRoot, kind);
    assert.equal(facts.insideOwned, true, `${name} must be lexically owned`);
    assert.deepEqual(facts.problems, [], `${name} must be an owned location: ${facts.problems.join(",")}`);
  }
  const caseName = earlyExit ? "early-exit" : controlledStop ? "stopped" : "normal";
  const attemptId = `s5-${caseName}-${process.pid}-${Date.now().toString(36)}`;
  const attemptRunId = String(binding.runId || "b6b-s5-run")
    .replace(/[^A-Za-z0-9_.:-]/g, "-")
    .slice(0, 96);
  const attempt = createAttemptScope(ownedRoot, attemptId, attemptRunId, "");
  // The FRESH exclusive mutable state of THIS case: a SEPARATE child of
  // the attempt scope, so the custody files remain its siblings.
  const mutable = prepareCaseMutableState(attempt.scope);
  // The parent fixes and TYPED/NO-LINK/CONTAINMENT validates the known
  // work and the five-path map BEFORE the spawn: only the DB parents and
  // the directories exist and no DB content is authored.
  for (const [name, kind] of [
    ["NAVIA_DB_PATH", "file"],
    ["NAVIA_VISION_PROVIDER_DB_PATH", "file"],
    ["NAVIA_WP_B_VISION_PROVIDER_DB", "file"],
    ["NAVIA_MEDIA_TASK_ROOT", "directory"],
    ["NAVIA_MEDIA_DOWNLOAD_CACHE_ROOT", "directory"],
    ["NAVIA_MEDIA_ASR_TASK_ROOT", "directory"],
    ["NAVIA_ASR_TASK_ROOT", "directory"],
  ]) {
    const facts = ownedLocationFacts(mutable.map[name], ownedRoot, kind);
    assert.equal(facts.insideOwned, true, `${name} must be lexically owned`);
    assert.deepEqual(facts.problems, [], `${name} must be an owned location: ${facts.problems.join(",")}`);
  }
  const source = earlyExit
    ? earlyExitPayload()
    : readinessPayload(binding, controlledStop, mutable.map, mutable.work);
  const inputBindingSha256 = createHash("sha256").update(JSON.stringify({
    payload: source,
    mutableRoots: mutable.map,
    pythonSha256: binding.pythonSha256,
    carrierSha256: binding.carrierSha256,
    guardSha256: binding.guardSha256,
    appSha256: binding.appSha256,
    fixtureSha256: sha256File(
      path.join(repoRoot, "services/local-runtime/tests/binding_acquisition_fixture.py"),
    ),
  })).digest("hex");
  // The PATHS are determined BEFORE the hash and the scope path never
  // depends on it: there is no self-hash and no path cycle.
  attempt.inputBindingSha256 = inputBindingSha256;
  // The scope is INSIDE the bound operator root: an absolute and real path
  // outside the bound root is never admitted.
  assert.ok(attempt.scope.startsWith(ownedRoot + path.sep), attempt.scope);
  // The hook state is the ACTUAL settlement of the birth waiter: it is
  // never an assigned intent and it never guesses a wall clock.
  const hookState = { settled: false, born: false, stopWritten: false, terminal: null };
  const onRunning = controlledStop ? async (child, latch) => {
    // The controlled stop is requested ONCE and only AFTER the real birth
    // is published: it is never a pre-handoff fault.
    const born = await waitForCustodyBirth(attempt.scope, attempt, latch);
    hookState.settled = true;
    hookState.born = born;
    hookState.terminal = latch.state();
    if (!born) return;
    // The SAME ChildProcess latch is checked BEFORE the stop write: no
    // request is ever written after the exit.
    if (latch.state() !== null) return;
    writeStopRequest(attempt);
    hookState.stopWritten = true;
  } : null;
  const child = await guardedCarrierSpawn({
    binding,
    source,
    env: {
      ...process.env,
      ...mutable.map,
      NAVIA_TEST_S5_CUSTODY_ROOT: attempt.scope,
      NAVIA_TEST_S5_OWNED_ROOT: ownedRoot,
      NAVIA_TEST_S5_ATTEMPT_ID: attempt.attemptId,
      NAVIA_TEST_S5_RUN_ID: attempt.runId,
      NAVIA_TEST_S5_INPUT_BINDING_SHA256: attempt.inputBindingSha256,
    },
    stopRequest: attempt,
    onRunning,
  });
  let facts = null;
  const lines = child.stdout.trim().split("\n").filter((line) => line.trim());
  if (lines.length) {
    try {
      facts = JSON.parse(lines[lines.length - 1]);
    } catch {
      facts = null;
    }
  }
  // The EXACT work of THIS case: the ORIGINAL fixture finality removes it
  // BEFORE the closed scope for the normal and the stopped case, and the
  // parent NEVER repairs that proof.  A parent cleanup is allowed ONLY
  // for the explicit no-fixture early exit and only AFTER the same child
  // really terminated.
  let parentCleanup = "none";
  if (earlyExit) {
    const confirmedEarlyExit = child.error === null
      && child.outcome === "failed-exit"
      && child.code === 3
      && child.signal === null;
    if (confirmedEarlyExit) {
      fs.rmSync(mutable.work, { recursive: true, force: true });
      parentCleanup = "removed-after-termination";
    } else {
      parentCleanup = "skipped-unconfirmed-child";
    }
  }
  const workRemoved = !fs.existsSync(mutable.work);
  const reported = facts ? (facts.effectiveRoots || facts.boundRoots || null) : null;
  const rootsMatch = reported
    ? Object.entries(mutable.map).every(([name, value]) => reported[name] === value)
    : null;
  const aliasesMatch = reported
    ? reported.NAVIA_VISION_PROVIDER_DB_PATH === reported.NAVIA_WP_B_VISION_PROVIDER_DB
      && reported.NAVIA_MEDIA_ASR_TASK_ROOT === reported.NAVIA_ASR_TASK_ROOT
    : null;
  return {
    binding,
    source,
    attempt,
    child,
    facts,
    hookState,
    mutable,
    parentCleanup,
    workRemoved,
    rootsMatch,
    aliasesMatch,
    reconciled: reconcileCustody(readCustody(attempt.scope), attempt),
    final: readFinalQualification(attempt.scope),
    ack: readStopAck(attempt.scope),
  };
}

test("S5: the real readiness composition runs through the EXPLICIT pinned carrier", async () => {
  const run = await runReadinessComposition();
  const { binding, source, attempt, child, facts } = run;
  const { reconciled, final, ack } = run;
  // The lifecycle is classified ONCE: a spawn error, a bounded capture, a
  // timeout and an exit are four different outcomes.
  assert.equal(child.error, null, `the carrier must start: ${child.error}`);
  assert.equal(child.outcome, "exit", `the carrier must exit cleanly: ${child.stderr}`);
  assert.equal(child.code, 0);
  assert.equal(child.signal, null);
  assert.equal(child.bounded, false, "the capture must not be bounded or truncated");
  // The REAL argv and flags of the invocation.
  assert.deepEqual(child.argv.slice(0, 3), ["-I", "-B", binding.carrier]);
  const envelope = JSON.parse(child.argv[3]);
  assert.deepEqual(Object.keys(envelope).sort(), ["kind", "origArgv", "payload", "tail"]);
  assert.equal(envelope.kind, "code");
  assert.equal(envelope.payload, source);
  assert.deepEqual(envelope.tail, []);
  assert.deepEqual(
    envelope.origArgv.slice(0, 4),
    [binding.python, "-I", "-B", binding.carrier],
  );
  // The KERNEL's own argv of the child: the EXACT envelope and payload,
  // not the first four entries and not the child's own logical argv.
  assert.ok(Array.isArray(facts.cmdline), JSON.stringify(facts.cmdline));
  assert.equal(facts.cmdline.length, 5);
  assert.equal(facts.cmdline[0], binding.python);
  assert.equal(facts.cmdline[1], "-I");
  assert.equal(facts.cmdline[2], "-B");
  assert.equal(facts.cmdline[3], binding.carrier);
  assert.equal(facts.cmdline[4], child.argv[3]);
  assert.equal(JSON.parse(facts.cmdline[4]).payload, source);
  // The reported executable is the PREPARED one and its bytes are the bound
  // ones.
  assert.equal(facts.executable, fs.realpathSync(binding.python));
  assert.equal(facts.interpreterDigest, binding.pythonSha256);
  // The EXECUTED source is bound by its digest.
  assert.equal(
    facts.appDigest,
    sha256File(path.join(repoRoot, "services/local-runtime/navia_runtime/app.py")),
    "the executed app source must be the frozen one",
  );
  assert.equal(
    facts.fixtureDigest,
    sha256File(path.join(repoRoot, "services/local-runtime/tests/binding_acquisition_fixture.py")),
    "the executed fixture source must be the frozen one",
  );
  // The REAL dependency and model managers: every dependency is ready and
  // the ASR availability is never authored.
  assert.ok(facts.dependencyStates.length > 0);
  for (const entry of facts.dependencyStates) {
    assert.equal(entry.state, "ready", JSON.stringify(entry));
    assert.equal(entry.failureCode, null, JSON.stringify(entry));
  }
  // The REAL task/acquisition context of the readiness composition.
  assert.ok(facts.coordinatorContext, JSON.stringify(facts.coordinatorContext));
  assert.ok(facts.coordinatorContext.acquisitionRecordId);
  assert.ok(facts.coordinatorContext.dependencyGeneration);
  // The REAL durable source and the INDEPENDENT reader of that source.
  assert.equal(facts.sourceDocumentCount > 0, true, JSON.stringify(facts));
  assert.equal(facts.workspaceBindingPresent, true, JSON.stringify(facts));
  // The ATTEMPT custody of the DETACHED fixture transports: the scope was
  // opened once, every birth has exactly one real terminal with the SAME
  // identity and the scope closed with its real state.  A missing or a
  // partial custody is NEVER an empty closed custody.
  assert.equal(reconciled.reconciled, true, JSON.stringify(reconciled));
  assert.ok(reconciled.births > 0, "the readiness composition really spawned an owned transport");
  assert.equal(reconciled.terminals, reconciled.births);
  // The ATOMIC stop acknowledgement of THIS attempt: the REAL registration
  // and the REAL thread termination, and no stop that was never requested.
  assert.ok(ack, "the atomic stop acknowledgement must be written");
  assert.deepEqual(Object.keys(ack).sort(), [
    "attemptId", "callbackRegisteredBeforeExecution", "eventSet",
    "inputBindingSha256", "phase", "runId", "schemaVersion", "stopReason",
    "stopRequested", "stopThreadJoined", "taskBinding",
  ].sort());
  assert.equal(ack.schemaVersion, "navia-s5-stop-ack/v1");
  assert.equal(ack.attemptId, attempt.attemptId);
  assert.equal(ack.runId, attempt.runId);
  assert.equal(ack.inputBindingSha256, attempt.inputBindingSha256);
  assert.equal(ack.stopRequested, false, "this attempt requested no stop");
  // The ACTUAL SAME event of the SAME task: it is a boolean and it is
  // never a null for a task that exists.
  assert.equal(ack.eventSet, false);
  assert.equal(ack.stopReason, null);
  assert.equal(ack.stopThreadJoined, true, "the controlled stop thread really terminated");
  assert.equal(ack.callbackRegisteredBeforeExecution, true);
  assert.ok(["before_task", "executing_acquisition", "after_acquisition", "route_finished"]
    .includes(ack.phase), ack.phase);
  assert.ok(ack.taskBinding, "the task binding is read from the actual owners");
  assert.ok(ack.taskBinding.taskId);
  assert.ok(ack.taskBinding.acquisitionRecordId);
  assert.ok(ack.taskBinding.dependencyGeneration);
  // The task binding is EXACT and it is UNCONDITIONALLY equal to the same
  // returned actual coordinator context.
  const admitted = admitStopAck(ack, attempt, facts.coordinatorContext);
  assert.equal(admitted.admitted, true, JSON.stringify(admitted));
  // The FINAL qualification of the attempt: the parent requires BOTH the
  // raw custody reconciliation AND the child's ACTUAL final facts after
  // the final writes.
  const finalAdmission = admitFinalQualification(final, attempt, reconciled);
  assert.equal(finalAdmission.admitted, true, JSON.stringify(finalAdmission));
  // The EXACT extraction spawn: the delegated arguments are unchanged.
  const spawns = facts.downloaderToolSpawns || [];
  const extraction = spawns.filter((spawn) => spawn.bufsize === 0 && spawn.text === false);
  assert.ok(extraction.length > 0, "the extraction really delegated its unbuffered binary spawn");
  for (const spawn of extraction) {
    assert.equal(spawn.tool, "ffmpeg");
    assert.equal(spawn.stdin, "devnull");
    assert.equal(spawn.stdout, "devnull");
    assert.equal(spawn.stderr, "pipe");
  }
  // The FRESH exclusive mutable state of THIS case: the child's ACTUAL
  // effective roots ARE the expected map and the two alias pairs are the
  // SAME fresh paths.
  assert.equal(run.rootsMatch, true, JSON.stringify(facts.effectiveRoots));
  assert.equal(run.aliasesMatch, true, JSON.stringify(facts.effectiveRoots));
  assert.deepEqual(facts.effectiveRoots, run.mutable.map);
  // The case never reuses the inherited roots of the wrapper.
  assert.notEqual(
    run.mutable.map.NAVIA_MEDIA_TASK_ROOT, process.env.NAVIA_MEDIA_TASK_ROOT,
    "the case must not reuse the inherited task root",
  );
  assert.notEqual(
    run.mutable.map.NAVIA_VISION_PROVIDER_DB_PATH,
    process.env.NAVIA_VISION_PROVIDER_DB_PATH,
    "the case must not reuse the inherited provider database",
  );
  // The EXACT work of THIS case is gone after the original finality and
  // the custody journal is still its sibling.
  assert.equal(run.workRemoved, true);
  assert.equal(run.parentCleanup, "none", "the parent never repairs the original removal");
  assert.ok(fs.existsSync(path.join(run.attempt.scope, "owner-custody.jsonl")));
  // The work of THIS case lives under ITS OWN exclusive scope: the two
  // compositions can never share a mutable root.
  assert.ok(run.mutable.work.startsWith(run.attempt.scope + path.sep));
});
test("S5: the CONTROLLED STOP closes the SAME task, event and owners", async () => {
  const run = await runReadinessComposition({ controlledStop: true });
  const { attempt, child, facts, reconciled, final, ack } = run;
  // The carrier really finished inside the SINGLE 120-second envelope.
  assert.equal(child.error, null, `the carrier must start: ${child.error}`);
  assert.equal(child.outcome, "exit", `the carrier must exit cleanly: ${child.stderr}`);
  assert.equal(child.code, 0);
  assert.equal(child.signal, null);
  assert.equal(child.bounded, false, "the capture must not be bounded or truncated");
  // The ACK shows the REAL stop of the SAME task: the frozen reason, the
  // SAME event and the REAL thread join.
  assert.ok(ack, "the atomic stop acknowledgement must be written");
  // The EXACT outer keys are admitted in BOTH entries.
  assert.deepEqual(Object.keys(ack).sort(), [
    "attemptId", "callbackRegisteredBeforeExecution", "eventSet",
    "inputBindingSha256", "phase", "runId", "schemaVersion", "stopReason",
    "stopRequested", "stopThreadJoined", "taskBinding",
  ].sort());
  assert.ok(ack.taskBinding, "a REAL task never waives its tuple");
  assert.ok(ack.taskBinding.taskId);
  assert.equal(ack.stopRequested, true, "the controlled stop really requested the stop");
  assert.equal(ack.stopReason, "task_cancel", "the stop reason is the frozen one");
  assert.equal(ack.eventSet, true, "the SAME handoff event is really set");
  assert.equal(ack.stopThreadJoined, true, "the controlled stop thread really terminated");
  assert.equal(ack.callbackRegisteredBeforeExecution, true);
  assert.ok(["executing_acquisition", "after_acquisition"].includes(ack.phase), ack.phase);
  const admitted = admitStopAck(ack, attempt, facts.coordinatorContext);
  assert.equal(admitted.admitted, true, JSON.stringify(admitted));
  // The custody and the exact work cleanup close.
  assert.equal(reconciled.reconciled, true, JSON.stringify(reconciled));
  assert.ok(reconciled.births > 0, "the stopped route really spawned an owned transport");
  const finalAdmission = admitFinalQualification(final, attempt, reconciled);
  assert.equal(finalAdmission.admitted, true, JSON.stringify(finalAdmission));
  // The stopped route is NOT a normal positive: it published no source
  // and it bound no workspace.
  assert.equal(facts.sourceDocumentCount, 0, JSON.stringify(facts));
  assert.notEqual(facts.workspaceBindingPresent, true, JSON.stringify(facts));
  // The FRESH exclusive mutable state of THIS case: its own map, its own
  // aliases and its own exact work.
  assert.equal(run.rootsMatch, true, JSON.stringify(facts.effectiveRoots));
  assert.equal(run.aliasesMatch, true, JSON.stringify(facts.effectiveRoots));
  assert.notEqual(
    run.mutable.map.NAVIA_MEDIA_TASK_ROOT, process.env.NAVIA_MEDIA_TASK_ROOT,
    "the stopped case must not reuse the inherited task root",
  );
  assert.equal(run.workRemoved, true);
  assert.equal(run.parentCleanup, "none", "the parent never repairs the original removal");
  // The work of THIS case lives under ITS OWN exclusive scope: the two
  // compositions can never share a mutable root.
  assert.ok(run.mutable.work.startsWith(run.attempt.scope + path.sep));
  // The birth waiter settled on the REAL published birth and the stop was
  // requested ONCE while the child was still running.
  assert.equal(typeof child.hookPromise?.then, "function", "the returned hook promise is a real thenable");
  await child.hookPromise;
  assert.equal(run.hookState.settled, true);
  assert.equal(run.hookState.born, true);
  assert.equal(run.hookState.stopWritten, true);
  assert.equal(run.hookState.terminal, null);
});

test("S5: the early child exit settles the birth waiter without a stop request", async () => {
  const run = await runReadinessComposition({ controlledStop: true, earlyExit: true });
  const { attempt, child, hookState } = run;
  // The ORIGINAL nonzero exit of the SAME pinned carrier: no fixture
  // transport and no abrupt pre-handoff kill.
  assert.equal(child.error, null, `the carrier must start: ${child.error}`);
  assert.equal(child.outcome, "failed-exit");
  assert.equal(child.code, 3);
  assert.equal(child.signal, null);
  // The ACTUAL hook settlement: the waiter ended with the child's OWN
  // terminal notification and NO birth was ever invented.
  assert.equal(typeof child.hookPromise?.then, "function", "the returned hook promise is a real thenable");
  await child.hookPromise;
  assert.equal(hookState.settled, true);
  assert.equal(hookState.born, false);
  assert.ok(hookState.terminal !== null, JSON.stringify(hookState.terminal));
  assert.equal(hookState.terminal.kind, "close");
  // NO stop request was written after the close and no waiter tail
  // survives the child.
  assert.equal(hookState.stopWritten, false);
  assert.equal(fs.existsSync(path.join(attempt.scope, "owner-stop.json")), false);
  // The EXACT work of THIS case is gone and the scope never becomes work.
  assert.equal(run.workRemoved, true);
  assert.equal(run.parentCleanup, "removed-after-termination");
});

test("the final qualification refuses a missing, a failed and an unclean attempt", () => {
  const attempt = {
    attemptId: "s5-case", runId: "s5-run", inputBindingSha256: "b".repeat(64),
  };
  const reconciled = { reconciled: true, births: 1, terminals: 1 };
  const final = (extra = {}) => ({
    schemaVersion: "navia-s5-final-qualification/v1",
    attemptId: attempt.attemptId,
    runId: attempt.runId,
    inputBindingSha256: attempt.inputBindingSha256,
    resultPersisted: true,
    workRootRemoved: true,
    ackWritten: true,
    custodyState: "closed",
    custodyReason: "none",
    birthCount: 1,
    terminalCount: 1,
    qualifiedTerminals: 1,
    unclosedBirths: 0,
    custodyFailure: null,
    ...extra,
  });
  // The COMPLETE final qualification is admitted.
  assert.equal(admitFinalQualification(final(), attempt, reconciled).admitted, true);
  // A MISSING final qualification is negative: a readable closed scope is
  // not enough.
  assert.equal(admitFinalQualification(null, attempt, reconciled).admitted, false);
  // A FINAL append or fsync failure is negative even when the closed bytes
  // remain readable.
  assert.equal(admitFinalQualification(
    final({ custodyState: "failed" }), attempt, reconciled,
  ).admitted, false);
  assert.equal(admitFinalQualification(
    final({ custodyFailure: "custody_append_failed" }), attempt, reconciled,
  ).admitted, false);
  // An UNCLEAN owned work root is negative.
  assert.equal(admitFinalQualification(
    final({ workRootRemoved: false }), attempt, reconciled,
  ).admitted, false);
  assert.equal(admitFinalQualification(
    final({ workRootRemoved: null }), attempt, reconciled,
  ).admitted, false);
  // A MISSING acknowledgement and an unpersisted result are negative.
  assert.equal(admitFinalQualification(final({ ackWritten: false }), attempt, reconciled).admitted, false);
  assert.equal(admitFinalQualification(
    final({ resultPersisted: false }), attempt, reconciled,
  ).admitted, false);
  // A MISMATCH with the raw custody is negative.
  assert.equal(admitFinalQualification(final({ birthCount: 2 }), attempt, reconciled).admitted, false);
  assert.equal(admitFinalQualification(final({ terminalCount: 2 }), attempt, reconciled).admitted, false);
});

test("the typed owned location accepts its own leaf and refuses every other shape", () => {
  const ownedRoot = makeTempRoot("navia-b6b-typed-owned-");
  try {
    // The owned DB PARENT is created BEFORE the absent leaf is checked.
    const database = path.join(ownedRoot, "db");
    fs.mkdirSync(database, { recursive: true, mode: 0o700 });
    // The ABSENT database leaf is a FRESH owned leaf and it is accepted.
    const absent = ownedLocationFacts(
      path.join(database, "navia.sqlite3"), ownedRoot, "file",
    );
    assert.equal(absent.insideOwned, true);
    assert.deepEqual(absent.problems, [], JSON.stringify(absent));
    assert.equal(absent.leaf.kind, "missing");
    assert.equal(absent.leaf.present, false);
    // The EXISTING database file is an actual REGULAR FILE and it is
    // accepted.
    const leaf = path.join(database, "navia.sqlite3");
    fs.writeFileSync(leaf, "");
    const existing = ownedLocationFacts(leaf, ownedRoot, "file");
    assert.deepEqual(existing.problems, [], JSON.stringify(existing));
    assert.equal(existing.leaf.kind, "file");
    assert.equal(existing.leaf.present, true);
    // The DIRECTORY roots are accepted.
    const root = path.join(ownedRoot, "task-root");
    fs.mkdirSync(root, { recursive: true, mode: 0o700 });
    const directory = ownedLocationFacts(root, ownedRoot, "directory");
    assert.deepEqual(directory.problems, [], JSON.stringify(directory));
    assert.equal(directory.leaf.kind, "directory");
    // A WRONG-TYPE leaf is refused in both directions.
    assert.ok(ownedLocationFacts(root, ownedRoot, "file").problems.length > 0);
    assert.ok(ownedLocationFacts(leaf, ownedRoot, "directory").problems.length > 0);
    // A LINKED leaf is refused.
    const linked = path.join(ownedRoot, "linked-root");
    fs.symlinkSync(root, linked);
    assert.ok(ownedLocationFacts(linked, ownedRoot, "directory").problems.length > 0);
    // A DANGLING link is refused and it is never read as a fresh absence.
    const dangling = path.join(ownedRoot, "dangling-root");
    fs.symlinkSync(path.join(ownedRoot, "absent-target"), dangling);
    const danglingFacts = ownedLocationFacts(dangling, ownedRoot, "directory");
    assert.ok(danglingFacts.problems.length > 0, JSON.stringify(danglingFacts));
    assert.equal(danglingFacts.leaf.kind, "link");
    // An OUTSIDE path is refused by the lexical containment.
    const outside = ownedLocationFacts(
      path.join(path.dirname(ownedRoot), "outside-typed-owned"), ownedRoot, "directory",
    );
    assert.equal(outside.insideOwned, false);
    // An ANCESTOR that is a FILE is refused.
    const ancestorFile = path.join(ownedRoot, "file-ancestor");
    fs.writeFileSync(ancestorFile, "");
    const underFile = ownedLocationFacts(
      path.join(ancestorFile, "child"), ownedRoot, "directory",
    );
    assert.ok(underFile.problems.length > 0, JSON.stringify(underFile));
  } finally {
    // ONLY that exact owned root is removed.
    removeTempRoot(ownedRoot);
  }
});

test("the FIRST workspace consumer classifies the missing binding with the EXISTING stable code", async () => {
  const run = await driveRunner();
  // The ACTUAL process exits nonzero.
  assert.notEqual(run.completed.status, 0, run.completed.stderr);
  assert.ok(run.failure, "the private failure diagnostic must be written");
  // The EXISTING stable harness code, never a generic ensure.
  assert.equal(run.failure.failureCode, "B6_DISPLAY_SOURCE_UNAVAILABLE", run.failure.failureCode);
  // The ACTUAL semantic state of the workspace response is recorded.
  assert.equal(run.failure.semanticState, "legacy_readonly", run.failure.semanticState);
  // NO display publication was attempted.
  assert.equal(
    run.requests.some((entry) => entry.startsWith("POST ") && entry.includes("/display-representations")),
    false,
    run.requests.join("\n")
  );
});

test("the runner projects the private diagnostic of the OWNED task through the strict allowlist", async () => {
  const run = await driveRunner();
  assert.ok(run.failure, "the private failure diagnostic must be written");
  const projected = run.failure.semanticBindingDiagnostic;
  assert.ok(projected, "the owned diagnostic must be projected");
  assert.equal(projected.bindingBranch, "source_unqualified");
  assert.equal(projected.sourceFacts.sourceDocument, "absent");
  assert.equal(projected.sourceFacts.inputAuthority, "present");
  // The projection carries NO identifier and no extra content.
  assert.equal("taskId" in projected, false, Object.keys(projected).join(","));
  assert.equal(JSON.stringify(projected).includes(TASK_ID), false);
});

test("a malformed, a foreign and a LINKED diagnostic are EXPLICITLY unavailable", async () => {
  for (const kind of ["malformed", "foreign", "link"]) {
    const run = await driveRunner({ diagnostic: kind });
    assert.ok(run.failure, `the private failure diagnostic must be written (${kind})`);
    assert.equal(
      run.failure.semanticBindingDiagnostic,
      null,
      `a ${kind} diagnostic is unavailable and never partially projected`
    );
    // The EXISTING stable code is unchanged.
    assert.equal(run.failure.failureCode, "B6_DISPLAY_SOURCE_UNAVAILABLE", kind);
  }
});

test("the LINKED record is refused and its VALID target stays unchanged", async () => {
  const run = await driveRunner({ diagnostic: "link" });
  assert.ok(run.failure, "the private failure diagnostic must be written");
  assert.equal(run.failure.semanticBindingDiagnostic, null);
  // The link target was a VALID matching record and it was never read
  // through the link.
  assert.equal(run.failure.semanticState, "legacy_readonly");
  // Its ACTUAL BYTES are captured before the run and after the run, both
  // before the cleanup, and they are unchanged.
  assert.ok(run.linkTargetBytesBefore, "the link target must exist before the run");
  assert.deepEqual(run.linkTargetBytesAfter, run.linkTargetBytesBefore);
});

test("the runner projects the CURRENT chapter set and refuses every other shape", async () => {
  // The CURRENT v2 set of the OWNED task is projected with its REQUIRED
  // provider transport.
  const run = await driveRunner({ chapter: "valid" });
  assert.ok(run.receipt, "the machine receipt must be written");
  const projected = run.receipt.chapterDiagnostic;
  assert.ok(projected, "the current chapter set must be projected");
  assert.equal(projected.schemaVersion, "v3-media-grounded-chapter-diagnostic-set/v2");
  const stage = projected.stages[0];
  assert.equal(stage.stage, "provider_attempt");
  assert.equal(stage.failureCode, "V3510B_PROVIDER_RESPONSE_INVALID");
  assert.equal(stage.providerOutboundHttpAttempts, 1);
  assert.deepEqual(stage.providerTransport, {
    schemaVersion: "navia-private-provider-transport/v1",
    attemptCountKnown: true,
    attempts: [{ upstreamHttpStatus: 502, errorFamily: "http_error" }],
  });
  // The IDENTITY is REDACTED: the outer receipt already binds the task.
  assert.equal("taskId" in projected, false, Object.keys(projected).join(","));
  assert.equal(JSON.stringify(projected).includes(TASK_ID), false);

  // The HISTORICAL set, the MIXED set, a FOREIGN task and every broken
  // transport are EXPLICITLY unavailable: they are never partially
  // projected and never upgraded.
  for (const kind of [
    "historical", "mixed", "foreign-task", "count-disagreement",
    "boolean-status", "unknown-family", "none-without-status",
    "too-many-attempts", "unknown-count", "raw-boolean-count",
    "raw-string-count",
  ]) {
    const refused = await driveRunner({ chapter: kind });
    assert.ok(refused.receipt, `the machine receipt must be written (${kind})`);
    assert.equal(
      refused.receipt.chapterDiagnostic,
      null,
      `a ${kind} chapter set is unavailable`,
    );
  }
});

test("the EXPLICIT historical read never satisfies the current dispatch", async () => {
  // The HISTORICAL v1 set is admitted ONLY under the EXPLICIT historical
  // expectation and it keeps its own profile.
  const historical = await driveRunner({ chapter: "historical", chapterProfile: "historical-v1" });
  assert.ok(historical.receipt, "the machine receipt must be written");
  const projected = historical.receipt.chapterDiagnostic;
  assert.ok(projected, "the historical set must be projected under its own profile");
  assert.equal(projected.schemaVersion, "v3-media-grounded-chapter-diagnostic-set/v1");
  assert.equal(projected.stages[0].stage, "provider_attempt");
  // The historical stage carries NO transport and the identity stays
  // redacted.
  assert.equal("providerTransport" in projected.stages[0], false);
  assert.equal("taskId" in projected, false, Object.keys(projected).join(","));

  // The CURRENT set is REFUSED under the historical expectation: the
  // profiles are never mixed and the expectation is never inferred.
  const current = await driveRunner({ chapter: "valid", chapterProfile: "historical-v1" });
  assert.ok(current.receipt, "the machine receipt must be written");
  assert.equal(current.receipt.chapterDiagnostic, null);
});

test("the actual runner retains every frozen/private diagnostic code and nullable controls", async () => {
  const runner = fs.readFileSync(runnerPath, "utf8");
  const marker = "const CHAPTER_PRIVATE_ADAPTER_FAILURE_CODES = Object.freeze(";
  assert.ok(runner.includes(marker));
  const privateCodes = JSON.parse(runner.split(marker)[1].split(");")[0]);
  const schema = JSON.parse(fs.readFileSync(path.join(
    repoRoot, "docs/active/project/contracts/v3_media_grounded_comprehension_v2_1.schema.json",
  ), "utf8"));
  const codes = [...new Set([...schema.$defs.FailureCode.enum, ...privateCodes]), null];
  for (const profile of ["current", "historical-v1"]) {
    const run = await driveRunner({ chapter: { profile, codes }, chapterProfile: profile });
    assert.ok(run.receipt, profile);
    assert.ok(run.failure, "the real failure finalizer must run");
    const projected = run.receipt.chapterDiagnostic;
    assert.ok(projected, profile);
    assert.equal(projected.stages.length, codes.length);
    for (const [index, code] of codes.entries()) {
      assert.equal(projected.stages[index].failureCode ?? null, code);
      assert.equal(projected.stages[index].chapterBalance.violationCode ?? null, code);
    }
    for (const root of run.ownedRoots) assert.equal(fs.existsSync(root), false);
  }
});

test("the actual runner rejects whole diagnostic sets with later raw code poison", async () => {
  const invalid = [
    "V352_SECRET_CANARY", "V3510B_SECRET_CANARY", "", [],
    { canary: "PREFIX_CODE_PAYLOAD_CANARY" }, true, 17,
  ];
  for (const profile of ["current", "historical-v1"]) {
    for (const location of ["failureCode", "violationCode"]) {
      for (const value of invalid) {
        const run = await driveRunner({
          chapter: { profile, location, value }, chapterProfile: profile,
        });
        assert.ok(run.receipt, `${profile}/${location}`);
        assert.ok(run.failure, "the real failure finalizer must run");
        assert.equal(run.receipt.chapterDiagnostic, null, `${profile}/${location}/${JSON.stringify(value)}`);
        const retained = JSON.stringify({ receipt: run.receipt, failure: run.failure });
        for (const marker of ["V352_SECRET_CANARY", "V3510B_SECRET_CANARY", "PREFIX_CODE_PAYLOAD_CANARY"]) {
          assert.equal(retained.includes(marker), false, `${profile}/${location}`);
        }
        for (const root of run.ownedRoots) assert.equal(fs.existsSync(root), false);
      }
    }
  }
});

test("the runner projects the valid producer record and refuses the other shapes", async () => {
  // The VALID producer record is collected by the REAL runner at the FIRST
  // workspace consumer, before its cleanup.
  const valid = await driveRunner({ producer: "valid" });
  assert.ok(valid.failure, "the private failure diagnostic must be written");
  const projection = valid.failure.sourceProducerDiagnostic;
  assert.ok(projection, "the valid producer record must be projected");
  assert.equal(projection.schemaVersion, "navia-media-source-producer-diagnostic/v5");
  // The CURRENT record carries its exact observation object.
  assert.deepEqual(projection.observation, {
    descriptorState: "ready",
    lastObservationPhase: "complete",
    exceptionFamily: "none",
    causeClass: "none",
    enteredCount: 1,
    completedCount: 1,
    transport: { readState: "not_read", byteCount: null, payloadClass: "not_checked", wrapperFailure: null },
  });
  for (const stage of PRODUCER_STAGES) {
    assert.equal(projection.stages[stage].outcome, "reached", stage);
    assert.equal(projection.stages[stage].refusal, "none", stage);
  }
  // The projection carries NO identifier of the task, the acquisition or the
  // source identity: only the matched facts.
  assert.equal("taskId" in projection, false);
  assert.equal("acquisitionRecordId" in projection, false);
  assert.equal("sourceIdentityDigest" in projection, false);
  assert.equal(JSON.stringify(projection).includes(TASK_ID), false);
  assert.deepEqual(projection.binding, {
    taskIdMatched: true,
    sourceIdentityMatched: true,
    acquisitionMatched: true,
  });

  // The MISSING, the MALFORMED, the FOREIGN and the CONTRADICTORY records
  // are unavailable: they are never filled in and never partially
  // projected.  A v1 record, a wrong acquisition and a wrong source are
  // refused by the REAL consumer.  The versioned vocabulary is enforced:
  // a cross-stage refusal, a refusal without a refusal and an unknown
  // refusal are refused, while the versioned creation and observation
  // predicates are projected.
  for (const kind of [
    "missing", "malformed", "foreign", "v1", "wrong-acquisition",
    "wrong-source", "extra-keys", "contradictory-stage", "hidden-refusal",
    "cross-stage-refusal", "refused-without-refusal", "unknown-refusal",
    "v2-record", "observation-unknown", "observation-counter",
  ]) {
    const run = await driveRunner({ producer: kind });
    assert.ok(run.failure, `the private failure diagnostic must be written (${kind})`);
    assert.equal(
      run.failure.sourceProducerDiagnostic,
      null,
      `a ${kind} producer record is unavailable`,
    );
    // The EXISTING refusal of the first consumer is unchanged.
    assert.equal(run.failure.failureCode, "B6_DISPLAY_SOURCE_UNAVAILABLE", kind);
    assert.equal(run.failure.semanticState, "legacy_readonly", kind);
  }

  // The versioned predicates of the CURRENT record are projected by the
  // REAL consumer, and the previous record version keeps its meaning.
  for (const [kind, refusal] of [
    ["creation-refusal", "pending_proof_context_unavailable"],
    ["observation-refusal", "pending_proof_observation_source_mismatch"],
  ]) {
    const run = await driveRunner({ producer: kind });
    assert.ok(run.failure, `the private failure diagnostic must be written (${kind})`);
    const projected = run.failure.sourceProducerDiagnostic;
    assert.ok(projected, `the ${kind} producer record must be projected`);
    assert.equal(projected.stages.pending_proof.outcome, "refused", kind);
    assert.equal(projected.stages.pending_proof.refusal, refusal, kind);
  }

  // The HISTORICAL v3 record is admitted as its OWN explicit profile: it
  // is never upgraded and it never carries the current observation.
  const historical = await driveRunner({ producer: "v3-record" });
  assert.ok(historical.failure, "the private failure diagnostic must be written");
  const historicalProjection = historical.failure.sourceProducerDiagnostic;
  assert.ok(historicalProjection, "the historical record must be projected as its own profile");
  assert.equal(historicalProjection.schemaVersion, "navia-media-source-producer-diagnostic/v3");
  assert.equal("observation" in historicalProjection, false);
});

test("the runner enforces v5 transport facts without upgrading historical profiles", async () => {
  const valid = await driveRunner({ producer: "transport-failure" });
  const projected = valid.failure.sourceProducerDiagnostic;
  assert.equal(projected.schemaVersion, "navia-media-source-producer-diagnostic/v5");
  assert.deepEqual(projected.observation.transport, {
    readState: "read", byteCount: 180, payloadClass: "failure_envelope",
    wrapperFailure: { operation: "merge_observation", exceptionFamily: "timeline", causeClass: "time_exhausted" },
  });
  assert.equal(projected.observation.exceptionFamily, "value");
  assert.equal(projected.observation.causeClass, "untagged");
  assert.equal(JSON.stringify(projected).includes("invocationId"), false);
  assert.equal(valid.failure.failureCode, "B6_DISPLAY_SOURCE_UNAVAILABLE");
  for (const producer of ["transport-missing", "transport-extra", "transport-counter",
    "transport-inconsistent", "transport-unknown", "transport-fake-cause", "v4-mixed",
    "transport-failure-513", "transport-legacy-6", "transport-legacy-8"]) {
    const refused = await driveRunner({ producer });
    assert.equal(refused.failure.sourceProducerDiagnostic, null, producer);
    assert.equal(refused.failure.failureCode, "B6_DISPLAY_SOURCE_UNAVAILABLE", producer);
  }
  for (const producer of ["transport-failure-512", "transport-legacy-7"]) {
    const accepted = await driveRunner({ producer });
    assert.ok(accepted.failure.sourceProducerDiagnostic, producer);
    assert.equal(accepted.failure.sourceProducerDiagnostic.observation.transport.byteCount,
      producer === "transport-failure-512" ? 512 : 7, producer);
  }
  const historical = await driveRunner({ producer: "v4-record" });
  assert.equal(historical.failure.sourceProducerDiagnostic.schemaVersion, "navia-media-source-producer-diagnostic/v4");
  assert.equal("transport" in historical.failure.sourceProducerDiagnostic.observation, false);
});

test("the runner reads the current producer facts only through the shared catalog", async () => {
  const catalog = readProducerCatalog();
  // The FROZEN catalog is the authority: its canonical digest and its
  // BEFORE source are the frozen ones and they are never recomputed from
  // the rows that were read.
  assert.equal(catalog.digest, PRODUCER_CATALOG_FROZEN_SHA256);
  assert.equal(catalog.document.sourceBeforeSha256, PRODUCER_CATALOG_SOURCE_BEFORE_SHA256);
  // The CURRENT v6 record with the exact wrapper facts is projected.
  const valid = await driveRunner({ producer: "v6-current" });
  const projected = valid.failure.sourceProducerDiagnostic;
  assert.ok(projected, "the current v6 record must be projected");
  assert.equal(projected.schemaVersion, "navia-media-source-producer-diagnostic/v6");
  const wrapper = projected.observation.transport.wrapperFailure;
  assert.deepEqual(Object.keys(wrapper).sort(), [
    "catalogSha256", "causeClass", "exceptionFamily", "operation",
    "ownerCode", "predicateCode", "wrappedExceptionFamily",
  ]);
  assert.equal(wrapper.catalogSha256, PRODUCER_CATALOG_FROZEN_SHA256);
  assert.equal(wrapper.operation, "merge_observation");
  const row = catalog.document.predicates.find((item) => item.id === wrapper.predicateCode);
  assert.ok(row, "the predicate must be a row of the shared catalog");
  assert.equal(row.expectedOwnerCode, wrapper.ownerCode);
  // The NULL predicate is admitted with the exact digest: the digest is
  // the authority even when no predicate is carried.
  const nullPredicate = await driveRunner({ producer: "v6-null-predicate" });
  assert.ok(nullPredicate.failure.sourceProducerDiagnostic, "the null predicate is admitted");
  assert.equal(
    nullPredicate.failure.sourceProducerDiagnostic.observation.transport.wrapperFailure.predicateCode,
    null,
  );
  // The DRIFTED digest, the RE-SIGNED digest, the FOREIGN owner code and
  // the HISTORICAL v1 wrapper are refused: the current facts are
  // unavailable and they are never partially accepted.
  for (const producer of ["v6-drift-digest", "v6-resigned-digest", "v6-foreign-owner", "v6-old-wrapper"]) {
    const refused = await driveRunner({ producer });
    assert.equal(refused.failure.sourceProducerDiagnostic, null, producer);
    assert.equal(refused.failure.failureCode, "B6_DISPLAY_SOURCE_UNAVAILABLE", producer);
  }
});

test("current producer authority enums project exactly and unknown or cross-stage facts refuse", async () => {
  for (const suffix of ["route", "identity", "adapter", "missing", "task", "source", "consent", "state"]) {
    const run = await driveRunner({ producer: "authority-" + suffix });
    assert.equal(run.failure.sourceProducerDiagnostic?.stages.qualification.refusal,
      "qualification_authority_" + suffix);
  }
  for (const suffix of ["unknown", "cross-stage"]) {
    const run = await driveRunner({ producer: "authority-" + suffix });
    assert.equal(run.failure.sourceProducerDiagnostic, null);
  }
});

test("the current producer facts are unavailable when the shared catalog is missing or re-signed", async () => {
  const missingRoot = makeTempRoot("navia-b6b-catalog-missing-");
  const mutatedRoot = makeTempRoot("navia-b6b-catalog-mutated-");
  const repositoryCatalog = path.join(repoRoot, PRODUCER_CATALOG_RELATIVE);
  const repositoryCatalogBytes = fs.readFileSync(repositoryCatalog);
  try {
    mirrorProductRoot(missingRoot, null);
    const catalog = readProducerCatalog();
    const mutated = JSON.parse(JSON.stringify(catalog.document));
    mutated.predicates[0].expectedOwnerCode = "DISPLAY_SOURCE_UNAVAILABLE";
    mirrorProductRoot(mutatedRoot, canonicalJson(mutated));
    for (const root of [missingRoot, mutatedRoot]) {
      // The OWNED spine is REAL: every level from the owned root through
      // the acquisition package is an owned directory and never a link.
      // A link there would make the runner read and write the
      // repository.
      let spine = root;
      for (const part of PRODUCER_CATALOG_SPINE) {
        spine = path.join(spine, part);
        const info = fs.lstatSync(spine);
        assert.ok(info.isDirectory() && !info.isSymbolicLink(),
          `the owned spine must be a real directory: ${spine}`);
      }
      // The CURRENT facts are unavailable: the runner never invents them
      // and it never accepts an unbound caller digest.
      const refused = await driveRunner({ producer: "v6-current", productRoot: root });
      assert.equal(refused.failure.sourceProducerDiagnostic, null, "the current facts are unavailable");
      assert.equal(refused.failure.failureCode, "B6_DISPLAY_SOURCE_UNAVAILABLE");
      // The HISTORICAL profiles never depend on the catalog: they keep
      // their own meaning and they are never upgraded.
      const historical = await driveRunner({ producer: "v3-record", productRoot: root });
      assert.ok(historical.failure.sourceProducerDiagnostic, "the historical profile stays independent");
      assert.equal(
        historical.failure.sourceProducerDiagnostic.schemaVersion,
        "navia-media-source-producer-diagnostic/v3",
      );
      const previous = await driveRunner({ producer: "transport-failure", productRoot: root });
      assert.ok(previous.failure.sourceProducerDiagnostic, "the previous profile stays independent");
      assert.equal(
        previous.failure.sourceProducerDiagnostic.schemaVersion,
        "navia-media-source-producer-diagnostic/v5",
      );
      // The OWNED spine is STILL real after the runs and the REPOSITORY
      // bytes are untouched: the fault is exercised only inside the
      // owned tree.
      spine = root;
      for (const part of PRODUCER_CATALOG_SPINE) {
        spine = path.join(spine, part);
        const info = fs.lstatSync(spine);
        assert.ok(info.isDirectory() && !info.isSymbolicLink(),
          `the owned spine must stay a real directory: ${spine}`);
      }
      assert.deepEqual(fs.readFileSync(repositoryCatalog), repositoryCatalogBytes);
    }
  } finally {
    removeTempRoot(missingRoot);
    removeTempRoot(mutatedRoot);
  }
});

test("the custody reconciliation refuses a missing, a foreign and a partial custody", () => {
  const attempt = {
    attemptId: "s5-case", runId: "s5-run", inputBindingSha256: "b".repeat(64),
  };
  const scope = (sequence, event, extra = {}) => ({
    schemaVersion: "navia-s5-owner-custody/v1",
    attemptId: attempt.attemptId,
    runId: attempt.runId,
    inputBindingSha256: attempt.inputBindingSha256,
    sequence,
    event,
    owner: event === "scope_opened" || event === "scope_closed" ? "scope" : "fixture_transport",
    identity: null,
    originalExitCode: null,
    cleanupState: "pending",
    reason: "none",
    ...extra,
  });
  const birth = { pid: 4242, startToken: "12345", pgid: 4242 };
  // A MISSING or an EMPTY custody is never an empty closed custody.
  assert.equal(reconcileCustody(null, attempt).reconciled, false);
  assert.equal(reconcileCustody([], attempt).reconciled, false);
  // A FOREIGN attempt, an UNKNOWN schema and a SEQUENCE gap are refused.
  assert.equal(reconcileCustody(
    [scope(0, "scope_opened", { attemptId: "other" })], attempt,
  ).reconciled, false);
  assert.equal(reconcileCustody(
    [scope(0, "scope_opened", { schemaVersion: "navia-s5-owner-custody/v2" })], attempt,
  ).reconciled, false);
  assert.equal(reconcileCustody(
    [scope(0, "scope_opened"), scope(2, "scope_closed")], attempt,
  ).reconciled, false);
  // A BIRTH without its terminal closeout is NOT closed.
  assert.equal(reconcileCustody([
    scope(0, "scope_opened"),
    scope(1, "spawned", { identity: birth }),
    scope(2, "scope_closed", { cleanupState: "closed", reason: "none" }),
  ], attempt).reconciled, false);
  // A TERMINAL without its birth is refused.
  assert.equal(reconcileCustody([
    scope(0, "scope_opened"),
    scope(1, "terminal", { identity: birth }),
    scope(2, "scope_closed", { cleanupState: "closed", reason: "none" }),
  ], attempt).reconciled, false);
  // The COMPLETE custody of one closed birth is reconciled.
  const closed = reconcileCustody([
    scope(0, "scope_opened"),
    scope(1, "spawned", { identity: birth }),
    scope(2, "terminal", { identity: birth, originalExitCode: 0, cleanupState: "closed" }),
    scope(3, "scope_closed", { cleanupState: "closed", reason: "none" }),
  ], attempt);
  assert.equal(closed.reconciled, true, JSON.stringify(closed));
  assert.equal(closed.births, 1);
  assert.equal(closed.terminals, 1);
  // A FAILED terminal never closes a success.
  assert.equal(reconcileCustody([
    scope(0, "scope_opened"),
    scope(1, "spawned", { identity: birth }),
    scope(2, "terminal", { identity: birth, originalExitCode: 0, cleanupState: "failed", reason: "cleanup_failed" }),
    scope(3, "scope_closed", { cleanupState: "closed", reason: "none" }),
  ], attempt).reconciled, false);
  // An UNKNOWN terminal outcome never closes a success.
  assert.equal(reconcileCustody([
    scope(0, "scope_opened"),
    scope(1, "spawned", { identity: birth }),
    scope(2, "terminal", { identity: birth, originalExitCode: 0, cleanupState: "unknown", reason: "none" }),
    scope(3, "scope_closed", { cleanupState: "closed", reason: "none" }),
  ], attempt).reconciled, false);
  // A NULL identity is retained as unknown and it never closes a success.
  assert.equal(reconcileCustody([
    scope(0, "scope_opened"),
    scope(1, "spawned", { identity: { pid: 4242, startToken: null, pgid: 4242 } }),
    scope(2, "terminal", { identity: { pid: 4242, startToken: null, pgid: 4242 }, originalExitCode: 0, cleanupState: "closed" }),
    scope(3, "scope_closed", { cleanupState: "closed", reason: "none" }),
  ], attempt).reconciled, false);
  // A terminal WITHOUT a real integer exit never closes a success.
  assert.equal(reconcileCustody([
    scope(0, "scope_opened"),
    scope(1, "spawned", { identity: birth }),
    scope(2, "terminal", { identity: birth, originalExitCode: null, cleanupState: "closed" }),
    scope(3, "scope_closed", { cleanupState: "closed", reason: "none" }),
  ], attempt).reconciled, false);
  // An INTERIOR scope event is never a scope.
  assert.equal(reconcileCustody([
    scope(0, "scope_opened"),
    scope(1, "scope_opened"),
    scope(2, "scope_closed", { cleanupState: "closed", reason: "none" }),
  ], attempt).reconciled, false);
  // A LATE birth after the closing is never a scope.
  assert.equal(reconcileCustody([
    scope(0, "scope_opened"),
    scope(1, "spawned", { identity: birth }),
    scope(2, "terminal", { identity: birth, originalExitCode: 0, cleanupState: "closed" }),
    scope(3, "scope_closed", { cleanupState: "closed", reason: "none" }),
    scope(4, "spawned", { identity: { pid: 4343, startToken: "12346", pgid: 4343 } }),
  ], attempt).reconciled, false);
  // The downloader-tool owner is admitted for a known tool spawn.
  const tool = reconcileCustody([
    scope(0, "scope_opened"),
    scope(1, "spawned", { identity: birth, owner: "downloader_tool" }),
    scope(2, "terminal", { identity: birth, owner: "downloader_tool", originalExitCode: 0, cleanupState: "closed" }),
    scope(3, "scope_closed", { cleanupState: "closed", reason: "none" }),
  ], attempt);
  assert.equal(tool.reconciled, true, JSON.stringify(tool));
  // An UNKNOWN owner is never admitted.
  assert.equal(reconcileCustody([
    scope(0, "scope_opened"),
    scope(1, "spawned", { identity: birth, owner: "somebody_else" }),
    scope(2, "terminal", { identity: birth, originalExitCode: 0, cleanupState: "closed" }),
    scope(3, "scope_closed", { cleanupState: "closed", reason: "none" }),
  ], attempt).reconciled, false);
  // A terminal whose OWNER differs from its birth is never admitted.
  assert.equal(reconcileCustody([
    scope(0, "scope_opened"),
    scope(1, "spawned", { identity: birth, owner: "fixture_transport" }),
    scope(2, "terminal", { identity: birth, owner: "downloader_tool", originalExitCode: 0, cleanupState: "closed" }),
    scope(3, "scope_closed", { cleanupState: "closed", reason: "none" }),
  ], attempt).reconciled, false);
});

test("the cleanup removes the EXACT owned roots and closes both listeners", async () => {
  const run = await driveRunner();
  assert.ok(run.failure, "the private failure diagnostic must be written");
  // The diagnostic was present BEFORE the cleanup: a deleted record is never
  // required to exist afterwards.
  assert.equal(run.diagnosticPresentBeforeCleanup, true);
  // The EXACT owned roots are gone after the helper returned.
  for (const root of run.ownedRoots) {
    assert.equal(fs.existsSync(root), false, root);
  }
});
