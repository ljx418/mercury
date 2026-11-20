# Private Observation Post-Exit Accounting Correction

Status: PROPOSED / NOT ACTIVE. Codex tool-maintenance lane only after the current
ClaudeCode implementation/verification lane reaches a safe closed boundary.
No product source or shared process tracker change, no live operation.

## Observed Defect

The consumed fresh observation recorded37 latched sightings, terminal survivors0
and cleanupKnown=false. Independent review proved the private operator called
tracker.leaks while the tracked source root was alive. That API enumerates live
owned descendants; its result is not itself proof they outlived the root.
Original counts/exit/receipts remain immutable. Count-only history cannot now
prove every sighting harmless, and fixing accounting cannot fix the actual
B6_DISPLAY_SOURCE_UNAVAILABLE refusal.

## Narrow Delta

Only the existing private observe_once.mjs and observe_once.node-test.mjs may
change after activation. Preserve before-bytes and exact hashes first. Continue
tracking descendants during root lifetime to establish ownership, but latch a
LEAK only at/after a proved root termination boundary. An immediate actual exit
hook must audit before closeout can kill or forget descendants; subsequent
post-exit sightings stay permanently latched even if the child later exits.
An unproved termination is not permission to call normal descendants leaks or
declare unknown cleanup clean.

Keep original exit/signal and existing source/root deletion conjunctions. Cleanup
may signal only tracked owned descendants; unrelated processes are neither
counted nor killed. Do not modify shared process_ownership.mjs, namescan, broaden
kill targets, clear genuine latches or rewrite the consumed37. The Linux sampling
limitation remains explicit; no speculative platform matrix is added.

Retain all authority, exact input/environment, grant2-only, sourceCompletion0,
noncandidate/nonreview and privacy refusals. No counter/schema/budget changes
are authorized by this narrow correction. The new producer diagnostic may later
be read from the runner's already-owned evidence by a separately scoped safe
projection; do not invent a second public API here.

## Minimal Real-Process Proof

Reuse existing offline owner-substitution group and production tracker. Add only
the two missing temporal cases; they are process-accounting proof, not product
runner/Provider/browser capability:

1. A real tracked stub root remains alive for multiple tracker ticks while a
   real owned child lives and then closes before that root exits. Normal live
   descendants are tracked but never latched; terminal survivors0. Missing
   machine/source facts remain unknown, not a manufactured clean source result.
2. A real child survives its tracked root. The actual exit-boundary sighting
   latches before owned cleanup. After cleanup/self-exit survivors may be0, but
   the original post-exit sighting stays fatal. A real unrelated sentinel remains
   alive and uncounted; no broad termination. Prove exact owned cleanup.

Keep all existing unit refusals and decisive real-flow composition tests. No
duplicate proof engine or generated repository files. Generated owned test roots
are exclusive and finally deleted. Preserve before/after source/tool identities,
original/wrapper exit, raw logs and every negative attempt.

## Tool Binding And Execution Boundary

After static noncontributor review of the exact two-file delta, Codex may request
one literal hash-pair update in the existing private wrapper's already-narrow
observation command predicate. That tool delta is separately reviewed; no generic
path exemption, guard change or test-writer authority over the wrapper. NEVER
modify a wrapper while any command using it is live.

Only when the current product verification lane is terminal and source held:
set exact private qualification pins/fresh output root and required permissions
atomically; implementation/product/visible false, synthetic tests true, live
dispatch absent. Run the exact existing observation test command through that
wrapper in verified readiness mode,600-second total deadline, once. Poll its same
handle to terminal. Review actual source pins, true temporal assertions and exact
owned cleanup before declaring bounded operator readiness. No live authorization
or new candidate follows from this plan or its tests.
