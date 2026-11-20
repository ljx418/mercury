# Post-I1 Verification Operator

Date: 2026-11-06. Current operator: Codex, verification only.

The existing ClaudeCode CLI accepted the bounded candidate task with request
`543fd58d-0a3a-462e-8e40-b27d5e269c3a`, then completed its own retries with
explicit API 429/2056. Orca confirmed tui-idle and the screen showed the new
turn ended. No candidate entrypoint, stage/private/evidence child root or
authorization marker was created by that turn. The original CLI is preserved
idle; do not send or launch a duplicate task.

The user's standing V3 Stage B/C development-validation authorization permits
the already planned candidate action. Codex now performs only that verification
operation, not new implementation. This does not transfer code-writing work,
route around credentials or change any product model/Provider. No new external
scope or retry is granted. Child-07 is still the same unconsumed one-use child;
the first actual invocation will spend its one operator invocation, even if
preflight stops before the authorization marker is consumed.

All operation constraints in `gc-b6ae-c-post-i1-candidate-prompt.md` still apply;
only its ClaudeCode operator identity is superseded by this current machine
gate. Verify the final 2080 recorded source inputs, contract/protocol bytes and
control before calling the official sealed v2 entrypoint once. Use the exact
private child authorization receipt and fresh child roots; no test seams,
source modification, second invocation, substitution, reserve, prior product,
operator review, B7 or Stage C. Keep complete private original logs and exits.

The owned private `run_once.py` is a recording wrapper, not another product
runner: it checks the current Codex verification-only gate, child, I1 input
hashes and absence of a previous invocation; builds supported explicit input
environment; exclusively records the one invocation; and waits for the original
official prepare process. It never retries, evaluates semantics, publishes a
score or injects test boundaries.

Machine-negative returns to Codex with no review. Machine-positive stops before
a fresh isolated independent host evaluation. Product Provider and source
registry are unchanged. All owned process/scratch cleanup and bounded private
retention duties remain mandatory. This note does not pass B6 or any later gate.
