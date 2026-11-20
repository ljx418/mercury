# GC-B6L-R2 Mutation Receipts

Batch: `GC-B6L-R2 OFFLINE CORRECTIVE`
Date: 2026-10-31

Every receipt is a REAL mutation of a REAL input, driven against the
PRODUCTION owner in ITS OWN process or against the production composition
with only the OS, the Windows ACL and the external boundaries doubled.

## A. The shared-root defect

| Item | Value |
|---|---|
| Owner | `lib/browser_scratch.mjs :: createBrowserScratchBatch` and `removeScratchChild` |
| Mutation | six source runners, each bound to its own child, each removing only its own child |
| Observed | seven distinct children; after source 1 the other five source children, the preflight child and the batch root are still present; after source 6 only the preflight child and the batch root remain; the preparation then closes the batch root |
| Case | `S1: a source runner removes ONLY its own child and every sibling survives` |

## B. The false-principal defect

| Item | Value |
|---|---|
| Owner | `apps/chrome-extension/e2e/lib/v3WpBVisibleSession/windowsPath.mjs` and `lib/browser_scratch.mjs :: defaultAclInspector` |
| Mutation | the ACL inspection of a real WSL drive path with the REAL adapter and a recording inspector |
| Observed | the recorded root is a canonical drive path, it never carries the WSL mount prefix and it is never a UNC path; the default inspector returns null for a WSL path, a UNC path and a null-like value BEFORE any Windows process is started |
| Case | `S3: the scratch owner hands the Windows host the CONVERTED path` |

## C. The `null` principal reproduction

| Item | Value |
|---|---|
| Owner | `lib/browser_scratch.mjs :: validateScratchAcl` |
| Mutation | the exact facts of the reproduction: `{"principals":["null"], "currentUser":"WIN-IDGU3FG2NTF\\Administrator"}` |
| Observed | the ACL is refused and the refusal names the null-like principal |
| Case | `S3: the null principal of the current reproduction is refused` |

## D. The missing revalidation

| Item | Value |
|---|---|
| Owner | `lib/browser_scratch.mjs :: verifyScratchChild` |
| Mutation | an ACL drift, a reparse point, a stale marker, a foreign run, a foreign registry, a wrong order, a wrong BVID, a symlinked child and a missing child |
| Observed | nine distinct refusals with nine distinct stable codes; none of them reaches a private browser state |
| Case | `S4: ...` |

## E. The cross-source consumption

| Item | Value |
|---|---|
| Owner | `lib/browser_scratch.mjs :: browserScratchBindingFromEnvironment` and `verifyScratchChild` |
| Mutation | source 2 binds source 1's child, and a child that the batch never declared |
| Observed | the child verification refuses the cross-source consumption with `B6_BROWSER_SCRATCH_CROSS_SOURCE`; the binding refuses the undeclared child with `B6_BROWSER_SCRATCH_UNKNOWN_CHILD` |
| Case | `S4: a CROSS-SOURCE consumption is refused at the binding and at the child` |

## F. The non-terminal cleanup

| Item | Value |
|---|---|
| Owner | `lib/browser_scratch.mjs :: scratchCleanupDisposition`, driven through the REAL runner against the SHARED Runtime double |
| Mutation | the owned removal of the source child fails |
| Observed | the row that was `complete` becomes `failed`, the failure code is `B6_BROWSER_SCRATCH_CLEANUP_FAILED`, the durable `final_disposition.txt` says `failed`, the machine receipt keeps the cleanup failure and the exit is non-zero. With a successful removal the same row is `complete` with a zero exit |
| Case | `S7: an otherwise successful row becomes failed and exits non-zero when the cleanup fails` |

## G. The preflight order

| Item | Value |
|---|---|
| Owner | `lib/candidate_flow.mjs :: runOfficialCandidateFlow` |
| Mutation | the preflight refuses, the receipt is not green, the sequencer cannot be spawned, the signal arrives |
| Observed | the sequencer never runs after a preflight failure or an invalid receipt; the batch root is closed on every exit path; a signal closes the batch root and leaves a non-zero exit |
| Case | `S2: ...` and `S5: ...` |

## H. The false extension root

| Item | Value |
|---|---|
| Owner | `lib/browser_launch.mjs :: resolveBrowserLaunchPlan` |
| Mutation | the real pre-granted fixture is built under the child's fixture directory, and the profile directory is passed as the extension root |
| Observed | the plan carries the fixture path and never its parent; the profile path is refused with `B6_BROWSER_EXTENSION_ROOT_INVALID` |
| Case | `S6: ...` |
