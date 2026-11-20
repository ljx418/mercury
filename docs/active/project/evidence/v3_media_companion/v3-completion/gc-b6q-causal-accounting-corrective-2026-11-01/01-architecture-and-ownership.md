# GC-B6Q — architecture, ownership and the case-to-owner map

## The ownership map (Q1 - Q5)

| Requirement | Owner (file) | What it owns | What it refuses |
|---|---|---|---|
| Q1 causal operation ownership | `scripts/stage_b_b5_3/lib/causal_operations.mjs` | the operation enums, the scoped operation boundary, the latched plane failure and the terminal-code resolution | a plane code that was not latched by that plane's owner or that did not escape a scoped boundary; a browser code for a Runtime, Provider, capture, publication or cleanup exception |
| Q1 the runner wiring | `scripts/stage_b_b5_3/run_one_bvid.mjs` | the scoped boundaries of the browser launch, the Stage A authority, the Runtime media task, the Runtime synthesize transport, the capture and the cleanup; the safe causal facts of the receipt | the deleted rule "a browser was launched, so any later exception is a browser failure" |
| Q1 the stable codes | `scripts/stage_b_b5_3/lib/stable_failure_codes.mjs` | the publication of the new codes through their own owners | a code that is not published by its owner |
| Q2 the durable journal | `services/local-runtime/navia_runtime/modules/media_companion/comprehension/attempt_journal.py` | the content-free, monotonic, append-only, exact-shaped, task-scoped outbound attempt record | a prompt, a title, an evidence id, a response, a path or a secret; a guess |
| Q2 the lowest send boundary | `services/local-runtime/navia_runtime/modules/media_companion/comprehension/synthesis.py` | the attempt record immediately before every actual HTTP send, after the request-budget guard | a budget check, a retry that never reached the wire, a Runtime endpoint invocation or a local validation as a Provider HTTP attempt |
| Q2 the Runtime composition | `services/local-runtime/navia_runtime/modules/media_companion/comprehension/service.py` | the creation of the empty journal BEFORE the first send and the binding of the observer to the adapter instance | a public endpoint, a public schema or a response field |
| Q2 the runner recovery | `scripts/stage_b_b5_3/lib/provider_accounting.mjs` | the read of the durable count, the reconciliation with the Runtime response diagnostic and the exactly-once accounting | an invented count; two authorities that disagree |
| Q3 the aggregate precision | `scripts/stage_b_b5_3/lib/aggregate.mjs` | the frozen `not_attempted` disposition, the not-attempted count and the scoping of the per-source evidence checks | a missing-evidence failure for a row that never ran; a positive gate for an incomplete set |
| Q4 the matrix | `scripts/stage_b_b5_3/test/b6q_causal_accounting.node-test.mjs`, `services/local-runtime/tests/test_v3_gc_b6q_provider_attempt_journal.py` | the process-level and pure mutations against the production owners | a duplicated rule, a fixture rule or a real external action |

## The durable attempt domain

```text
<Runtime private root>/diagnostics/<task id>/provider-attempt-journal.jsonl
```

One JSON object per line, with the EXACT key set
`{schemaVersion, taskId, sequence}`. The file is created (EMPTY) before the
first send, so a Runtime that dies before any send proves ZERO; an absent
file is UNKNOWN. The write is one append of one line with an `fsync`, so a
send whose response is lost is still counted.

## The reconciliation

```text
durable journal count  ──┐
                          ├──►  reconcile  ──►  count  ──►  provider.attempted.requestCount
Runtime response count  ─┘                    │                  ledger: providerCall (exactly once)
                                               └──►  disagreement ──►  B6_PROVIDER_ATTEMPT_ACCOUNTING_MISMATCH
```

The reconciliation happens EXACTLY ONCE per source run. An UNKNOWN count is
never invented: it stays `null` and the aggregate refuses the candidate with
the frozen accounting failure.

## The case-to-production-owner map

| # | Required case | Production owner | Focused test |
|---|---|---|---|
| 1 | browser ready, then the Runtime synthesize fetch throws: a Runtime transport code and NO browser code | `lib/causal_operations.mjs` + the runner's scoped synthesize boundary | Q4-1 "a READY browser plus a Runtime synthesize failure is a RUNTIME code" and "the RUNNER classifies a lost Runtime synthesize response as a RUNTIME failure" |
| 2 | every genuine browser-plane failure keeps its browser code | `lib/causal_operations.mjs` + `lib/browser_launch.mjs` | Q4-2 "every genuine browser failure KEEPS its browser code" and "a latched browser failure NEVER owns a later Runtime failure" |
| 3 | the outbound send count is persisted before a timeout or a rejection | `attempt_journal.py` + the adapter send boundary | the Runtime case "the attempt is persisted before a timeout" and "the attempt is persisted before a rejection" |
| 4 | the Runtime response is lost after 1 and after N sends: the runner recovers exactly 1 or N and the ledger matches | `lib/provider_accounting.mjs` + the runner | Q4-4 "the runner recovers EXACTLY the durable count after a lost response" and the runner-level case |
| 5 | the Runtime dies before any send: a durable zero and NO providerCall event | `attempt_journal.py` + the runner's ledger | the Runtime case "the durable zero is proved when nothing was sent" and Q4-5 |
| 6 | no durable fact: null or unknown and the aggregate stays non-positive | `lib/provider_accounting.mjs` + `lib/aggregate.mjs` | Q4-6 "NO durable fact leaves the count UNKNOWN and the aggregate non-positive" |
| 7 | the response diagnostic and the durable journal agree: one count, no duplication | `lib/provider_accounting.mjs` | Q4-7 "the two authorities AGREE and the count is recorded EXACTLY once" |
| 8 | they disagree, regress or exceed eight: a stable integrity failure | `lib/provider_accounting.mjs` + the adapter cap | Q4-8 "the two authorities that DISAGREE fail closed with the stable code" and the Runtime case "the hard cap of eight is unchanged" |
| 9 | MiniMax and DeepSeek use the same lowest-boundary owner and the same cap | `synthesis.py` (the shared base class) | the Runtime case "both adapters share the lowest boundary owner and the cap" |
| 10 | not-attempted rows produce no missing-evidence noise but never become positive | `lib/aggregate.mjs` | Q4-10 "a NOT-ATTEMPTED row produces NO missing-evidence noise and is never positive" |
| 11 | attempted rows missing the mandatory evidence still fail | `lib/aggregate.mjs` | Q4-11 "an ATTEMPTED row that lacks the mandatory evidence still fails" |
| 12 | the exact GC-B6P shape reproduces the corrected causal code and the accounting behavior without external actions | `lib/causal_operations.mjs` + `lib/provider_accounting.mjs` | Q4-12 "the exact GC-B6P shape reproduces the corrected causal code" |

## The test seams

Only OS, network and Provider-process boundaries are doubled: an in-process
HTTP server for the Runtime, an `httpx.MockTransport` for the Provider and a
temporary private root for the journal. The closure, the causal owner, the
accounting owner, the aggregate, the adapters, the journal and the service
composition are the PRODUCTION ones. No seam can make a case pass by
re-implementing the rule it tests.
