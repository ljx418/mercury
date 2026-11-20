# GC-B6Q-R — architecture, ownership and the case-to-owner map

## The ownership map (R1 - R6)

| Requirement | Owner (file) | What it owns | What it refuses |
|---|---|---|---|
| R1 the typed journal state | `services/local-runtime/navia_runtime/modules/media_companion/comprehension/attempt_journal.py` | the `absent` / `valid(count)` / `invalid(reason)` result and the six integrity rules | a foreign task id, a duplicate, a regressed or a gapped sequence, a ninth record, a malformed record, an unbounded parse |
| R1 the typed journal state (the runner side) | `scripts/stage_b_b5_3/lib/provider_accounting.mjs` | the SAME matrix in Node, the closed reason enum and the stable codes | the same six classes of corruption |
| R1 the parity | `scripts/stage_b_b5_3/test/_fixtures/provider_attempt_journal_vectors.json` | the shared vectors: the journal shapes and the EXPECTED state, count and reason | a drift between the two readers (each suite fails on its own side) |
| R2 the atomic append | `attempt_journal.py` | the task-scoped lock, the validation under the lock, the next sequence, the cap, the single append, the flush and the fsync | an append to an invalid journal, a sequence derived from an invalid count, a ninth record |
| R2 the send order | `services/.../comprehension/synthesis.py` | the task-wide cap (`durable baseline + instance attempts < 8`), the commit before the send and the fail-closed observer | a swallowed observer failure, a `None` append result that proceeds to HTTP, a request refused before the send |
| R2 the Runtime composition | `services/.../comprehension/service.py` | the creation of the empty journal BEFORE the first send, the validation of the existing journal and the binding of the observer with the VALID baseline | a synthesis that continues with an invalid journal or without a journal |
| R3 the reconciliation | `scripts/stage_b_b5_3/lib/provider_accounting.mjs` | the five frozen semantics and the exactly-once accounting | an invalid journal that is replaced by a reported count, an absent journal that is replaced by a reported count, a second Provider event |
| R4 the matrices | `scripts/stage_b_b5_3/test/b6qr_durable_attempt_authority.node-test.mjs`, `services/local-runtime/tests/test_v3_gc_b6qr_durable_attempt_authority.py` | the fourteen mutations against the production owners | a duplicated rule, a fixture rule or a real external action |

## The durable attempt domain

```text
<Runtime private root>/diagnostics/<task id>/provider-attempt-journal.jsonl
<Runtime private root>/diagnostics/<task id>/provider-attempt-journal.lock
```

One JSON object per line, with the EXACT key set
`{schemaVersion, taskId, sequence}`. The file is created (EMPTY) before the
first send, so a Runtime that dies before any send proves ZERO; an absent
file is UNKNOWN. The write is one append of one line under the task-scoped
lock with an `fsync`, so a send whose response is lost is still counted.

## The integrity rules (identical in Python and Node)

1. the exact key set and the exact schema version;
2. the record `taskId` is EXACTLY the task whose journal is read;
3. the integer `sequence` is EXACTLY the next value of one canonical sequence
   that starts at 1 and continues without a duplicate, a regression or a gap;
4. the total number of records never exceeds the frozen cap of EIGHT;
5. no malformed or truncated JSON and no unsupported record;
6. a bounded file size (64 KiB) and a bounded line size (512 bytes).

The reason is a closed enum: `task_mismatch`, `sequence_invalid`,
`record_invalid`, `cap_exceeded`, `too_large`, `unreadable`.

## The send order (the lowest Provider send boundary)

```text
1. validate the task-wide durable state      (the journal under the lock)
2. enforce durable baseline + pending attempts < 8
3. durably commit the next record            (append + flush + fsync)
4. require the commit success                (a failure raises)
5. only then perform the outbound HTTP send
```

A failure at ANY of the first four steps raises the internal
accounting-integrity failure and the send does NOT happen.

## The reconciliation

```text
durable state (absent | valid(count) | invalid(reason))
        │
        ├── absent  ──► UNKNOWN: the reported value is NEVER a replacement
        ├── invalid ──► B6_PROVIDER_ATTEMPT_JOURNAL_INVALID (regardless of reported)
        └── valid
             ├── reported absent   ──► the accepted exact count (the lost response)
             ├── reported equal    ──► the accepted exact count
             └── reported unequal  ──► B6_PROVIDER_ATTEMPT_ACCOUNTING_MISMATCH
```

The accepted count is the ONE count of the ledger `providerCall` event and of
the machine receipt `provider.attempted.requestCount`, and it is recorded
exactly once. The cleanup never erases it.

## The case-to-production-owner map

| # | Required mutation | Production owner | Focused test |
|---|---|---|---|
| 1 | a foreign `taskId` in an otherwise valid record | both readers | the parity vector "foreign-task-id" and "foreign-task-id-after-valid"; the Python case "a foreign task id is an integrity failure"; the Node case "a foreign task id is TERMINAL and never counted" |
| 2 | a duplicate, a regressed, a gapped and a non-1 first sequence | both readers | the parity vectors "duplicate-sequence", "regressed-sequence", "gapped-sequence", "first-sequence-not-one", "zero-sequence"; the Python case "a duplicate, a regressed and a gapped sequence are integrity failures"; the Node case with the same name |
| 3 | a malformed and a truncated JSON and an extra blank record | both readers | the parity vectors "malformed-json", "truncated-json", "extra-blank-record"; the Python and the Node cases |
| 4 | nine records | both readers | the parity vector "nine-records"; the Python case "a ninth record exceeds the frozen cap"; the Node case "a ninth record exceeds the frozen cap and yields NO count" |
| 5 | an invalid existing journal plus a matching Runtime-reported count | the reconciliation | the Node case "the reconciliation applies the five frozen semantics" (the invalid branch) |
| 6 | an absent journal plus a reported count | the reconciliation | the Node case "an ABSENT journal is UNKNOWN and the reported value is never a replacement" |
| 7 | a baseline of eight plus a new adapter | the adapter cap + the journal | the Python case "the baseline eight refuses before the journal and before the send" |
| 8 | a baseline of seven plus one send | the adapter cap + the journal | the Python case "the baseline seven permits exactly one final send" |
| 9 | an append, a lock or an fsync failure | the journal | the Python case "a failed append prevents the send" and "an invalid existing journal is terminal for the append" |
| 10 | two competing appenders | the task-scoped lock | the Python case "two competing appenders never duplicate a sequence" |
| 11 | a lost Runtime response after a valid committed send | the runner + the accounting owner | the Node case "a LOST Runtime response after a valid committed send yields the EXACT durable count" |
| 12 | a normal response and the journal agree | the runner + the accounting owner | the Node case "an AGREEING response and journal yield ONE count and NO duplication" |
| 13 | the Python/Node fixture parity for every valid and invalid shape | the shared vectors | the Python case "the Python reader matches every shared parity vector" and the Node case "the Node reader matches EVERY shared parity vector" |
| 14 | the GC-B6Q causal classification and the aggregate precision remain green | the causal owner + the aggregate | `b6q_causal_accounting.node-test.mjs` (12/12) and the affected aggregate suites |

## The test seams

Only OS, network and Provider-process boundaries are doubled: an in-process
HTTP server for the Runtime, an `httpx.MockTransport` for the Provider and a
temporary private root for the journal. The closure, the causal owner, the
accounting owner, the aggregate, the adapters, the journal and the service
composition are the PRODUCTION ones.
