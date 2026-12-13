# H-PREVIEW: V76 failure-attribution correction

State: offline design proposal, not active authorization. Basis: V76
`gc-b6b-20261207T152810Z` public terminal, runner-stop observation and
controller receipt. Graph invalid is proved; its validation predicate and
whether browser teardown was already in progress are both unknown.

## One correction package

1. Graph evidence. Share the same bound operation observation between normal
   discovery and cleanup polling. On the first matched failed operation,
   persist its admission authority and capture the bounded diagnostic while
   Runtime remains available. A missing or invalid diagnostic remains absent
   and does not erase terminal state. At closeout keep the negative-only
   projection even if a machine changed to failed, provided the same run,
   source, verified complete-quality artifact, task, spent graph admission,
   operation and idempotency bindings all succeed. This does not change machine
   disposition, graph validation, accounting, order-6 admission or readiness.
   Verify an otherwise valid stopped row, cleanup-first refusal, missing and
   foreign authority, late/unbound terminal, contradictory graph state, and
   no raw Provider data in the public result.
2. Browser custody. The runner declares browser close only immediately before
   invoking its owned browser close in the real finally path. The parent binds
   that declaration to the current child handle, run and runner identity.
   Use a bounded custody artifact in the existing private directory: the
   one-shot Cookie IPC disconnects after handoff and is not a lifecycle channel.
   A declaration alone is not browser exit proof. Only with prior browser
   verification, same-runner reobservation and clean browser absence may the
   parent briefly wait for the real child exit, capped by the original
   deadlines. Preserve hard resource and identity vetoes and do not extend
   cleanup. Verify natural nonzero exit after graph failure without an extra
   SIGTERM, plus absent/foreign/late declaration, unreadable /proc, PID reuse,
   executable mismatch, deadline and disk exhaustion.
3. Compare graph policies offline, without implementing a live policy change:
   single candidate as control, small bounded array in one response, one
   corrective request after a locally classified recoverable defect. Run all
   through the current production validators and a deterministic stub. Include
   valid first answer, recoverable malformed/duplicate response, unusable
   authoritative evidence, truncation, exhausted and unknown allowance,
   revoked source, and 429. Report validator-accepted fixture count, modeled
   requests and latency assumptions. Publication and durable journal closure
   remain unexercised; fixture rates and timings are not Provider estimates.
   Select at most one policy on measured tradeoffs; require separately
   recorded policy authority before enabling it. Keep maximum one publication
   and the order-5 synthesis-plus-graph cap of eight.

## Targeted acceptance

Run affected `human_preview.node-test.mjs`, `preview_closeout.node-test.mjs`
and `bounded_human_preview_operation.node-test.mjs` together after the delta
is integrated. Confirm the old negatives remain refused and the new expected
paths retain evidence without granting success. A noncontributor reviews the
exact delta once. Run execution-control and Stage Packet checks together.
Baseline filtered closeout/supervision checks: 5/5 before this proposal.

The scoped implementation is not open yet. No changes to product sources,
graph contract, quality threshold, retry budget, or older artifacts are part
of this correction. No Cookie, Provider, browser, media, real operation,
or re-use of V76. A later fresh operation and actual HTML delivery are
separate from the offline correction.
