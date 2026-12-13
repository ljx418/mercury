# H-PREVIEW: Fresh admission boundary correction

Proposed offline work only. Current execution remains
`offline_design_required`; all external maxima are zero. This document neither
registers a scope nor authorizes real preflight or a candidate. Retain the
completed 250 runtime-free proof and do not reopen the v52 operation.

## Minimal changes to one operation

1. Use one start cutoff for the actual preflight invocation and the existing
   `launchBoundedRunner` checks before grant consumption and immediately before
   spawn. Use the frozen latest-start time, not the later session stop. Put
   preflight refusal after local preparation but before dispatch, when the flow
   knows a child has not been started. A refusal in this phase must not be
   mislabeled as an unknown preflight child. If grant consumption already occurred
   before the cutoff but spawn did not, preserve the spent marker and stop.
2. Route parent stop and the parent cleanup deadline to the actual active child.
   The preflight child is the exact retained ChildProcess handed to the existing
   flow `onActiveChild`, not a PID found by searching. Use the preflight's own
   graceful stop so its existing Runtime shutdown owner can produce the terminal
   receipt. Reuse the existing runner group stop once the runner has taken over.
   No unrelated process or profile may be touched. Verify disconnect behavior
   at the controlling process boundary rather than assuming a shell closes it.
3. Require an observed child exit and, for any dispatched preflight, the exact
   Runtime terminal receipt before deleting roots that it could still own.
   A controller exception before runner spawn is not evidence of preflight
   exit. A deadline or missing receipt is a negative with outstanding custody;
   use the unchanged disposal bound, report what was retained, and do not claim
   cleanup or extend the bound. Retain the parent's ability to publish a safe
   refusal without requiring it to wait unboundedly on a child.

## Smallest proposed source and verification scope

- `scripts/stage_b_b5_3/bounded_human_preview_operation.mjs` and its existing
  `test/bounded_human_preview_operation.node-test.mjs`: cutoff propagation,
  active-child stop ownership, and cleanup eligibility.
- `scripts/stage_b_b5_3/lib/candidate_flow.mjs` and the existing
  `test/b6lr2_browser_scratch_lifecycle.node-test.mjs`: optional preview dispatch
  admission hook and synthetic flow proof. Keep default non-preview behavior
  unchanged. Do not change production preflight Runtime shutdown internals or
  introduce a second owner.
- Only the governance validators, their focused tests, and checked control and
  packet projections needed to bind this exact zero-budget scope. No product or
  contract change. Any implementation requires the scope to be pinned, reviewed
  and actually bound before editing. Both validators must require integer-zero
  `runtimeMaximum` and reject `1` for this new scope, independently of 250's test.

## Required discriminating tests

| Boundary | Synthetic evidence required |
| --- | --- |
| Clock crosses cutoff during prepare | No preflight invocation or consumed marker; exact owned batch and operation root both removed. |
| Clock crosses cutoff after preflight or during grant binding | No subsequent grant/spawn; if already consumed, marker stays spent. |
| Stop during preflight | Exact child sees the signal once; observed child exit and bound Runtime terminal precede exact batch and operation-root removal, with no runner spawn. |
| Hung preflight at parent cleanup deadline; controlling session disappears without forwarding a signal | Exercise each separately. The independent owned supervisor must bound stop, reconcile receipts and retain exact custody through the original disposal deadline. Designate and prove that owner before activation; deadline expiry is not proof of process exit, a deletion grant, or a retention extension. |
| Exception or missing preflight terminal | Never infer exit from absent runner, including either catch path in the operator or candidate flow; no removal of roots with unknown custody; bounded negative result. |
| Parent stop during runner and normal preview finish | Stop targets only the exact current owner; actual terminal and disposal are proof, not historical readiness. |

Use the actual flow and controller with synthetic effects and injected clocks,
not an isolated predicate test as the only proof. Do not rerun the broad preview
matrix. After the focused tests and independent review, freeze the revised
closure from current bytes and use 253's remaining inputs to prepare a fresh
plan. Production preflight needs that new operation's explicit authorization.
