# H-PREVIEW: Stage A attribution and next admission

V3 / V3-5.10 / Stage C / H-PREVIEW. Codex owns this offline design.
This is not a scope activation, implementation review, or operation grant.

## What the evidence supports

The immutable v52 public terminal records one order-5 media task, no synthesis
or Provider call, and `B6_STAGE_A_MEDIA_TASK_BLOCKED`. It has no Runtime task
state or reason; order 6 did not start. Do not inspect the disposed root.

`run_one_bvid.mjs::pollMediaTasksForReady` reads only task ID, state and
revision. Its immediate negative branch is triggered by `failed` or
`cancelled`, which `stateClass` collapses into the same label. The Runtime
also defines a literal terminal `blocked` (`task_store.py::TERMINAL_STATES`,
`outline.py::DeterministicExtractiveOutlineGenerator.blocked`); the current
poll does not exit early for that state. This is a prospective harness defect,
not evidence that v52 reached a literal `blocked` row. Runtime task store
sets `TASK_CANCELLED` on cancellation and `TASK_RECOVERY_UNCERTAIN` on recovery
of incomplete work. A failure can still have no reason: the generic transition
writes NULL for non-cancellation, and outline validation is not an enum check.
Therefore neither the outer label nor arbitrary stored text establishes a cause.

## Minimal correction proposed for scoped review

1. Read `terminal_failure_code` in the existing owned task poll (no new command,
   endpoint, retry, or process). Observe it only for one matching task row in a
   negative terminal state. The diagnostics owner maps the exact known state
   to `blocked`, `failed`, or `cancelled`, and the initial exact reason allowlist
   to `cancelled` (`TASK_CANCELLED`) or `recovery_uncertain`
   (`TASK_RECOVERY_UNCERTAIN`). Require state/reason consistency. Missing,
   unrecognized, or inconsistent reasons are `unknown`; never retain raw text.
2. Include literal `blocked` in immediate negative terminal handling. Preserve
   the existing outer stable error, no-go, budgets and zero paid continuation.
   Do not change `ready`, `degraded`, or timeout behavior.
3. Carry `mediaTaskTerminal` as an independent field of the H-PREVIEW machine
   receipt through the audit finalizer, identity-validated closeout and
   `navia-hpreview-bounded-terminal/v6`. The ordinary B6 publisher consumes the
   exact nested `stageADiagnostic` key set; do not extend that object or emit
   the new machine field in non-preview modes. The field is
   required in v6 and is either null or an exact object with keys `state` and
   `reason`. Preserve the exact historical v1-v5 readers. The reason is
   observational, not an additional preview success predicate.

| Matching row state | Stored code | `mediaTaskTerminal` |
| --- | --- | --- |
| `cancelled` | `TASK_CANCELLED` | `{"state":"cancelled","reason":"cancelled"}` |
| `failed` | `TASK_RECOVERY_UNCERTAIN` | `{"state":"failed","reason":"recovery_uncertain"}` |
| `blocked`, `failed`, or `cancelled` | Missing, unrecognized or invalid for that state | Same `state`, `reason:"unknown"` |
| Nonnegative state, no unique matching row, or absent legacy observation | Any | `null` |

Reject additional keys and non-table state/reason pairs at the public boundary.
Never project the raw code, task ID, paths, or content in this field.

Proposed exact source and test scope: `scripts/stage_b_b5_3/run_one_bvid.mjs`,
`lib/stage_a_diagnostics.mjs`, `lib/audit_finalizer.mjs`, `lib/preview_closeout.mjs`,
`bounded_human_preview_operation.mjs`, and the existing
`test/b6t_stage_a_observation.node-test.mjs`,
`test/preview_closeout.node-test.mjs`,
`test/bounded_human_preview_operation.node-test.mjs` under the same directory.
Reuse the audit finalizer's existing typed validation and merge mechanism;
preserve an observed pair across later null finalization and reject malformed
pairs. Add a compatibility assertion that the ordinary B6 evidence projection
and nested Stage A keys are unchanged. Change no product source. The current gate forbids
source/fixture edits; an independent scope review and actual scoped offline
control binding must precede implementation. The scoped correction verifier
currently accepts a fixed set of manifest paths; the previous permission
scope cannot be reused. Any governance delta must be part of the reviewed
package, keep the consumed binding unchanged, keep live budgets zero, and
prove rejection of scope/hash drift and premature real-action activation.
The offline implementation gate must be `offline_scoped_correction`, kind
`codex_scoped_offline_correction`, owner `Codex`, contract policy `none`, with
an exact scope and independent review binding. Only `implementationAllowed`,
`harnessSourceChangesAllowed`, `testFixtureChangesAllowed`, and
`localSyntheticTestsAllowed` are enabled for this scope; disable product and
private-tool implementation, visible actions, semantic review, full gates,
Claude dispatch and installation. All external maxima and retry/reserve budgets
remain integer zero, including synthetic headless browser. Do not issue an
operation identity or grant from this correction gate. Restore the offline-only
gate after accepted correction; a later reviewed operation has separate admission.

Minimum L0/L1 evidence: an owned matching negative row with a known reason
reaches the public terminal through the actual receipt/writer path; a second
row with a synthetic unrecognized value preserves state and yields only
`unknown`. Exercise literal `blocked` as an immediate no-go, a mismatched
receipt as non-attributable, and v1-v5 compatibility in the existing files.
Confirm zero external actions and unchanged negative outcome/accounting.

## One fresh preview admission, after the scoped work

- Pin the final reviewed bytes and actual tool/build/dependency identities.
  Validate the operation envelope against its real consumer, then run only
  required risk-based checks. Invalidate proof only where bytes or inputs
  changed. Do not clone v52 identities, timestamps, roots, or receipts.
- Keep the selected order-5 full path (shared synthesis/graph maximum 8,
  graph maximum 1), then conditional order-6 core (synthesis maximum 8,
  graph 0); no retries, reserves, substitutions, or concurrency. Retain the
  8 GiB free-space floor, actual accounting, privacy and ownership checks.
  Order 5 must prove source, publication, display, graph/layout and phase
  cleanup before order 6. Define fresh absolute operation, feedback and
  disposal deadlines in the one reviewed plan. Do not launch while the gate
  is closed.
- Separate preparation cleanup from bounded feedback custody: a handoff
  requires a verified live user-accessible workspace, both task views and an
  owned shutdown deadline. Final resource removal follows feedback/expiry;
  a disposed workspace is not a delivered window. Record C0-C4 results and
  user feedback, not a formal Stage PASS. No candidate output if the operation
  stops negative.
- Use the existing `waitForPreviewReady` callback and window guard to notify
  the user while the runner is live. Require actual ready state and remaining
  usable time, not only a historical terminal's readiness flags. Keep one
  owner for window monitoring and closeout; do not launch a second browser to
  compensate for a missed handoff.
