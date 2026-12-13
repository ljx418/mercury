import { createHash } from "node:crypto";
import fs from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { claimPreviewAttempt, previewAttemptStorePath, privateDirectoryIdentity,
  sameDirectoryIdentity } from "./preview_operation_custody.mjs";

export const PREVIEW_STANDING_WINDOW = Object.freeze({
  path: "docs/active/project/design/stage-c-route-a-hpreview-standing-window.json",
  sha256: "ec994c026d3d402ea547ce619a45fbfeed41b76a372bdd8fb9a34ca7afa5da9e",
  profile: "route_a_standing_window_20261206",
  startUtc: "2026-12-06T12:20:12Z",
  endUtc: "2026-12-07T00:20:12Z",
  maximumAttempts: 100,
});
export const PREVIEW_RENEWED_WINDOW = Object.freeze({
  path: "docs/active/project/design/stage-c-route-a-hpreview-renewed-window-2026-12-07.json",
  sha256: "d9a1c3c16e32376d27adab9bb64af88dd63404262aec931f2600ae0d3c98bf58",
  profile: "route_a_renewed_window_20261207",
  startUtc: "2026-12-07T04:12:00Z",
  endUtc: "2026-12-07T16:12:00Z",
  runId: "gc-b6b-20261207T042000Z",
  diagnosticId: "hpreview-synthesis-neutral-20261207T041500Z",
  ordinal: 7,
  neutralSharedStart: 9,
});

const sha256 = value => createHash("sha256").update(value).digest("hex");
const runPattern = /^gc-b6b-[0-9]{8}T[0-9]{6}Z$/;
const authPattern = /^authorization-hpreview-c3b-[0-9]{8}T[0-9]{6}Z$/;
const hashPattern = /^[a-f0-9]{64}$/;
const validOrdinal = ordinal => Number.isInteger(ordinal) && ordinal >= 1 && ordinal <= PREVIEW_STANDING_WINDOW.maximumAttempts;

function utc(value) {
  const millis = Date.parse(value);
  if (typeof value !== "string" || !Number.isFinite(millis)) return null;
  const iso = new Date(millis).toISOString();
  return value === iso || value === iso.replace(".000Z", "Z") ? millis : null;
}

export function standingWindowTimingValid({ approvedAtUtc, latestStartUtc, sessionStopUtc,
  cleanupByUtc, deleteByUtc, ordinal }, now = Date.now(), window = PREVIEW_STANDING_WINDOW) {
  if (window !== PREVIEW_STANDING_WINDOW && (window !== PREVIEW_RENEWED_WINDOW || ordinal !== window.ordinal)) return false;
  const start = utc(window.startUtc), end = utc(window.endUtc);
  const dates = [approvedAtUtc, latestStartUtc, sessionStopUtc, cleanupByUtc, deleteByUtc].map(utc);
  if (!validOrdinal(ordinal) || dates.some(value => value === null) || !Number.isFinite(now)) return false;
  const [approved, latest, session, cleanup, disposal] = dates;
  return approved >= start && approved <= now && now < latest && latest < session
    && session <= cleanup && cleanup <= disposal && disposal <= end && session - approved <= 30 * 60 * 1000;
}

function claimFacts(input, ordinal) {
  if (!validOrdinal(ordinal) || !runPattern.test(input?.runId ?? "") || !authPattern.test(input?.authorizationId ?? "")
      || !hashPattern.test(input?.planSha256 ?? "") || utc(input?.deleteByUtc) === null) return null;
  const slotId = `hpreview-standing-${PREVIEW_STANDING_WINDOW.sha256}-${ordinal}`;
  const boundPlan = sha256(JSON.stringify([ordinal, input.planSha256, input.runId, input.authorizationId]));
  return { ...input, runId: slotId, authorizationId: slotId, planSha256: boundPlan };
}

function readBoundClaim(directory, expected) {
  const { runId, authorizationId, planSha256, deleteByUtc } = expected;
  const runSha256 = sha256(runId);
  const fd = fs.openSync(`/proc/self/fd/${directory}/${runSha256}.attempt`,
    fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const stat = fs.fstatSync(fd);
    return stat.isFile() && stat.uid === process.getuid() && stat.nlink === 1 && stat.size <= 2048
      && isDeepStrictEqual(JSON.parse(fs.readFileSync(fd, "utf8")), {
        schemaVersion: "navia-preview-attempt/v1", runSha256, authorizationSha256: sha256(authorizationId),
        planSha256, deleteByUtc,
      });
  } finally { fs.closeSync(fd); }
}

function readStandingClaims(input, ordinal, requireRun) {
  const slot = claimFacts(input, ordinal);
  if (!slot) return false;
  const store = input.store ?? previewAttemptStorePath();
  let directory;
  try {
    if (!sameDirectoryIdentity(privateDirectoryIdentity(store), input.storeIdentity)) return false;
    directory = fs.openSync(store, fs.constants.O_RDONLY | fs.constants.O_DIRECTORY | fs.constants.O_NOFOLLOW);
    return sameDirectoryIdentity(fs.fstatSync(directory), input.storeIdentity)
      && readBoundClaim(directory, slot) && (!requireRun || readBoundClaim(directory, input));
  } catch { return false; }
  finally { if (directory !== undefined) fs.closeSync(directory); }
}

export const standingClaimsMatch = (input, ordinal) => readStandingClaims(input, ordinal, true);
export const standingSlotMatches = (input, ordinal) => readStandingClaims(input, ordinal, false);

export function claimStandingPreviewAttempt({ input, ordinal, mayClaim, previousCloseoutVerified, onReserved = () => {} }) {
  const slot = claimFacts(input, ordinal);
  if (!slot || previousCloseoutVerified !== true || mayClaim?.() !== true) return false;
  // The slot is spent first. A partial reservation cannot authorize another
  // identity, skip the previous-run proof, or enlarge the standing ceiling.
  if (!claimPreviewAttempt(slot)) return false;
  onReserved();
  return mayClaim() === true && claimPreviewAttempt(input);
}
