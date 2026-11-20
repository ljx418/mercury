# ClaudeCode Prompt: GC-B6L-R6

```text
Work in /mnt/c/workspace/navia.

Coordinate: V3 / V3-5.10 / Stage B / B-6 / GC-B6L-R6 WSL ACL bridge
corrective. This batch is OFFLINE. Do not invoke prepare_candidate.mjs,
sequencer.mjs or run_one_bvid.mjs. Do not launch Chrome, read Cookie content,
start Runtime, call Providers, download media, execute BVIDs, review/sentinel or
consume/create an authorization.

Read first:
1. AGENTS.md
2. docs/active/project/design/v3-execution-control.json
3. docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6lr6-wsl-acl-bridge-codex-2026-11-01/00-decision.md
4. docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6lr6-wsl-acl-bridge-codex-2026-11-01/01-acceptance-plan.md
5. docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6lr6-wsl-acl-bridge-codex-2026-11-01/02-reproduction.md
6. scripts/stage_b_b5_3/lib/browser_scratch.mjs
7. scripts/stage_b_b5_3/test/b6lr2_browser_scratch_lifecycle.node-test.mjs
8. scripts/stage_b_b5_3/test/b6lr4_scratch_composition.node-test.mjs
9. scripts/stage_b_b5_3/test/b6lr5_scratch_identity.node-test.mjs

Implement B1-B6 narrowly.

- Add one production owner that builds the environment for a Windows child and
  explicitly declares NAVIA_B6_SCRATCH_ACL_TARGET in WSLENV. Preserve unrelated
  WSLENV entries, avoid duplicate declarations and do not apply `/p` conversion
  to an already canonical Windows drive path.
- Make both defaultAclApplier and defaultAclInspector use that owner. Do not
  interpolate the path into PowerShell source, shell text, logs or evidence.
- Keep canonical drive-path validation, exact ACL policy, per-path apply and
  reinspection, transactional rollback and stable failure codes unchanged.
- Add process tests for absent WSLENV, existing unrelated WSLENV, existing
  target declaration, spaces/non-ASCII in the path representation, missing
  PowerShell bridge and nonzero child exit.
- Add one REAL-HOST canary using only a newly created owned directory under the
  dedicated browser-scratch base. Drive production defaultAclApplier and
  defaultAclInspector without doubles, validate the exact facts, then delete
  only that directory and prove absence. It must not touch any user profile or
  retained candidate root. If the host cannot execute the canary, fail the
  checkpoint rather than marking it skipped/pass.
- Prove the authorization receipt remains unconsumed and no candidate entrypoint
  was invoked.

Validation order:
1. New focused bridge tests and real-host canary.
2. R2-R5 focused regressions.
3. execution-control and Stage packet verifiers plus their tests.
4. one consolidated Stage B offline suite.
5. git diff --check, privacy scan and cleanup audit.

Do not change public APIs, schema, thresholds, request cap, registry,
denominator, Provider/review policy, relay scope or historical evidence. Do not
commit, push, reset, clean, checkout or revert. Preserve unrelated changes.

Handoff must include changed files, contract change none, exact commands/exits,
B1-B6 mapping, real-host canary receipt, zero-action/authorization proof,
privacy scan, cleanup audit and risks. End exactly at:

GC-B6L-R6 OFFLINE CORRECTIVE AWAITING CODEX CHECKPOINT
```
