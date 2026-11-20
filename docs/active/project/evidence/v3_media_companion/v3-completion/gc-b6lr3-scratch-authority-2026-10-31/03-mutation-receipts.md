# GC-B6L-R3 Mutation Receipts

Batch: `GC-B6L-R3 OFFLINE CORRECTIVE`
Date: 2026-10-31

Every receipt is a REAL mutation of a REAL input, driven against the
PRODUCTION owner. The Windows ACL, the Windows path, the OS, the Provider
and the network boundaries are the ONLY doubled parts.

## A. The filesystem type false green

| Item | Value |
|---|---|
| Owner | `lib/browser_scratch.mjs :: inspectScratchShape` |
| Mutation | the profile directory of a source child is replaced by a regular file, then the extension directory, then the child root |
| Observed | `B6_BROWSER_SCRATCH_SHAPE_INVALID` in every case. The previous `existsSync` acceptance returned `ok:true` |
| Case | `R3.1: the child root, the profile and the extension must be directories` |

## B. The unsupported type

| Item | Value |
|---|---|
| Owner | `lib/browser_scratch.mjs :: inspectScratchShape` |
| Mutation | a FIFO replaces the profile directory |
| Observed | `B6_BROWSER_SCRATCH_SHAPE_INVALID`: a FIFO is not a directory |
| Case | `R3.1: an UNSUPPORTED type in place of the profile is refused` |

## C. The unknown entry

| Item | Value |
|---|---|
| Owner | `lib/browser_scratch.mjs :: inspectScratchShape` |
| Mutation | an unknown file in the child directory, then in the extension directory |
| Observed | `B6_BROWSER_SCRATCH_SHAPE_INVALID` in both cases |
| Case | `R3.1: an UNKNOWN entry in the child or in the extension is refused` |

## D. The reparse points

| Item | Value |
|---|---|
| Owner | `lib/browser_scratch.mjs :: inspectScratchWindowsFacts` |
| Mutation | the inspector reports the reparse state of the child root, of the profile and of the extension, one at a time |
| Observed | `B6_BROWSER_SCRATCH_ACL_INVALID` in every case: the three paths are inspected separately and a reparse point at ANY level is fatal |
| Case | `R3.2: a reparse point at the child, at the profile or at the extension is fatal` |

## E. The ACL mutations

| Item | Value |
|---|---|
| Owner | `lib/browser_scratch.mjs :: validateScratchAcl` |
| Mutation | a missing SYSTEM, a missing current user, a deny ACE, an inherited ACE, a duplicate, an unexpected principal, a wrong owner, an enabled inheritance, a non-canonical protection flag, a malformed output and a null output |
| Observed | twelve distinct refusals; only the exact applied set is accepted |
| Case | `R3.3: the ACL comparison is EXACT` |

## F. The marker mutations

| Item | Value |
|---|---|
| Owner | `lib/browser_scratch.mjs :: validateScratchMarker` and `validateBatchMarker` |
| Mutation | an extra key, a missing key, an invalid timestamp, a future timestamp, a stale timestamp, a replayed timestamp, a wrong run, a wrong registry, a wrong order and a wrong BVID |
| Observed | `B6_BROWSER_SCRATCH_MARKER_INVALID` for the shape and the timestamps, `B6_BROWSER_SCRATCH_DRIFTED` for the run and the registry, `B6_BROWSER_SCRATCH_CROSS_SOURCE` for the order and the BVID |
| Case | `R3.4: ...` |

## G. The deleted-child recreation

| Item | Value |
|---|---|
| Owner | `lib/browser_scratch.mjs :: beginScratchChildConsumption`, `completeScratchChildConsumption` and `browserScratchBindingFromEnvironment` |
| Mutation | the child is consumed, its directory is RECREATED with a valid marker, and the child is bound again |
| Observed | `B6_BROWSER_SCRATCH_ALREADY_CONSUMED`: the LIFECYCLE state refuses it, not the absence of the path |
| Case | `R3.4: a removed child may never be recreated or reused in the same run` |

## H. The preflight identity

| Item | Value |
|---|---|
| Owner | `production_preflight.mjs :: evaluateScratchAuthority` |
| Mutation | the real production preflight runs in its own process with the run id of another run, then with the registry digest of another registry |
| Observed | the exit is non-zero, the receipt is not green and `chrome.browserScratchAuthority` is a failed check |
| Case | `R3.5: the production preflight refuses a marker of another run` |

## I. The preflight cleanup failure

| Item | Value |
|---|---|
| Owner | `production_preflight.mjs` and `lib/candidate_flow.mjs :: validatePreflightReceipt` |
| Mutation | the owned removal of the preflight child fails |
| Observed | the receipt is not green, `chrome.browserScratchCleanup` is a failed check, the stable code is `B6_BROWSER_SCRATCH_CLEANUP_FAILED`, the receipt carries `removed:false` and `cleanupOk:false`, the INDEPENDENT validator refuses it and the official flow exits non-zero with the batch root closed |
| Case | `R3.5: a preflight child cleanup failure makes the receipt NOT green` |

## J. The real spawn error

| Item | Value |
|---|---|
| Owner | `lib/candidate_flow.mjs :: settleChildProcess` and `launchSequencerFromSnapshot` |
| Mutation | the node executable does not exist, so the REAL ChildProcess emits its asynchronous `error` event |
| Observed | the machine settles exactly once with `spawnFailed`, the official flow reports `sequencer_spawn_failed` with the stable code, the batch root is closed and no unhandled exception or rejection is raised |
| Case | `R3.6: a real asynchronous spawn error is owned by the settle-once machine` |

## K. The official entrypoint

| Item | Value |
|---|---|
| Owner | `prepare_candidate.mjs` and `lib/candidate_flow.mjs` |
| Mutation | the operator entrypoint runs as its own process with the production preparation and the production preflight |
| Observed | the candidate lock and the validated preflight receipt are persisted, the preflight is green, the batch root is closed and the exit is zero; no authorization is consumed |
| Case | `R3.7: the OFFICIAL entrypoint drives the production prepare and preflight` |
