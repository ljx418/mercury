# ClaudeCode Prompt

```text
Work in /mnt/c/workspace/navia.

Coordinate: V3 / V3-5.10 / Stage B / B-6 / GC-B6L-R browser transport
composition corrective. This is an OFFLINE workpack. Do not launch Chrome,
read a Cookie, start a media Runtime, call a Provider, download media, execute
a real BVID, create/consume an authorization, or perform blind review.

Read first:
1. AGENTS.md
2. docs/active/project/design/v3-execution-control.json
3. docs/active/project/design/project-stage-workflow.md
4. docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6lr-browser-transport-codex-2026-10-31/00-decision.md
5. docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6lr-browser-transport-codex-2026-10-31/01-corrective-plan.md
6. docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6lr-browser-transport-codex-2026-10-31/02-reproduction.md
7. docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6lr-browser-transport-codex-2026-10-31/03-acceptance-matrix.md
8. scripts/stage_b_b5_3/lib/browser_launch.mjs
9. scripts/stage_b_b5_3/run_one_bvid.mjs
10. scripts/stage_b_b5_3/production_preflight.mjs
11. scripts/stage_b_b5_3/lib/candidate_prepare.mjs
12. apps/chrome-extension/e2e/lib/v3WpBVisibleSession/chrome.mjs
13. apps/chrome-extension/e2e/lib/v3WpBVisibleSession/realAdapters.mjs

Implement LR1-LR12 as one corrective batch. Do not patch only the submitted
test doubles.

Browser owner:
- Delete the duplicate Windows CDP state machine from browser_launch.mjs.
- Delegate Windows spawn, dynamic DevToolsActivePort discovery, CDP connection
  and owned tree cleanup to the existing launchOwnedChrome() owner.
- Compose loadAndVerifyExtension() after that owner returns.
- Never call fixed-port waitForCdp with port zero.
- Return both `nativeContext` (the real Playwright BrowserContext used by
  run_one_bvid) and `controlContext` (the product adapter wrapper used for
  extension verification). Add exact-shape assertions before use.
- Keep Linux Playwright behavior supported without silently falling back from
  a configured executable.

Browser scratch:
- Add one official owner for a fresh, randomized, run-bound Windows-local
  browser scratch. It is separate from private/evidence/stage roots.
- The root must convert to a drive path, reject symlinks/reparse traversal,
  carry restrictive WSL permissions and a verified Windows ACL for the current
  user/system, and live outside public/historical evidence.
- The root holds only the owned profile and generated pre-granted extension
  fixture. It may contain Cookie state, so cleanup failure is terminal.
- candidate_prepare/prepare_candidate must create and inject it. Preflight and
  the snapshot child must compare the same nonsecret root identity. Missing,
  stale, reused or drifted binding fails before grant/Cookie/process actions.
- Preflight must construct the actual fixture shape under its own child of the
  browser root, validate the real profile/fixture path pair, and remove that
  child. Do not pass the profile path as a fake extension root.
- Finally paths delete only this run's browser root and prove it absent. Never
  use broad process or directory cleanup.

State and evidence:
- Replace browserLaunchAttempted boolean/message parsing with an explicit
  phase state machine: planned, attempted, transport-established,
  extension-verified, native-context-ready, closed.
- Map every phase failure directly to an allowlisted B6_BROWSER_* code.
  Post-establishment context/mute failures must never become
  B6_RUNNER_UNEXPECTED_FAILURE. Persist no raw stderr, argv or absolute path.
- Introduce an explicit new internal ledger writer schema for
  browserLaunchAttempt. Read historical v1 records without reinterpreting
  them. Project attempt/established/window totals exactly and reject malformed
  mixtures.

Required anti-false-green tests:
- Reproduce and close `seenPort:0` using the real launchOwnedChrome dynamic
  endpoint branch; assert DevToolsActivePort is consumed.
- Reproduce and close `contextHasPages:false` through the real runner call
  graph; assert native pages/newPage/on are callable and control methods remain
  available separately.
- Reproduce `/tmp` -> UNC refusal, then prove the official prepared browser
  root is Windows-local, fresh, ACL-restricted and cleaned.
- Assert preflight and runner use the same root identity and real fixture path.
- Mutation tests: fixed-port polling receives zero, context shapes swapped,
  fake extension root, missing browser-root binding, reused root, ACL failure,
  post-launch mute/context failure, cleanup failure, v1/v2 ledger mixture.
- Failure-injection tests at root creation, fixture build, spawn, endpoint,
  extension load, context projection, live mute check and cleanup. Every case
  has exact accounting, stable code and zero unrelated process termination.
- Run the production runner composition with only the OS/CDP boundary doubled;
  source scanning alone is supplemental, not the deciding oracle.

Validation order:
1. Run new GC-B6L-R focused tests.
2. Run all directly affected browser, preflight, preparation, runner,
   sequencer, ledger, aggregate and publisher tests.
3. Run `python3 scripts/verify_v3_execution_control.py` and its tests.
4. Run `python3 scripts/verify_v3_stage_packet.py`.
5. Run `node scripts/stage_b_b5_3/test/run_offline_suite.mjs` exactly once as
   the consolidated gate.
6. Run git diff --check, privacy scans, cleanup audit and manifest validation.

Do not alter public APIs, V2.1 schema, quality thresholds, request cap,
registry, denominator, Provider policy, review protocol, aggregate thresholds,
historical evidence or relay freezes. Contract change is `none` unless an
unavoidable public change is discovered; if so, stop without making it.
Do not commit, push, reset, clean, checkout or revert unrelated changes.

Deliver changed files, exact commands/exits, LR1-LR12 case-to-production
oracles, mutation receipts, internal ledger migration proof, zero-action
receipt, privacy/ACL/cleanup proof, PRD coverage and residual risks. Stop at:
GC-B6L-R OFFLINE CORRECTIVE AWAITING CODEX CHECKPOINT.
Do not run a fresh six-source candidate or enter B-7/Stage C.
```
