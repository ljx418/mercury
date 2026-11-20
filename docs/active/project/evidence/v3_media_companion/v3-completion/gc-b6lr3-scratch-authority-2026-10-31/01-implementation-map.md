# GC-B6L-R3 Implementation Map (obligation -> production owner)

Every obligation maps to the ONE production owner that decides it, to the
process-level case that drives it, and to the mutation that proves the
refusal. No case re-implements a rule.

## A1 — the exact filesystem shape

Owner: `scripts/stage_b_b5_3/lib/browser_scratch.mjs ::
inspectScratchShape` and `inspectScratchBatchShape`.

| Case | Mutation | Production oracle |
|---|---|---|
| the child root, the marker, the profile and the extension are the expected types | a regular file replaces the profile, then the extension, then the child root | `B6_BROWSER_SCRATCH_SHAPE_INVALID` in every case |
| an unsupported type | a FIFO replaces the profile | `B6_BROWSER_SCRATCH_SHAPE_INVALID` |
| an unknown entry | an unknown file in the child, then in the extension | `B6_BROWSER_SCRATCH_SHAPE_INVALID` |
| a missing or a malformed marker | the marker is removed, then corrupted | `B6_BROWSER_SCRATCH_MISSING`, then `B6_BROWSER_SCRATCH_MARKER_INVALID` |
| the post-fixture phase | the declared generated subtree, an undeclared entry beside it, a subtree that is not a directory | the declared subtree is accepted, the other two are `B6_BROWSER_SCRATCH_SHAPE_INVALID` |

## A2 — the Windows facts, inspected separately

Owner: `lib/browser_scratch.mjs :: inspectScratchWindowsFacts`.

| Case | Mutation | Production oracle |
|---|---|---|
| a reparse point at the child root, at the profile and at the extension | the inspector reports the reparse state of that one path | `B6_BROWSER_SCRATCH_ACL_INVALID` in every case: the three paths are inspected separately |

## A3 — the exact ACL

Owner: `lib/browser_scratch.mjs :: defaultAclInspector` and
`validateScratchAcl`.

| Case | Mutation | Production oracle |
|---|---|---|
| the applied set is accepted | — | the current user and SYSTEM, unique, ALLOW, `FullControl`, `ContainerInherit,ObjectInherit`, `None`, not inherited, the owner is the current user, the inheritance is disabled, the protection flags are canonical |
| a missing SYSTEM, a missing current user | one entry is removed | refused |
| a deny ACE, an inherited ACE | one entry changes | refused |
| a duplicate, an unexpected principal | one entry is added or replaced | refused |
| a wrong owner, an enabled inheritance, a non-canonical flag | one fact changes | refused |
| a malformed or a null output | the inspector returns null or a partial shape | refused with `B6_BROWSER_SCRATCH_ACL_INVALID` |

## A4 — the markers and the lifecycle

Owner: `lib/browser_scratch.mjs :: validateScratchMarker`,
`validateBatchMarker`, `validateScratchState`, `beginScratchChildConsumption`
and `completeScratchChildConsumption`.

| Case | Mutation | Production oracle |
|---|---|---|
| the exact key set | an extra key, a missing key | `B6_BROWSER_SCRATCH_MARKER_INVALID` |
| the timestamp | an invalid, a future and a stale instant | `B6_BROWSER_SCRATCH_MARKER_INVALID` |
| the replayed marker | a valid instant that is not the declared one | `B6_BROWSER_SCRATCH_MARKER_INVALID` |
| the identity | a wrong run, a wrong registry, a wrong order, a wrong BVID | `B6_BROWSER_SCRATCH_DRIFTED` and `B6_BROWSER_SCRATCH_CROSS_SOURCE` |
| the lifecycle | the child is consumed and its directory is RECREATED | `B6_BROWSER_SCRATCH_ALREADY_CONSUMED`: the state, not the path existence, refuses it |
| the cross-source replay | the second source claims the first identity | `B6_BROWSER_SCRATCH_CROSS_SOURCE` |

## A5 — the preflight authority

Owner: `scripts/stage_b_b5_3/production_preflight.mjs ::
evaluateScratchAuthority`.

| Case | Mutation | Production oracle |
|---|---|---|
| a marker of another run | the run id of the preflight differs from the marker | the receipt is not green and `chrome.browserScratchAuthority` fails |
| a marker of another registry | the registry digest differs | the receipt is not green and `chrome.browserScratchAuthority` fails |

## A6 — the preflight child cleanup

Owner: `production_preflight.mjs` and `lib/candidate_flow.mjs ::
validatePreflightReceipt`.

| Case | Mutation | Production oracle |
|---|---|---|
| the removal fails | the owned removal of the preflight child fails | the receipt is not green, `chrome.browserScratchCleanup` fails, the stable code is `B6_BROWSER_SCRATCH_CLEANUP_FAILED` and the cleanup evidence is retained |
| the official flow | the production preflight is not green | the official flow exits non-zero, the batch root is closed and the sequencer never runs |

## A7 — the receipt validator

Owner: `lib/candidate_flow.mjs :: validatePreflightReceipt`.

| Case | Mutation | Production oracle |
|---|---|---|
| the exact browser scratch shape | an absent shape, an extra key, `bound:false`, `removed:false`, `cleanupOk:false` | every one of them is refused: the validator is INDEPENDENT of the receipt's own `passed` field |

## A8 — the process ownership

Owner: `lib/candidate_flow.mjs :: settleChildProcess` and
`runOfficialCandidateFlow`.

| Case | Mutation | Production oracle |
|---|---|---|
| a real asynchronous spawn error | the executable does not exist | the machine settles once with `spawnFailed`, the official flow reports `sequencer_spawn_failed` with the stable code, the batch root is closed and no unhandled event is raised |
| a non-zero sequencer exit | the child exits 7 | the exit is 7, the official exit is non-zero and the stop reason is `sequencer_failed` |
| an unexpected exception | the preflight seam throws after the batch exists | the cleanup receipt is retained, the batch root is closed and the exit is non-zero |
| a cleanup failure | the closeout refuses | the stop reason is `batch_cleanup_failed`: the cleanup failure is STRONGER than the preceding terminal state |

## A9 — the official entrypoint composition

Owner: `scripts/stage_b_b5_3/prepare_candidate.mjs` and
`lib/candidate_flow.mjs`.

| Case | Mutation | Production oracle |
|---|---|---|
| the official entrypoint | the production preparation and the production preflight run in their own processes, with only the OS, the Windows, the Provider and the network boundaries doubled | the candidate lock and the validated preflight receipt are persisted, the preflight is green and the batch root is closed |
| the authorization | — | the operator entrypoint never consumes an authorization and never invokes the sequencer or the runner directly |

## A10 — the existing regressions

The six-child isolation, the CDP transport, the native and the control
context, the accounting and the terminal source cleanup of the GC-B6L,
GC-B6L-R and GC-B6L-R2 batches are re-run by the consolidated gate.
