# ClaudeCode Prompt: GC-B6L-R8

```text
Work in /mnt/c/workspace/navia.

Coordinate: V3 / V3-5.10 / Stage B / B-6 / GC-B6L-R8 Runtime environment
corrective. This batch is OFFLINE. Do not invoke prepare_candidate.mjs,
sequencer.mjs or run_one_bvid.mjs. Do not launch Chrome, read real Cookie
content, call external Providers, download media, execute BVIDs, review/sentinel
or create/consume authorization. One owned isolated local Runtime is permitted
only inside the sealed-snapshot integration.

Read first:
1. AGENTS.md
2. docs/active/project/design/v3-execution-control.json
3. docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6lr8-runtime-environment-codex-2026-11-01/00-decision.md
4. docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6lr8-runtime-environment-codex-2026-11-01/01-acceptance-plan.md
5. scripts/stage_b_b5_3/lib/candidate_dependencies.mjs
6. scripts/stage_b_b5_3/lib/preflight_runtime.mjs
7. scripts/stage_b_b5_3/production_preflight.mjs
8. scripts/stage_b_b5_3/test/b6lr7_sealed_preflight_runtime.node-test.mjs

Implement E1-E6 narrowly.

- Extend the Runtime Python dependency identity beyond the resolved binary.
  Use the prepared interpreter itself to derive a deterministic safe identity
  of implementation/version and installed distributions (normalized names and
  versions, sorted, then hashed). Do not publish paths, package locations,
  environment variables or command output. Keep the private interpreter path
  only in the prepared object.
- Recompute the same identity in preparation, preflight and snapshot child
  parity. Missing packages, invocation failure or identity drift must stop
  before authorization consumption with an existing stable dependency code.
- Replace the R7.6 false-green integration. It must NOT set
  NAVIA_B5_TEST_NO_RUNTIME. Run the snapshot's production preflight using the
  real prepared interpreter and snapshot Runtime source. Assert
  boundaries.runtimeSpawn === 1, actual health/session/local dependency and
  local Provider-metadata route checks, receipt passed, then exact process,
  port, preflight-root and browser-scratch cleanup.
- External metadata may use its local double and the Cookie input must be a
  synthetic owned fixture. Windows ACL may use its established boundary
  double. Do not double Runtime spawn, interpreter execution or Runtime routes.
- Add a process mutation where the binary identity remains unchanged but the
  environment/distribution identity differs; dependency parity must reject it.
- Keep R7 settle-once and cleanup behavior unchanged and green.

Validation order:
1. New focused environment-identity and real Runtime snapshot integration.
2. R2-R7 focused regressions.
3. execution-control and Stage packet verifiers/tests.
4. one consolidated Stage B offline suite.
5. git diff --check, privacy scan and cleanup audit.

Do not change public APIs, schemas, quality thresholds, request cap, registry,
denominator, Provider/review policy, relay scope or historical evidence. Do not
commit, push, reset, clean, checkout or revert. Preserve unrelated changes.

Handoff must report changed files, contract change none, commands/exits, E1-E6
mapping, real Runtime snapshot receipt with runtimeSpawn=1, zero external-action
and unconsumed-authorization proof, privacy/cleanup and risks. End exactly at:

GC-B6L-R8 OFFLINE CORRECTIVE AWAITING CODEX CHECKPOINT
```
