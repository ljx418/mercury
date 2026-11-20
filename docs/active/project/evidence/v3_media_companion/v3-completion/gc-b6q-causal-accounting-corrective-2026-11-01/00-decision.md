# GC-B6Q — Runtime-Loaded Contract Closure / Causal Classification and Durable Accounting Corrective

## Status and coordinate

- **Status**: implementation complete, OFFLINE ONLY, awaiting the Codex checkpoint.
- **Coordinate**: `V3 / V3-5.10 / Stage B / B-6 / GC-B6Q causal classification and durable accounting corrective`.
- **Stop reason**: `GC-B6Q OFFLINE CORRECTIVE AWAITING CODEX CHECKPOINT`.
- **Prior coordinate**: `V3 / V3-5.10 / Stage B / B-6 / after GC-B6P MACHINE NEGATIVE and Codex NO-GO`.
- **Visible actions**: none. No authorization was created or consumed, no Cookie was
  read, no Chrome was launched, no media Runtime was started, no media was
  downloaded, no Provider was invoked, no real BVID ran, no projection, review
  row, score or sentinel was created, and B-7 and Stage C were not entered.
- **The consumed GC-B6P run and its evidence are immutable.** They were not
  re-run and no row was reinterpreted. The published GC-B6P package was not
  re-issued: the aggregate comparison below was produced into a TEMPORARY
  output root and the published bytes were left untouched.

## The Codex checkpoint on GC-B6P: NO-GO

GC-B6P was accepted as an honest machine-negative run, and two
acceptance-observability defects were raised:

1. **Major 1 — a browser code overwrites a later Runtime failure.** The
   order-1 machine receipt carried `B6_BROWSER_CONTEXT_SHAPE_INVALID` while
   the failure diagnostic identified the thrown operation as the Runtime
   Runtime synthesis fetch. The generic catch asked
   `classifyBrowserFailure` whenever a browser had been launched, even after
   the browser reached its ready phase. The browser phase is historical state,
   not the provenance of the current exception.
2. **Major 2 — the outbound Provider attempts are not durable across a
   transport loss.** The Runtime synthesize endpoint was invoked once, but the
   durable Provider outbound count was `null` and the action ledger reported
   zero Provider calls. The aggregate correctly rejected that unknown
   accounting, but the implementation could not distinguish zero outbound
   attempts from attempts lost when the Runtime request terminated without a
   response.
3. **Minor 1 — not-attempted evidence noise.** A frozen `not_attempted` row
   was also described as missing evidence that only an attempted source could
   produce.

## What GC-B6Q closes

| Requirement | Closure |
|---|---|
| **Q1** causal operation ownership | ONE owner (`lib/causal_operations.mjs`) records the operation of every explicit scoped boundary. A plane-specific terminal code comes only from a code latched by that plane's owner or from an exception that escaped a scoped boundary. The false rule is deleted. |
| **Q2** durable outbound Provider attempt accounting | The production adapters own a content-free, monotonic attempt fact at the lowest outbound send boundary, recorded immediately before every send and after the request-budget guard. The fact is durable in the Runtime's private task diagnostic domain. The runner recovers it, reconciles it with the Runtime response diagnostic and records the ledger event exactly once. |
| **Q3** aggregate diagnostic precision | A frozen `not_attempted` row produces no missing-evidence and no disposition noise. The incomplete attempt set and every machine-negative semantic stay. |
| **Q4** required executable mutations | Twelve process-level and pure cases drive the production owners. |
| **Q5** verification and evidence | The focused matrix, the affected suites, the focused Runtime comprehension tests, the full Runtime pytest suite, the consolidated offline gate, the two validators, the whitespace check and the privacy and cleanup scans. |

## The aggregate comparison (the Minor 1 proof)

The SAME GC-B6P machine receipts were re-aggregated with the corrected owner,
into a TEMPORARY output root. The published GC-B6P package was not touched.

| Aggregate failure code | GC-B6P (published) | GC-B6Q (corrected) |
|---|---|---|
| `AGG_MISSING_EVIDENCE` | 30 (the three not-attempted rows) | 0 |
| `AGG_DISPOSITION_INVALID` | 3 (the three not-attempted rows) | 0 |
| `AGG_FAILED_SOURCE` | 3 | 3 |
| `AGG_LEDGER_ACCOUNTING` | 4 | 4 |
| `AGG_AUDIT_FAILED` | 3 | 3 |
| `AGG_TOO_MANY_BLOCKED` | 1 | 1 |

The counts of the corrected package are
`0 complete / 0 limited / 2 blocked / 1 failed / 3 not attempted` and the
machine gate stays NEGATIVE.

## Contract statement

**Public product FailureCode contracts: unchanged.** The frozen V2.1 schema,
its hash semantics, the validator rules, the quality thresholds, the
eight-request cap, the registry, the denominator, the Provider policy, the
rubric, the prompt, the upload hard-zero, the privacy rules and the aggregate
positive thresholds are all unchanged.

The NEW stable codes belong only to the B6 harness owner and they enter the
public allowlist through that owner:

| Code | Owner |
|---|---|
| `B6_STAGE_A_AUTHORITY_FAILED` | `lib/causal_operations.mjs` |
| `B6_RUNTIME_MEDIA_TASK_FAILED` | `lib/causal_operations.mjs` |
| `B6_RUNTIME_SYNTHESIZE_TRANSPORT_FAILED` | `lib/causal_operations.mjs` |
| `B6_PROVIDER_RESULT_INVALID` | `lib/causal_operations.mjs` |
| `B6_CAPTURE_PUBLICATION_FAILED` | `lib/causal_operations.mjs` |
| `B6_CLEANUP_FAILED` | `lib/causal_operations.mjs` |
| `B6_PROVIDER_ATTEMPT_ACCOUNTING_MISMATCH` | `lib/provider_accounting.mjs` |

The production Python changed only by ADDITION: a new private journal module
and the observer binding at the existing send boundary. No public endpoint,
public schema, response field, prompt, title, evidence id, local path or
secret was added.

## Changed files

See `02-commands-and-exits.md` for the exact digests and byte counts.
