import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import fs from "node:fs";
import { claimPreviewAttempt, previewAttemptStorePath, privateDirectoryIdentity,
  sameDirectoryIdentity } from "./preview_operation_custody.mjs";
import { parseStrictJson } from "./strict_json.mjs";

const digest = value => createHash("sha256").update(value).digest("hex");
const sha = value => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
const exact = (value, keys) => value !== null && typeof value === "object"
  && !Array.isArray(value) && Object.keys(value).length === keys.length
  && keys.every(key => Object.hasOwn(value, key));
const utc = value => {
  const ms = typeof value === "string" ? Date.parse(value) : NaN;
  if (!Number.isFinite(ms)) return NaN;
  const iso = new Date(ms).toISOString();
  return value === iso || value === iso.replace(".000Z", "Z") ? ms : NaN;
};

const effects = ["localQualification", "dualPreview"];
// The operator attribution pair is optional, but only as a pair, and only with
// the exact shape below. Every other key set stays exact, so a legacy envelope
// or decision keeps its previous accept and refuse conclusions unchanged.
const operatorKeys = ["operatorRole", "operatorRoleMigration"];
const keySetMatches = (value, required) => {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const present = operatorKeys.filter(key => Object.hasOwn(value, key));
  if (present.length !== 0 && present.length !== operatorKeys.length) return false;
  return required.every(key => Object.hasOwn(value, key))
    && Object.keys(value).length === required.length + present.length;
};
const operatorPairValid = value => {
  const present = operatorKeys.filter(key => Object.hasOwn(value, key));
  if (present.length === 0) return true;
  if (present.length !== operatorKeys.length) return false;
  if (typeof value.operatorRole !== "string" || !value.operatorRole.trim()) return false;
  return exact(value.operatorRoleMigration, ["path", "sha256"])
    && typeof value.operatorRoleMigration.path === "string" && !!value.operatorRoleMigration.path
    && sha(value.operatorRoleMigration.sha256);
};
const order5 = { order: 5, bvid: "BV1HTbi6LERi", mode: "full", requests: 8, graph: 1 };
const order6 = { order: 6, bvid: "BV1qM9fB8Eb2", mode: "core", requests: 8, graph: 0 };
const bounds = {
  localQualification: { browser: 1, cookie: 0, provider: 0, publicMetadata: 0, sources: [], retries: 0 },
  dualPreview: { browser: 1, cookie: 1, provider: 16, publicMetadata: 2, sources: [order5, order6], retries: 0 },
};

export function checkPreviewAuthorityEnvelope({ envelopeBytes, expectedSha256, approvalBytes, approvalSha256, intent,
  previousCloseoutVerified, previousCloseoutSha256, now = Date.now() }) {
  const refused = code => ({ ok: false, code });
  let envelope, approval;
  try {
    if (!Buffer.isBuffer(envelopeBytes) || envelopeBytes.length > 8192 || !sha(expectedSha256)
        || digest(envelopeBytes) !== expectedSha256 || !Buffer.isBuffer(approvalBytes)
        || approvalBytes.length > 8192 || !sha(approvalSha256) || digest(approvalBytes) !== approvalSha256) {
      return refused("envelope_binding");
    }
    envelope = parseStrictJson(envelopeBytes);
    approval = parseStrictJson(approvalBytes);
  } catch { return refused("envelope_binding"); }
  if (!keySetMatches(envelope, ["schemaVersion", "decisionId", "purpose", "approvalSha256", "notBeforeUtc", "expiresAtUtc", "maximumStarts", "allowedEffects"])
      || !operatorPairValid(envelope)
      || envelope.schemaVersion !== "navia-preview-authority-envelope/v1"
      || typeof envelope.decisionId !== "string" || !/^decision_[a-f0-9]{32}$/.test(envelope.decisionId)
      || envelope.purpose !== "stage-c-hpreview" || envelope.approvalSha256 !== approvalSha256
      || !exact(envelope.maximumStarts, ["total", ...effects])
      || Object.values(envelope.maximumStarts).some(n => !Number.isSafeInteger(n) || n < 0 || n > 100)
      || envelope.maximumStarts.total < 1 || envelope.maximumStarts.total >
        envelope.maximumStarts.localQualification + envelope.maximumStarts.dualPreview
      || effects.some(effect => envelope.maximumStarts[effect] > envelope.maximumStarts.total)
      || !exact(envelope.allowedEffects, effects)
      || !effects.every(effect => isDeepStrictEqual(envelope.allowedEffects[effect], bounds[effect]))) return refused("envelope_shape");
  const scopeKeys = ["decisionId", "purpose", "notBeforeUtc", "expiresAtUtc", "maximumStarts", "allowedEffects"];
  if (!keySetMatches(approval, ["schemaVersion", "decision", ...scopeKeys])
      || !operatorPairValid(approval)
      || approval.schemaVersion !== "navia-preview-standing-user-decision/v1" || approval.decision !== "approved"
      || !scopeKeys.every(key => isDeepStrictEqual(approval[key], envelope[key]))) return refused("approval_scope");
  if (operatorKeys.some(key => Object.hasOwn(envelope, key)) !== operatorKeys.some(key => Object.hasOwn(approval, key))
      || (operatorKeys.some(key => Object.hasOwn(envelope, key))
        && !operatorKeys.every(key => isDeepStrictEqual(envelope[key], approval[key])))) return refused("approval_scope");
  if (!exact(intent, ["effect", "slot", "effectSlot", "runId", "authorizationId", "planSha256", "latestStartUtc",
    "sessionStopUtc", "cleanupByUtc", "deleteByUtc", "effects"])
      || !effects.includes(intent.effect) || !isDeepStrictEqual(intent.effects, bounds[intent.effect])
      || !/^gc-b6b-\d{8}T\d{6}Z$/.test(intent.runId ?? "")
      || !/^authorization-hpreview-c3b-\d{8}T\d{6}Z$/.test(intent.authorizationId ?? "")
      || intent.runId.slice("gc-b6b-".length) !== intent.authorizationId.slice("authorization-hpreview-c3b-".length)
      || !sha(intent.planSha256)) return refused("intent_scope");
  const maximum = envelope.maximumStarts;
  if (!(Number.isSafeInteger(intent.slot) && intent.slot >= 1 && intent.slot <= maximum.total
      && Number.isSafeInteger(intent.effectSlot) && intent.effectSlot >= 1 && intent.effectSlot <= maximum[intent.effect])) {
    return refused("budget_exhausted");
  }
  const [start, end, latest, session, cleanup, dispose] = [envelope.notBeforeUtc, envelope.expiresAtUtc,
    intent.latestStartUtc, intent.sessionStopUtc, intent.cleanupByUtc, intent.deleteByUtc].map(utc);
  if (![start, end, latest, session, cleanup, dispose, now].every(Number.isFinite)
      || !(start <= now && now < latest && latest < session && session < cleanup && cleanup < dispose
        && dispose <= end && session - now <= 30 * 60_000)) return refused("window_closed");
  if (previousCloseoutVerified !== true || !sha(previousCloseoutSha256)) return refused("previous_closeout_unknown");
  return { ok: true, code: null, decisionId: envelope.decisionId };
}

function slotIdentities(decisionId, intent, previousCloseoutSha256) {
  const namespace = `hpreview-envelope-${decisionId}`;
  return [`${namespace}-total-${intent.slot}`, `${namespace}-${intent.effect}-${intent.effectSlot}`,
    `${namespace}-after-${previousCloseoutSha256}`];
}

export function claimPreviewAuthorityEnvelope({ intent, store, storeIdentity, canStart, onReserved = () => {},
  clock = Date.now, claimRun = claimPreviewAttempt, ...authority }) {
  const check = () => checkPreviewAuthorityEnvelope({ ...authority, intent, now: clock() });
  const checked = check();
  if (!checked.ok || canStart?.() !== true) return checked.ok ? { ok: false, code: "entry_closed" } : checked;
  const base = { store, storeIdentity, planSha256: intent.planSha256, deleteByUtc: intent.deleteByUtc };
  const reserve = slot => claimPreviewAttempt({ ...base, runId: slot, authorizationId: slot });
  // A partial debit is spent, never refunded or accepted as a real attempt.
  const [total, effect, predecessor] = slotIdentities(checked.decisionId, intent, authority.previousCloseoutSha256);
  if (!reserve(total)) return { ok: false, code: "slot_spent" };
  onReserved();
  if (!reserve(effect) || !reserve(predecessor)
      || !check().ok || canStart() !== true
      || !claimRun({ ...base, runId: intent.runId, authorizationId: intent.authorizationId })) {
    return { ok: false, code: "spent_without_admission" };
  }
  return { ok: true, code: null };
}

// Receipt consumers prove the same immutable debit and distinct run claim.
// The caller supplies the independently verified launch time, not "now"
// after the qualification window has ended.
export function previewAuthorityClaimMatches({ store = previewAttemptStorePath(), storeIdentity, ...input }) {
  const checked = checkPreviewAuthorityEnvelope(input);
  if (!checked.ok) return false;
  const { intent, previousCloseoutSha256 } = input;
  const slots = slotIdentities(checked.decisionId, intent, previousCloseoutSha256);
  let directory;
  try {
    if (!sameDirectoryIdentity(privateDirectoryIdentity(store), storeIdentity)) return false;
    directory = fs.openSync(store, fs.constants.O_RDONLY | fs.constants.O_DIRECTORY | fs.constants.O_NOFOLLOW);
    if (!sameDirectoryIdentity(fs.fstatSync(directory), storeIdentity)) return false;
    const pairs = [...slots.map(slot => [slot, slot]), [intent.runId, intent.authorizationId]];
    return pairs.every(([runId, authorizationId]) => {
      const runSha256 = digest(runId);
      const fd = fs.openSync(`/proc/self/fd/${directory}/${runSha256}.attempt`,
        fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
      try {
        const st = fs.fstatSync(fd);
        return st.isFile() && st.uid === storeIdentity.uid && st.nlink === 1 && (st.mode & 0o777) === 0o600
          && st.size > 0 && st.size <= 2048 && isDeepStrictEqual(parseStrictJson(fs.readFileSync(fd)), {
            schemaVersion: "navia-preview-attempt/v1", runSha256, authorizationSha256: digest(authorizationId),
            planSha256: intent.planSha256, deleteByUtc: intent.deleteByUtc,
          });
      } finally { fs.closeSync(fd); }
    }) && sameDirectoryIdentity(privateDirectoryIdentity(store), storeIdentity);
  } catch { return false; }
  finally { if (directory !== undefined) fs.closeSync(directory); }
}
