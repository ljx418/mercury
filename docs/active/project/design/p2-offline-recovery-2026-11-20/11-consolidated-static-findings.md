# Concentrated Static Review: NOT_READY

Actual independent reviewers: Volta `01a1f731-1ad8-7f50-9dee-0a87845eeeab`
(private lifecycle) and Anscombe `01a1f731-1b48-7272-a7ac-186b6eff136e`
(repository chain). Neither contributed to the implementation or ran targets.
Both matched09 AFTER pins. Source remains HELD; qualification is NOT admitted.
The findings below are ONE correction round in the SAME recovery workpack.

## Private Lifecycle

1. Owner session: child session isolation does not isolate the recorder owner.
   Establish/check the existing owner's independent session without detaching
   pytest. Controller process-group death must preserve SAME owner/child and
   observed durable terminal. Actual owner SIGKILL/descendant-wide kill remains
   UNKNOWN; do not redefine ordinary group loss as that limitation.
2. Stop reconciliation: check the latch before spawn and through finalization.
   Persist observed stop intent and immutable first cause. A catchable stop in
   validation/startup/finalization must not spawn later work or report success.
3. Required lifecycle terminal/cleanup write failure must be negative. Do not
   swallow it; retain actual exit and prior cause. Cleanup facts must include
   descriptor cleanup failures as well as process cleanup.
4. Test cleanup must retain actual owned handles, verify PID/birth/session before
   every signal and await termination; never kill a merely recorded/reused PID.
   Assert unrelated-process survival even on assertion failure.
5. Closed pipes: buffered print errors can occur at interpreter-exit flush.
   Protect actual main/flush/exit and test that process exit with the receipt;
   testing record_command alone is not main-entry proof.
6. Synchronize first-signal acknowledgement, mixed repeated signals and a known
   finalization boundary. Prove first cause/one cleanup/negative precedence.
   Enforce overall30s new-case watchdogs, not a sum of independent waits.

## Repository Producer-To-Consumer Chain

7. Preflight: signaling only its PID bypasses Runtime cleanup, and ignoring TERM
   has no bounded escalation. Keep owned descendant shutdown/actual terminal
   before removing its batch. This requires the actual preflight owner below.
8. Runner: stop checks are missing around browser startup and later worker/port/
   navigation awaits, allowing Runtime/UI actions after stop. Reuse existing
   handles; await/close late acquisitions, never race away from a producer.
9. SQLite: latch execFile error, settle only after actual close, bounded owned
   escalation and honest incomplete cleanup. Restore the prior output limit;
   the new8MiB maxBuffer silently increased it.
10. Review capture: early stop returns bypass catch-only staging cleanup. Use one
    ownership-aware finally covering every pre-install exit; failure is explicit.
11. Display validators: propagate stop to owned validation children; stop launching
    subsequent validators, terminate/await the active one. Keep existing20s
    operational limits and3s sequencer escalation; escalation may leave honest
    incomplete/UNKNOWN, not universal graceful cleanup.
12. Display cancellation: retain known operation identity promptly and reconcile
    it in the single shutdown owner for every stop window, not just immediately
    after generation. Request, acknowledgement and actual terminal are distinct;
    unavailable identity remains UNKNOWN.
13. Reconcile first stop DURING browser/Runtime cleanup again before final evidence
    and exit. Suppressing sourceCompletion alone cannot leave complete/zero exit.
14. Recoverable private resource identity must be exclusive/no-follow/durable and
    updated as Runtime port/scratch/operation identities become known. Never
    follow/truncate a predictable symlink or swallow persistence failure into a
    custody-success claim. Use the existing private owned scope only.
15. Sequencer initiating cause must be immutable and separate from later terminal
    severity, leak/cleanup consequences and subsequent signals.
16. Add decisive production composition, not helper-only/static proof: candidate
    flow stop in preflight and sequencer; both real runner SQLite waits; browser
    startup/after acquisition; accepted operation cancellation through runner;
    pending capture validation; stop during cleanup and injected cleanup failure.
    Use shared double, acknowledge repeated mixed signals, actual close/identity/
    one cleanup/unrelated survival,30s per new case and600s new-focused budget.
    Remove the new double's120s wait exposure for these scenarios only; preserve
    default existing consumers and all original assertions.

## Minimum Scope Decision

The nine-file boundary could not close production preflight cancellation: the
actual preflight is its own Runtime owner. Add ONLY
`scripts/stage_b_b5_3/production_preflight.mjs` to the same package (TEN total).
Baseline SHA256:34dad33fbc84050c5019053404e18ae797e2c83ba1cbd17bcce6dcda6de9f990.
Keep tests in the already admitted real_branches file and shared double; existing
preflight/flow tests remain consumers, not an excuse for new unbounded fixtures.
No product Runtime, browser owner, public vocabulary, guard, schema, threshold,
source denominator or operational budget change is admitted. If another owner
is genuinely necessary, report the exact gap before editing it.

## Method And Qualification

Edit instead of apply_patch remains NONCOMPLIANT and disclosed, not a technical
rejection basis or retroactive permission. Use the coordinator-supplied actual
apply_patch path for corrections; if unavailable STOP/report, do not substitute.
Do not replay or rewrite earlier edits solely to disguise method history.
After one corrected static return, HOLD and recheck these concrete findings;
do not reopen accepted unrelated design/history. Qualification then requires
actual AFTER bindings and independent readiness, never the old95/95 or P1 result.
