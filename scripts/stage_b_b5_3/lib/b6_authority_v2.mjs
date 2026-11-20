// The GC-B6AE CANDIDATE AUTHORITY of the v2 acceptance family.
//
// The v1 authority is unchanged.  The v2 authority is a NEW document with
// its own producer and its own validator: the v1 validator is NEVER called
// on a v2 document, and a v1 document is never accepted as a v2 one.
//
// The authority is POSITIVE ONLY: it exists when all six frozen ordered
// sources are complete, every display capture closed and the machine gate
// is positive.  A negative candidate has no authority at all; its six rows
// live in the public projection.

import {
  DISPLAY_SCHEMA_VERSIONS,
  DISPLAY_CLOSURE_KEYS,
  DISPLAY_COUNT_KEYS,
  DISPLAY_DIGEST_KEYS,
  canonicalJson,
  canonicalSha256,
  captureManifestSha256,
  seekMapSha256,
  reviewBindingSha256,
  bundleSha256
} from "./display_v2.mjs";
import { ACTIVE_REGISTRY_SHA256, FROZEN_SIX } from "./registry.mjs";
import { hasExactKeys, isPlainObject } from "./b6_aggregate.mjs";

/** The authority's schema version. */
export const B6_AUTHORITY_V2_SCHEMA = DISPLAY_SCHEMA_VERSIONS.authority;

/** The exact key set of one authority source. */
export const B6_AUTHORITY_V2_SOURCE_KEYS = Object.freeze([
  "order",
  "bvid",
  "taskId",
  "taskRevision",
  "sourceIdentity",
  "dependencyGeneration",
  "semanticGenerationId",
  "displayGenerationId",
  "captureReceipt"
]);

/** The exact key set of the authority. */
export const B6_AUTHORITY_V2_KEYS = Object.freeze([
  "schemaVersion",
  "runId",
  "registrySha256",
  "machineGatePositive",
  "captureStatus",
  "protocol",
  "closureCounts",
  "sources"
]);

const SHA256_HEX = /^[a-f0-9]{64}$/;
const UUID_PATTERN = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;

const integerInRange = (value, minimum, maximum) => (
  Number.isSafeInteger(value) && !Object.is(value, -0) && value >= minimum && value <= maximum
);
const matches = (value, pattern) => typeof value === "string" && value.match(pattern)?.[0] === value;

/** Strict frozen receipt shape and positive predicates; no status-only shortcut.
 * The capture reader owns byte/pixel/provenance recomputation. A receipt alone
 * cannot reproduce those preimages, but must never contradict their closure.
 */
export function captureReceiptV2Defects(receipt) {
  const defects = [];
  if (!hasExactKeys(receipt, ["schemaVersion", "status", "counts", "digests", "closure"])) {
    return ["the capture receipt has an unexpected key set"];
  }
  if (receipt.schemaVersion !== DISPLAY_SCHEMA_VERSIONS.captureReceipt || receipt.status !== "captured") {
    defects.push("the capture receipt is not a captured v2 receipt");
  }
  if (!hasExactKeys(receipt.closure, DISPLAY_CLOSURE_KEYS)
      || DISPLAY_CLOSURE_KEYS.some((key) => receipt.closure[key] !== true)) {
    defects.push("the capture receipt does not close all nine predicates");
  }
  if (!hasExactKeys(receipt.counts, DISPLAY_COUNT_KEYS)) {
    defects.push("the capture receipt has an unexpected count key set");
  } else {
    const counts = receipt.counts;
    if (!integerInRange(counts.evidence, 1, Number.MAX_SAFE_INTEGER)
        || !integerInRange(counts.thumbnails, 0, 8)
        || !integerInRange(counts.chapters, 2, 12)
        || !integerInRange(counts.displayFrames, 2, 12)
        || counts.displayFrames !== counts.chapters
        || counts.thumbnails > counts.evidence) {
      defects.push("the capture receipt has invalid or inconsistent counts");
    }
  }
  if (!hasExactKeys(receipt.digests, DISPLAY_DIGEST_KEYS)
      || DISPLAY_DIGEST_KEYS.some((key) => !matches(receipt.digests[key], SHA256_HEX))) {
    defects.push("the capture receipt has an invalid digest set");
  }
  return defects;
}

function refuseAuthority(defects) {
  const error = new Error(defects.join("; "));
  error.code = "B6_AUTHORITY_INVALID";
  throw error;
}

/**
 * Build the v2 candidate authority.
 *
 * Every source must carry a CLOSED capture receipt: the authority is
 * positive only, so a limited, a failed and a not attempted source never
 * reach this owner.
 */
export function buildCandidateAuthorityV2({
  runId,
  registrySha256,
  protocol,
  sources,
  closureCounts,
  machineGatePositive = false,
  captureStatus = null
} = {}) {
  if (!Array.isArray(sources)) refuseAuthority(["the authority sources are not an array"]);
  if (!isPlainObject(protocol) || Object.keys(protocol).some((key) => ![
    "version", "rubricSha256", "promptSha256", "rubricByteCount", "promptByteCount"
  ].includes(key))) refuseAuthority(["the authority protocol has an unexpected key set"]);
  if (sources.some((source) => !hasExactKeys(source, B6_AUTHORITY_V2_SOURCE_KEYS))) {
    refuseAuthority(["an authority source has an unexpected key set"]);
  }
  const rows = sources.map((source) => Object.fromEntries(
    B6_AUTHORITY_V2_SOURCE_KEYS.map((key) => [key, source?.[key]])
  ));
  for (const row of rows) {
    const defects = captureReceiptV2Defects(row.captureReceipt);
    if (defects.length) refuseAuthority(defects);
  }
  const totals = rows.reduce(
    (accumulator, row) => {
      accumulator.evidence += Number(row.captureReceipt?.counts?.evidence ?? 0);
      accumulator.thumbnails += Number(row.captureReceipt?.counts?.thumbnails ?? 0);
      accumulator.chapters += Number(row.captureReceipt?.counts?.chapters ?? 0);
      accumulator.displayFrames += Number(row.captureReceipt?.counts?.displayFrames ?? 0);
      return accumulator;
    },
    { evidence: 0, thumbnails: 0, chapters: 0, displayFrames: 0 }
  );
  // The v2 authority exists only when the UNCHANGED machine gate is
  // positive and every display capture closed.  Six captured displays alone
  // are never sufficient.
  const capturedSources = rows.filter((source) => source.captureReceipt?.status === "captured").length;
  const status = captureStatus ?? (capturedSources === rows.length ? "captured" : "failed");
  const authority = {
    schemaVersion: B6_AUTHORITY_V2_SCHEMA,
    runId,
    registrySha256,
    machineGatePositive,
    captureStatus: status,
    protocol: {
      version: protocol?.version,
      rubricSha256: protocol?.rubricSha256,
      promptSha256: protocol?.promptSha256
    },
    closureCounts: closureCounts ?? totals,
    sources: rows
  };
  const defects = candidateAuthorityV2Defects(authority);
  if (defects.length) refuseAuthority(defects);
  return authority;
}

/**
 * Build the v2 candidate authority from the RE-READ display bundles and
 * the machine rows.
 *
 * This is the ONE owner of that composition: the publisher and every
 * offline proof build the authority from the same inputs, so the authority
 * that the publisher recomputes is byte for byte the authority that the
 * review rows were bound to.
 *
 * @param {object} input
 * @param {Array} input.sources the per-source {order, bvid, bundle, machineRow};
 * bundle is the resolved readDisplayReviewBundle result, never its Promise
 * @returns {object} the v2 candidate authority
 */
export function buildAuthorityV2FromDisplaySources({
  runId,
  registrySha256,
  protocol,
  machineGatePositive = false,
  captureStatus = null,
  sources = [],
} = {}) {
  return buildCandidateAuthorityV2({
    runId,
    registrySha256,
    protocol,
    machineGatePositive,
    captureStatus,
    sources: (sources ?? []).map((source) => {
      const bundle = source.bundle ?? null;
      const machineRow = source.machineRow ?? null;
      const documents = bundle?.bundle;
      const binding = documents?.reviewBinding?.binding;
      const reviewBinding = documents?.reviewBinding;
      const manifest = documents?.displayManifest;
      const receipt = bundle?.receipt;
      if (bundle?.ok !== true || captureReceiptV2Defects(receipt).length
          || !isPlainObject(binding) || !isPlainObject(manifest)
          || !isPlainObject(documents?.source)) {
        refuseAuthority(["an authority source has no validated display bundle"]);
      }
      const expectedSource = { runId, registrySha256, order: source.order, bvid: source.bvid };
      if (canonicalJson(reviewBinding.source) !== canonicalJson(expectedSource)
          || canonicalJson(documents.source) !== canonicalJson(expectedSource)
          || canonicalJson(binding) !== canonicalJson(manifest.binding)
          || ["taskId", "taskRevision", "sourceIdentity", "dependencyGeneration"].some(
            (key) => binding[key] !== machineRow?.receipt?.[key]
          )
          || binding.derivativeSha256 !== machineRow?.receipt?.derivativeSha256
          || receipt.digests.artifactSha256 !== binding.derivativeSha256
          || receipt.digests.evidenceCatalogSha256 !== binding.evidenceCatalogSha256
          || receipt.digests.displayManifestSha256 !== canonicalSha256(manifest)
          || !Array.isArray(manifest.chapters) || !Array.isArray(manifest.frames)
          || receipt.counts.chapters !== manifest.chapters.length
          || receipt.counts.displayFrames !== manifest.frames.length
          || reviewBinding.displayManifestSha256 !== receipt.digests.displayManifestSha256
          || reviewBinding.captureManifestSha256 !== receipt.digests.captureManifestSha256
          || !isPlainObject(documents.captureManifest)
          || receipt.digests.captureManifestSha256 !== captureManifestSha256(documents.captureManifest)
          || !isPlainObject(documents.seekMap)
          || receipt.digests.seekMapSha256 !== seekMapSha256(documents.seekMap)
          || documents.seekMap.displayGenerationId !== reviewBinding.displayGenerationId
          || documents.seekMap.displayManifestSha256 !== receipt.digests.displayManifestSha256
          || canonicalJson(reviewBinding.protocol) !== canonicalJson({
            version: protocol?.version, rubricSha256: protocol?.rubricSha256,
            promptSha256: protocol?.promptSha256
          })
          || receipt.digests.reviewBindingSha256 !== reviewBindingSha256(reviewBinding)
          || receipt.digests.bundleSha256 !== bundleSha256(receipt.digests)
          || documents.displayOperation?.state !== "committed"
          || documents.displayOperation?.cleanupState !== "complete"
          || documents.displayOperation?.failureCode !== null) {
        refuseAuthority(["an authority source does not bind its bundle, machine row and protocol"]);
      }
      return {
        order: source.order,
        bvid: source.bvid,
        taskId: machineRow?.receipt?.taskId ?? null,
        taskRevision: machineRow?.receipt?.taskRevision ?? null,
        sourceIdentity: machineRow?.receipt?.sourceIdentity ?? null,
        dependencyGeneration: machineRow?.receipt?.dependencyGeneration ?? null,
        semanticGenerationId: bundle?.bundle?.reviewBinding?.binding?.semanticGenerationId ?? null,
        displayGenerationId: bundle?.bundle?.reviewBinding?.displayGenerationId ?? null,
        captureReceipt: bundle?.receipt ?? null
      };
    })
  });
}

/**
 * The defects of a v2 candidate authority.
 *
 * The list is empty when the authority is exact.  Every defect is a
 * refusal: the aggregate never repairs an authority.
 */
export function candidateAuthorityV2Defects(authority, expected = {}) {
  const defects = [];
  if (!isPlainObject(expected)) return ["the expected authority binding is invalid"];
  if (!isPlainObject(authority)) {
    return ["the candidate authority is missing"];
  }
  const keys = Object.keys(authority).sort();
  const expectedKeys = [...B6_AUTHORITY_V2_KEYS].sort();
  if (keys.length !== expectedKeys.length || keys.some((key, index) => key !== expectedKeys[index])) {
    defects.push("the candidate authority has an unexpected key set");
  }
  if (authority.schemaVersion !== B6_AUTHORITY_V2_SCHEMA) {
    defects.push("the candidate authority has another schema version");
  }
  if (authority.machineGatePositive !== true) {
    defects.push("the candidate authority does not carry a positive machine gate");
  }
  if (authority.captureStatus !== "captured") {
    defects.push("the candidate authority does not carry a captured capture status");
  }
  if (!matches(authority.runId, /^gc-b6b-[0-9]{8}T[0-9]{6}Z$/)) {
    defects.push("the candidate authority has an invalid run id");
  }
  if (expected.runId && authority.runId !== expected.runId) {
    defects.push("the candidate authority belongs to another run");
  }
  if (authority.registrySha256 !== ACTIVE_REGISTRY_SHA256) {
    defects.push("the candidate authority has an invalid registry digest");
  }
  if (expected.registrySha256 && authority.registrySha256 !== expected.registrySha256) {
    defects.push("the candidate authority belongs to another registry");
  }
  const protocol = authority.protocol;
  if (!hasExactKeys(protocol, ["version", "rubricSha256", "promptSha256"])) {
    defects.push("the candidate authority carries no protocol");
  } else {
    if (protocol.version !== DISPLAY_SCHEMA_VERSIONS.protocol) {
      defects.push("the candidate authority carries another protocol version");
    }
    for (const key of ["rubricSha256", "promptSha256"]) {
      if (!matches(protocol[key], SHA256_HEX)) {
        defects.push(`the candidate authority carries no valid ${key}`);
      }
      if (expected[key] && protocol[key] !== expected[key]) {
        defects.push(`the candidate authority carries another ${key}`);
      }
    }
  }
  const counts = authority.closureCounts;
  if (!hasExactKeys(counts, DISPLAY_COUNT_KEYS)) {
    defects.push("the candidate authority carries no closure counts");
  } else {
    for (const key of ["evidence", "thumbnails", "chapters", "displayFrames"]) {
      const minimum = key === "evidence" ? 6 : key === "thumbnails" ? 0 : 12;
      const maximum = key === "evidence" ? Number.MAX_SAFE_INTEGER : key === "thumbnails" ? 48 : 72;
      if (!integerInRange(counts[key], minimum, maximum)) {
        defects.push(`the candidate authority carries an invalid ${key} count`);
      }
    }
    if (Number(counts.chapters ?? 0) < 12) {
      defects.push("the candidate authority does not carry the six complete chapters");
    }
    if (Number(counts.displayFrames ?? 0) < 12) {
      defects.push("the candidate authority does not carry the six complete display frames");
    }
  }
  if (!Array.isArray(authority.sources) || authority.sources.length !== 6) {
    defects.push("the candidate authority does not carry exactly six sources");
  } else {
    const orders = authority.sources.map((source) => source?.order);
    if (new Set(orders).size !== orders.length) {
      defects.push("the candidate authority repeats a source order");
    }
    authority.sources.forEach((source, index) => {
      const label = `the authority source ${index + 1}`;
      const sourceKeys = Object.keys(source ?? {}).sort();
      const expectedSourceKeys = [...B6_AUTHORITY_V2_SOURCE_KEYS].sort();
      if (
        sourceKeys.length !== expectedSourceKeys.length
        || sourceKeys.some((key, position) => key !== expectedSourceKeys[position])
      ) {
        defects.push(`${label} has an unexpected key set`);
      }
      if (source?.order !== FROZEN_SIX[index].order || source?.bvid !== FROZEN_SIX[index].bvid) {
        defects.push(`${label} is not the frozen order ${index + 1}`);
      }
      if (!matches(source?.taskId, /^media_task_[a-f0-9]{32}$/)) {
        defects.push(`${label} carries no task id`);
      }
      if (!integerInRange(source?.taskRevision, 1, Number.MAX_SAFE_INTEGER)) {
        defects.push(`${label} carries an invalid task revision`);
      }
      if (!matches(source?.semanticGenerationId, UUID_PATTERN)) {
        defects.push(`${label} carries an invalid semantic generation`);
      }
      if (!matches(source?.displayGenerationId, UUID_PATTERN)) {
        defects.push(`${label} carries an invalid display generation`);
      }
      if (!matches(source?.dependencyGeneration, /^depgen_[a-f0-9]{64}$/)) {
        defects.push(`${label} carries an invalid dependency generation`);
      }
      if (typeof source?.sourceIdentity !== "string"
          || source.sourceIdentity.includes("\n")
          || !new RegExp(`^portal:bilibili:${FROZEN_SIX[index].bvid}:[^:]+:[^:]+$`).test(source.sourceIdentity)) {
        defects.push(`${label} carries another or invalid full source identity`);
      }
      const receipt = source?.captureReceipt;
      for (const defect of captureReceiptV2Defects(receipt)) defects.push(`${label}: ${defect}`);
    });
    if (hasExactKeys(counts, DISPLAY_COUNT_KEYS)) {
      for (const key of DISPLAY_COUNT_KEYS) {
        const values = authority.sources.map((source) => source?.captureReceipt?.counts?.[key]);
        const validValues = values.every((value) => Number.isSafeInteger(value));
        const total = validValues ? values.reduce((sum, value) => sum + value, 0) : NaN;
        if (!validValues
            || !Number.isSafeInteger(total) || counts[key] !== total) {
          defects.push(`the authority ${key} total does not equal its six capture receipts`);
        }
      }
    }
  }
  return defects;
}

/** The authority source of one frozen order. */
export function authoritySourceV2(authority, order) {
  if (!authority || !Array.isArray(authority.sources)) return null;
  return authority.sources.find((source) => String(source?.order) === String(order)) ?? null;
}
