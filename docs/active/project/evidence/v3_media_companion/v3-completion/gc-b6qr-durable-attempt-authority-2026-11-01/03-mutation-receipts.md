# GC-B6Q-R — mutation receipts and the zero-action receipt

## The process-level mutation receipts

Every receipt is produced by a focused case that drives a PRODUCTION owner
with a REAL mutation. None of them asserts a constant in place of a
behaviour.

| # | Mutation (real input) | Production owner | Observed result |
|---|---|---|---|
| M1 | a record of ANOTHER task in an otherwise valid journal | both readers | `invalid` with `task_mismatch`; the count is null; the journal may never be appended to |
| M2 | a DUPLICATE sequence (1, 1) | both readers | `invalid` with `sequence_invalid` |
| M3 | a REGRESSED sequence (2, 1) | both readers | `invalid` with `sequence_invalid` |
| M4 | a GAPPED sequence (1, 3) | both readers | `invalid` with `sequence_invalid` |
| M5 | a FIRST sequence that is not 1 | both readers | `invalid` with `sequence_invalid` |
| M6 | a MALFORMED JSON line | both readers | `invalid` with `record_invalid` |
| M7 | a TRUNCATED JSON line | both readers | `invalid` with `record_invalid` |
| M8 | an EXTRA BLANK record after a valid one | both readers | `invalid` with `record_invalid` |
| M9 | NINE contiguous records | both readers | `invalid` with `cap_exceeded`; NO accepted count |
| M10 | an INVALID existing journal plus a MATCHING Runtime-reported count | the reconciliation | `B6_PROVIDER_ATTEMPT_JOURNAL_INVALID`; the reported value never replaces the corrupt authority |
| M11 | an ABSENT journal plus a reported count | the reconciliation | UNKNOWN: the count stays null; the candidate is machine-negative |
| M12 | a BASELINE of eight plus a new adapter | the adapter cap + the journal | the send is refused BEFORE the journal and BEFORE the wire; no record is appended |
| M13 | a BASELINE of seven plus one send | the adapter cap + the journal | exactly sequence 8 is committed and exactly one send happens; the next send is refused |
| M14 | a FAILED append (the observer raises) | the adapter | the internal accounting-integrity failure is raised and ZERO sends happen |
| M15 | an invalid existing journal at append time | the journal | the append raises and the journal is unchanged |
| M16 | TWO competing appenders | the task-scoped lock | eight unique contiguous sequences, never a duplicate, and no appender fails |
| M17 | a LOST Runtime response after a valid committed send | the runner + the accounting owner | the exact durable count is recovered and the ledger event is recorded exactly once |
| M18 | a NORMAL response and the journal in agreement | the runner + the accounting owner | ONE count, ONE ledger event, no duplication |
| M19 | the shared parity vectors | both readers | the SAME state, count and reason in Python and in Node |
| M20 | the GC-B6Q causal classification and the not-attempted aggregate precision | the causal owner + the aggregate | unchanged and green |

## The zero-external-action receipt

| Boundary | Count in this batch |
|---|---|
| candidate entrypoint invocations | 0 |
| sequencer invocations | 0 |
| runner invocations as a visible candidate | 0 (the offline matrix drives the runner in a child process against an in-process double only) |
| owned Chrome launches | 0 |
| visible windows | 0 |
| media Runtime starts | 0 |
| downloads | 0 |
| imports | 0 |
| Cookie resolutions, reads or injections | 0 (the offline matrix uses a SYNTHETIC cookie file with a fabricated value) |
| Provider calls (speech recognition, image text, vision, comprehension) | 0 (the Provider boundary is doubled with an in-process transport) |
| real BVID executions | 0 |
| blind projections, review rows, semantic scores, sentinel receipts | 0 |
| authorizations created or consumed | 0 (the offline matrix consumes a GRANT in a synthetic stage root, never a real authorization) |
| stage grants written outside a synthetic stage root | 0 |
| durable journals written outside an owned temporary root | 0 |

The only processes started by the batch are the offline test runners, the
driven runner child processes and the in-process HTTP doubles. No case
contacts a Provider, a browser, a media Runtime, a download or a real
authorization.
