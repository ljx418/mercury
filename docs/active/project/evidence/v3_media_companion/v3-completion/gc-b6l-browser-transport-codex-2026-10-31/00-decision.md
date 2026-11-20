# GC-B6L Codex Decision

## Verdict

`GC-B6B MACHINE NEGATIVE` is accepted as an honest, signed NO-GO package. It is
not a semantic-quality result because no source established Chrome, Runtime or
Stage A. The authorization is consumed and cannot be reused.

The next gate is `GC-B6L OFFLINE CORRECTIVE AWAITING CLAUDECODE`. No visible
Chrome, Cookie read, Runtime, Provider, download or real BVID action is allowed.

## Findings

### Major 1: incompatible browser transport

`run_one_bvid.mjs` passes `NAVIA_BROWSER_EXECUTABLE` directly to Playwright
`launchPersistentContext`. For a Windows `.exe` launched from WSL this selects
Playwright's remote-debugging pipe, but the required inherited descriptors do
not cross that process boundary. All six sources exited with Chrome code 13.

The repository already has the supported pattern: explicitly spawn the owned
Windows Chrome with a CDP port, poll the endpoint, connect over CDP, then load
the extension through browser-level `Extensions.loadUnpacked`.

### Major 2: false-green preflight

The preflight proves that both Playwright Chromium and the configured Chrome
file exist, but it does not resolve the executable actually selected by the
runner or prove that the matching transport is supported. It therefore passed
36/36 while the deterministic launch plan was invalid.

### Major 3: external-action undercount

The action ledger states that it records attempts, but `chromeLaunch` is only
written after Playwright returns a live context. Six OS process launch attempts
therefore appeared as zero. The corrected model must distinguish launch
attempts from established browser/window facts without weakening mute or
ownership checks.

### Minor 1: unstable browser failure classification

Every row collapsed to `B6_RUNNER_UNEXPECTED_FAILURE`. Browser transport
selection and startup refusal need stable harness-owned codes with redacted,
bounded diagnostics.

## Contract

Public product contract change: **none**. This is acceptance-harness-only work.
No quality threshold, registry row, denominator, review protocol, Provider
policy or request budget may change.
