# GC-B6Q-R — the durable Provider attempt journal as an exact task authority

## Status and coordinate

- **Status**: implementation complete, OFFLINE ONLY, awaiting the Codex checkpoint.
- **Coordinate**: `V3 / V3-5.10 / Stage B / B-6 / GC-B6Q-R durable attempt authority corrective`.
- **Stop reason**: `GC-B6Q-R OFFLINE CORRECTIVE AWAITING CODEX CHECKPOINT`.
- **Prior coordinate**: `V3 / V3-5.10 / Stage B / B-6 / after GC-B6Q Codex NO-GO`.
- **Visible actions**: none. No authorization was created or consumed, no Cookie was
  read, no Chrome was launched, no media Runtime was started, no media was
  downloaded, no Provider was invoked, no real BVID ran, no projection, review
  row, score or sentinel was created, and B-7 and Stage C were not entered.
- **No historical evidence package was edited.** The GC-B6P and GC-B6Q packages
  are untouched.

## The Codex checkpoint on GC-B6Q: NO-GO

GC-B6Q correctly removed the stale browser-phase classification, kept the
genuine browser codes and removed the not-attempted evidence noise. The durable
Provider-attempt implementation was NOT yet an authority:

1. **Major 1** — the journal accepted records belonging to another task,
   duplicate or regressed sequences, gaps, and more than eight records;
2. **Major 2** — a present-but-corrupt journal was collapsed into the same
   `null` as an absent journal and could be replaced by the Runtime-reported
   count;
3. **Major 3** — the adapter budget ignored the durable baseline, so a new
   adapter instance could send after the task had consumed all eight requests,
   and a failed durable append was SWALLOWED and the HTTP send proceeded;
4. **Minor 1** — the recorded full Runtime suite ended
   `1338 passed / 3 skipped / 1 failed`.

## What GC-B6Q-R closes

| Requirement | Closure |
|---|---|
| **R1** the exact task authority | The readers return an EXPLICIT result: `absent`, `valid(count)` or `invalid(reason)`. Every record must have the exact key set and schema version, the EXACT task id, the EXACT next sequence of one canonical sequence, at most EIGHT records, no malformed record and a bounded file and line size. The Python and the Node readers apply the SAME matrix, proven by the SHARED parity vectors. |
| **R2** the atomic, monotonic, fail-closed append | A task-scoped lock serializes the appenders. Under the lock the journal is validated, the next sequence and the cap are enforced, exactly ONE record is appended, flushed and fsynced, and the committed sequence is returned. The send order is: validate, enforce the task-wide cap, commit, require success, and only then send. A failed validation, lock, append, flush or fsync raises the internal accounting-integrity failure and the send does NOT happen. |
| **R3** the reconciliation semantics | The five frozen semantics are implemented exactly: valid+equal, valid+no response, valid+unequal (the stable mismatch), invalid (the stable journal-integrity failure, regardless of the reported value) and absent (UNKNOWN; the reported value is NEVER a replacement). The ledger event and the machine receipt use the SAME accepted count and are recorded exactly once. |
| **R4** the executable mutations | Fourteen mutations drive the production owners, including the shared Python/Node parity matrix. |
| **R5** the verification | The focused matrices, the affected suites, one full Runtime pytest suite, one consolidated offline gate, the two validators, the whitespace check and the privacy and cleanup scans. |
| **R6** the evidence | This package. |

The accepted GC-B6Q causal-operation behavior and the not-attempted aggregate
precision are UNCHANGED ✓.

## Contract statement

**Public product FailureCode contracts and public API/schema: unchanged.** The
frozen V2.1 schema, the quality rules, the global task request cap of eight,
the registry, the denominator, the Provider policy, the rubric, the prompt, the
upload hard-zero and the aggregate thresholds are all unchanged.

The new stable codes belong only to the B6 harness owner and they enter the
public allowlist through that owner:

| Code | Owner |
|---|---|
| `B6_PROVIDER_ATTEMPT_JOURNAL_INVALID` | `scripts/stage_b_b5_3/lib/provider_accounting.mjs` |

The production Python changed only by ADDITION and by the fail-closed order:
the journal module was rewritten as an exact authority, the observer at the
existing send boundary no longer swallows a failure, and the task-wide cap now
counts the durable baseline. No public endpoint, public schema, response field,
prompt, title, evidence id, local path or secret was added.

## Changed files

See `02-commands-and-exits.md` for the exact digests and byte counts.
