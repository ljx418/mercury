import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { privateDirectoryIdentity } from "../lib/preview_operation_custody.mjs";
import { claimStandingPreviewAttempt, standingClaimsMatch, standingSlotMatches,
  standingWindowTimingValid } from "../lib/preview_standing_window.mjs";

const time = { approvedAtUtc: "2026-12-06T12:25:00Z", latestStartUtc: "2026-12-06T12:27:00Z",
  sessionStopUtc: "2026-12-06T12:49:00Z", cleanupByUtc: "2026-12-06T12:50:00Z",
  deleteByUtc: "2026-12-06T12:52:00Z", ordinal: 1 };
const now = Date.parse("2026-12-06T12:26:00Z");
test("the window refuses backdating, expiry, expanded sessions and slots outside 1..100", () => {
  assert.equal(standingWindowTimingValid(time, now), true);
  for (const change of [{ ordinal: 0 }, { ordinal: 101 }, { approvedAtUtc: "2026-12-06T12:20:11Z" },
    { deleteByUtc: "2026-12-07T00:20:13Z" }, { sessionStopUtc: "2026-12-06T12:55:01Z",
      cleanupByUtc: "2026-12-06T12:57:00Z", deleteByUtc: "2026-12-06T12:58:00Z" }]) {
    assert.equal(standingWindowTimingValid({ ...time, ...change }, now), false);
  }
  assert.equal(standingWindowTimingValid(time, Date.parse(time.latestStartUtc)), false);
});

test("a durable reservation cannot replay a standing slot, plan or authorization", t => {
  const store = fs.mkdtempSync(path.join(os.tmpdir(), "navia-standing-test-"));
  t.after(() => fs.rmSync(store, { recursive: true }));
  const input = { store, storeIdentity: privateDirectoryIdentity(store), runId: "gc-b6b-20261206T122600Z",
    authorizationId: "authorization-hpreview-c3b-20261206T122600Z", deleteByUtc: time.deleteByUtc, planSha256: "a".repeat(64) };
  const requested = { input, ordinal: 1, mayClaim: () => true, previousCloseoutVerified: true };
  assert.equal(claimStandingPreviewAttempt({ ...requested, previousCloseoutVerified: false }), false);
  assert.deepEqual(fs.readdirSync(store), []);
  assert.equal(claimStandingPreviewAttempt(requested), true);
  assert.equal(standingClaimsMatch(input, 1), true);
  assert.equal(standingClaimsMatch(input, 2), false);
  assert.equal(standingClaimsMatch({ ...input, planSha256: "b".repeat(64) }, 1), false);
  const second = { ...input, runId: "gc-b6b-20261206T122601Z",
    authorizationId: "authorization-hpreview-c3b-20261206T122601Z" };
  assert.equal(claimStandingPreviewAttempt({ ...requested, input: second }), false);
  assert.equal(standingClaimsMatch(second, 1), false);
  let checks = 0;
  assert.equal(claimStandingPreviewAttempt({ ...requested, input: second, ordinal: 2, mayClaim: () => ++checks === 1 }), false);
  assert.equal(standingClaimsMatch(second, 2), false);
  assert.equal(standingSlotMatches(second, 2), true);
  assert.equal(claimStandingPreviewAttempt({ ...requested, input: second, ordinal: 2 }), false);
  assert.equal(fs.readdirSync(store).length, 3);
});
