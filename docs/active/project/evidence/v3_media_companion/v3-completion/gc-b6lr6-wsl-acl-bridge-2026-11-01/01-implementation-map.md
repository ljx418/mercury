# GC-B6L-R6 Implementation Map (obligation -> production owner)

Every obligation maps to the ONE production owner that decides it and to the
case that drives it.

## B1 — one explicit argument-bridge owner

Owner: `apps/chrome-extension/e2e/lib/v3WpBVisibleSession/windowsPath.mjs ::
buildWindowsChildEnvironment` and `declareWslEnvVariable`, consumed by
`scripts/stage_b_b5_3/lib/browser_scratch.mjs :: defaultAclApplier` and
`defaultAclInspector`.

| Case | Production oracle |
|---|---|
| both helpers use the owner | the production source contains exactly two `buildWindowsChildEnvironment(` call sites and no undeclared `{ ...process.env, NAVIA_B6_SCRATCH_ACL_TARGET: root }` spread |
| the declaration rule | an absent `WSLENV` yields the target declaration; an unrelated entry is preserved; an existing declaration of the target is replaced and never duplicated |
| the conversion flag | the declaration carries no WSLENV conversion modifier (neither the path modifier nor the location modifier): a canonical Windows drive path needs no path conversion |

## B2 — the bridge works with and without an ambient WSLENV

| Case | Production oracle |
|---|---|
| an absent WSLENV | the child receives the target and the declaration |
| an unrelated WSLENV | the unrelated entries are preserved and the target is added |
| an existing target declaration | the declaration appears exactly once |

## B3 — no path interpolation, fail-closed validation

| Case | Production oracle |
|---|---|
| the PowerShell source | the extracted script blocks contain no interpolation and no owned path; they read the target only from `$env:NAVIA_B6_SCRATCH_ACL_TARGET` |
| the canonical validation | a WSL path, a UNC path, an empty value and a null-like value are refused before any Windows process is started |

## B4 — the real-host canary

Owner: the production `defaultAclApplier` and `defaultAclInspector`, without
any double.

| Case | Production oracle |
|---|---|
| the canary | ONE owned directory is created under the dedicated scratch base, the production applier applies the ACL, the production inspector re-reads it, the facts satisfy the exact policy (the owner is the current user, the inheritance is disabled, the protection flags are canonical, the two allow entries are unique and not inherited, the root is not a reparse point) and the canary deletes ONLY that directory and proves its absence |
| a host that cannot execute it | the case FAILS: it is never marked skipped or passed |

## B5 — the transactional rollback

Owner: `lib/browser_scratch.mjs :: createBrowserScratchBatch`.

| Case | Production oracle |
|---|---|
| a bridge, apply or inspection failure | the creation is refused with `B6_BROWSER_SCRATCH_ACL_INVALID` and the WHOLE batch root is removed |

## B6 — the existing regressions

The GC-B6L-R2, GC-B6L-R3, GC-B6L-R4 and GC-B6L-R5 focused suites and the
consolidated offline Stage B suite are re-run by the gate.
