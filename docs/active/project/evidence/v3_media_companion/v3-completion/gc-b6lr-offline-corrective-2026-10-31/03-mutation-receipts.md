# GC-B6L-R Mutation Receipts

Batch: `GC-B6L-R OFFLINE CORRECTIVE`
Date: 2026-10-31

Every receipt is a REAL mutation of a REAL input, driven against the
PRODUCTION owner in ITS OWN process. The OS/CDP boundary is the only doubled
part: the production spawn, the production dynamic endpoint discovery, the
production CDP connection and the production extension verification all run.

## A. The `seenPort: 0` reproduction

| Item | Value |
|---|---|
| Owner | `apps/chrome-extension/e2e/lib/v3WpBVisibleSession/chrome.mjs :: launchOwnedChrome` + `waitForDevToolsActivePort` |
| Mutation | the configured executable is a Windows `.exe` on a WSL-mounted path and the dynamic endpoint is requested |
| Observed | the owned receipt reader is called once, the endpoint fetch carries the RECEIPT's port, the fixed-port polling never receives zero, and the B-6 module contains no CDP polling of its own |
| Case | `LR2: the dynamic endpoint consumes DevToolsActivePort and never polls port zero` |

## B. The `contextHasPages: false` reproduction

| Item | Value |
|---|---|
| Owner | `lib/browser_launch.mjs :: launchOwnedBrowser` + `assertBrowserHandleShape` |
| Mutation | none: the production composition returns the handle |
| Observed | `nativeContext.pages/newPage/on` are functions, `controlContext.findServiceWorker` is a function, the two objects are DISTINCT and the control wrapper carries the native context; the runner binds `nativeContext` and never the control wrapper |
| Case | `LR3: the native runner context and the control wrapper are both bound`, `LR10: the runner drives the NATIVE context and never the control wrapper` |

## C. The SWAPPED context shapes

| Mutation | Observed code | Case |
|---|---|---|
| the control wrapper is handed over as the native context | `B6_BROWSER_CONTEXT_SHAPE_INVALID`, asserted BEFORE the extension verification uses it | `LR3: the SWAPPED context shapes are refused with the context code` |

## D. The temporary-directory → UNC refusal and the official browser root

| Mutation | Observed | Case |
|---|---|---|
| the owned paths convert to a UNC path | `B6_BROWSER_PATH_CONVERSION_FAILED` | `LR4: a temporary-directory root converts to a UNC path and is refused` |
| the official scratch is created | Windows-local, fresh, randomized, run-bound, WSL mode + a verified Windows ACL, and its identity carries no path | `LR4: the official browser scratch is fresh, ACL-restricted and cleaned` |
| the same randomized child already exists | `B6_BROWSER_SCRATCH_REUSED` | the same case |
| the restrictive Windows ACL cannot be applied | `B6_BROWSER_SCRATCH_ACL_INVALID` | the same case |
| the environment carries another root | `B6_BROWSER_SCRATCH_DRIFTED` — the digest is recomputed from the paths the child was given | `LR6: a missing, drifted or reused scratch binding fails closed` |
| the environment carries no scratch | `B6_BROWSER_SCRATCH_MISSING` | the same case |

## E. The preflight and the runner parity

| Condition | Observed | Case |
|---|---|---|
| the preflight source | the plan is resolved BEFORE the cookie is read; the preflight binds the same scratch; it builds the REAL fixture under its own child of the browser root, validates the real profile/fixture path pair and removes that child; it never passes the profile path as a fake extension root; it never writes a ledger event and never consumes an authorization | `LR5: the preflight and the runner consume the SAME scratch root identity`, `L5: the preflight resolves the launch plan BEFORE the cookie is read` |

## F. The phase failures

| Mutation | Observed code | Case |
|---|---|---|
| the owned child exits before the receipt | `B6_BROWSER_CDP_UNREACHABLE` (the production stage marker, never the message) | `LR7: a CDP early exit and an extension-load failure keep DISTINCT codes` |
| the extension load returns an invalid id | `B6_BROWSER_EXTENSION_LOAD_FAILED` | the same case |
| the live argv lacks the mute flag | `B6_BROWSER_MUTE_NOT_VERIFIED`; the attempt flag is never cleared | `LR7: a post-establishment failure never becomes the generic runner failure` |
| the cleanup fails | `B6_BROWSER_CLEANUP_FAILED` and the failure is retained in the cleanup evidence | `LR9: the cleanup` |

## G. The accounting and the ledger

| Condition | Observed | Case |
|---|---|---|
| the browser never became live | attempt 1, established false, browser 0, window 0 | `L6: an attempt that never establishes a browser is still counted` |
| the browser became live | attempt 1, browser 1, window 1; the three events are separate | `L6: an established browser and a visible window are separate facts from the attempt` |
| the attempt is recorded twice | the second record is refused and the counter stays 1 | the same case |
| a historical v1 record | it stays readable and its totals project exactly | `LR8: the ledger writer schema is explicit and the v1 history stays readable` |
| an unknown schema version | `schema_version_mismatch` | the same case |

## H. The privacy

| Condition | Observed | Case |
|---|---|---|
| the error carries a path, a command line and an exception text | the projection carries an allowlisted code and a fixed phrase: no path, no command line, no stderr, no database name | `L8: a browser failure keeps an allowlisted code and no raw detail` |
| the scratch identity | digests and enums only | `LR4: the official browser scratch is fresh, ACL-restricted and cleaned` |

## I. The cleanup

| Condition | Observed | Case |
|---|---|---|
| `close()` is called twice | the owned tree is terminated exactly once and the unrelated process survives | `LR9: the owned cleanup is idempotent and an unrelated process survives` |
| the scratch is removed | only this run's root is removed and its absence is proved; the unrelated root survives | `LR4: the official browser scratch is fresh, ACL-restricted and cleaned` |
