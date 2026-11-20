// The VERSION SPECIFIC aggregate adapter of the v2 acceptance family.
//
// The frozen encoding forbids the v1 aggregate to be invoked on an
// authority/v2 as if its validator supported it.  This module is the
// explicit adapter: it validates the v2 authority with the v2 validator and
// then applies the UNCHANGED judgment rules to the review rows and to the
// repeated sentinel.
//
// The thresholds are NOT relaxed and NOT raised:
//
//   * the four frozen axes, each an integer 1..5 and each at least 4;
//   * zero critical errors on every row;
//   * a complete six source denominator, one row per authority source;
//   * the sentinel reviewed TWICE, in different sessions and at different
//     positions, with the same material claim set, the same verdicts and an
//     axis drift of at most one;
//   * no Provider identity anywhere, at any depth.

import { FROZEN_SIX } from "./registry.mjs";
import {
  B6_AGGREGATE_FAILURE,
  B6_AXIS_MINIMUM,
  B6_CRITICAL_ERRORS,
  B6_MATERIAL_CLAIM_KEYS,
  B6_REVIEW_ROW_KEYS,
  B6_RUBRIC_AXES,
  B6_SCORE_MAXIMUM,
  B6_SCORE_MINIMUM,
  B6_SENTINEL_REVIEW_KEYS,
  B6_SENTINEL_SOURCE_ORDER,
  B6_VERDICTS,
  checkAxes,
  checkCriticalErrors,
  checkMaterialClaims,
  findProviderIdentityKeys,
  hasExactKeys,
  isPlainObject
} from "./b6_aggregate.mjs";
import { authoritySourceV2, candidateAuthorityV2Defects } from "./b6_authority_v2.mjs";
import { reviewPrecommitScheduleDefectsV2 } from "./review_protocol_v2.mjs";

/** The aggregate of the v2 family. */
export const B6_AGGREGATE_V2_SCHEMA = "v3-5.10-b6-semantic-aggregate/v2";

const SHA256_HEX = /^[a-f0-9]{64}$/;

/**
 * Evaluate the v2 semantic aggregate.
 *
 * @param {object} input
 * @param {Array} input.rows the six per-source review rows
 * @param {object|null} input.sentinel the repeated sentinel review
 * @param {object} input.authority the CANDIDATE AUTHORITY/v2 (REQUIRED)
 * @param {object} input.precommit verified v2 precommit (REQUIRED); rows are in its first-pass presentation order
 * @param {object} input.expected the frozen rubric and prompt hashes
 */
export function evaluateB6AggregateV2({
  rows = [],
  sentinel = null,
  authority = null,
  precommit = null,
  expected = {}
} = {}) {
  const failures = [];
  const fail = (code, detail) => failures.push({ code, detail });
  if (!isPlainObject(expected)) {
    fail(B6_AGGREGATE_FAILURE.BINDING, "the expected review binding is invalid");
    expected = {};
  }
  const { rubricSha256 = null, promptSha256 = null } = expected;
  if (!Array.isArray(rows)) {
    fail(B6_AGGREGATE_FAILURE.ROW_SCHEMA, "the review rows are not an array");
    rows = [];
  }

  // 1. The CANDIDATE AUTHORITY/v2 is REQUIRED and it is validated by the
  //    v2 validator.  The v1 validator is never used here.
  if (!authority) {
    fail(B6_AGGREGATE_FAILURE.AUTHORITY_MISSING, "the candidate authority is missing");
  } else {
    for (const defect of candidateAuthorityV2Defects(authority, expected)) {
      fail(B6_AGGREGATE_FAILURE.AUTHORITY_INVALID, defect);
    }
    if (authority.machineGatePositive !== true) {
      fail(B6_AGGREGATE_FAILURE.MACHINE_GATE, "the candidate authority does not carry a positive machine gate");
    }
  }

  // 2. The frozen rubric and prompt hashes are REQUIRED.
  if (typeof rubricSha256 !== "string" || rubricSha256.length !== 64 || !SHA256_HEX.test(rubricSha256)) {
    fail(B6_AGGREGATE_FAILURE.HASH_MISSING, "the expected rubric hash is missing");
  }
  if (typeof promptSha256 !== "string" || promptSha256.length !== 64 || !SHA256_HEX.test(promptSha256)) {
    fail(B6_AGGREGATE_FAILURE.HASH_MISSING, "the expected prompt hash is missing");
  }

  // The verified precommit carries the existing schedule, not new row fields.
  // Array position is the first-pass position because review rows have no
  // position field in their frozen key set.
  const scheduleDefects = reviewPrecommitScheduleDefectsV2(precommit, {
    expectedRunId: authority?.runId ?? expected.runId ?? null,
    rubricSha256: authority?.protocol?.rubricSha256 ?? rubricSha256,
    promptSha256: authority?.protocol?.promptSha256 ?? promptSha256
  });
  for (const defect of scheduleDefects) {
    fail(B6_AGGREGATE_FAILURE.BINDING, `the required v2 precommit is invalid: ${defect}`);
  }

  // 3. The six rows, one per authority source, all COMPLETE and bound.
  const seen = new Set();
  for (const [position, row] of rows.entries()) {
    if (!isPlainObject(row)) {
      fail(B6_AGGREGATE_FAILURE.ROW_MISSING, "a review row is not an object");
      continue;
    }
    if (!hasExactKeys(row, B6_REVIEW_ROW_KEYS)) {
      fail(B6_AGGREGATE_FAILURE.ROW_SCHEMA, `the row ${String(row.order)} has an unexpected key set`);
    }
    const order = String(row.order);
    if (typeof row.order !== "string" || row.order !== precommit?.reviewOrder?.[position]) {
      fail(B6_AGGREGATE_FAILURE.ROW_ORDER, `the row at presentation position ${position + 1} is not the precommitted source`);
    }
    if (row.reviewSessionId !== precommit?.firstPass?.sessionId) {
      fail(B6_AGGREGATE_FAILURE.BINDING, `the row ${order} is not in the precommitted first session`);
    }
    if (seen.has(order)) {
      fail(B6_AGGREGATE_FAILURE.ROW_DUPLICATE, `the source order ${order} appears twice`);
    }
    seen.add(order);
    const expectedRow = FROZEN_SIX.find((entry) => entry.order === order);
    if (!expectedRow) {
      fail(B6_AGGREGATE_FAILURE.ROW_ORDER, `the source order ${order} is not a registry order`);
    } else if (row.bvid !== expectedRow.bvid) {
      fail(B6_AGGREGATE_FAILURE.ROW_ORDER, `the order ${order} carries ${String(row.bvid)} instead of ${expectedRow.bvid}`);
    }
    if (row.disposition !== "complete") {
      fail(B6_AGGREGATE_FAILURE.ROW_NOT_COMPLETE, `the row ${order} is ${String(row.disposition ?? "absent")}`);
    }
    if (typeof row.reviewSessionId !== "string" || !row.reviewSessionId.trim()) {
      fail(B6_AGGREGATE_FAILURE.ROW_SCHEMA, `the row ${order} has no review session`);
    }
    for (const key of findProviderIdentityKeys(row)) {
      fail(B6_AGGREGATE_FAILURE.PROVIDER_LEAK, `the row ${order} carries the Provider identity field ${key}`);
    }
    if (rubricSha256 && row.rubricSha256 !== rubricSha256) {
      fail(B6_AGGREGATE_FAILURE.RUBRIC_DRIFT, `the row ${order} used another rubric`);
    }
    if (promptSha256 && row.promptSha256 !== promptSha256) {
      fail(B6_AGGREGATE_FAILURE.PROMPT_DRIFT, `the row ${order} used another prompt`);
    }
    // The row is bound to its v2 authority source.  The bundle and the
    // binding digests live in the capture receipt of the source.
    const source = authoritySourceV2(authority, order);
    if (!source) {
      fail(B6_AGGREGATE_FAILURE.BINDING, `the row ${order} has no authority source`);
    } else {
      for (const key of ["bvid", "taskId", "sourceIdentity"]) {
        if (row[key] !== source[key]) {
          fail(B6_AGGREGATE_FAILURE.BINDING, `the row ${order} ${key} is ${String(row[key])} and the authority declares ${String(source[key])}`);
        }
      }
      if (row.taskRevision !== source.taskRevision) {
        fail(B6_AGGREGATE_FAILURE.BINDING, `the row ${order} task revision is ${String(row.taskRevision)} and the authority declares ${String(source.taskRevision)}`);
      }
      const receipt = source.captureReceipt ?? {};
      if (String(row.bundleSha256) !== String(receipt.digests?.bundleSha256)) {
        fail(B6_AGGREGATE_FAILURE.BINDING, `the row ${order} is not bound to the authority bundle digest`);
      }
      if (String(row.reviewBindingSha256) !== String(receipt.digests?.reviewBindingSha256)) {
        fail(B6_AGGREGATE_FAILURE.BINDING, `the row ${order} is not bound to the authority review binding`);
      }
    }
    checkAxes(row.axes, `the row ${order}`, failures);
    checkCriticalErrors(row.criticalErrors, `the row ${order}`, failures);
    if (!B6_VERDICTS.includes(row.thesisVerdict)) {
      fail(B6_AGGREGATE_FAILURE.SENTINEL_VERDICT, `the row ${order} has the invalid thesis verdict ${String(row.thesisVerdict)}`);
    }
    checkMaterialClaims(row.materialClaimVerdicts, `the row ${order}`, failures);
  }
  for (const entry of FROZEN_SIX) {
    if (!seen.has(entry.order)) {
      fail(B6_AGGREGATE_FAILURE.ROW_MISSING, `the review lacks the source ${entry.order}/${entry.bvid}`);
    }
  }
  if (rows.length !== FROZEN_SIX.length) {
    fail(B6_AGGREGATE_FAILURE.ROW_MISSING, `the review carries ${rows.length} row(s), exactly ${FROZEN_SIX.length} are required`);
  }

  // 4. The sentinel: two exact reviews, independently and stably.
  if (!isPlainObject(sentinel) || !Array.isArray(sentinel.reviews) || sentinel.reviews.length !== 2) {
    fail(B6_AGGREGATE_FAILURE.SENTINEL_MISSING, "the sentinel was not reviewed exactly twice");
  } else {
    const [first, second] = sentinel.reviews;
    if (!isPlainObject(first) || !isPlainObject(second)) {
      fail(B6_AGGREGATE_FAILURE.SENTINEL_MISSING, "a sentinel review is not an object");
    } else {
      for (const [review, label, pass, positionKey] of [
        [first, "the first sentinel review", "firstPass", "firstPassPosition"],
        [second, "the second sentinel review", "secondPass", "secondPassPosition"]
      ]) {
        if (!hasExactKeys(review, B6_SENTINEL_REVIEW_KEYS)) {
          fail(B6_AGGREGATE_FAILURE.SENTINEL_SCHEMA, `${label} has an unexpected key set`);
        }
        for (const key of findProviderIdentityKeys(review)) {
          fail(B6_AGGREGATE_FAILURE.PROVIDER_LEAK, `${label} carries the Provider identity field ${key}`);
        }
        if (typeof review.reviewSessionId !== "string" || !review.reviewSessionId.trim()) {
          fail(B6_AGGREGATE_FAILURE.SENTINEL_SESSION, `${label} has no review session`);
        }
        if (review.reviewSessionId !== precommit?.[pass]?.sessionId) {
          fail(B6_AGGREGATE_FAILURE.SENTINEL_SESSION, `${label} does not use its precommitted session`);
        }
        if (review.position !== precommit?.sentinel?.[positionKey]) {
          fail(B6_AGGREGATE_FAILURE.SENTINEL_POSITION, `${label} does not use its precommitted position`);
        }
        if (!Number.isInteger(review.position) || review.position < 1 || review.position > FROZEN_SIX.length) {
          fail(B6_AGGREGATE_FAILURE.SENTINEL_POSITION, `${label} has the invalid position ${String(review.position)}`);
        }
        if (review.order !== B6_SENTINEL_SOURCE_ORDER) {
          fail(B6_AGGREGATE_FAILURE.SENTINEL_SCHEMA, `${label} does not review the frozen sentinel source`);
        }
        if (rubricSha256 && review.rubricSha256 !== rubricSha256) {
          fail(B6_AGGREGATE_FAILURE.RUBRIC_DRIFT, `${label} used another rubric`);
        }
        if (promptSha256 && review.promptSha256 !== promptSha256) {
          fail(B6_AGGREGATE_FAILURE.PROMPT_DRIFT, `${label} used another prompt`);
        }
        if (!B6_VERDICTS.includes(review.thesisVerdict)) {
          fail(B6_AGGREGATE_FAILURE.SENTINEL_VERDICT, `${label} has the invalid thesis verdict ${String(review.thesisVerdict)}`);
        }
        checkAxes(review.axes, label, failures);
        checkCriticalErrors(review.criticalErrors, label, failures);
        const source = authoritySourceV2(authority, review.order);
        if (!source) {
          fail(B6_AGGREGATE_FAILURE.BINDING, `${label} has no authority source`);
        } else if (String(review.reviewBindingSha256) !== String(source.captureReceipt?.digests?.reviewBindingSha256)) {
          fail(B6_AGGREGATE_FAILURE.BINDING, `${label} is not bound to the authority review binding`);
        }
      }
      const primary = rows.find((row) => row?.order === B6_SENTINEL_SOURCE_ORDER);
      if (!primary || primary.reviewSessionId !== first.reviewSessionId
          || primary.thesisVerdict !== first.thesisVerdict
          || B6_RUBRIC_AXES.some((axis) => primary.axes?.[axis] !== first.axes?.[axis])) {
        fail(B6_AGGREGATE_FAILURE.BINDING, "the first sentinel receipt is not the original first-pass judgment");
      }
      if (first.reviewSessionId && first.reviewSessionId === second.reviewSessionId) {
        fail(B6_AGGREGATE_FAILURE.SENTINEL_SESSION, "the two sentinel reviews share a session");
      }
      if (first.position === second.position) {
        fail(B6_AGGREGATE_FAILURE.SENTINEL_POSITION, "the two sentinel reviews share a position");
      }
      if (first.thesisVerdict !== second.thesisVerdict) {
        fail(B6_AGGREGATE_FAILURE.SENTINEL_REVERSED, "the sentinel thesis verdict reversed");
      }
      const firstClaims = checkMaterialClaims(first.materialClaimVerdicts, "the first sentinel review", failures);
      const secondClaims = checkMaterialClaims(second.materialClaimVerdicts, "the second sentinel review", failures);
      const primaryClaims = checkMaterialClaims(primary?.materialClaimVerdicts, "the sentinel primary row", failures);
      if (primaryClaims.size !== firstClaims.size
          || [...primaryClaims].some(([id, verdict]) => firstClaims.get(id) !== verdict)) {
        fail(B6_AGGREGATE_FAILURE.SENTINEL_CLAIM_SET, "the sentinel receipts do not retain the primary row's full claim judgments");
      }
      const firstIds = [...firstClaims.keys()].sort();
      const secondIds = [...secondClaims.keys()].sort();
      if (firstIds.length === 0 || secondIds.length === 0) {
        fail(B6_AGGREGATE_FAILURE.SENTINEL_CLAIM_SET, "a sentinel review has no material claim set");
      } else if (JSON.stringify(firstIds) !== JSON.stringify(secondIds)) {
        fail(B6_AGGREGATE_FAILURE.SENTINEL_CLAIM_SET, "the two sentinel reviews judge a different material claim set");
      } else {
        for (const claimId of firstIds) {
          if (firstClaims.get(claimId) !== secondClaims.get(claimId)) {
            fail(B6_AGGREGATE_FAILURE.SENTINEL_REVERSED, `the sentinel material claim ${claimId} reversed`);
          }
        }
      }
      for (const axis of B6_RUBRIC_AXES) {
        const left = first.axes?.[axis];
        const right = second.axes?.[axis];
        if (!Number.isInteger(left) || !Number.isInteger(right)) {
          fail(B6_AGGREGATE_FAILURE.AXIS_MISSING, `the sentinel has no ${axis} score`);
          continue;
        }
        if (Math.abs(left - right) > 1) {
          fail(B6_AGGREGATE_FAILURE.SENTINEL_SCORE_DRIFT, `the sentinel ${axis} drifted from ${left} to ${right}`);
        }
      }
    }
  }

  const counts = { complete: 0, limited: 0, blocked: 0, failed: 0, total: rows.length };
  for (const row of rows) {
    const disposition = String(row?.disposition ?? "complete");
    if (disposition in counts) counts[disposition] += 1;
  }

  return {
    schemaVersion: B6_AGGREGATE_V2_SCHEMA,
    ok: failures.length === 0,
    failures,
    counts,
    axisMinimum: B6_AXIS_MINIMUM,
    criticalErrorCodes: [...B6_CRITICAL_ERRORS],
    verdict: failures.length === 0 ? "positive" : "negative"
  };
}
