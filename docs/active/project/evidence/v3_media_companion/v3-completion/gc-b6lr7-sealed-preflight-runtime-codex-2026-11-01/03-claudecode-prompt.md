# ClaudeCode Prompt: GC-B6L-R7

```text
Work in /mnt/c/workspace/navia.

Coordinate: V3 / V3-5.10 / Stage B / B-6 / GC-B6L-R7 sealed preflight Runtime
corrective. This batch is OFFLINE. Do not invoke prepare_candidate.mjs,
sequencer.mjs or run_one_bvid.mjs. Do not launch Chrome, read Cookie content,
start a visible candidate Runtime, call Providers, download media, execute
BVIDs, review/sentinel or create/consume authorization.

Read first:
1. AGENTS.md
2. docs/active/project/design/v3-execution-control.json
3. docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6lr7-sealed-preflight-runtime-codex-2026-11-01/00-decision.md
4. docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6lr7-sealed-preflight-runtime-codex-2026-11-01/01-acceptance-plan.md
5. docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6lr7-sealed-preflight-runtime-codex-2026-11-01/02-reproduction.md
6. scripts/stage_b_b5_3/production_preflight.mjs
7. scripts/stage_b_b5_3/lib/candidate_dependencies.mjs
8. scripts/stage_b_b5_3/lib/candidate_prepare.mjs
9. scripts/stage_b_b5_3/lib/candidate_flow.mjs

Implement P1-P7 as one ownership correction.

- Add Runtime Python to the candidate dependency authority. Resolve it from
  the original tool root, prove it is executable, bind a safe content/version
  identity, retain its private path only in the prepared object, and inject one
  explicit child environment variable. Missing, drifted or mismatched
  interpreter input must fail before authorization consumption.
- Snapshot preflight must execute snapshot Runtime source with that prepared
  interpreter. It may not infer a snapshot-local `.venv`, search PATH or copy a
  virtual environment into the snapshot.
- Give Runtime spawn/error/exit/health timeout one settle-once owner. ENOENT and
  early exit become a stable allowlisted preflight failure and still produce a
  final receipt; no uncaught child event may terminate the process.
- Refactor every preflight early-stop path so cleanup and final receipt happen
  before the final exit. Prove owned Runtime roots and the preflight browser
  scratch child are removed; cleanup failure is terminal and stronger than the
  preceding failure.
- Add process mutations for absent/drifted Runtime Python, asynchronous ENOENT,
  scratch-authority failure, Runtime early exit, health timeout and cleanup
  failure. Assert final receipt, stable code, nonzero exit and zero owned roots.
- Add a sealed-snapshot integration: materialize the real execution closure,
  run the snapshot's production preflight with the real prepared interpreter,
  and double only network/Provider/browser external boundaries. It must prove
  snapshot bytes, interpreter identity, receipt closeout and cleanup. A missing
  host prerequisite is failure, never skip/pass.
- Keep the authorization receipt issued_unconsumed and prove no candidate
  entrypoint was invoked.

Validation order:
1. New focused dependency/spawn/cleanup/snapshot tests.
2. R2-R6 focused regressions.
3. execution-control and Stage packet verifiers and tests.
4. one consolidated Stage B offline suite.
5. git diff --check, privacy scan and cleanup audit.

Do not change public APIs, schemas, quality thresholds, request cap, registry,
denominator, Provider/review policy, relay scope or historical evidence. Do not
commit, push, reset, clean, checkout or revert. Preserve unrelated changes.

Handoff must include changed files, contract change none, exact commands/exits,
P1-P7 mapping, sealed-snapshot receipt, zero-action/authorization proof,
privacy scan, cleanup audit and risks. End exactly at:

GC-B6L-R7 OFFLINE CORRECTIVE AWAITING CODEX CHECKPOINT
```
