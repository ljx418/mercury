# GC-B6Q — remaining risks and the next decision

## What GC-B6Q proves and what it does not

GC-B6Q is an OFFLINE corrective. It proves, against real mutations and the
real production owners, that a later Runtime failure is classified by its own
plane, that the outbound Provider attempt count survives a lost response and
a terminated Runtime, that the two accounting authorities must agree, and that
a frozen `not_attempted` row produces no missing-evidence noise.

It does NOT prove that a future visible six-source candidate reaches a
positive machine gate or passes the semantic review. The two
`B6_STAGE_A_AUTHORITY_TIMEOUT` rows of GC-B6P remain honest product/runtime
facts under the frozen five-minute budget, and the Runtime comprehension
synthesis duration remains a product/runtime risk.

## Remaining risks

| # | Risk | Why it matters | Mitigation in this batch |
|---|---|---|---|
| R1 | The corrective is UNPROVEN by a visible run | The machine gate of the next candidate is still unknown | The Codex checkpoint decides whether a new explicit authorization is granted |
| R2 | The terminal code of a failure is now the CAUSAL code, so a previously browser-classified failure will read differently in the public evidence | A reviewer must read the causal code, not the historical one | The causal facts are persisted in the receipt and the code is allowlisted through its owner |
| R3 | The durable journal is a NEW private artifact in the Runtime's task diagnostic domain | The Runtime writes one file per task | The file is EMPTY until an attempt happens, it is 0600 and it is removed with the task scratch |
| R4 | The reconciliation fails closed when the two authorities disagree | A disagreement is a candidate failure, not a warning | The stable code `B6_PROVIDER_ATTEMPT_ACCOUNTING_MISMATCH` and the aggregate's frozen accounting failure |
| R5 | The task-scoped journal and the instance-scoped budget are two different counters | A second adapter instance of the same task would diverge | The binding carries the journal's count as the baseline, so the reported count is the task total |
| R6 | The production Python changed | The Runtime suite must stay green | The full Runtime pytest suite ran once and the focused comprehension tests are green |
| R7 | The public evidence now carries the not-attempted rows without their noise | A reader may expect the old failure list | The published GC-B6P package is immutable and its own failure list stays; the corrected list is proved by the re-aggregation into a temporary root |
| R8 | The full-worktree `git diff --check` is pathologically slow on this WSL worktree | The scoped check covers the changed files only | Reported honestly as an environment limitation, not a product failure |

## The next decision

The next owner is Codex. The decision is:

1. accept the GC-B6Q corrective (or reject it with findings), and
2. decide whether a NEW run-specific authorization is granted for the next
   visible candidate.

Until that decision, no visible run, no authorization, no blind review, no
sentinel and no B-7 or Stage C action is permitted. The consumed GC-B6P run
and its evidence stay immutable, and the current visible authorization stays
consumed.
