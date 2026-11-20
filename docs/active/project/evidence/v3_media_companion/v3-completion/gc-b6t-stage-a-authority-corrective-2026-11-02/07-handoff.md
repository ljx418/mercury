# GC-B6T — handoff

## Current coordinate

`V3 / V3-5.10 / Stage B / B-6 / GC-B6T Stage A authority convergence
corrective` — Codex OFFLINE PASS, awaiting a new run-specific authorization.

## Completed work in this batch

1. **A — one production Stage A orchestration owner.** The chain (the
   permissions, the grant or denial, the policy and the capability, the
   Runtime fact, the credential, the context, the acquisition and the
   authoritative task identity) lives in `StageAOrchestrator`. The sidepanel
   imports and uses it through the ONE composition seam, and the
   process-level composition test drives the SAME owner through the SAME seam.
   The trusted user gesture is preserved: the browser permission request is
   issued from the click callback before any await. One attempt is ONE
   identity — `(taskId, tabEpoch, mode)` — created once and captured once. A
   disconnected Runtime PAUSES the attempt at the non-terminal
   `waiting_runtime`; the policy and the capability records are delivered
   before the pause and the SAME attempt resumes when the Runtime connects.
   A resume with another task id or another mode is refused with
   `V3_MEDIA_STAGE_A_ATTEMPT_CONFLICT`, and a fresh attempt resets the
   attempt-scoped state atomically. An `attached` or a `published`
   acquisition revokes the temporary credential lease; a failed revocation
   ends the chain fail-closed and clears the uncertain lease.
2. **B — exact structural observability.** The product publishes ONE
   exact-key observation (ten keys: the phase, the two permission booleans,
   the five state enums, the allowlisted failure code and the transition
   counter). The exact key set and the enums live in ONE shared JSON contract
   that the product owner and the harness sanitizer both read. The phase enum
   carries the non-terminal `waiting_runtime`, the acquisition enum carries
   `attached` and `published`, and the allowlist carries
   `V3_MEDIA_STAGE_A_ATTEMPT_CONFLICT`.
3. **C — the runner convergence behaviour.** After the trusted click the
   runner observes the product observation before treating the authority poll
   as the only signal. A proved denial or a proved product failure stops the
   source early with an allowlisted Stage A code and retains the exact
   structural facts; an absent or ambiguous observation stays fail-closed and
   may still end as the existing timeout. The five-minute budget is neither
   weakened, extended nor reset.
4. **D — real composition tests.** **23** production-composition cases and
   **11** harness cases drive the production owners with only the four allowed
   boundary doubles. At least one case drives the REAL sidepanel composition
   seam (`sidepanelStageAComposition`), not only the launch card.
5. **E — the two GC-B6Q-R residual minors.** The unreadable journal parent is
   the typed INVALID state in both readers and never collapses into absent;
   the Python append verifies the complete byte count of `os.write()` and a
   short write fails closed before any outbound send. The shared parity
   vectors and the process-level regressions cover both.

## Last passed gate

`GC-B6Q-R` — the durable-attempt-authority corrective (Codex PASS WITH MINOR).
Its two residual minors are closed by this batch and the final tree state is
re-verified at `1351 passed / 3 skipped` in the Runtime suite and `963/963` in
the consolidated offline gate.

## Current blocking gate

`GC-B6B-RUN-SPECIFIC-AUTHORIZATION` — GC-B6T passed the Codex offline
checkpoint. The product-side permission and authority convergence findings are
closed offline, but no visible candidate has proven them and no unconsumed
authorization exists.

## The final gate receipts

| Gate | Result |
|---|---|
| the extension typecheck | exit 0 |
| the focused production-composition matrix | 1 file, **23/23** |
| the harness sanitizer matrix | **11/11** |
| the Node journal parity matrix | **11/11** |
| the Python journal parity matrix | **12/12** |
| the affected Node matrix | **255/255** |
| the dependency parity file | **21/21** |
| the Runtime pytest suite | **1351 passed, 3 skipped** |
| the consolidated offline gate | **963/963** |
| the execution control validator | exit 0 |
| the Stage B packet validator | exit 0 |
| the privacy scan | 0 hits over both public packages |

The forced FULL extension run under the non-default `vmThreads` pool is
reported honestly and is NOT green: 78 files / 678 tests passed with 9 files /
48 failures, caused by the OLD global `crypto`, `location` and `window`
isolation of those suites under that pool. It is neither a pass nor a product
regression of this batch.

## Roadmap position

`Stage-B-B6` is CURRENT. `Stage-B-B7` stays BLOCKED by B-6. `Stage-C` stays
BLOCKED by B-7. B-6, B-7, Stage B, Stage C and V3 are NOT claimed as passed.

## Remaining work

- a NEW run-specific authorization and fresh roots for the next visible
  candidate;
- the Stage A authority convergence on the product side remains an open
  product/runtime question under the frozen five-minute budget.

## Next owner

User for the exact run-specific authorization; then ClaudeCode for the sealed
candidate entrypoint.

## Authorization state

No authorization is unconsumed. `authorization-stageb-20261101T152318Z` was
consumed by the GC-B6P run `gc-b6b-20261101T125512Z` and may not be reused.
This workpack did not create, consume or request an authorization and it did
not perform any visible or external action.

## Contract changes

**none** for the public product contracts. The new Stage A terminal codes and
the new observation codes belong to the B6 harness owner and they enter the
public allowlist through that owner. The frozen product semantics (the V2.1
schema, the quality rules, the registry, the denominator, the Provider
policy, the request cap of eight, the authority budget, the rubric and
prompt, the upload hard-zero rule, the machine gate and the review
threshold) are unchanged.

## Evidence path

`docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6t-stage-a-authority-corrective-2026-11-02/`
