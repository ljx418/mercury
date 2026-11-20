# GC-B6L-R Codex Decision

## Verdict

`GC-B6L OFFLINE CORRECTIVE` is **NO-GO**. Its focused tests and consolidated
suite are green, but they do not exercise the real Windows launch composition.
The next gate is the offline-only `GC-B6L-R` corrective. The consumed GC-B6B
authorization remains consumed.

## Findings

### Major 1: dynamic CDP polls port zero

The Windows plan builds `--remote-debugging-port=0`, then
`launchOwnedBrowser()` calls `waitForCdp({port: plan.cdpPort})` where the port
is still zero. Chrome's assigned endpoint can only be learned from the owned
profile's `DevToolsActivePort` receipt. The existing product
`launchOwnedChrome()` already implements that path; the new module bypasses it.

Pure reproduction: the launch helper receives `port=0` while the plan declares
`dynamicCdp=true`.

### Major 2: adapter context is not the runner context

`createBrowserContextAdapter().create()` returns a control wrapper containing
the native Playwright context in `.context`. The new Windows handle exposes the
wrapper as `handle.context`. The runner immediately calls
`context.pages()/newPage()/on()`, which do not exist on the wrapper.

Pure reproduction: `handle.context.pages` is absent while
`handle.context.context.pages` exists.

### Major 3: the real roots are guaranteed to fail path policy

The runner still creates its profile and pre-granted extension fixture under
WSL `/tmp`. `wslpath -w` converts those roots to UNC paths, while the new plan
requires local Windows drive paths. The real plan therefore returns
`B6_BROWSER_PATH_CONVERSION_FAILED` before authorization. Preflight also uses
the preflight profile directory as a fake extension root rather than validating
the actual candidate fixture location.

### Major 4: browser-stage failure classification is cleared too early

`browserLaunchAttempted` is reset immediately after a handle is returned.
Failures in live mute verification, context use or extension bootstrap then
fall back to `B6_RUNNER_UNEXPECTED_FAILURE`; several declared
`B6_BROWSER_*` codes are unreachable in the real runner.

### Major 5: the test oracle validates doubles, not composition

The Windows test injects a helper that returns a synthetic endpoint for port
zero and a context wrapper that the test never passes through the runner's
native context calls. It therefore proves the local double's choreography but
not the production call graph.

### Minor 1: ledger schema evolution is implicit

`browserLaunchAttempt` was added while the exact ledger schema remains
`v3-5.10-b5-stage-action/v1`. The corrective must define an explicit backward
compatible writer/reader migration or avoid claiming the v1 vocabulary is
unchanged.

## Contract

Public product contract change: **none**. All defects are in the acceptance
harness and its internal evidence schema.
