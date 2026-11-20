# GC-B6L Corrective Plan

## Architecture

Introduce one browser launch-plan owner used by runner and preflight.

1. Resolve the selected executable once.
2. Classify it as `windows_cdp` or `linux_playwright` from explicit platform
   facts, never by trial-and-error fallback.
3. For `windows_cdp`, convert owned profile and extension paths with the
   existing `toWindowsPath`, spawn the owned process with `--mute-audio` and a
   private CDP port, poll CDP, connect, and load the extension with
   `Extensions.loadUnpacked`.
4. For `linux_playwright`, use the owned Playwright Chromium through its
   supported transport. Do not silently substitute it for a configured
   executable.
5. Return one adapter-neutral handle carrying context, process ownership,
   redacted transport class, close semantics and argv verification facts.

Reuse the existing production helpers in
`apps/chrome-extension/e2e/lib/v3WpBVisibleSession/`; do not copy their CDP,
Windows-path, extension-loading or process-termination logic into a second
owner.

## Accounting

The ledger must represent both facts:

- a browser process launch was attempted;
- a live owned browser and visible window were established.

An attempted process that exits before CDP must never be reported as zero
external actions. A failed attempt must not trigger a false mute violation;
the launch plan must prove that `--mute-audio` was present, while live argv
inspection remains mandatory after establishment.

## Preflight

Preflight must consume the same launch plan as the runner and reject before
authorization consumption when:

- the configured executable has no supported transport;
- Windows path conversion is unavailable;
- the chosen CDP strategy cannot be constructed;
- the selected executable differs between preflight and child environment;
- required extension/CDP/process adapters are missing.

Preflight remains zero-action. It validates construction and dependency
identity; it does not launch Chrome.

## Verification

Add process-level regressions for Windows `.exe`, Linux Chromium, unsupported
executables, path conversion failure, CDP startup failure, cleanup, exact
attempt accounting, established-window accounting, mute enforcement and
stable failure-code projection. Run focused tests and one consolidated Stage B
offline suite. No real Chrome or Cookie is allowed.
