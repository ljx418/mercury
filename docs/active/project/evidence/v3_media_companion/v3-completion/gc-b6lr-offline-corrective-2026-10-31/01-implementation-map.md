# GC-B6L-R Implementation Map (case → production owner)

Every obligation maps to the ONE production owner that decides it, to the
process-level case that drives it, and to the mutation that proves the
refusal. No case re-implements a rule, and the process-level cases drive
the PRODUCTION composition with only the OS/CDP boundary doubled.

## LR1 — the existing Chrome owner

Owner: `apps/chrome-extension/e2e/lib/v3WpBVisibleSession/chrome.mjs ::
launchOwnedChrome`, consumed by `scripts/stage_b_b5_3/lib/browser_launch.mjs ::
launchOwnedBrowser`.

| Case | Mutation | Production oracle |
|---|---|---|
| the windows branch delegates to the production owner | — | the production owner spawns 1, connects over CDP 1 and loads the extension 1; the B-6 module contains no `waitForCdp(` and no `waitForDevToolsActivePort(` call |
| the fixed-port polling never receives zero | — | the endpoint is polled on the port of the owned receipt |

## LR2 — the dynamic endpoint

Owner: the production `waitForDevToolsActivePort` and the `browserStage`
marker it attaches to its own failures.

| Case | Mutation | Production oracle |
|---|---|---|
| the dynamic endpoint consumes DevToolsActivePort | — | the receipt reader is called once and the endpoint fetch carries the receipt's port |
| a CDP early exit | the owned child exits before the receipt | `B6_BROWSER_CDP_UNREACHABLE` and the owned tree is terminated exactly once |

## LR3 — the context shapes

Owner: `lib/browser_launch.mjs :: assertBrowserHandleShape`.

| Case | Mutation | Production oracle |
|---|---|---|
| the native runner context and the control wrapper are both bound | — | `nativeContext.pages/newPage/on` and `controlContext.findServiceWorker` are functions, the two objects are distinct and the control wrapper carries the native context |
| the SWAPPED context shapes | the control wrapper is handed over as the native context | `B6_BROWSER_CONTEXT_SHAPE_INVALID`, asserted BEFORE the extension verification uses it |

## LR4 — the browser scratch

Owner: `scripts/stage_b_b5_3/lib/browser_scratch.mjs ::
createBrowserScratch` and `removeBrowserScratch`.

| Case | Mutation | Production oracle |
|---|---|---|
| the official prepared browser root is Windows-local, fresh, ACL-restricted and cleaned | — | the mount check, the symlink check, the WSL mode and the Windows ACL verification, the fresh randomized child, the removal and the proved absence |
| a temporary-directory root converts to a UNC path | — | `B6_BROWSER_PATH_CONVERSION_FAILED` before the grant |
| a reused root | the same randomized child already exists | `B6_BROWSER_SCRATCH_REUSED` |
| an ACL failure | the restrictive ACL cannot be applied or carries a foreign principal | `B6_BROWSER_SCRATCH_ACL_INVALID` |

## LR5 — the preflight parity

Owner: `scripts/stage_b_b5_3/production_preflight.mjs`.

| Case | Mutation | Production oracle |
|---|---|---|
| the preflight and the runner consume the same root identity | — | both bind the scratch with `browserScratchBindingFromEnvironment`; the preflight resolves the plan BEFORE the cookie is read and never writes a ledger event or consumes an authorization |
| the preflight validates a real fixture location | — | the preflight builds the REAL pre-granted fixture under its OWN child of the browser root, validates the real profile/fixture path pair and removes that child; the profile path is never passed as a fake extension root |

## LR6 — the snapshot parity

Owner: `lib/browser_scratch.mjs :: browserScratchBindingFromEnvironment`
and `verifyBrowserScratchBinding`.

| Case | Mutation | Production oracle |
|---|---|---|
| a missing binding | the environment carries no scratch | `B6_BROWSER_SCRATCH_MISSING` |
| a drifted binding | the environment carries another root | `B6_BROWSER_SCRATCH_DRIFTED` — the digest is recomputed from the paths the child was given |
| a reused root | the randomized child already exists | `B6_BROWSER_SCRATCH_REUSED` |

## LR7 — the stable phase codes

Owner: `lib/browser_launch.mjs :: createBrowserPhaseState` and
`classifyBrowserFailure`.

| Case | Mutation | Production oracle |
|---|---|---|
| the phase state machine is monotonic | a backwards transition | the transition is refused; every phase maps to an allowlisted code |
| a CDP early exit and an extension-load failure keep DISTINCT codes | the owned child exits / the extension id is invalid | `B6_BROWSER_CDP_UNREACHABLE` and `B6_BROWSER_EXTENSION_LOAD_FAILED` |
| a post-establishment failure never becomes the generic runner failure | the live argv lacks the mute flag | `B6_BROWSER_MUTE_NOT_VERIFIED`; the attempt flag is never cleared |
| the failure classification never parses an English message | — | the code comes from the stage marker and the phase |

## LR8 — the ledger migration

Owner: `scripts/stage_b_b5_3/lib/action_ledger.mjs`.

| Case | Mutation | Production oracle |
|---|---|---|
| the writer schema is explicit | — | the writer emits `v3-5.10-b5-stage-action/v2`; the reader accepts `v1` and `v2` |
| the v1 history stays readable | a historical `v1` record | it validates and its totals project exactly |
| a malformed mixture | an unknown schema version | `schema_version_mismatch`; a malformed detail value is refused |

## LR9 — the cleanup

Owner: `lib/browser_scratch.mjs :: removeBrowserScratch` and the runner's
finally path.

| Case | Mutation | Production oracle |
|---|---|---|
| the owned cleanup is idempotent | `close()` twice | the owned tree is terminated exactly once and the unrelated process survives |
| only this run's root is removed | — | the removal is proved and the unrelated root survives |
| a cleanup failure is terminal | the removal fails | `B6_BROWSER_CLEANUP_FAILED` and the cleanup failure is retained in the cleanup evidence |

## LR10 — the composition test

Owner: `test/b6l_browser_transport.node-test.mjs` and
`test/_fixtures/b6l_browser_scenario.mjs`.

| Case | Production oracle |
|---|---|
| the windows composition | the PRODUCTION spawn, the PRODUCTION endpoint discovery, the PRODUCTION connection and the PRODUCTION extension verification run with only the OS/CDP boundary doubled |
| the runner drives the native context | the runner binds `browserHandle.nativeContext` and never the control wrapper |

## LR11 — the privacy

| Case | Production oracle |
|---|---|
| the projection carries no raw detail | the code and a fixed phrase only: no path, no command line, no stderr, no database name, no ACL string |
| the scratch identity carries no path | digests and enums only |

## LR12 — the consolidated gate

| Case | Production oracle |
|---|---|
| the focused regressions and one full Stage B offline suite | green with every external action counter at zero |
