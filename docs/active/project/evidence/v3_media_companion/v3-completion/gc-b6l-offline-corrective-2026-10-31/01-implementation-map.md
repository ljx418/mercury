# GC-B6L Implementation Map (case → production owner)

Every obligation maps to the ONE production owner that decides it, to the
process-level case that drives it, and to the mutation that proves the
refusal. No case re-implements a rule.

## L1 — one launch-plan owner

Owner: `scripts/stage_b_b5_3/lib/browser_launch.mjs ::
resolveBrowserLaunchPlan`.

| Case | Mutation | Production oracle |
|---|---|---|
| the runner and the preflight import the SAME resolver | — | one module exports `resolveBrowserLaunchPlan`; both sources import it |
| the selected executable identity is a digest and an enum | — | `executableIdentity()` returns a SHA-256, a basename and enums; the serialized identity carries no absolute path |

## L2 — Windows Chrome uses the owned CDP transport

Owner: `lib/browser_launch.mjs :: launchOwnedBrowser` over the production
`apps/chrome-extension/e2e/lib/v3WpBVisibleSession/chrome.mjs` helpers
(`buildOwnedChromeArgs`, `waitForCdp`, `loadAndVerifyExtension`).

| Case | Mutation | Production oracle |
|---|---|---|
| a windows `.exe` spawns, polls CDP, connects and loads the extension | the configured executable is a `.exe` on a WSL-mounted path | `spawnBrowser` 1, `connectOverCDP` 1, `Extensions.loadUnpacked` 1, an extension id, `launchPersistentContext` 0, no pipe flag, a private dynamic CDP port |
| the runner never launches a windows executable through `launchPersistentContext` | — | the runner source carries no `chromium.launchPersistentContext(` call |

## L3 — the Linux Playwright transport remains supported

| Case | Mutation | Production oracle |
|---|---|---|
| the linux chromium transport uses the persistent context and an owned cleanup | no configured executable | `launchPersistentContext` 1, `spawnBrowser` 0, `established` true, the posix path representation |
| the classification is explicit and never a trial-and-error fallback | — | `classifyBrowserTransport()` maps the three cases to the two classes and refuses a windows executable off the WSL mount |

## L4 — no silent fallback

| Case | Mutation | Production oracle |
|---|---|---|
| an unsupported executable is refused | a `.exe` off the WSL mount | `B6_BROWSER_TRANSPORT_UNSUPPORTED`; no browser is launched |
| a configured executable that is absent is a mismatch | the configured file does not exist | `B6_BROWSER_EXECUTABLE_MISMATCH`; the harness Chromium is not substituted |
| a missing adapter is refused before any process action | the adapters are incomplete | `B6_BROWSER_ADAPTER_MISSING` |

## L5 — the zero-action preflight parity

Owner: `production_preflight.mjs` over the same resolver.

| Case | Mutation | Production oracle |
|---|---|---|
| the preflight resolves the plan BEFORE the cookie is read | — | the plan resolution precedes the cookie inspection in the preflight source; the preflight never consumes an authorization and never writes a ledger event |
| the preflight records the transport and the executable identity | — | `browserLaunch` in the receipt, the `chrome.launchPlan` / `chrome.launchTransport` / `chrome.launchExecutable` checks |

## L6 — the exact accounting

Owner: `scripts/stage_b_b5_3/lib/browser_accounting.mjs ::
createBrowserAccounting` and the ledger event
`browserLaunchAttempt` (`lib/action_ledger.mjs`).

| Case | Mutation | Production oracle |
|---|---|---|
| an attempt that never establishes a browser is still counted | the handle is not established | attempt 1, established false, browser 0, window 0; the ledger totals agree |
| the established browser and the visible window are separate facts | the handle is established | attempt 1, browser 1, window 1; the ledger records `browserLaunchAttempt`, `chromeLaunch` and `visibleWindow` separately |
| the counters are never inflated | the same attempt is recorded twice | the second attempt record is refused and the counter stays 1 |

## L7 — mute and ownership

| Case | Mutation | Production oracle |
|---|---|---|
| the plan proves `--mute-audio` and the live argv verifies it afterwards | the windows live facts report the owned flags | the plan carries the mute flag; the live facts confirm it; the CDP transport's command line carries neither extension flag |
| the owned cleanup is idempotent and an unrelated process survives | `close()` is called twice | the owned tree is terminated exactly once; the unrelated process is untouched |
| a process that never became live is never a mute violation | the closeout log says `chromeLaunched=false` | `chromeLaunchAudit()` accepts it without a mute claim |

## L8 — the stable diagnostics

Owner: `lib/browser_launch.mjs :: classifyBrowserFailure` and
`lib/stable_failure_codes.mjs`.

| Case | Mutation | Production oracle |
|---|---|---|
| a browser failure keeps an allowlisted code and no raw detail | the error carries a path, a command line and an exception text | the projection carries the code and a fixed phrase; no path, no command line, no stderr |
| the browser failure codes are publishable | — | every browser code is in the public allowlist |
| a CDP early exit and an extension-load failure keep their own codes | the child exits before the endpoint / the extension id is invalid | `B6_BROWSER_CDP_UNREACHABLE` and `B6_BROWSER_EXTENSION_LOAD_FAILED`; the owned tree is terminated in both cases |
| the path conversion accepts a local drive path and refuses a UNC path | — | `isWindowsDrivePath()` |
| a path conversion failure is a stable refusal, not a leaked message | the converter throws | `B6_BROWSER_PATH_CONVERSION_FAILED` and no path in the reason |

## L9 / L10 — the default behaviour and the consolidated gate

| Case | Oracle |
|---|---|
| the existing candidate, aggregate, publisher, ledger, sequencer, lifecycle and B6K regressions | the affected suites stay green |
| the complete Stage B offline suite | one consolidated run, green, with every external action counter at zero |
