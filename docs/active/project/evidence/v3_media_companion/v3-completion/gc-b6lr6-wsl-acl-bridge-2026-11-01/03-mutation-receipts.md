# GC-B6L-R6 Mutation Receipts

Batch: `GC-B6L-R6 OFFLINE CORRECTIVE`
Date: 2026-11-01

Every receipt is a REAL mutation of a REAL input, driven against the
PRODUCTION owner.

## A. The absent WSLENV

| Item | Value |
|---|---|
| Owner | `windowsPath.mjs :: buildWindowsChildEnvironment` |
| Mutation | the ambient `WSLENV` is absent |
| Observed | the child receives the target and the declaration `NAVIA_B6_SCRATCH_ACL_TARGET` |
| Case | `R6.3: the child receives the target with an absent WSLENV` |

## B. The unrelated WSLENV

| Item | Value |
|---|---|
| Owner | the same |
| Mutation | the ambient `WSLENV` is `OTHER/p:ANOTHER` |
| Observed | the unrelated declarations are preserved and the target is added: `OTHER/p:ANOTHER:NAVIA_B6_SCRATCH_ACL_TARGET` |
| Case | `R6.3: an unrelated WSLENV is preserved and the target is added` |

## C. The existing target declaration

| Item | Value |
|---|---|
| Owner | the same |
| Mutation | the ambient `WSLENV` already declares the target |
| Observed | the declaration appears exactly once, without any WSLENV conversion modifier |
| Case | `R6.3: an existing target declaration is not duplicated` |

## D. The path representation with spaces and non-ASCII

| Item | Value |
|---|---|
| Owner | the same |
| Mutation | the target carries spaces, parentheses and non-ASCII characters |
| Observed | the representation arrives unchanged |
| Case | `R6.3: a path representation with spaces and non-ASCII arrives intact` |

## E. The missing PowerShell bridge

| Item | Value |
|---|---|
| Owner | `lib/browser_scratch.mjs :: defaultAclApplier` and `defaultAclInspector` |
| Mutation | the Windows host is not reachable through the PATH of the child |
| Observed | the applier returns false and the inspector returns null: the bridge failure is a refusal, never a silent success |
| Case | `R6.3: a MISSING PowerShell bridge is a refusal, not a silent success` |

## F. The nonzero child exit

| Item | Value |
|---|---|
| Owner | the same |
| Mutation | the target does not exist, so the PowerShell script exits nonzero |
| Observed | the applier returns false |
| Case | `R6.3: a NONZERO child exit is a refusal` |

## G. The real-host canary

| Item | Value |
|---|---|
| Owner | the production `defaultAclApplier` and `defaultAclInspector` |
| Mutation | none: the production helpers run against ONE owned directory under the dedicated scratch base |
| Observed | the apply succeeds, the inspector returns the real facts, the facts satisfy the exact policy and the canary directory is deleted with its absence proved. The receipt is in `04-real-host-canary-receipt.json` |
| Case | `R6.4: the REAL-HOST canary applies and re-reads the production ACL` |

## H. The transactional rollback

| Item | Value |
|---|---|
| Owner | `createBrowserScratchBatch` |
| Mutation | the apply fails, the inspection fails, the inspection returns nothing |
| Observed | three refusals with `B6_BROWSER_SCRATCH_ACL_INVALID` and no owned scratch root left behind |
| Case | `R6.5: a bridge, apply or inspection failure leaves no owned scratch root` |

## I. The authorization proof

| Item | Value |
|---|---|
| Owner | `gc-stage-b-authorization-2026-11-01/00-authorization-receipt.json` |
| Mutation | none |
| Observed | the receipt still reads `issued_unconsumed`, `candidateConsumed: false`, `runId: null`, `hostReviewConsumed: false` and `b7Consumed: false`. No stage root of the blocked run carries a consumed authorization |
| Case | `R6.6: the Stage B authorization receipt remains unconsumed` |
