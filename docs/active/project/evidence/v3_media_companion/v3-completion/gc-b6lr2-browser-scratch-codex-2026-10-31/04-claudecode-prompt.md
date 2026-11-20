# ClaudeCode Prompt: GC-B6L-R2

```text
Work in /mnt/c/workspace/navia.

Coordinate: V3 / V3-5.10 / Stage B / B-6 / GC-B6L-R2 browser-scratch
lifecycle corrective. This is OFFLINE. Do not launch Chrome, read a Cookie,
start Runtime media work, call a Provider, download media, execute real BVIDs,
perform review, or create/consume an authorization.

Read first:
1. AGENTS.md
2. docs/active/project/design/v3-execution-control.json
3. docs/active/project/design/project-stage-workflow.md
4. docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6lr2-browser-scratch-codex-2026-10-31/00-decision.md
5. docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6lr2-browser-scratch-codex-2026-10-31/01-corrective-plan.md
6. docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6lr2-browser-scratch-codex-2026-10-31/02-acceptance-matrix.md
7. docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6lr2-browser-scratch-codex-2026-10-31/03-reproduction.md
8. scripts/stage_b_b5_3/lib/browser_scratch.mjs
9. scripts/stage_b_b5_3/lib/candidate_prepare.mjs
10. scripts/stage_b_b5_3/prepare_candidate.mjs
11. scripts/stage_b_b5_3/production_preflight.mjs
12. scripts/stage_b_b5_3/sequencer.mjs
13. scripts/stage_b_b5_3/run_one_bvid.mjs

Implement S1-S13 from the acceptance matrix as one bounded corrective. Preserve
the corrected launchOwnedChrome/DevToolsActivePort owner, dynamic CDP endpoint,
browser accounting and native/control-context split.

Scratch authority:
- Create one batch owner with exactly six predeclared source children bound to
  run/order/BVID/registry and one preflight child.
- Inject only the matching child binding into each sequencer source process.
- A source runner deletes only its own child. Prepare owns final batch closeout.
- Use an explicit dedicated Windows-local base such as an ignored
  `.navia/owned-browser-scratch`; do not default to a drive root or evidence root.
- Reject reuse, unknown children, stale marker, wrong run/order/BVID, symlink,
  reparse traversal and cross-source consumption.

ACL authority:
- Convert WSL paths with the existing Windows path adapter before PowerShell;
  require a canonical drive-letter path and reject `/mnt`, UNC and null-like data.
- Parse exact structured ACL output. Reject malformed, duplicate and unexpected
  principals, including the literal string `null`.
- Apply then re-inspect during preparation. Revalidate ACL, reparse state, marker,
  owner and exact shape in production preflight and each source before private
  browser state is written.
- Roll back transactionally after every failure occurring after mkdir.

Official flow:
- Keep prepare_candidate.mjs as the only operator entrypoint.
- Seal execution/dependencies, create scratch, then invoke production preflight
  with the prepared environment and preflight child before authorization access.
- Persist and validate the preflight receipt. Any defect stops with zero grant,
  Cookie, Chrome, Runtime, Provider and media actions.
- Resolve the browser launch plan while the real fixture path still exists, then
  remove the preflight child.
- Await the sequencer and close the batch root on normal exit, prepare-only,
  dependency/preflight failure, spawn failure and signals.
- Use the environment injected into prepareCandidate(), not ambient process.env.

Terminal cleanup:
- Source-child or batch-root cleanup failure must force disposition `failed`,
  canonical `B6_BROWSER_SCRATCH_CLEANUP_FAILED`, non-zero exit and retained cleanup
  evidence. Perform final terminal merge only after cleanup is known.
- Never use broad process-name or directory-prefix cleanup.

Required executable tests:
1. One process-level six-source lifecycle proving six distinct children and exact
   sibling/batch survival until their owner closes them.
2. Batch closeout matrix: prepare-only, dependency failure, production-preflight
   failure, sequencer spawn failure, signal, source failure, sequencer failure,
   success.
3. Real path-adapter boundary proving PowerShell receives `C:/...`, never `/mnt`
   or UNC, plus the current `"null"` principal reproduction.
4. ACL drift, reparse, marker, run/order/BVID, reuse and sibling mutations.
5. Official prepare composition proving production preflight runs after scratch
   creation and before authorization with zero external actions.
6. Launch-plan proof against an extant actual fixture path.
7. Cleanup-failure process test proving an otherwise successful row becomes failed
   and exits non-zero.
8. Existing production-composition regressions for Windows CDP, native/control
   context, mute verification, accounting and exact owned cleanup.

Validation order:
- Run new focused tests.
- Run all directly affected browser/preflight/prepare/runner/sequencer/ledger/
  aggregate/publication suites.
- Run `python3 scripts/verify_v3_execution_control.py`.
- Run `python3 scripts/verify_v3_stage_packet.py`.
- Run `python3 -m pytest scripts/test_verify_v3_execution_control.py -q`.
- Run one consolidated
  `node scripts/stage_b_b5_3/test/run_offline_suite.mjs`.
- Run `git diff --check`, privacy scans and owned-resource cleanup audit.

Do not change public APIs, V2.1 schema, quality thresholds, request budget,
registry, denominator, Provider registry, canonical review protocol, relay scope
or historical evidence. Do not commit, push, reset, clean, checkout or revert.
Preserve unrelated dirty-worktree changes.

Handoff must list changed files, contract change `none`, exact commands/exits,
S1-S13 case-to-production-owner mapping, zero-action receipt, privacy scan,
cleanup audit and remaining risks. End exactly at:

GC-B6L-R2 OFFLINE CORRECTIVE AWAITING CODEX CHECKPOINT
```

