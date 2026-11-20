# GC-B6Q-R — remaining risks and the next decision

## What GC-B6Q-R proves and what it does not

GC-B6Q-R is an OFFLINE corrective. It proves, against real mutations and the
real production owners, that the durable journal is an EXACT task authority:
a foreign task, a broken sequence, a corrupt record, a ninth record and an
unbounded file are all terminal; the append is atomic, monotonic and
fail-closed; the send happens only after a committed durable record; and the
two accounting authorities must agree or the candidate fails closed.

It does NOT prove that a future visible six-source candidate reaches a
positive machine gate or passes the semantic review. The two
`B6_STAGE_A_AUTHORITY_TIMEOUT` rows of GC-B6P remain honest product/runtime
facts under the frozen five-minute budget, and the Runtime comprehension
synthesis duration remains a product/runtime risk.

## Remaining risks

| # | Risk | Why it matters | Mitigation in this batch |
|---|---|---|---|
| R1 | The corrective is UNPROVEN by a visible run | The machine gate of the next candidate is still unknown | The Codex checkpoint decides whether a new explicit authorization is granted |
| R2 | The two readers (Python and Node) are two implementations of one matrix | A drift would accept a corrupt journal on one side | The SHARED parity vectors: every valid and invalid shape is asserted by BOTH suites, so a drift fails one of them |
| R3 | The task-scoped lock uses `flock` with a bounded acquisition | A stuck lock is a failure, never a hang | The bounded acquisition raises the internal accounting-integrity failure and the send does not happen |
| R4 | The journal is a NEW private artifact per task | The Runtime writes one file per task | The file is EMPTY until an attempt happens, it is 0600 and it is removed with the task scratch |
| R5 | The task-wide cap now counts the durable baseline | An adapter instance refuses earlier than before | The cap is unchanged at eight and it is the FROZEN budget: the baseline and the instance attempts share it |
| R6 | The production Python changed | The Runtime suite must stay green | The full Runtime pytest suite ran once and the focused comprehension suites are green |
| R7 | The GC-B6Q full Runtime run was not green | The recorded full run ended with one environmental flake | GC-B6Q-R records its OWN full run honestly, with the first result preserved and the smallest diagnostic rerun reported |
| R8 | The full-worktree `git diff --check` is pathologically slow on this WSL worktree | The scoped check covers the changed files only | Reported honestly as an environment limitation, not a product failure |

## The next decision

The next owner is Codex. The decision is:

1. accept the GC-B6Q-R corrective (or reject it with findings), and
2. decide whether a NEW run-specific authorization is granted for the next
   visible candidate.

Until that decision, no visible run, no authorization, no blind review, no
sentinel and no B-7 or Stage C action is permitted. The consumed GC-B6P run
and its evidence stay immutable, and the current visible authorization stays
consumed.
