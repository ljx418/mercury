# P5-02 Signal Failure: Bounded Causal Review

## Actual Result And Custody

P5-02 completed once, original1/wrapper1, isolated6/6 and main1505pass1fail
of1506, main3391.87623066s. No skips or log warnings. R6.4 real Windows ACL
canary PASSED; R6.3 nonexistent-target PowerShell negative passed. External
video canary remains external_not_run, not a pass. Original P5-01 remains
negative independently. No stitched whole-suite pass, I1, B6 or Stage B PASS.

Sole failure: S2 signal closeout at b6lr2_browser_scratch_lifecycle.node-test.mjs
442/477: parsed facts.cleanupOk was undefined instead of true. This does not
by itself prove either successful cleanup or a product cleanup failure.

Main custody verified source23/typed2141/exact2291 entries/qualified7 unchanged,
8 owned groups closed, original PIDs/root absent,215 archive entries compared,
16 raw files unchanged. Archive is retained, not deleted. Cleanup receipt SHA
a266bea3a7b2b584e12de8e7f50bf837719cb3facf109b6171d648436c050ab4;
run.exit SHA ff31485eff59673b79645ff7a949c783b6b188411c5feacb0849d573cac00d8d;
run.log SHA 235b2eee033e27243ecabfa6d2eeec512ad5d2f170dc8c915154aefbaa6e58de.
Private parent: /home/administrator/navia-private/b6-n2-qualification-20261113T032842Z-bridge03.
Retention cap Nov18T08:09:59.689Z overrides raw wrapper seven-day default.

## Read-Only Question

Inspect the SAME existing production candidate_flow.mjs, test signal scenario,
and parent test. Fixture writes READY inside launchSequencer, before production
assigns sequencerChild and registers SIGINT/SIGTERM handlers. Parent sends
SIGTERM on READY. Parent also awaits child exit rather than close before
parsing accumulated stdout; fixture calls process.exit after stdout.write.
These are causal hypotheses, NOT reproduced causes. Distinguish them from
actual production ownership/finality defects; preserve unknown facts.

Two noncontributors independently provide a concentrated owner-level design:
precise readiness/handler/output-finality ordering, minimum existing paths,
strict oracles retaining nonzero exit, actual root absence and child ownership,
and qualification/impact reuse scope. Never fix with sleeps, accepting missing
facts, broad retries, suppressing the signal case or weakening cleanup.
Assess whether production changes are necessary rather than presupposing them.
No new edge-case expansion or unrelated refactoring. P0-P4 retained only if
actual final impact analysis supports it; whole P5 cannot be stitched green.

## Permissions

READ ONLY source and existing receipts. No tests/import execution, ad-hoc
scenario reproduction, source/test/private-tool/doc/memory/control/claim edits,
new helper files, agents, Provider/key/Cookie/browser/network/live/candidate/
review/B7/C. No original writer activation yet. Any new ClaudeCode429 STOP.
Return READY/NOT READY on a bounded correction design and exact evidence gaps;
do not claim implementation or acceptance. Coordinator owns later activation.
