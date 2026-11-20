// The DURABLE OUTBOUND PROVIDER ATTEMPT ACCOUNTING of the runner.
//
// GC-B6Q-R: the durable journal is an AUTHORITY, not a count.
//
// The reader returns an EXPLICIT result with three states:
//
//   * `absent`  - no journal exists: nothing proves that no attempt
//     happened;
//   * `valid`   - the journal is an exact, contiguous, task-bound sequence:
//     the count is EXACT (a valid EMPTY journal is exactly ZERO);
//   * `invalid` - a journal EXISTS and failed an integrity rule. It is
//     TERMINAL: it is never treated as absent and it is never replaced by
//     the Runtime response diagnostic.
//
// Every record must satisfy ALL of these rules:
//
//   * the exact key set and the exact schema version;
//   * the record `taskId` is EXACTLY the task whose journal is read;
//   * the integer `sequence` is EXACTLY the next value of one canonical
//     sequence that starts at 1 and continues without a duplicate, a
//     regression or a gap;
//   * the total number of records never exceeds the frozen cap of EIGHT;
//   * no malformed or truncated JSON and no unsupported record;
//   * a bounded file size and a bounded line size.
//
// The Node reader and the Python reader (the Runtime owner) apply the SAME
// matrix: the shared parity vectors under
// `test/_fixtures/provider_attempt_journal_vectors.json` prove it in both
// languages.

import fs from "node:fs";
import path from "node:path";

/** The schema of ONE durable attempt record. */
export const PROVIDER_ATTEMPT_JOURNAL_SCHEMA = "v3-media-provider-attempt-journal/v1";

/** The file name of the durable journal inside the private task domain. */
export const PROVIDER_ATTEMPT_JOURNAL_FILENAME = "provider-attempt-journal.jsonl";

/** The EXACT key set of ONE durable attempt record. */
export const PROVIDER_ATTEMPT_JOURNAL_KEYS = Object.freeze(["schemaVersion", "taskId", "sequence"]);

/** The FROZEN cap of the task-wide outbound attempts. */
export const PROVIDER_ATTEMPT_JOURNAL_MAX_RECORDS = 8;

/** The BOUNDED parse: a corrupted private file can never cause an unbounded read. */
export const PROVIDER_ATTEMPT_JOURNAL_MAX_BYTES = 65536;
export const PROVIDER_ATTEMPT_JOURNAL_MAX_LINE_BYTES = 512;

/** The EXPLICIT states of the journal. */
export const JOURNAL_STATE = Object.freeze({
  ABSENT: "absent",
  VALID: "valid",
  INVALID: "invalid",
});

/** The REASONS of an invalid journal. They are a closed enum. */
export const JOURNAL_REASON = Object.freeze({
  TASK_MISMATCH: "task_mismatch",
  SEQUENCE_INVALID: "sequence_invalid",
  RECORD_INVALID: "record_invalid",
  CAP_EXCEEDED: "cap_exceeded",
  TOO_LARGE: "too_large",
  UNREADABLE: "unreadable",
});

/** The stable accounting codes. */
export const PROVIDER_ACCOUNTING_FAILURE = Object.freeze({
  MISMATCH: "B6_PROVIDER_ATTEMPT_ACCOUNTING_MISMATCH",
  JOURNAL_INVALID: "B6_PROVIDER_ATTEMPT_JOURNAL_INVALID",
});

function invalidState(reason) {
  return { state: JOURNAL_STATE.INVALID, count: null, reason };
}

/**
 * Read the EXPLICIT state of ONE task journal.
 *
 * @returns {{state: string, count: number|null, reason: string|null}}
 */
export function readDurableProviderState({ privateRoot, taskId } = {}) {
  if (typeof privateRoot !== "string" || !privateRoot) {
    return invalidState(JOURNAL_REASON.UNREADABLE);
  }
  const file = path.join(
    path.resolve(privateRoot),
    "diagnostics",
    taskId,
    PROVIDER_ATTEMPT_JOURNAL_FILENAME,
  );
  let stat = null;
  try {
    stat = fs.statSync(file);
  } catch (error) {
    // GC-B6Q-R: the ABSENT and the INVALID states are never confused. Only a
    // genuinely missing file is absent; an unreadable parent, a directory or
    // any other I/O failure is INVALID and never collapses into absent.
    if (error && error.code === "ENOENT") {
      return { state: JOURNAL_STATE.ABSENT, count: null, reason: null };
    }
    return invalidState(JOURNAL_REASON.UNREADABLE);
  }
  if (!stat.isFile()) return invalidState(JOURNAL_REASON.UNREADABLE);
  if (typeof taskId !== "string" || !taskId) {
    // The journal EXISTS but the task cannot be verified: it is invalid.
    return invalidState(JOURNAL_REASON.UNREADABLE);
  }
  if (stat.size > PROVIDER_ATTEMPT_JOURNAL_MAX_BYTES) {
    return invalidState(JOURNAL_REASON.TOO_LARGE);
  }
  let raw = null;
  try {
    raw = fs.readFileSync(file);
  } catch {
    return invalidState(JOURNAL_REASON.UNREADABLE);
  }
  if (raw.length > PROVIDER_ATTEMPT_JOURNAL_MAX_BYTES) {
    return invalidState(JOURNAL_REASON.TOO_LARGE);
  }
  const text = raw.toString("utf8");
  if (Buffer.compare(Buffer.from(text, "utf8"), raw) !== 0) {
    // A byte sequence that is not valid UTF-8 is a malformed record.
    return invalidState(JOURNAL_REASON.RECORD_INVALID);
  }
  const segments = text.split("\n");
  // The trailing newline of the last record is not a record.
  if (segments.length > 0 && segments[segments.length - 1] === "") segments.pop();
  let count = 0;
  for (const segment of segments) {
    if (Buffer.byteLength(segment, "utf8") > PROVIDER_ATTEMPT_JOURNAL_MAX_LINE_BYTES) {
      return invalidState(JOURNAL_REASON.TOO_LARGE);
    }
    if (segment.trim().length === 0) {
      // An extra blank record is an integrity failure.
      return invalidState(JOURNAL_REASON.RECORD_INVALID);
    }
    let payload = null;
    try {
      payload = JSON.parse(segment);
    } catch {
      return invalidState(JOURNAL_REASON.RECORD_INVALID);
    }
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return invalidState(JOURNAL_REASON.RECORD_INVALID);
    }
    const keys = Object.keys(payload).sort();
    const expected = [...PROVIDER_ATTEMPT_JOURNAL_KEYS].sort();
    if (keys.length !== expected.length || !keys.every((key, index) => key === expected[index])) {
      return invalidState(JOURNAL_REASON.RECORD_INVALID);
    }
    if (payload.schemaVersion !== PROVIDER_ATTEMPT_JOURNAL_SCHEMA) {
      return invalidState(JOURNAL_REASON.RECORD_INVALID);
    }
    if (payload.taskId !== taskId) {
      return invalidState(JOURNAL_REASON.TASK_MISMATCH);
    }
    if (!Number.isInteger(payload.sequence)) {
      return invalidState(JOURNAL_REASON.RECORD_INVALID);
    }
    if (payload.sequence !== count + 1) {
      return invalidState(JOURNAL_REASON.SEQUENCE_INVALID);
    }
    count += 1;
    if (count > PROVIDER_ATTEMPT_JOURNAL_MAX_RECORDS) {
      return invalidState(JOURNAL_REASON.CAP_EXCEEDED);
    }
  }
  return { state: JOURNAL_STATE.VALID, count, reason: null };
}

/**
 * The durable count of ONE task, or null when it is not proven.
 *
 * It is the COMPATIBILITY helper: the caller that needs the distinction
 * uses `readDurableProviderState`.
 */
export function readDurableProviderAttempts({ privateRoot, taskId } = {}) {
  const state = readDurableProviderState({ privateRoot, taskId });
  return state.state === JOURNAL_STATE.VALID ? state.count : null;
}

/**
 * Reconcile the TYPED durable state with the Runtime diagnostic, EXACTLY ONCE.
 *
 *   * valid durable + equal reported  -> the accepted exact count;
 *   * valid durable + no response    -> the accepted exact count (the lost
 *     response path);
 *   * valid durable + unequal reported -> the stable mismatch failure;
 *   * invalid durable                -> the stable journal-integrity failure,
 *     REGARDLESS of the reported value;
 *   * absent durable                 -> UNKNOWN: the reported value is NEVER
 *     accepted as a replacement.
 */
export function reconcileProviderAttempts({ durable = null, reported = null } = {}) {
  const state = durable && typeof durable === "object" && typeof durable.state === "string"
    ? durable
    : { state: JOURNAL_STATE.ABSENT, count: null, reason: null };
  if (state.state === JOURNAL_STATE.INVALID) {
    return { count: null, code: PROVIDER_ACCOUNTING_FAILURE.JOURNAL_INVALID };
  }
  if (state.state === JOURNAL_STATE.ABSENT) {
    return { count: null, code: null };
  }
  if (!Number.isInteger(state.count) || state.count < 0) {
    return { count: null, code: PROVIDER_ACCOUNTING_FAILURE.JOURNAL_INVALID };
  }
  const reportedKnown = Number.isInteger(reported) && reported >= 0;
  if (!reportedKnown) {
    // The Runtime response never arrived: the durable count is accepted.
    return { count: state.count, code: null };
  }
  if (reported !== state.count) {
    return { count: null, code: PROVIDER_ACCOUNTING_FAILURE.MISMATCH };
  }
  return { count: state.count, code: null };
}

/**
 * The stateful accounting of ONE source run.
 *
 * The reconciliation happens EXACTLY ONCE: a second call never records a
 * second Provider event.
 */
export function createProviderAttemptAccounting() {
  let recorded = false;
  return {
    /** TRUE when the accounting has been reconciled. */
    get recorded() {
      return recorded;
    },
    /**
     * Reconcile the two authorities, EXACTLY ONCE.
     *
     * @returns {{count: number|null, code: string|null, alreadyRecorded: boolean}}
     */
    reconcile({ durable = null, reported = null } = {}) {
      if (recorded) {
        return { count: null, code: null, alreadyRecorded: true };
      }
      const result = reconcileProviderAttempts({ durable, reported });
      recorded = true;
      return { ...result, alreadyRecorded: false };
    },
  };
}
