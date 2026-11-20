# GC-B6L-R Changed Files And Contract Statement

Batch: `GC-B6L-R OFFLINE CORRECTIVE`
Date: 2026-10-31

## 1. The contract statement

**none.**

No public API, V2.1 schema, quality threshold, request cap, registry,
denominator, Provider policy, review protocol, aggregate threshold, historical
evidence or relay freeze was changed. The canonical review protocol bytes
stay exactly the ones the Codex froze on 2026-10-26, and the relay freeze is
untouched.

The `B6_BROWSER_*` and `B6_BROWSER_SCRATCH_*` codes are ACCEPTANCE-HARNESS
codes of the B-6 offline harness. They are not product FailureCodes: the
product's `V3510B` / `V352` inventory is unchanged, and the codes are
published through the harness's own allowlist owner
(`scripts/stage_b_b5_3/lib/stable_failure_codes.mjs`).

The ledger's writer schema moved from `v3-5.10-b5-stage-action/v1` to
`v3-5.10-b5-stage-action/v2`. That is an INTERNAL acceptance-harness record
schema: the reader accepts the historical `v1` records without
reinterpreting them, and the public payload schema is unchanged.

## 2. The changed files

The Stage B tree is largely UNTRACKED in git, so the git diff mixes this
batch with the uncommitted Stage B work of the earlier batches. The list
below is this batch's own inventory.

### New (2)

| File | Role |
|---|---|
| `scripts/stage_b_b5_3/lib/browser_scratch.mjs` | LR4/LR6/LR9: the OFFICIAL browser scratch owner — the fresh randomized run-bound Windows-local root, the mount, symlink, permission and Windows ACL checks, the path digest that binds the preflight and the child, and the proved removal of this run's root only |
| `docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6lr-offline-corrective-2026-10-31/` | this evidence package |

### Modified (9)

| File | Change |
|---|---|
| `scripts/stage_b_b5_3/lib/browser_launch.mjs` | the duplicate Windows CDP state machine is DELETED: the production `launchOwnedChrome` owns the spawn, the dynamic endpoint, the connection and the tree cleanup. The handle exposes `nativeContext` and `controlContext` with the exact shapes asserted before use. The PHASE state machine and the stable failure classification are added, and the fixed-port polling is refused port zero |
| `scripts/stage_b_b5_3/run_one_bvid.mjs` | the browser block consumes the launch plan and the official scratch, binds the NATIVE context, records the attempt/established/window facts, verifies the live argv per transport with stable codes, and removes this run's browser scratch in its finally path |
| `scripts/stage_b_b5_3/production_preflight.mjs` | the preflight binds the same scratch, builds the REAL fixture under its own child of the browser root, validates the real profile/fixture path pair, removes that child, and resolves the launch plan BEFORE the cookie is read |
| `scripts/stage_b_b5_3/lib/candidate_prepare.mjs` | the preparation creates the official browser scratch and injects its binding into the candidate environment |
| `scripts/stage_b_b5_3/prepare_candidate.mjs` | the preparation report carries the scratch identity (digests and enums only) |
| `scripts/stage_b_b5_3/lib/action_ledger.mjs` | the explicit writer schema `v2`, the reader accepts `v1` and `v2`, and an unknown or malformed record stays refused |
| `scripts/stage_b_b5_3/lib/stable_failure_codes.mjs` | the browser-plane and scratch-plane codes join the publishable vocabulary |
| `apps/chrome-extension/e2e/lib/v3WpBVisibleSession/chrome.mjs` | a narrow, additive extension: the production owner tags its own failures with the STAGE they were raised in, so a consumer maps a stage to a stable code without parsing an English message. The messages and the state machine are unchanged |
| `scripts/stage_b_b5_3/test/action_ledger.node-test.mjs` | the writer schema assertion and the historical v1 readability assertion |

### Test fixtures (2)

| File | Change |
|---|---|
| `scripts/stage_b_b5_3/test/_fixtures/b6l_browser_scenario.mjs` | the process-level scenarios drive the PRODUCTION composition with only the OS/CDP boundary doubled |
| `scripts/stage_b_b5_3/test/b6l_browser_transport.node-test.mjs` | the focused matrix: the LR1-LR12 cases and the regression cases of the closed findings |

## 3. The other repository state

The working tree was dirty before this batch and it is dirty now. The
modifications of the concurrent sessions (the Runtime modules, the extension
sources, the built bundle and the historical evidence) were NOT touched by
this batch. The repository was not committed, pushed, reset, cleaned, checked
out or reverted.
