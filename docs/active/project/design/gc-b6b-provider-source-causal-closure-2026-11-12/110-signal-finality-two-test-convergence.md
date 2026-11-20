# Signal Finality: Two-Test Convergence Proposal

PROPOSAL ONLY. No implementation or test execution activation. Current source,
tests and qualified seven private tools remain held. Original P5-01 and P5-02
remain independent negatives. Neither historical cleanup success nor its exact
failure mechanism is established by missing cleanupOk output.

## Decision Being Reviewed

Architecture review msg_85518c19dd93 proposed three paths including production
whole-flow signal ownership; test review msg_2d655edeea24 proposed two existing
test paths only. Coordinator requests both to adjudicate the minimum SAME
signal-test obligation, not add speculative early-phase production hardening.
Their initial reviews are not agreement on this narrowed proposal.

Final test-side decision msg_b734d364a909: READY for exactly these two test
paths, production unchanged. Actual synchronous launch-return/bind/registration
ordering was independently inspected. Final architecture status msg_fa11cb78ae6f
(confirmed msg_3c8ef95e8533) is READY for TWO test paths with obligations A-D.
Both design decisions are now available; implementation requires exact separate
machine activation and the original verified writer, not this document alone.

Explicit deferred product risk: signals during prepare/preflight, before the
production handler registration window, may terminate by default without flow
cleanup. This is a separate whole-flow ownership decision, not a proved cause
or leak in P5-02 and not silently fixed or accepted here. Future expansion needs
its own versioned scope, qualification and acceptance; no such dispatch now.
Named owner: original ClaudeCode product-flow owner, coordinated by Codex.
Trigger: a separately admitted early-phase cancellation requirement or qualified
reproduction before prepare/preflight completes. Status OPEN, not an asserted
past leak and not an additional blocker for this signal-test correction.

Allowed prospective paths ONLY:

- scripts/stage_b_b5_3/test/_fixtures/b6lr2_flow_scenario.mjs
- scripts/stage_b_b5_3/test/b6lr2_browser_scratch_lifecycle.node-test.mjs

Production candidate_flow.mjs stays byte-identical. Fixture schedules READY
with setImmediate from its launch double: actual production returns from the
double, binds its child and registers signals synchronously before its first
await. Review this actual ordering; do not substitute sleeps or repeated tries.
Publish BOTH READY and final single-line facts through the SAME synchronous fd
write channel, in order; facts remain last. Include production flow.signalReceived
and flow.sequencerExit, not inferred or invented facts.

Parent waits for child close, not exit, before reading complete stdout, and
records actual code/signal. Missing/malformed facts fail explicitly. Require
code===1 rather than accepting code=null signal death; cleanupOk===true,
batchRootPresent===false, signalReceived===SIGTERM, actual owned sequencer
terminal facts and no surviving owned child. Keep prior strict oracles; no
accepting undefined, suppression, broad process operations or private content
in public diagnostics. Captured stdout stays bounded/private if needed.

Test-side final review requires actual sequencerExit code/signal and no
spawnFailed/timedOut, the exact owned child PID, plus existing events/stopReason.
Final architecture precision C supersedes a hard pid-liveness gate: actual close
code1/signalnull and production sequencerExit are authoritative finality; a
reused PID is not a new failure/leak. No PID probe or kill sweep is required.
Keep observations distinct: missing facts
is an observation failure, published cleanupOk false is cleanup failure, and
signal death instead of flow exit1 is ownership/readiness failure. Do not
rewrite the unknown historical outcome to any of these categories.

## Qualification And Impact

After both independent bounded design decisions, exact original-writer
activation and static return: explicitly re-pin the two changed test hashes
(source union23 becomes25), rebaseline typed2141/exact2291 paths with only the
declared byte changes, preserve old inventories. No additional files or helper.

ONE named existing S2 qualification, off, at most300s, fresh input/claim/output;
require nonempty actual named PASS and exact finality/custody. Only success
permits NEW COMPLETE P5-03/readiness7200s. No stability retry loop, stitching or
relabeling the negatives. P0-P4 reuse requires actual dependency impact review;
production/Python/tool bytes unchanged is the proposed basis, not a blanket
claim. Fresh whole P5 remains mandatory before concentrated independent I1.

No new product/API/schema/threshold/registry/request budget changes. No imports,
tests, Provider/key/Cookie/browser/live/candidate/review/B7/C currently admitted.
Any NEW ClaudeCode429 STOP/no retry/reroute/Codex PRODUCT takeover. Nov18
retention cap, warnings/skips and all historical disclosures remain in force.
