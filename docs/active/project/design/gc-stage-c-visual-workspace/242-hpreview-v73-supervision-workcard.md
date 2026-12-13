# V73 offline supervision correction

V73 proved real source qualification and publication. Its public resource facts
prove the resource supervisor sent SIGTERM without a recorded disk-reserve or
runner-deadline breach. Cleanup failure took precedence over the stop reason.
The first stop reason itself was not recorded. Do not infer a specific browser
observation failure or graph-provider cause, and do not use disposed data.

Two narrowly scoped harness changes:

1. A transient process-tree disappearance gets at most one immediate
   re-observation in the same poll. Only a positive, exact, same-run visible
   browser observation can recover it; a still-missing browser, unreadable
   entry, wrong executable or headless flag remains fatal. No separate poll
   interval, extra wait, policy tolerance or new runtime action is introduced.
   Recheck runner ownership before that re-observation. Separate initial
   discovery from a browser disappearing after it was already verified.
2. Retain the first stop classification as a closed public sidecar tied to the
   exact published terminal hash. Preserve it for a negative terminal even when
   graph cleanup or local root cleanup is unknown. A sidecar reports a stop
   request and signal facts, never a graph/business terminal or cleanup PASS.
   Publish no PID, path, exception text, command, private token or content.

Tests must exercise production supervisor and publisher: one transient
disappearance with a positively reverified browser, persistent loss, wrong
binary and explicit headless, unreadable process facts, root ownership loss,
unchanged deadline/disk priority, first-stop latching, cleanup precedence with
retained stop attribution, foreign terminal binding, and unknown code rejection.
Use only owned synthetic fixtures. Retry budget, external budgets, clocks,
product contracts, UI, browser build and old evidence stay unchanged.
