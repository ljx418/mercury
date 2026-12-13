# Fresh Noncontributor Confirmation: BOTH NOT_READY

Actual reviewers Mill (private2) and Hypatia (repository14) returned NOT_READY.
Both independently matched35 AFTER hashes. Neither contributed design/code,
edited source, imported/executed targets or ran tests. These are static findings,
not observed product behavior.36's pending status is superseded by these results.

## Private Findings (Six Consolidated Blockers)

1. Every-signal ownership remains incomplete: test TERM/KILL and group signals
   lack fresh pid/birth/session validation and post-KILL observation; production
   missing-session signaling and direct signals bypass the tracker.
2. Controller-owned recorder handle/identity is not retained for failure cleanup;
   scanning candidate child_started does not establish detached recorder custody.
3. Whole-case watchdog arms31s, tolerates failure and permits reserve busy-spin,
   full-budget waits and minimum/reused cleanup grace. It does not enforce30s
   INCLUDING failure cleanup or guarantee both cleanup paths are attempted.
4. Actual Popen failure is counted zero: attempts increment only after successful
   return, contradicting the preserved OS-refusal oracle expecting one.
5. Required pre-spawn lifecycle-publication errors are latched but acquisition
   proceeds anyway; negative eventual receipt cannot restore missing durable
   owner/session/spent/spawn-intent facts before the action.
6. stop_intent write-failure test covers the running-child branch, not the required
   finalization-only failure/negative-precedence window.

Private CLOSED_STATIC1/5 remain at original scope; no behavior PASS. Historical
inactive payload hashes are later coordinator binding, not code defects or a
reason to weaken the existing guard.

## Repository Findings (Ten Consolidated Blockers)

1. Failed/stopped preflight branches clean the batch before inspecting UNKNOWN
   runtimeTerminal; preflight scratch deletion is unconditional on actual exit.
   Negative/missing receipt must not imply safe deletion or sequencer launch.
2. Startup health request/body is unbounded by cancellation; child exit cannot
   release the enclosing await. Remaining session/dependency/Provider metadata
   requests can continue after stop. Preserve total4s shutdown/UNKNOWN semantics.
3. Runner Runtime cleanup waits4s BEFORE SIGINT, then another wait BEFORE KILL,
   and lacks post-KILL observation. Observe first, signal, await actual terminal;
   do not extend existing bounds or claim ordinary cleanup safe from this path.
4. Browser close uses a boolean, not shared awaited promise; late actual browser
   closure, abort recheck after endpoint body, Linux cleanup failure and runner
   bootstrap goto windows remain incomplete. Current scenario proves only
   spawn-time abort, not endpoint/late-acquisition/extension/concurrent cleanup.
5. Recoverable destination checks only run/schema, not exact source/task/resource.
   Custody failure can be overwritten by quality before final evidence; completion
   suppression alone is not an immutable failed terminal.
6. Schema child error is stored but not rejected after a tempting zero/valid
   close; errors lose childTerminal, including through display admission. Existing
   post-wall5s reaping extension violates bounded UNKNOWN within20s. Error/close/
   cancellation must stay negative and retain actual or UNKNOWN terminal facts.
7. Display case lacks --display-mode=v2, ignores server-side POST barrier result,
   and double already returns committed state. Callback checks stop before durable
   identity; callback-write failure without administrative stop misses cancellation.
   Require coherent nonterminal acceptance and durable acknowledgement before poll.
8. Staging-removal failure remains capture-helper only, not real runner/ledger/
   finalizer proof. Parent permission changes are nondeterministic under privilege.
   Inject refusal only at exact owned removal and prove consumer cleanup/first
   cause/nonzero/no install/no completion/unrelated survival.
9. Actual production-preflight composition is unwritten. Real uvicorn/media is
   NOT necessary: admitted owners can expose test-only OS/response boundaries for
   named benign child/synthetic health/session/dependencies/metadata, retaining real
   preflight/helper/receipt/flow. Helper-only and substituted preflight are narrower.
10. Passive case arithmetic/ignored barriers/missing failure finalizers/SQLite
    spawn-only acknowledgement/adjacent identical signals/absent green cleanup
    control do not prove the named real producer or30s whole-case ownership bound.

## Disposition And Next Boundary

All source writes, target qualification and live actions remain OFF. No current
manual product acceptance, visible authorization, threshold waiver or new file
approval is requested:32's approved16-path scope already contains the required
owners and fixture boundaries. Any genuinely new owner must still be proposed
before editing; do not infer broader approval from this review.

Consolidate these actual producer/consumer and oracle corrections in SAME31
workpack, preserving all attempts. No blanket full Runtime rerun, new platform
matrix or observer framework. Do not confuse the written test name with its
entry, or report intentions as implemented semantics. Before another source
activation, bind current source/prompt, exact stop/cleanup/custody oracles and
one official original-chain writer. Independent readiness precedes bound tests.

P0/P1 original scoped accepted; P2 unaccepted/current, NOT human acceptance.
P3 host/B7, P4 Stage C, P5 H-PREVIEW blocked. Full integration/Stage A residuals/
D/E/E3/V3-6/V3-7/CLOSEOUT-R and all original retention/UNKNOWN/negative duties
remain. No source/reference/history was changed by the reviewers.
