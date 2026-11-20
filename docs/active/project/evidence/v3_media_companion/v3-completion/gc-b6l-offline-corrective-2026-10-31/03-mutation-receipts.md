# GC-B6L Mutation Receipts

Batch: `GC-B6L OFFLINE CORRECTIVE`
Date: 2026-10-31

Every receipt is a REAL mutation of a REAL input, driven against the
PRODUCTION owner in ITS OWN process. The adapters are doubles: no browser
was launched, no Cookie was read, no Runtime started, no Provider was called
and no authorization was consumed or created.

## A. A Windows `.exe` uses the owned CDP transport

| Item | Value |
|---|---|
| Owner | `lib/browser_launch.mjs :: resolveBrowserLaunchPlan` + `launchOwnedBrowser` over the production `chrome.mjs` helpers |
| Mutation | the configured executable is a `.exe` on a WSL-mounted path |
| Observed | `spawnBrowser` 1, `connectOverCDP` 1, `Extensions.loadUnpacked` 1, an extension id, `launchPersistentContext` **0**, no pipe flag, `--remote-debugging-port` present, `--mute-audio` present, the path representation `windows`, a private dynamic CDP port |
| Case | `L2: a windows .exe spawns the owned process, polls CDP, connects and loads the extension` |

## B. The Linux Chromium transport stays supported

| Item | Value |
|---|---|
| Mutation | no configured executable |
| Observed | `launchPersistentContext` 1, `spawnBrowser` 0, `established` true, the path representation `posix`, the mute flag in the plan |
| Case | `L3: the linux chromium transport uses the persistent context and an owned cleanup` |

## C. The refusals

| Mutation | Observed code | Case |
|---|---|---|
| a `.exe` off the WSL mount | `B6_BROWSER_TRANSPORT_UNSUPPORTED` | `L4: an unsupported executable is refused and never replaced by another browser` |
| a configured executable that does not exist | `B6_BROWSER_EXECUTABLE_MISMATCH` | `L4: a configured executable that is absent is a mismatch, not a fallback` |
| the required adapters are absent | `B6_BROWSER_ADAPTER_MISSING` | `L4: a missing adapter is refused before any process action` |
| the path conversion throws | `B6_BROWSER_PATH_CONVERSION_FAILED` and no path in the reason | `L8: a path conversion failure is a stable refusal, not a leaked message` |
| the path conversion yields a UNC path | `B6_BROWSER_PATH_CONVERSION_FAILED` | `L8: a UNC path conversion is refused as an unusable path representation` |

## D. The startup failures keep their own codes

| Mutation | Observed code | Case |
|---|---|---|
| the owned process exits before the CDP endpoint | `B6_BROWSER_CDP_UNREACHABLE`; the owned tree is terminated once; `launchPersistentContext` 0 | `L8: a CDP early exit and an extension-load failure keep their own codes` |
| the extension load returns an invalid id | `B6_BROWSER_EXTENSION_LOAD_FAILED`; the owned tree is terminated once | the same case |

## E. The accounting

| Condition | Observed | Case |
|---|---|---|
| the browser never became live | attempt 1, established false, browser 0, window 0; the ledger agrees | `L6: an attempt that never establishes a browser is still counted` |
| the browser became live | attempt 1, browser 1, window 1; the ledger records the three events separately | `L6: an established browser and a visible window are separate facts from the attempt` |
| the same attempt is recorded twice | the second record is refused; the counter stays 1 | the same case |

## F. The mute, the ownership and the cleanup

| Condition | Observed | Case |
|---|---|---|
| the live Windows facts report the owned flags | the plan proves `--mute-audio`; the live facts confirm it; the CDP command line carries neither extension flag | `L7: the launch plan proves --mute-audio and the live argv verifies it afterwards` |
| `close()` is called twice | the owned tree is terminated exactly once; the unrelated process survives | `L7: the owned cleanup is idempotent and an unrelated process survives` |
| the closeout log says `chromeLaunched=false` | `chromeLaunchAudit()` accepts it with no mute claim | `L7: a process that never became live is never a mute violation` |

## G. The projection carries no raw detail

| Mutation | Observed | Case |
|---|---|---|
| the error carries a path, a command line and an exception text | the projection carries an allowlisted code and a fixed phrase; no path, no command line, no stderr, no database name | `L8: a browser failure keeps an allowlisted code and no raw detail` |
| every browser code | each one is in the publishable vocabulary | `L8: the browser failure codes are part of the publishable vocabulary` |

## H. The preflight parity

| Condition | Observed | Case |
|---|---|---|
| the preflight source | the launch plan is resolved BEFORE the cookie inspection; the preflight never consumes an authorization and never writes a ledger event | `L5: the preflight resolves the launch plan BEFORE the cookie is read` |
| the preflight receipt | the transport and the executable identity are recorded as enums and digests | `L5: the preflight records the transport and the executable identity as digests and enums` |
