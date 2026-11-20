# ClaudeCode Prompt: GC-B6L-R4

```text
Work in /mnt/c/workspace/navia.

Coordinate: V3 / V3-5.10 / Stage B / B-6 / GC-B6L-R4 scratch-composition
corrective. This batch is OFFLINE. Do not launch Chrome, read a Cookie, start
Runtime, call a Provider, request public metadata, download media, execute real
BVIDs, review/sentinel, or create/consume an authorization.

Read first:
1. AGENTS.md
2. docs/active/project/design/v3-execution-control.json
3. docs/active/project/design/project-stage-workflow.md
4. docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6lr4-scratch-composition-codex-2026-11-01/00-decision.md
5. docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6lr4-scratch-composition-codex-2026-11-01/01-acceptance-plan.md
6. docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6lr4-scratch-composition-codex-2026-11-01/02-reproductions.md
7. scripts/stage_b_b5_3/lib/browser_scratch.mjs
8. scripts/stage_b_b5_3/lib/candidate_flow.mjs
9. scripts/stage_b_b5_3/production_preflight.mjs
10. scripts/stage_b_b5_3/run_one_bvid.mjs
11. scripts/stage_b_b5_3/test/b6lr3_scratch_authority.node-test.mjs

Implement C1-C10 as one bounded corrective. Preserve the R2 batch/child owner,
R3 exact filesystem shape, preflight cleanup receipt, settle-once ChildProcess,
Windows CDP owner and native/control context split.

Early-stop composition:
- Split production preflight into a scratch-authority phase and later prerequisite
  phase. If binding, batch marker, child marker, lifecycle state, shape, ACL or
  reparse verification fails, write a minimal private failed receipt and exit
  immediately.
- Before that exit there must be zero dependency probe/copy, public metadata
  request, Cookie path resolution/read, Runtime process, fixture write, Provider
  metadata read, browser process and authorization access.
- Add process-level counters/markers at those boundaries. Tests must assert the
  boundaries were not entered, not merely that final action counters are zero.

ACL composition:
- Choose one exact policy and use it for application and validation. Recommended:
  apply and re-inspect a protected direct ACL separately on batch root, every
  child root, every profile and every extension directory.
- Use one path list builder so application and inspection cannot drift.
- Every target must receive canonical drive path conversion. Any conversion,
  apply or reinspection failure transactionally removes the whole batch.
- Keep exact current-user + SYSTEM rules, no deny/unexpected/inherited entries,
  exact owner, protection and canonical facts.
- Add a composition test whose inspector returns inherited child rules after a
  parent-only apply; it must fail. Then prove per-path apply yields accepted facts.

Lifecycle authority:
- validateScratchState must validate canonical timestamps, exact declared child
  set, kind and consumedAt semantics against the batch marker.
- begin must validate state with the supplied run/registry and atomically require
  `declared`; complete must atomically require `closing`; no direct
  declared→consumed transition.
- Make competing/repeated transitions settle once. Use an exclusive lock/version
  or equivalent compare-and-swap suitable for sequential source child processes.
- Production preflight must begin closing before removing its child and complete
  consumed only after absence is proved. Failed removal stays closing and makes
  the receipt non-positive.
- Recreated preflight/source directories must remain unbindable after closing or
  consumed state.

Canonical time and declarations:
- Implement one strict UTC parser: exact `YYYY-MM-DDTHH:mm:ss.sssZ`, finite date,
  exact `new Date(ms).toISOString()` round-trip. Reject rollover dates, locale
  forms, missing milliseconds, offsets, future and stale values.
- Validate state updatedAt/consumedAt with the same parser and legal phase.
- Validate every batch declaration's exact kind/order/BVID/path digest/timestamp,
  exact seven-entry set and equality with its child marker. Reject missing,
  duplicate, extra and substituted declarations.

Required tests:
1. Production-preflight early-stop mutations for binding, marker, state, shape,
   ACL and reparse, asserting every later boundary count is zero.
2. Parent-only inherited ACL reproduction and accepted per-path direct ACL proof.
3. Failure at every per-path ACL apply/inspect point with whole-batch rollback.
4. Wrong state run/registry/kind/set/timestamp, direct complete, duplicate begin,
   concurrent begin, repeated complete and recreated preflight/source mutations.
5. Canonical UTC positive control plus impossible date, locale form, no-ms,
   offset, future, stale and normalization mutations.
6. Batch-declaration value and child-marker cross-binding mutations.
7. Existing R2/R3 focused suites and one consolidated offline suite.

Validation order:
- New focused tests and directly affected suites.
- python3 scripts/verify_v3_execution_control.py
- python3 scripts/verify_v3_stage_packet.py
- python3 -m pytest scripts/test_verify_v3_execution_control.py -q
- one node scripts/stage_b_b5_3/test/run_offline_suite.mjs
- git diff --check, privacy scan, process/root cleanup audit.

Do not change public APIs, V2.1 schema, quality thresholds, request cap, registry,
denominator, Provider policy, review protocol, relay scope or historical evidence.
Do not commit, push, reset, clean, checkout or revert. Preserve unrelated changes.

Handoff must include changed files, contract change none, exact commands/exits,
C1-C10 mapping, mutation receipts, zero-action proof, privacy scan, cleanup audit
and risks. End exactly at:

GC-B6L-R4 OFFLINE CORRECTIVE AWAITING CODEX CHECKPOINT
```

