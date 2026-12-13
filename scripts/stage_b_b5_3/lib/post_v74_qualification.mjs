import { isDeepStrictEqual } from "node:util";
import { createHash } from "node:crypto";

const HASH = /^[a-f0-9]{64}$/;
const exact = (value, keys) => value && typeof value === "object" && !Array.isArray(value)
  && isDeepStrictEqual(Object.keys(value).sort(), [...keys].sort());
const utc = value => typeof value === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)
  && Number.isFinite(Date.parse(value)) && new Date(Date.parse(value)).toISOString() === value ? Date.parse(value) : null;

export const POST_V74_LOCAL_LIMITS = Object.freeze({
  browserStarts: 1, realSiteVisits: 0, cookieReads: 0, providerRequests: 0, runtimeStarts: 0, mediaTasks: 0, retries: 0,
});
export const POST_V74_LOCAL_RESERVATION =
  "docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-post-v74-local-start-16.json";
export function postV74ReservationPath(plan) {
  return plan?.sharedStart === 17 ? POST_V74_LOCAL_RESERVATION.replace("-16.json", "-17.json") : POST_V74_LOCAL_RESERVATION;
}

export function postV74LocalReservation({ intentSha256, approvalSha256, planSha256, reviewSha256, localSharedStart = 16 }) {
  return { schemaVersion: "navia-hpreview-post-v74-local-reservation/v1", localSharedStart,
    intentSha256, approvalSha256, planSha256, reviewSha256 };
}

function stableJson(value) {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort()
    .map(key => `${JSON.stringify(key)}:${stableJson(value[key])}`).join(",")}}`;
  return JSON.stringify(value);
}

export function postV74QualificationIntentDigest(plan, approval) {
  const { intentSha256, approvalSha256, ...local } = plan;
  return createHash("sha256").update(stableJson({
    local, runId: approval.runId, authorizationId: approval.authorizationId, realRootBasename: approval.shortRoot,
  })).digest("hex");
}

export function postV74QualificationReceiptPath(approvalSha256) {
  return HASH.test(approvalSha256 ?? "")
    ? `docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-post-v74-chromium-${approvalSha256}/qualification.json`
    : null;
}

export function validatePostV74LocalPlan(plan, { approval, approvalSha256, materialSha256, extension, nowMs }) {
  if (!exact(plan, ["schemaVersion", "approvalSha256", "materialSha256", "intentSha256", "browserIdentity",
    "mountBinding", "extensionManifestSha256", "backgroundJsSha256", "rootBasename", "notBeforeUtc",
    "expiresAtUtc", "sourcePins", "limits", ...(plan?.sharedStart === 17 ? ["sharedStart"] : [])])
    || plan.schemaVersion !== "navia-hpreview-post-v74-qualification-plan/v1"
    || ![plan.intentSha256, approvalSha256, materialSha256].every(value => HASH.test(value ?? ""))
    || !/^gc-b6b-[0-9]{8}T[0-9]{6}Z$/.test(approval?.runId ?? "")
    || approval.authorizationId !== approval.runId.replace("gc-b6b-", "authorization-hpreview-c3b-")
    || !/^nhp-[a-f0-9]{16}$/.test(approval.shortRoot ?? "")
    || plan.approvalSha256 !== approvalSha256 || plan.materialSha256 !== materialSha256
    || approval?.materialVerificationSha256 !== materialSha256
    || !isDeepStrictEqual(approval.localQualification, { intentSha256: plan.intentSha256, ...POST_V74_LOCAL_LIMITS,
      ...(plan.sharedStart === 17 ? { sharedStart: 17 } : {}) })
    || !isDeepStrictEqual(plan.limits, POST_V74_LOCAL_LIMITS)
    || plan.extensionManifestSha256 !== extension?.extensionManifestSha256
    || plan.backgroundJsSha256 !== extension?.backgroundJsSha256
    || !/^nhp-[a-f0-9]{16}$/.test(plan.rootBasename ?? "") || plan.rootBasename === approval.shortRoot
    || !exact(plan.mountBinding, ["schemaVersion", "directoryIdentity"])
    || plan.mountBinding.schemaVersion !== "navia-hpreview-post-v74-build-mount/v1"
    || !exact(plan.mountBinding.directoryIdentity, ["dev", "ino", "uid"])
    || !Object.values(plan.mountBinding.directoryIdentity).every(value => Number.isSafeInteger(value) && value > 0)
    || !exact(plan.browserIdentity, ["source", "transportClass", "headless", "playwrightVersion", "executableBasename",
      "executableBytes", "executableSha256"])
    || plan.browserIdentity.transportClass !== "linux_playwright" || plan.browserIdentity.headless !== false
    || plan.browserIdentity.executableBasename !== "chrome"
    || !Number.isSafeInteger(plan.browserIdentity.executableBytes) || plan.browserIdentity.executableBytes <= 0
    || !HASH.test(plan.browserIdentity.executableSha256 ?? "")
    || !plan.sourcePins || Array.isArray(plan.sourcePins) || typeof plan.sourcePins !== "object"
    || Object.keys(plan.sourcePins).length < 1 || !Object.values(plan.sourcePins).every(value => HASH.test(value ?? ""))
    || plan.intentSha256 !== postV74QualificationIntentDigest(plan, approval)) return false;
  const start = utc(plan.notBeforeUtc), expiry = utc(plan.expiresAtUtc);
  const approvalStart = utc(approval.notBeforeUtc), approvalEnd = utc(approval.expiresAtUtc);
  return [start, expiry, approvalStart, approvalEnd, nowMs].every(Number.isFinite)
    && approvalStart <= start && start <= nowMs && nowMs < expiry && expiry <= approvalEnd
    && expiry - start <= 30 * 60 * 1000;
}

export function validatePostV74QualificationReceipt(receipt, { plan, planSha256, reviewSha256, nowMs }) {
  if (!exact(receipt, ["schemaVersion", "intentSha256", "planSha256", "reviewSha256", "approvalSha256",
    "browserExecutableSha256", "extensionManifestSha256", "backgroundJsSha256", "startedAtUtc", "finishedAtUtc",
    "localSharedStart", "reservationSha256", "diagnostic", "exitCode", "exitObserved", "namespaceExited", "browserClosed",
    "scratchRemoved", "ownedRootRemoved", "hostBuildUnchanged"])
    || receipt.schemaVersion !== "navia-hpreview-post-v74-qualification/v1"
    || ![planSha256, reviewSha256, receipt.reservationSha256].every(value => HASH.test(value ?? ""))
    || receipt.planSha256 !== planSha256 || receipt.reviewSha256 !== reviewSha256
    || receipt.intentSha256 !== plan?.intentSha256 || receipt.approvalSha256 !== plan?.approvalSha256
    || receipt.browserExecutableSha256 !== plan?.browserIdentity?.executableSha256
    || receipt.extensionManifestSha256 !== plan?.extensionManifestSha256
    || receipt.backgroundJsSha256 !== plan?.backgroundJsSha256
    || receipt.localSharedStart !== (plan?.sharedStart ?? 16) || receipt.exitCode !== 0
    || !["exitObserved", "namespaceExited", "browserClosed", "scratchRemoved", "ownedRootRemoved",
      "hostBuildUnchanged"].every(key => receipt[key] === true)
    || !isDeepStrictEqual(receipt.diagnostic, {
      launchAttempts: 1, muted: true, localPageVerified: true, exactWorkerVerified: true,
    })) return false;
  const from = utc(plan.notBeforeUtc), to = utc(plan.expiresAtUtc);
  const start = utc(receipt.startedAtUtc), finish = utc(receipt.finishedAtUtc);
  return [from, to, start, finish, nowMs].every(Number.isFinite)
    && from <= start && start <= finish && finish <= nowMs && nowMs < to;
}
