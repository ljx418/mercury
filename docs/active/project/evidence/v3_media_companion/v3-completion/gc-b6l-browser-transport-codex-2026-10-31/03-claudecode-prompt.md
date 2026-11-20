# ClaudeCode Prompt

The complete copyable prompt is in the fenced block below.

```text
Work in /mnt/c/workspace/navia.

Coordinate: V3 / V3-5.10 / Stage B / B-6 / GC-B6L browser-transport
corrective. This is an OFFLINE acceptance-harness implementation workpack.
Do not run Chrome, read the Cookie, start a media Runtime, call a Provider,
download media, execute a real BVID, perform blind review or consume/create an
authorization.

Read first:
1. AGENTS.md
2. docs/active/project/design/v3-execution-control.json
3. docs/active/project/design/project-stage-workflow.md
4. docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6l-browser-transport-codex-2026-10-31/00-decision.md
5. docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6l-browser-transport-codex-2026-10-31/01-corrective-plan.md
6. docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6l-browser-transport-codex-2026-10-31/02-acceptance-matrix.md
7. scripts/stage_b_b5_3/run_one_bvid.mjs
8. scripts/stage_b_b5_3/production_preflight.mjs
9. apps/chrome-extension/e2e/lib/v3WpBVisibleSession/chrome.mjs
10. apps/chrome-extension/e2e/lib/v3WpBVisibleSession/realAdapters.mjs

Implement all L1-L10 obligations as one bounded corrective batch.

Architecture requirements:
- Create one explicit browser launch-plan authority shared by runner and
  preflight. Resolve executable, platform/transport class, path representation,
  required adapters and redacted identity once.
- A Windows `.exe` launched from WSL must use explicit owned process spawn,
  private CDP, bounded endpoint polling, Playwright connectOverCDP, and
  browser-level Extensions.loadUnpacked. It must never be passed to
  launchPersistentContext or a remote-debugging pipe.
- Reuse the existing v3WpBVisibleSession Chrome/process/path helpers. Extend
  them narrowly if necessary; do not fork a second CDP or cleanup owner.
- Linux Playwright Chromium may use only its declared supported transport.
  Never silently fall back from a configured executable to another browser.
- Return an adapter-neutral owned browser handle with context, transport class,
  process ownership, argv/mute facts and idempotent tree cleanup.

Preflight requirements:
- Consume the same launch-plan resolver as the runner.
- Remain zero-action: do not spawn a browser as a preflight probe.
- Fail before authorization/Cookie/process actions for unsupported transport,
  path-conversion failure, adapter absence, executable mismatch or child-env
  drift.
- Record selected transport and executable identity as nonsecret digests/enums,
  not absolute paths or command lines.

Accounting and diagnostics requirements:
- The durable ledger says it records attempts. Ensure an OS browser process
  launch attempt is counted even when startup exits before CDP/context.
- Keep attempt, live browser and visible-window facts distinguishable. Do not
  call an early-exit process a visible window.
- Do not create a false mute violation for a process that never became live:
  prove `--mute-audio` in the constructed launch plan, then verify the live
  owned argv after establishment.
- Add allowlisted stable harness codes for unsupported browser transport and
  startup/CDP failure. Never persist raw stderr, absolute paths or Chrome
  command lines. Do not collapse known transport failures into
  B6_RUNNER_UNEXPECTED_FAILURE.

Required tests:
- Process-level Windows `.exe` regression proving spawn+CDP+loadUnpacked and
  proving launchPersistentContext is never called.
- Linux Chromium transport regression.
- Unsupported executable, path conversion failure, executable/env mismatch,
  CDP early exit/timeout and extension-load failure.
- Attempt count exact/one-over, established browser/window counts, mute plan,
  live argv verification, idempotent cleanup and unrelated-process survival.
- Preflight rejection occurs before grant, Cookie read and any external ledger
  action.
- Stable-code projection and privacy scan reject raw stderr/path/cmdline.
- Existing B6K, candidate preparation, sequencer, publisher and action-ledger
  tests remain green.

Validation order:
1. Run new focused Node tests.
2. Run all directly affected existing Node tests.
3. Run `python3 scripts/verify_v3_execution_control.py`.
4. Run `python3 scripts/verify_v3_stage_packet.py`.
5. Run `node scripts/stage_b_b5_3/test/run_offline_suite.mjs` exactly once as
   the consolidated gate.
6. Run `git diff --check` and secret/path/raw-media scans.

Do not change public API, V2.1 schema, quality thresholds, eight-request cap,
registry, six-source denominator, Provider policy, review rubric/prompt,
aggregate positivity rules or historical evidence. Do not self-refreeze relay
or protocol hashes. Do not commit, push, reset, clean, checkout or revert, and
do not overwrite unrelated dirty changes.

Deliver changed files, contract change `none`, exact commands/exits,
case-to-production-oracle mapping, mutation receipts, zero-action receipt,
privacy/cleanup report, PRD coverage and residual risks. Stop exactly at:
GC-B6L OFFLINE CORRECTIVE AWAITING CODEX CHECKPOINT.
Do not request or execute a fresh six-source run and do not enter B-7 or Stage C.
```
