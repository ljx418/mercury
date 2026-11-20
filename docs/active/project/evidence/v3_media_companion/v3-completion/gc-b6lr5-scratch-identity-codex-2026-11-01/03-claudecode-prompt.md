# ClaudeCode Prompt: GC-B6L-R5

```text
Work in /mnt/c/workspace/navia.

Coordinate: V3 / V3-5.10 / Stage B / B-6 / GC-B6L-R5 scratch-identity
corrective. This batch is OFFLINE. Do not launch Chrome, read a Cookie, start
Runtime, call a Provider, request public metadata, download media, execute real
BVIDs, review/sentinel, or create/consume an authorization.

Read first:
1. AGENTS.md
2. docs/active/project/design/v3-execution-control.json
3. docs/active/project/design/project-stage-workflow.md
4. docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6lr5-scratch-identity-codex-2026-11-01/00-decision.md
5. docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6lr5-scratch-identity-codex-2026-11-01/01-acceptance-plan.md
6. docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6lr5-scratch-identity-codex-2026-11-01/02-reproductions.md
7. scripts/stage_b_b5_3/lib/browser_scratch.mjs
8. scripts/stage_b_b5_3/production_preflight.mjs
9. scripts/stage_b_b5_3/run_one_bvid.mjs
10. scripts/stage_b_b5_3/test/b6lr4_scratch_composition.node-test.mjs

Implement I1-I6 as one narrow corrective.

Child-marker identity completeness:
- Give child-marker validation one production owner. Reuse the exact
  CHILD_MARKER_KEYS and validate each marker read by validateBatchMarker().
- Bind every child marker unconditionally to the batch marker and declaration:
  schema, runId, registrySha256, kind, childId, order, BVID and createdAtUtc.
- Reject missing keys, extra keys, malformed values, a foreign run/registry,
  substituted child id/order/BVID/kind/time, missing marker and duplicate or
  extra declarations.
- Do not merely add another test-side comparison. The production batch
  validator must return non-positive.

Lifecycle identity completeness:
- transitionScratchChild(), beginScratchChildConsumption() and
  completeScratchChildConsumption() must require valid non-empty runId and
  registrySha256. Missing/null/empty values are refusals before lock/state write.
- Validate the batch marker and exact state against those identities inside the
  locked transition. The marker/state identities must agree.
- Wrong or missing identity, wrong current state and repeated/concurrent calls
  must leave the state file byte-for-byte unchanged.
- Keep only declared -> closing -> consumed. A failed removal stays closing.
- Keep production preflight and source callers passing the exact prepared
  identity; do not add defaults or fallback to ambient state.

Required tests:
1. Process/module mutations for child marker runId, registrySha256, childId,
   kind, order, BVID, timestamp, missing key and extra key.
2. Missing/null/empty/wrong transition run and registry for begin and complete,
   with byte-for-byte unchanged state assertions.
3. Positive production preflight and source closeout controls proving exact
   identities still reach consumed after proved removal.
4. Existing R2, R3 and R4 focused suites.
5. One consolidated `node scripts/stage_b_b5_3/test/run_offline_suite.mjs`.

Validation order:
- New focused tests and directly affected suites.
- python3 scripts/verify_v3_execution_control.py
- python3 scripts/verify_v3_stage_packet.py
- python3 -m pytest scripts/test_verify_v3_execution_control.py -q
- one consolidated offline Stage B suite.
- git diff --check, privacy scan, process/root cleanup audit.

Do not change public APIs, V2.1 schema, quality thresholds, request cap,
registry, denominator, Provider policy, review protocol, relay scope or
historical evidence. Do not commit, push, reset, clean, checkout or revert.
Preserve unrelated changes.

Handoff must include changed files, contract change none, exact commands/exits,
I1-I6 mapping, mutation receipts, zero-action proof, privacy scan, cleanup audit
and risks. End exactly at:

GC-B6L-R5 OFFLINE CORRECTIVE AWAITING CODEX CHECKPOINT
```
