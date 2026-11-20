# GC-B6Q — mutation receipts and the zero-action receipt

## The process-level mutation receipts

Every receipt is produced by a focused case that drives a PRODUCTION owner
with a REAL mutation. None of them asserts a constant in place of a
behaviour.

| # | Mutation (real input) | Production owner | Observed result |
|---|---|---|---|
| M1 | a Runtime synthesize transport failure inside the scoped boundary, with a READY browser phase | `lib/causal_operations.mjs` | `B6_RUNTIME_SYNTHESIZE_TRANSPORT_FAILED`; never a `B6_BROWSER_*` code |
| M2 | the REAL runner, driven against a Runtime double whose synthesize socket is destroyed WITHOUT a response | the runner + `lib/causal_operations.mjs` | the machine receipt carries the Runtime transport code; the safe causal facts are persisted; the durable count is recovered |
| M3 | every allowlisted browser failure code thrown inside the browser plane | `lib/causal_operations.mjs` + `lib/browser_launch.mjs` | each browser code is retained exactly |
| M4 | a browser plane latched its failure and a LATER Runtime failure escapes | `lib/causal_operations.mjs` | the Runtime failure owns the code; the latched browser code is history |
| M5 | the Provider send raises a TIMEOUT after the attempt was recorded | `attempt_journal.py` + the adapter send boundary | the durable count is 1 |
| M6 | the Provider send is REJECTED after the attempt was recorded | the same | the durable count is 1 |
| M7 | the journal is absent | `attempt_journal.py` | the count is UNKNOWN, never a zero |
| M8 | the journal exists but is EMPTY | the same | the count is exactly 0 |
| M9 | the journal carries a malformed line | the same | the count is UNKNOWN |
| M10 | the journal carries 1, 3 and 8 records | `lib/provider_accounting.mjs` | the runner recovers exactly 1, 3 and 8 |
| M11 | the durable count and the Runtime diagnostic AGREE | `lib/provider_accounting.mjs` | one count; the second reconciliation records nothing |
| M12 | the durable count and the Runtime diagnostic DISAGREE | the same | `B6_PROVIDER_ATTEMPT_ACCOUNTING_MISMATCH`; no count |
| M13 | the MiniMax and the strict adapters send through their own boundaries | `synthesis.py` | both share the ONE durable count and the ONE instance budget |
| M14 | the instance budget is exhausted | the same | the ninth send is refused by the budget guard and it is NOT recorded |
| M15 | a second adapter instance of the SAME task | the same | the task total continues and the reported count matches the journal |
| M16 | six frozen `not_attempted` rows | `lib/aggregate.mjs` | no missing-evidence and no disposition noise; the gate stays negative |
| M17 | a mixed set of three attempted and three not-attempted rows | the same | only the attempted rows carry the missing-evidence failure |
| M18 | the exact GC-B6P order-1 shape | `lib/causal_operations.mjs` | the corrected Runtime transport code, never `B6_BROWSER_CONTEXT_SHAPE_INVALID` |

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
| downloads, media tasks and publications | 0 |

The only processes started by the batch are the offline test runners, the
driven runner child processes and the in-process HTTP doubles. No case
contacts a Provider, a browser, a media Runtime, a download or a real
authorization.
