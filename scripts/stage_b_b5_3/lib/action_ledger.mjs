// The durable Stage action ledger.
//
// The ledger is APPEND-ONLY. It is created BEFORE the first external action
// and finalized in a finally path. It records ATTEMPTS and COUNTS only: never
// a Cookie value, never a secret length, never a private path, never a raw
// payload.
//
// It distinguishes the LIFETIME (stage) totals from the totals of ONE
// candidate run. A report may never present a candidate's counts as the
// stage's counts.
//
// The one-shot authorization identifier is consumed HERE, before any external
// action: a consumed identifier can never authorize a second visible run.

import fs from "node:fs";
import path from "node:path";
import { parseStrictJson, parseVersionEnvelope } from "./strict_json.mjs";

/** Every countable external action of the Stage B runner. */
export const LEDGER_EVENTS = Object.freeze([
  // The number of browser PROCESS LAUNCH ATTEMPTS. An attempt that exits
  // before the browser is established is still an attempt: it must never be
  // reported as zero external actions.
  "browserLaunchAttempt",
  // The number of ESTABLISHED owned browsers.
  "chromeLaunch",
  "visibleWindow",
  "runtimeStart",
  // The number of Runtime synthesize ENDPOINT invocations.
  "runtimeSynthesize",
  // The number of ACTUAL outbound Provider HTTP attempts.
  "providerCall",
  "download",
  "import",
  "mediaTask",
  "cookieInjection",
  "audioOutput",
  "tabCaptureAction",
  "focusEvent",
  "sourceAttempt",
  "sourceCompletion",
  // The GC-B6AE LOCAL display events.  They are never a runtimeSynthesize,
  // a providerCall or a download: the display generation is produced
  // locally, from the media that the task already consumed.
  "displayOperation",
  "decodeAttempt",
  "pngPublished",
]);

/**
 * The ledger's schema versions.
 *
 * `v1` is the HISTORICAL writer schema. It is READ, never rewritten, and
 * its records are never reinterpreted: a v1 record simply carries no
 * browser-launch attempt.
 *
 * `v2` is the CURRENT writer schema. It adds the browser launch ATTEMPT as
 * an explicit event, so an attempt that never established a browser is
 * never reported as zero external actions.
 */
export const LEDGER_SCHEMA_V1 = "v3-5.10-b5-stage-action/v1";
export const LEDGER_SCHEMA_V2 = "v3-5.10-b5-stage-action/v2";
/**
 * `v3` is the CURRENT writer schema.  It keeps the fifteen existing event
 * meanings and adds the three local display events.  A v1 or v2 record is
 * read historically and is NEVER interpreted as evidence of zero display
 * work.
 */
export const LEDGER_SCHEMA_V3 = "v3-5.10-b5-stage-action/v3";
/**
 * The CURRENT writer of the EXISTING candidate family.
 *
 * The writer schema is NOT changed by the display family: the historical
 * candidate keeps writing the bytes it always wrote.  A v3 display record
 * is written through the EXPLICIT `schemaVersion` dispatch below.
 */
export const LEDGER_SCHEMA = LEDGER_SCHEMA_V2;
/** Every schema version the READER accepts. */
export const LEDGER_READABLE_SCHEMAS = Object.freeze([LEDGER_SCHEMA_V1, LEDGER_SCHEMA_V2, LEDGER_SCHEMA_V3]);

/**
 * The EXACT record shape of one ledger line.
 *
 * A line that does not match it is MALFORMED: it is skipped AND it sets
 * `integrityOk = false`, which prevents a positive aggregate verdict.
 */
export const LEDGER_RECORD_KEYS = Object.freeze([
  "schemaVersion", "event", "count", "candidateRunId", "at", "detail",
]);

/** The allowed detail enums. A detail may only carry these. */
export const LEDGER_DETAIL_ENUMS = Object.freeze({
  stage: Object.freeze([
    "authorization_granted",
    "authorization_refused",
    "chrome_launched",
    // The GC-B6L browser LAUNCH ATTEMPT: a process launch that never
    // established a browser is still an external action.
    "browser_launch_attempted",
    "cookie_injected",
    "owned_window_focused",
    "runtime_started",
    "synthesis_invoked",
    "provider_attempted",
    "synthesis_published",
    "task_created",
  ]),
});

/** The allowed detail KEYS of the v1 and v2 records. */
export const LEDGER_DETAIL_KEYS = Object.freeze(Object.keys(LEDGER_DETAIL_ENUMS));

/**
 * The v3 display stages.
 *
 * A v3 display record carries the exact stage of its event.  The v1 and v2
 * stage vocabulary is unchanged, so an old record keeps its meaning.
 */
export const LEDGER_DISPLAY_STAGES = Object.freeze([
  "display_operation_reserved",
  "display_decode_attempted",
  "display_png_published",
]);

/** The exact detail keys of a v3 display record. */
export const LEDGER_DISPLAY_DETAIL_KEYS = Object.freeze(["stage", "order", "operationId", "sequence"]);

/** The display events of the v3 ledger. */
export const LEDGER_DISPLAY_EVENTS = Object.freeze(["displayOperation", "decodeAttempt", "pngPublished"]);

const UUID_PATTERN = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;

/**
 * Validate the detail of a v3 display record.
 *
 * The detail must carry exactly the stage, the six-source registry order,
 * the operation identity and the monotonic journal sequence.
 */
function validateDisplayDetail(detail) {
  if (!detail || typeof detail !== "object" || Array.isArray(detail)) {
    return { ok: false, reason: "detail_not_an_object" };
  }
  const keys = Object.keys(detail).sort();
  const expected = [...LEDGER_DISPLAY_DETAIL_KEYS].sort();
  if (keys.length !== expected.length || keys.some((key, index) => key !== expected[index])) {
    return { ok: false, reason: "display_detail_key_set_invalid" };
  }
  if (!LEDGER_DISPLAY_STAGES.includes(detail.stage)) {
    return { ok: false, reason: "display_detail_stage_invalid" };
  }
  if (typeof detail.order !== "string" || detail.order.length !== 1 || !/^[1-6]$/.test(detail.order)) {
    return { ok: false, reason: "display_detail_order_invalid" };
  }
  if (typeof detail.operationId !== "string" || detail.operationId.length !== 36 || !UUID_PATTERN.test(detail.operationId)) {
    return { ok: false, reason: "display_detail_operation_id_invalid" };
  }
  if (!Number.isSafeInteger(detail.sequence) || detail.sequence < 1) {
    return { ok: false, reason: "display_detail_sequence_invalid" };
  }
  return { ok: true, reason: null };
}

/** Validate the display-only wire payload shared by the projector and v3 ledger. */
export function validateDisplayLedgerEvent(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)
    || Object.keys(value).sort().join(",") !== "count,detail,event") {
    return { ok: false, reason: "display_event_key_set_invalid" };
  }
  if (!LEDGER_DISPLAY_EVENTS.includes(value.event)) return { ok: false, reason: "unknown_display_event" };
  const detail = validateDisplayDetail(value.detail);
  if (!detail.ok) return detail;
  const stage = {
    displayOperation: "display_operation_reserved", decodeAttempt: "display_decode_attempted",
    pngPublished: "display_png_published"
  }[value.event];
  if (value.detail.stage !== stage) return { ok: false, reason: "display_event_stage_mismatch" };
  if (!Number.isSafeInteger(value.count) || (value.event === "pngPublished"
    ? value.count < 2 || value.count > 12 : value.count !== 1)) {
    return { ok: false, reason: "display_event_count_invalid" };
  }
  return { ok: true, reason: null };
}

function validateV3LedgerRecord(record) {
  if (Object.keys(record).sort().join(",") !== [...LEDGER_RECORD_KEYS].sort().join(",")) {
    return { ok: false, reason: "record_key_set_invalid" };
  }
  if (!Number.isSafeInteger(record.count) || record.count < 1) {
    return { ok: false, reason: "count_not_a_positive_safe_integer" };
  }
  if (typeof record.candidateRunId !== "string"
    || record.candidateRunId.length !== 23 || !/^gc-b6b-[0-9]{8}T[0-9]{6}Z$/.test(record.candidateRunId)) {
    return { ok: false, reason: "candidate_run_id_invalid" };
  }
  if (typeof record.at !== "string" || !ISO_TIMESTAMP.test(record.at)) {
    return { ok: false, reason: "timestamp_invalid" };
  }
  if (!isCanonicalInstant(record.at)) return { ok: false, reason: "timestamp_not_a_real_instant" };
  if (LEDGER_DISPLAY_EVENTS.includes(record.event)) {
    return validateDisplayLedgerEvent({ event: record.event, count: record.count, detail: record.detail });
  }
  if (record.detail === null) return { ok: true, reason: null };
  if (!record.detail || typeof record.detail !== "object" || Array.isArray(record.detail)
    || Object.keys(record.detail).join(",") !== "stage") {
    return { ok: false, reason: "detail_key_set_invalid" };
  }
  if (!LEDGER_DETAIL_ENUMS.stage.includes(record.detail.stage)) {
    return { ok: false, reason: "detail_value_not_allowed_stage" };
  }
  return { ok: true, reason: null };
}

const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;

/**
 * Validate one ledger record.
 *
 * @returns {{ok: boolean, reason: string|null}}
 */
/**
 * A canonical UTC instant.
 *
 * The lexical pattern is not enough: `2026-02-30T00:00:00.000Z` matches the
 * pattern but is not a date.  The instant must be a real Gregorian instant
 * and it must survive a strict parse and format round trip.
 */
export function isCanonicalInstant(value) {
  if (typeof value !== "string") return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})\.(\d{3})Z$/.exec(value);
  if (!match) return false;
  const [, year, month, day, hour, minute, second, millisecond] = match;
  const date = new Date(Date.UTC(
    Number(year), Number(month) - 1, Number(day),
    Number(hour), Number(minute), Number(second), Number(millisecond)
  ));
  if (Number.isNaN(date.getTime())) return false;
  const roundTrip = [
    date.getUTCFullYear().toString().padStart(4, "0"),
    "-", (date.getUTCMonth() + 1).toString().padStart(2, "0"),
    "-", date.getUTCDate().toString().padStart(2, "0"),
    "T", date.getUTCHours().toString().padStart(2, "0"),
    ":", date.getUTCMinutes().toString().padStart(2, "0"),
    ":", date.getUTCSeconds().toString().padStart(2, "0"),
    ".", date.getUTCMilliseconds().toString().padStart(3, "0"),
    "Z"
  ].join("");
  return roundTrip === value;
}

export function validateLedgerRecord(record) {
  if (!record || typeof record !== "object" || Array.isArray(record)) {
    return { ok: false, reason: "record_not_an_object" };
  }
  for (const key of Object.keys(record)) {
    if (!LEDGER_RECORD_KEYS.includes(key)) {
      return { ok: false, reason: `unknown_key_${key}` };
    }
  }
  if (!LEDGER_READABLE_SCHEMAS.includes(record.schemaVersion)) {
    return { ok: false, reason: "schema_version_mismatch" };
  }
  if (typeof record.event !== "string" || !LEDGER_EVENTS.includes(record.event)) {
    return { ok: false, reason: "unknown_event" };
  }
  if (record.schemaVersion === LEDGER_SCHEMA_V3) return validateV3LedgerRecord(record);
  if (LEDGER_DISPLAY_EVENTS.includes(record.event)) {
    return { ok: false, reason: "display_event_schema_mismatch" };
  }
  if (!Number.isInteger(record.count) || record.count < 0) {
    return { ok: false, reason: "count_not_a_non_negative_integer" };
  }
  if (typeof record.candidateRunId !== "string" || !record.candidateRunId.trim()) {
    return { ok: false, reason: "candidate_run_id_missing" };
  }
  if (typeof record.at !== "string" || !ISO_TIMESTAMP.test(record.at)) {
    return { ok: false, reason: "timestamp_invalid" };
  }
  if (!isCanonicalInstant(record.at)) {
    return { ok: false, reason: "timestamp_not_a_real_instant" };
  }
  if (record.detail !== undefined) {
    if (!record.detail || typeof record.detail !== "object" || Array.isArray(record.detail)) {
      return { ok: false, reason: "detail_not_an_object" };
    }
    for (const [key, value] of Object.entries(record.detail)) {
      if (!LEDGER_DETAIL_KEYS.includes(key)) {
        return { ok: false, reason: `detail_key_not_allowed_${key}` };
      }
      const allowed = LEDGER_DETAIL_ENUMS[key] ?? [];
      if (!allowed.includes(value)) {
        return { ok: false, reason: `detail_value_not_allowed_${key}` };
      }
    }
  }
  return { ok: true, reason: null };
}

const DEFAULT_STAGE_ROOT = ".navia/b5-stage";

/**
 * The owned stage root.
 *
 * It is OUTSIDE every historical evidence directory and it is owned by the
 * runner, not by the product.
 */
export function resolveStageRoot({ environment = process.env, repositoryRoot = process.cwd() } = {}) {
  const configured = environment.NAVIA_B5_STAGE_ROOT;
  if (configured) return path.resolve(configured);
  return path.resolve(repositoryRoot, DEFAULT_STAGE_ROOT);
}

function ensureDir(directory) {
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
}

/** Append one event. The file is append-only: nothing is ever rewritten. */
export function appendLedgerEvent({ stageRoot, event, candidateRunId, count = 1, at = new Date().toISOString(), detail = null, schemaVersion = LEDGER_SCHEMA }) {
  if (!LEDGER_EVENTS.includes(event)) {
    throw new Error(`The stage ledger does not know the event "${event}".`);
  }
  if (!LEDGER_READABLE_SCHEMAS.includes(schemaVersion)) {
    throw new Error(`The stage ledger does not know the schema version "${schemaVersion}".`);
  }
  if (schemaVersion !== LEDGER_SCHEMA_V3) ensureDir(stageRoot);
  const file = path.join(stageRoot, "stage-actions.jsonl");
  const record = {
    schemaVersion,
    event,
    count: schemaVersion === LEDGER_SCHEMA_V3 ? count : Number(count) || 0,
    candidateRunId: candidateRunId ?? null,
    at,
  };
  if (schemaVersion === LEDGER_SCHEMA_V3 || (detail !== null && detail !== undefined)) {
    // The detail may only carry a small, nonsecret classification.
    record.detail = detail;
  }
  const verdict = validateLedgerRecord(record);
  if (!verdict.ok) {
    throw new Error(`The stage ledger record is invalid: ${verdict.reason}.`);
  }
  if (schemaVersion === LEDGER_SCHEMA_V3) ensureDir(stageRoot);
  fs.appendFileSync(file, `${JSON.stringify(record)}\n`, { mode: 0o600 });
  return record;
}

/** Reconcile retained facts without rewriting history; nonzero malformed makes all totals diagnostic only. */
export function readLedgerEvents({ stageRoot }) {
  const file = path.join(stageRoot, "stage-actions.jsonl");
  if (!fs.existsSync(file)) return { events: [], malformed: 0 };
  const events = [];
  const displayStreams = new Map();
  let malformed = 0;
  const bytes = fs.readFileSync(file);
  let start = 0;
  for (let index = 0; index <= bytes.length; index++) {
    if (index !== bytes.length && bytes[index] !== 10) continue;
    const line = bytes.subarray(start, index);
    start = index + 1;
    if (!line.toString("utf8").trim()) continue;
    try {
      const envelope = parseVersionEnvelope(line);
      const parsed = envelope.schemaVersions.includes(LEDGER_SCHEMA_V3)
        ? parseStrictJson(line) : envelope.value;
      // Only an EXACTLY valid record counts. A malformed, truncated or
      // unknown line is counted AND it breaks the integrity of the ledger.
      if (validateLedgerRecord(parsed).ok) {
        if (parsed.schemaVersion === LEDGER_SCHEMA_V3 && LEDGER_DISPLAY_EVENTS.includes(parsed.event)) {
          const detail = parsed.detail;
          const key = JSON.stringify([parsed.candidateRunId, detail.operationId]);
          let stream = displayStreams.get(key);
          if (!stream) {
            stream = { next: 1, order: detail.order, rows: new Map() };
            displayStreams.set(key, stream);
          }
          const previous = stream.rows.get(detail.sequence);
          if (previous) {
            if (previous.event !== parsed.event || previous.count !== parsed.count
              || previous.detail.stage !== detail.stage || previous.detail.order !== detail.order) malformed += 1;
            continue;
          }
          // A physical gap/conflict remains invalid even if later lines fill or replay it.
          if (detail.sequence !== stream.next || detail.order !== stream.order) malformed += 1;
          stream.next = Math.max(stream.next, detail.sequence + 1);
          stream.rows.set(detail.sequence, parsed);
        }
        events.push(parsed);
      } else {
        malformed += 1;
      }
    } catch {
      malformed += 1;
    }
  }
  return { events, malformed };
}

function stageTotalsFromRead({ events, malformed }, candidateRunId) {
  const stage = {};
  const candidate = {};
  const runs = new Set();
  for (const event of events) {
    const count = Number(event.count) || 0;
    stage[event.event] = (stage[event.event] ?? 0) + count;
    if (event.candidateRunId) runs.add(String(event.candidateRunId));
    if (candidateRunId && event.candidateRunId === candidateRunId) {
      candidate[event.event] = (candidate[event.event] ?? 0) + count;
    }
  }
  for (const key of LEDGER_EVENTS) {
    stage[key] = stage[key] ?? 0;
    candidate[key] = candidate[key] ?? 0;
  }
  // The v3 display events are counted with the same rule.  They are NOT
  // part of the legacy event list: a missing v3 epoch never means a zero.
  for (const key of LEDGER_DISPLAY_EVENTS) {
    stage[key] = stage[key] ?? 0;
    candidate[key] = candidate[key] ?? 0;
  }
  return {
    stage,
    candidate,
    candidateRunIds: [...runs].sort(),
    eventCount: events.length,
    malformedLines: malformed,
    integrityOk: malformed === 0,
  };
}

/** Reconciled facts and both scopes from ONE retained-file snapshot. */
export function readStageAccounting({ stageRoot, candidateRunId = null }) {
  const ledger = readLedgerEvents({ stageRoot });
  return { ledger, totals: stageTotalsFromRead(ledger, candidateRunId) };
}

/** The totals of the WHOLE stage and of ONE candidate run. */
export function readStageTotals({ stageRoot, candidateRunId = null }) {
  return readStageAccounting({ stageRoot, candidateRunId }).totals;
}

/**
 * The ledger handle of ONE candidate run.
 *
 * It is created before the first external action and finalized in a finally
 * path. The handle never writes anything that could carry a secret.
 */
export function openStageLedger({ stageRoot, candidateRunId }) {
  const totals = () => readStageTotals({ stageRoot, candidateRunId });
  return {
    stageRoot,
    candidateRunId,
    /**
     * Record one event.
     *
     * The writer schema is the historical one unless the caller EXPLICITLY
     * dispatches a different family, which is how the GC-B6AE display
     * records are written without changing a single historical byte.
     */
    record(event, count = 1, detail = null, { schemaVersion = LEDGER_SCHEMA } = {}) {
      return appendLedgerEvent({
        stageRoot,
        event,
        candidateRunId,
        count,
        detail,
        schemaVersion,
      });
    },
    totals,
    finalize() {
      return totals();
    },
  };
}

// ---------------------------------------------------------------------------
// The reconciliation of the RETAINED logs of the earlier attempts.
// ---------------------------------------------------------------------------

/**
 * Reconcile the retained console logs of the earlier attempts.
 *
 * The logs are READ ONLY. The result is a LOWER BOUND: a log that cannot be
 * parsed contributes nothing, and the reason is reported. A counter is never
 * guessed.
 */
/**
 * Reconcile the retained logs of the EARLIER attempts into a LOWER BOUND.
 *
 * Two kinds of retained record exist:
 *
 *   * a CONSOLE log: it records EVERY launch of ONE attempt, and
 *   * a per-source `chrome_launch.log`: it records the launch of ONE source.
 *
 * The lower bound counts the CONSOLE records only: every console log is one
 * attempt, and every launch of that attempt appears in it. The per-source
 * records are reported SEPARATELY and are never added, because they describe
 * launches that the console record of the SAME attempt already contains:
 * adding them would count a launch twice.
 *
 * Only the EXPLICIT records are counted, so the result is a LOWER BOUND. The
 * entries carry a SAFE relative label; an absolute path is never reported.
 */
export function reconcileRetainedLogs({ logEntries = [] }) {
  const perLog = [];
  const perSource = [];
  let unreadableOrMissing = 0;
  let chromeLaunch = 0;

  for (const entry of logEntries) {
    // The entry carries a SAFE relative label and a path. Only the label is
    // ever reported: an absolute path never enters the evidence.
    const label = String(entry.label ?? "unlabelled");
    const file = entry.path;
    let text = null;
    if (file) {
      try {
        text = fs.readFileSync(file, "utf8");
      } catch {
        text = null;
      }
    }
    if (text === null) {
      unreadableOrMissing += 1;
      perLog.push({ label, launches: null, reason: "missing_or_unreadable" });
      continue;
    }
    if (entry.kind === "source_launch_log") {
      // A per-source launch log counts ONE launch: the explicit record of
      // the owned Chrome process of that source. It is NOT added to the
      // lower bound (see the note below).
      const launched = /^pid=/m.test(text);
      perSource.push({ label, launches: launched ? 1 : 0, reason: launched ? null : "no_launch_record" });
      continue;
    }
    const launches = (text.match(/Chrome launched via launchPersistentContext/g) ?? []).length;
    perLog.push({ label, launches, reason: null });
    chromeLaunch += launches;
  }

  return {
    method: "explicit_chrome_launch_records_in_the_retained_console_logs",
    perLog,
    lowerBound: {
      chromeLaunch,
    },
    perSourceLaunchRecords: {
      count: perSource.reduce((total, entry) => total + entry.launches, 0),
      perLog: perSource,
      note: "NOT ADDED to the lower bound: a per-source launch record belongs to an attempt whose console record already counts that launch.",
    },
    unreadableOrMissing,
    note: "A lower bound: only the EXPLICIT launch records of the retained console logs are counted, and every console log is ONE attempt. A log that cannot be parsed contributes nothing.",
  };
}
