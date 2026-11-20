# GC-B6Q-R — handoff

## Current coordinate

`V3 / V3-5.10 / Stage B / B-6 / GC-B6Q-R durable attempt authority
corrective` — implemented OFFLINE, awaiting the Codex checkpoint.

## Completed work in this batch

1. **R1 — the exact task authority.** The readers return an EXPLICIT result:
   `absent`, `valid(count)` or `invalid(reason)`. Every record must have the
   exact key set and schema version, the EXACT task id, the EXACT next
   sequence of one canonical sequence, at most EIGHT records, no malformed
   record and a bounded file and line size. An invalid journal is TERMINAL:
   it is never treated as absent and it is never replaced by the Runtime
   response diagnostic. The Python and the Node readers apply the SAME
   matrix, proven by the shared parity vectors.
2. **R2 — the atomic, monotonic, fail-closed append.** A task-scoped lock
   serializes the appenders; under the lock the journal is validated, the next
   sequence and the cap are enforced, exactly ONE record is appended, flushed
   and fsynced, and the committed sequence is returned. The send order is
   validate, enforce the task-wide cap, commit, require success, and only
   then send. A failed validation, lock, append, flush or fsync raises the
   internal accounting-integrity failure and the send does NOT happen. The
   hard cap is task-wide across adapter instances and service re-entry.
3. **R3 — the reconciliation semantics.** The five frozen semantics are
   implemented exactly. The ledger `providerCall` event and the machine
   receipt `requestCount` use the SAME accepted count and are recorded
   exactly once; the cleanup never erases it.
4. **R4 — the executable mutations.** Twenty mutations, including the shared
   Python/Node parity matrix, drive the production owners.
5. **R5 — the verification.** The focused matrices, the affected suites, one
   full Runtime pytest suite, one consolidated offline gate, the two
   validators, the whitespace check and the privacy and cleanup scans.
6. **R6 — the signed evidence.**

The accepted GC-B6Q causal-operation behavior and the not-attempted aggregate
precision are UNCHANGED.

## Last passed gate

`GC-B6O` — the causal-classification and durable-accounting corrective. Its
Codex checkpoint was NO-GO for the three Majors this batch closes. The
causal-operation and aggregate-precision parts of GC-B6O are accepted and
unchanged.

## Current blocking gate

`GC-B6Q-R` — the Codex checkpoint on this offline corrective. The GC-B6Q
blockers are closed offline, but no visible candidate has proven them.

## Roadmap position

`Stage-B-B6` is CURRENT. `Stage-B-B7` stays BLOCKED by B-6. `Stage-C` stays
BLOCKED by B-7. B-6, B-7, Stage B, Stage C and V3 are NOT claimed as passed.

## Remaining work

- the Codex checkpoint on GC-B6Q-R;
- after a positive checkpoint, a NEW run-specific authorization and fresh
  roots for the next visible candidate;
- the two Stage A authority timeouts and the Runtime synthesis duration remain
  honest product/runtime risks under the frozen budgets.

## Next owner

Codex.

## Authorization state

No authorization is unconsumed. `authorization-stageb-20261101T125140Z` was
consumed by the GC-B6P run `gc-b6b-20261101T125140Z` and may not be reused.
This workpack did not create, consume or request an authorization and it did
not perform any visible or external action.

## Contract changes

**none** for the public product contracts and the public API/schema. The one
new stable code belongs to the B6 harness owner and enters the public
allowlist through that owner. The production Python changed only by ADDITION
and by the fail-closed order.

## Evidence path

`docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6qr-durable-attempt-authority-2026-11-01/`
