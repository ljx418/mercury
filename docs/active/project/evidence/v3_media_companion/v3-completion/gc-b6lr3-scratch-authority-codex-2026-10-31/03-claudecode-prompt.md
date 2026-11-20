# ClaudeCode Prompt: GC-B6L-R3

```text
Work in /mnt/c/workspace/navia.

Coordinate: V3 / V3-5.10 / Stage B / B-6 / GC-B6L-R3 scratch-authority
corrective. This batch is OFFLINE. Do not launch Chrome, read/inject Cookie
data, start Runtime media work, call a Provider, download media, execute a real
BVID, perform review/sentinel, or create/consume an authorization.

Read first:
1. AGENTS.md
2. docs/active/project/design/v3-execution-control.json
3. docs/active/project/design/project-stage-workflow.md
4. docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6lr3-scratch-authority-codex-2026-10-31/00-decision.md
5. docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6lr3-scratch-authority-codex-2026-10-31/01-acceptance-plan.md
6. docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6lr3-scratch-authority-codex-2026-10-31/02-reproduction.md
7. scripts/stage_b_b5_3/lib/browser_scratch.mjs
8. scripts/stage_b_b5_3/lib/candidate_flow.mjs
9. scripts/stage_b_b5_3/lib/candidate_prepare.mjs
10. scripts/stage_b_b5_3/prepare_candidate.mjs
11. scripts/stage_b_b5_3/production_preflight.mjs
12. scripts/stage_b_b5_3/run_one_bvid.mjs
13. scripts/stage_b_b5_3/test/b6lr2_browser_scratch_lifecycle.node-test.mjs

Implement A1-A10 as one bounded corrective. Preserve GC-B6L-R2's batch owner,
six source children, preflight child, Windows CDP owner, dynamic DevToolsActivePort,
native/control context split and per-source cleanup.

Authority requirements:
- Define exact filesystem shape by lifecycle phase. Before fixture creation, a
  source child contains only marker + profile directory + extension directory.
  Verify regular-directory/file types with lstat; reject unknown entries. After
  fixture creation, validate only the explicitly declared generated subtree.
- Inspect Windows ACL and reparse facts separately for child root, profile and
  extension. A Windows junction/reparse point at any level is fatal.
- Make ACL comparison exact: unique current-user and SYSTEM allow entries, no
  deny/unexpected entries, exact owner, inheritance disabled and expected
  protection flags. The inspector must return these structured facts.
- Give batch and child markers exact key sets and validated values. Validate UTC
  timestamps against the batch creation window and reject future/stale/replayed
  state. Bind batch and child to exact run, registry, kind, order and BVID.
- Add an explicit lifecycle/consumption state that prevents recreation/reuse of a
  removed source child within the same run without relying on path existence.

Preflight requirements:
- Inject expected run id and registry digest into the production preflight and
  compare them unconditionally before fixture creation or other local work.
- Make preflight-child removal an actual check. Failure must set receipt
  `passed:false`, stable `B6_BROWSER_SCRATCH_CLEANUP_FAILED`, official-flow
  non-zero exit and retained cleanup evidence.
- `validatePreflightReceipt()` must independently require exact browser scratch
  receipt shape, bound=true, removed=true and cleanupOk=true.
- Keep the launch-plan proof against the live actual fixture path.

Process ownership requirements:
- Own ChildProcess `error`, `exit`, signal and timeout with one settle-once state
  machine. A real asynchronous sequencer spawn error must return a stable failure,
  close the batch root and leave no unhandled event.
- Preserve non-zero sequencer exits and signal facts. Do not translate them into
  successful closeout merely because cleanup succeeded.
- Ensure unexpected exceptions still retain a cleanup receipt; cleanup failure is
  stronger than the preceding terminal state.

Required tests:
1. Process mutation replacing profile/extension/root with regular files, FIFO or
   unsupported types; adding unknown entries; missing marker; malformed marker.
2. Windows reparse mutations independently at child/profile/extension.
3. ACL mutations: missing SYSTEM, missing current user, deny ACE, inherited ACE,
   duplicate, unexpected principal, wrong owner and malformed/null output.
4. Exact marker-key, invalid/future/stale timestamp, wrong run/registry/order/BVID,
   deleted-child recreation and cross-source replay mutations.
5. Real production-preflight process mutations for run/registry and cleanup
   failure, asserting receipt and official flow are non-positive.
6. Real ChildProcess asynchronous `error` mutation, not a synchronous fake return;
   assert settle-once, batch removal, stable code and no unhandled exception.
7. Official prepare entrypoint composition test using production owners with only
   OS/Windows/Provider/network boundaries doubled.
8. Re-run all GC-B6L/R/R2 focused regressions and one consolidated offline suite.

Validation order:
- New focused tests.
- All directly affected scratch/preflight/prepare/runner/sequencer/ledger/
  aggregate/public-evidence tests.
- `python3 scripts/verify_v3_execution_control.py`.
- `python3 scripts/verify_v3_stage_packet.py`.
- `python3 -m pytest scripts/test_verify_v3_execution_control.py -q`.
- One `node scripts/stage_b_b5_3/test/run_offline_suite.mjs`.
- `git diff --check`, privacy scan and owned-resource audit.

Do not change public APIs, V2.1 schema, quality thresholds, request cap, registry,
fixed denominator, Provider policy, canonical review protocol, relay scope or
historical evidence. Do not commit, push, reset, clean, checkout or revert.
Preserve unrelated dirty changes.

Handoff must include changed files, contract change `none`, exact commands/exits,
A1-A10 mapping, process mutation receipts, zero-action receipt, privacy scan,
cleanup audit and risks. End exactly at:

GC-B6L-R3 OFFLINE CORRECTIVE AWAITING CODEX CHECKPOINT
```

