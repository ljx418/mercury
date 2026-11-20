# GC-B6L-R2 Implementation Map (obligation -> production owner)

Every obligation maps to the ONE production owner that decides it, to the
process-level case that drives it, and to the mutation that proves the
refusal. No case re-implements a rule.

## S1 — the six-source lifecycle

Owner: `scripts/stage_b_b5_3/lib/browser_scratch.mjs ::
createBrowserScratchBatch`, `browserScratchChildId`,
`browserScratchBindingFromEnvironment`, `verifyScratchChild` and
`removeScratchChild`.

| Case | Mutation | Production oracle |
|---|---|---|
| the batch owns six source children and one preflight child | — | seven distinct children, each bound to its run, its registry, its order and its BVID |
| a source runner removes only its own child | six sources in registry order | after every removal every sibling that still owns its state and the batch root survive; the preflight child survives all six; the preparation closes the batch root |
| the base is explicit and dedicated | — | the default base is the repository-ignored `.navia/owned-browser-scratch`; a bare drive root is refused |

## S2 — the batch closeout matrix

Owner: `scripts/stage_b_b5_3/lib/candidate_flow.mjs ::
runOfficialCandidateFlow`.

| Case | Mutation | Production oracle |
|---|---|---|
| prepare-only | — | the batch root is closed, the exit is zero, the sequencer never runs |
| a preparation failure | the preparation refuses | the exit is non-zero, the preflight and the sequencer never run |
| a dependency failure | the prepared hook refuses | the exit is non-zero, the preflight and the sequencer never run |
| a preflight failure | the preflight refuses | the exit is non-zero, the sequencer never runs, the batch root is closed |
| an invalid preflight receipt | the receipt is not green | the exit is non-zero, the sequencer never runs |
| a spawn failure | the sequencer cannot be launched | the exit is non-zero, the batch root is closed |
| a signal | SIGTERM while the sequencer runs | the signal is forwarded, the batch root is closed, the exit is non-zero |
| a source failure / a sequencer failure | the sequencer exits non-zero | the exit is non-zero, the batch root is closed |
| success | the sequencer exits zero | the exit is zero, the batch root is closed |
| a cleanup failure | the closeout refuses | the exit is non-zero, the code is `B6_BROWSER_SCRATCH_CLEANUP_FAILED` |

## S3 — the real path-adapter boundary

Owner: `apps/chrome-extension/e2e/lib/v3WpBVisibleSession/windowsPath.mjs ::
toWindowsPath` and `isCanonicalWindowsDrivePath`, consumed by
`lib/browser_scratch.mjs :: defaultAclInspector` and `defaultAclApplier`.

| Case | Mutation | Production oracle |
|---|---|---|
| the real adapter converts a WSL drive path | — | the result is a canonical drive path; it never carries the WSL mount prefix and it is never a UNC path |
| a WSL-native path converts to a UNC path | — | the canonical check refuses it |
| the scratch owner hands the Windows host the CONVERTED path | the REAL adapter and the REAL mount detection, a recording ACL inspector | every recorded root is canonical, never a WSL path and never a UNC path |
| the default inspector refuses a WSL path, a UNC path and a null-like value | — | it returns null BEFORE any Windows process is started |
| the null principal of the current reproduction | `{"principals":["null"], ...}` | `validateScratchAcl` refuses it and names the null-like principal |
| a malformed, duplicated and unexpected principal | — | every one of them is refused |

## S4 — the mutations

Owner: `lib/browser_scratch.mjs :: validateScratchAcl`, `verifyScratchChild`,
`browserScratchBindingFromEnvironment` and `createBrowserScratchBatch`.

| Case | Mutation | Production oracle |
|---|---|---|
| an ACL drift | an unexpected principal and owner | `B6_BROWSER_SCRATCH_ACL_INVALID` |
| a reparse point | the inspector reports a reparse | `B6_BROWSER_SCRATCH_ACL_INVALID` |
| a reuse | the same randomized batch root | `B6_BROWSER_SCRATCH_REUSED` |
| a stale marker | the marker schema is the previous one | `B6_BROWSER_SCRATCH_MARKER_INVALID` |
| a foreign run / a foreign registry | the marker names another run or registry | `B6_BROWSER_SCRATCH_DRIFTED` |
| a wrong order / a wrong BVID | the expected identity is another source | `B6_BROWSER_SCRATCH_CROSS_SOURCE` |
| a cross-source consumption | source 2 binds source 1's child | the child verification refuses it; an undeclared child is refused by the binding itself |
| a symlinked child | the child is replaced by a symbolic link | `B6_BROWSER_SCRATCH_SYMLINK` |
| a missing child | the child directory is absent | `B6_BROWSER_SCRATCH_MISSING` |

## S5 — the official prepare composition

Owner: `lib/candidate_flow.mjs :: runOfficialCandidateFlow` and
`prepare_candidate.mjs`.

| Case | Mutation | Production oracle |
|---|---|---|
| the official order | — | prepare, then the preflight, then the sequencer; the preflight receives the prepared environment and the PREFLIGHT child; the sequencer knows the batch and NO child |
| the per-source child | — | the sequencer injects ONLY the matching child id into each source process |
| the receipt projection | — | it carries no path, no Cookie and no key |

## S6 — the launch plan against an extant fixture

Owner: `lib/browser_launch.mjs :: resolveBrowserLaunchPlan`.

| Case | Mutation | Production oracle |
|---|---|---|
| the plan points at the EXTANT fixture | the real pre-granted fixture is built under the child's fixture directory | the plan carries the fixture path, never its parent |
| the profile path as the extension root | the profile directory is passed as the extension root | `B6_BROWSER_EXTENSION_ROOT_INVALID` |

## S7 — the terminal cleanup failure

Owner: `lib/browser_scratch.mjs :: scratchCleanupDisposition` and
`removeScratchChild`, driven through the REAL runner.

| Case | Mutation | Production oracle |
|---|---|---|
| the decision has one owner | — | the disposition is `failed`, the code is `B6_BROWSER_SCRATCH_CLEANUP_FAILED`, the exit is non-zero |
| an otherwise successful row | the owned removal fails | the row becomes `failed`, the durable disposition is `failed`, the cleanup evidence is retained, the exit is non-zero |
| the same row | the owned removal succeeds | the row is `complete`, the exit is zero and the own child is removed |

## S8 — the existing production-composition regressions

Owner: the production owners themselves.

| Case | Production oracle |
|---|---|
| there is still exactly ONE owner of every browser-plane rule | one `resolveBrowserLaunchPlan`, one `launchOwnedBrowser`, one `createBrowserScratchBatch`, one `removeScratchChild`, one `removeScratchBatch`, one `verifyScratchChild`, one `runOfficialCandidateFlow` |
| the runner still drives the NATIVE context | the control wrapper is never the runner's context; the attempt flag is never cleared |
| the operator entrypoint is the only entrypoint | it runs the official flow and never invokes the sequencer or the runner directly |
