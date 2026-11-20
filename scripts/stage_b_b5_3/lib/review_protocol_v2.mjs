// The v2 REVIEW PROTOCOL of the frozen acceptance package.
//
// The v1 rubric and prompt are immutable and keep their exact bytes and
// their exact meaning.  The v2 family has its OWN sealed rubric and prompt
// in the frozen acceptance package: the v1 digests are never relabelled as
// v2, and the v2 bytes never replace the v1 bytes.
//
// The protocol is an EXPLICIT version adapter: the caller states the
// family and the adapter returns the protocol of THAT family.

import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { FROZEN_SIX } from "./registry.mjs";
import { hasExactKeys } from "./b6_aggregate.mjs";

import {
  REVIEW_PROTOCOL_FAILURE,
  REVIEW_SENTINEL_REGISTRY_ORDER,
  reviewPrecommitStructureDefects,
} from "./review_protocol.mjs";

/** The protocol version of the v2 acceptance family. */
export const REVIEW_PROTOCOL_V2_SCHEMA = "v3-5.10-b6-review-protocol/v2";

/**
 * The precommit schema version of the v2 family.
 *
 * The v1 precommit is never accepted as a v2 precommit and a v2 precommit
 * is never accepted as a v1 one: the two families carry different protocol
 * bytes and a relabelled precommit is a forgery.
 */
export const REVIEW_PRECOMMIT_V2_SCHEMA = "v3-5.10-b6-review-precommit/v3";

/** The sealed files of the v2 protocol, inside the frozen acceptance package. */
export const REVIEW_PROTOCOL_V2_FILES = Object.freeze({
  rubric: "review-rubric.v2.md",
  prompt: "review-prompt.v2.md"
});

/** The failure codes of the protocol adapter. */
export const REVIEW_PROTOCOL_V2_FAILURE = Object.freeze({
  ROOT: "B6_PROTOCOL_PACKAGE_MISSING",
  FILE: "B6_PROTOCOL_FILE_MISSING",
  EMPTY: "B6_PROTOCOL_FILE_EMPTY"
});

function digestOf(file) {
  const bytes = fs.readFileSync(file);
  return {
    path: file,
    byteCount: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex")
  };
}

/**
 * Load the SEALED v2 protocol of the frozen acceptance package.
 *
 * The package root is EXPLICIT: the files are read from the sealed
 * acceptance subtree and their digests are computed from their bytes.
 *
 * @returns {{ok: boolean, code: string|null, protocol: object|null}}
 */
export function loadReviewProtocolV2({ contractRoot } = {}) {
  if (!contractRoot || typeof contractRoot !== "string") {
    return { ok: false, code: REVIEW_PROTOCOL_V2_FAILURE.ROOT, protocol: null };
  }
  const acceptanceRoot = path.resolve(contractRoot);
  const rubricFile = path.join(acceptanceRoot, REVIEW_PROTOCOL_V2_FILES.rubric);
  const promptFile = path.join(acceptanceRoot, REVIEW_PROTOCOL_V2_FILES.prompt);
  for (const file of [rubricFile, promptFile]) {
    if (!fs.existsSync(file)) {
      return { ok: false, code: REVIEW_PROTOCOL_V2_FAILURE.FILE, protocol: null };
    }
    if (fs.statSync(file).size === 0) {
      return { ok: false, code: REVIEW_PROTOCOL_V2_FAILURE.EMPTY, protocol: null };
    }
  }
  const rubric = digestOf(rubricFile);
  const prompt = digestOf(promptFile);
  return {
    ok: true,
    code: null,
    protocol: {
      version: REVIEW_PROTOCOL_V2_SCHEMA,
      rubricSha256: rubric.sha256,
      promptSha256: prompt.sha256,
      rubricByteCount: rubric.byteCount,
      promptByteCount: prompt.byteCount
    }
  };
}

/**
 * The protocol of one family.
 *
 * The v1 family keeps its frozen bytes; the v2 family uses the sealed v2
 * rubric and prompt of the acceptance package.  A missing v2 package is a
 * REFUSAL: the v1 digests are never reused for the v2 family.
 */
export function reviewProtocolForFamily({ family, contractRoot = null, v1 = null } = {}) {
  if (family === "v1") {
    if (!v1 || !v1.version || !v1.rubricSha256 || !v1.promptSha256) {
      return { ok: false, code: REVIEW_PROTOCOL_V2_FAILURE.ROOT, protocol: null };
    }
    return {
      ok: true,
      code: null,
      protocol: {
        version: v1.version,
        rubricSha256: v1.rubricSha256,
        promptSha256: v1.promptSha256
      }
    };
  }
  if (family === "v2") {
    return loadReviewProtocolV2({ contractRoot });
  }
  return { ok: false, code: REVIEW_PROTOCOL_V2_FAILURE.ROOT, protocol: null };
}

/**
 * The SEALED protocol identity of the v2 family, in the shape the precommit
 * records it.
 *
 * The path is the ACCEPTANCE-RELATIVE name of the sealed file: a precommit
 * never carries an absolute path.
 */
export function v2ProtocolIdentity({ contractRoot } = {}) {
  const sealed = loadReviewProtocolV2({ contractRoot });
  if (!sealed.ok) return { ok: false, code: sealed.code, identity: null };
  return {
    ok: true,
    code: null,
    identity: {
      rubric: {
        path: REVIEW_PROTOCOL_V2_FILES.rubric,
        present: true,
        byteCount: sealed.protocol.rubricByteCount,
        sha256: sealed.protocol.rubricSha256
      },
      prompt: {
        path: REVIEW_PROTOCOL_V2_FILES.prompt,
        present: true,
        byteCount: sealed.protocol.promptByteCount,
        sha256: sealed.protocol.promptSha256
      }
    }
  };
}

/**
 * Build the review precommit of the v2 family.
 *
 * The builder takes NO rubric, NO prompt, NO hash and NO byte string from
 * the caller: the protocol is the SEALED v2 package of the frozen
 * acceptance contract.  The v1 bytes are never reused and the v1 digests
 * are never relabelled.
 */
export function buildReviewPrecommitV2({
  runId = null,
  registryOrder,
  reviewOrder,
  firstSessionId,
  secondSessionId,
  sentinelRegistryOrder = REVIEW_SENTINEL_REGISTRY_ORDER,
  secondPassSentinelPosition = null,
  contractRoot = null,
} = {}) {
  const sealed = v2ProtocolIdentity({ contractRoot });
  if (!sealed.ok) return { ok: false, codes: [REVIEW_PROTOCOL_FAILURE.RUBRIC_MISSING], precommit: null };
  const order = [...(reviewOrder ?? [])];
  const firstPassPosition = order.indexOf(sentinelRegistryOrder) + 1;
  const secondPassPosition = Number(secondPassSentinelPosition ?? firstPassPosition);
  return {
    ok: true,
    codes: [],
    precommit: {
      schemaVersion: REVIEW_PRECOMMIT_V2_SCHEMA,
      batch: "GC-B6AE-C BLIND SEMANTIC REVIEW",
      runId: runId ?? null,
      registryOrder: [...(registryOrder ?? [])],
      reviewOrder: order,
      protocol: sealed.identity,
      firstPass: {
        sessionId: firstSessionId ?? null,
        order,
        sentinelPosition: firstPassPosition,
      },
      secondPass: {
        sessionId: secondSessionId ?? null,
        order,
        sentinelPosition: secondPassPosition,
      },
      sentinel: {
        registryOrder: sentinelRegistryOrder,
        firstPassPosition,
        secondPassPosition,
      },
    },
  };
}

/** Pure schedule validation for the aggregate; sealed bytes are checked by
 * reviewPrecommitDefectsV2 before the coordinator passes this precommit on.
 */
export function reviewPrecommitScheduleDefectsV2(precommit, {
  expectedRegistryOrder = FROZEN_SIX.map((source) => source.order),
  expectedRunId = null,
  rubricSha256 = null,
  promptSha256 = null
} = {}) {
  const failure = REVIEW_PROTOCOL_FAILURE;
  if (!hasExactKeys(precommit, ["schemaVersion", "batch", "runId", "registryOrder", "reviewOrder",
    "protocol", "firstPass", "secondPass", "sentinel"])) return [failure.SCHEMA];
  const codes = [];
  if (precommit.schemaVersion !== REVIEW_PRECOMMIT_V2_SCHEMA
      || typeof precommit.batch !== "string" || !precommit.batch.trim()) codes.push(failure.SCHEMA);
  if (typeof precommit.runId !== "string"
      || precommit.runId.match(/^gc-b6b-[0-9]{8}T[0-9]{6}Z$/)?.[0] !== precommit.runId
      || (expectedRunId !== null && precommit.runId !== expectedRunId)) {
    codes.push(failure.RUN_ID_MISSING);
  }
  for (const key of ["registryOrder", "reviewOrder"]) {
    const order = precommit[key];
    if (!Array.isArray(order) || order.length !== FROZEN_SIX.length
        || order.some((value) => typeof value !== "string")
        || new Set(order).size !== FROZEN_SIX.length) {
      codes.push(key === "registryOrder" ? failure.REGISTRY_ORDER : failure.REVIEW_ORDER);
    }
  }
  const frozenOrder = FROZEN_SIX.map((source) => source.order);
  if (!Array.isArray(precommit.registryOrder) || !Array.isArray(expectedRegistryOrder)
      || precommit.registryOrder.length !== frozenOrder.length
      || expectedRegistryOrder.length !== frozenOrder.length
      || precommit.registryOrder.some((value, index) => value !== frozenOrder[index]
        || value !== expectedRegistryOrder[index])) {
    codes.push(failure.REGISTRY_ORDER);
  }
  if (!hasExactKeys(precommit.protocol, ["rubric", "prompt"])) codes.push(failure.SCHEMA);
  for (const [key, wanted] of [["rubric", rubricSha256], ["prompt", promptSha256]]) {
    const record = precommit.protocol?.[key];
    if (!hasExactKeys(record, ["path", "present", "byteCount", "sha256"])
        || record.path !== REVIEW_PROTOCOL_V2_FILES[key] || record.present !== true
        || typeof record.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(record.sha256)
        || record.sha256.length !== 64) {
      codes.push(failure.SCHEMA);
    }
    if (!Number.isSafeInteger(record?.byteCount) || record.byteCount < 1) codes.push(failure.BYTE_COUNT);
    if (wanted !== null && record?.sha256 !== wanted) {
      codes.push(key === "rubric" ? failure.RUBRIC_DRIFT : failure.PROMPT_DRIFT);
    }
  }
  for (const key of ["firstPass", "secondPass"]) {
    const pass = precommit[key];
    if (!hasExactKeys(pass, ["sessionId", "order", "sentinelPosition"])) codes.push(failure.SCHEMA);
    if (typeof pass?.sessionId !== "string" || !pass.sessionId.trim()) codes.push(failure.SESSION_REUSED);
    if (!Number.isSafeInteger(pass?.sentinelPosition)) codes.push(failure.PASS_POSITION);
    if (!Array.isArray(pass?.order) || pass.order.some((value) => typeof value !== "string")) {
      codes.push(failure.PASS_ORDER);
    }
  }
  if (!hasExactKeys(precommit.sentinel, ["registryOrder", "firstPassPosition", "secondPassPosition"])) {
    codes.push(failure.SCHEMA);
  }
  if (precommit.sentinel?.registryOrder !== REVIEW_SENTINEL_REGISTRY_ORDER) codes.push(failure.SENTINEL_SOURCE);
  if (!Number.isSafeInteger(precommit.sentinel?.firstPassPosition)
      || !Number.isSafeInteger(precommit.sentinel?.secondPassPosition)) codes.push(failure.SENTINEL_POSITION);
  codes.push(...reviewPrecommitStructureDefects(precommit, { expectedRegistryOrder }));
  return [...new Set(codes)].sort();
}

/**
 * The defects of a v2 review precommit.
 *
 * The protocol comparison uses the SEALED v2 bytes of the frozen
 * acceptance package.  The structural rules are the shared ones of the
 * family: the run binding, the registry order, the review order, the two
 * distinct sessions and the two distinct sentinel positions.
 */
export function reviewPrecommitDefectsV2(precommit, { contractRoot = null, expectedRegistryOrder = null } = {}) {
  const codes = [];
  if (!precommit || typeof precommit !== "object" || Array.isArray(precommit)) {
    return { ok: false, codes: [REVIEW_PROTOCOL_FAILURE.SCHEMA] };
  }
  codes.push(...reviewPrecommitScheduleDefectsV2(precommit, {
    expectedRegistryOrder: expectedRegistryOrder ?? FROZEN_SIX.map((source) => source.order)
  }));
  if (precommit.schemaVersion !== REVIEW_PRECOMMIT_V2_SCHEMA) {
    codes.push(REVIEW_PROTOCOL_FAILURE.SCHEMA);
  }
  if (typeof precommit.runId !== "string" || !precommit.runId.trim()) {
    codes.push(REVIEW_PROTOCOL_FAILURE.RUN_ID_MISSING);
  }
  const sealed = v2ProtocolIdentity({ contractRoot });
  for (const [key, label] of [["rubric", "RUBRIC"], ["prompt", "PROMPT"]]) {
    const recorded = precommit.protocol?.[key] ?? null;
    if (!sealed.ok) {
      codes.push(REVIEW_PROTOCOL_FAILURE[`${label}_MISSING`]);
      continue;
    }
    const expected = sealed.identity[key];
    if (!recorded || recorded.present !== true) {
      codes.push(REVIEW_PROTOCOL_FAILURE[`${label}_MISSING`]);
      continue;
    }
    if (recorded.sha256 !== expected.sha256) {
      codes.push(REVIEW_PROTOCOL_FAILURE[`${label}_DRIFT`]);
    }
    if (Number(recorded.byteCount) !== Number(expected.byteCount)) {
      codes.push(REVIEW_PROTOCOL_FAILURE.BYTE_COUNT);
    }
    if (recorded.path !== expected.path) {
      codes.push(REVIEW_PROTOCOL_FAILURE.CALLER_SUPPLIED);
    }
  }
  codes.push(...reviewPrecommitStructureDefects(precommit, { expectedRegistryOrder }));
  return { ok: codes.length === 0, codes: [...new Set(codes)].sort() };
}

/**
 * Build AND validate the precommit of a v2 candidate.
 */
export function buildValidatedReviewPrecommitV2({
  runId,
  registryOrder,
  reviewOrder,
  firstSessionId,
  secondSessionId,
  sentinelRegistryOrder = REVIEW_SENTINEL_REGISTRY_ORDER,
  secondPassSentinelPosition = null,
  contractRoot = null,
} = {}) {
  const built = buildReviewPrecommitV2({
    runId,
    registryOrder,
    reviewOrder,
    firstSessionId,
    secondSessionId,
    sentinelRegistryOrder,
    secondPassSentinelPosition,
    contractRoot
  });
  if (!built.ok) return { ok: false, codes: built.codes, precommit: null };
  const verdict = reviewPrecommitDefectsV2(built.precommit, {
    contractRoot,
    expectedRegistryOrder: registryOrder
  });
  return { ok: verdict.ok, codes: verdict.codes, precommit: built.precommit };
}
