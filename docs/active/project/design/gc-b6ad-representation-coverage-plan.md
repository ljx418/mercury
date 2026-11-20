# GC-B6AD Semantic Citation / Display Separation Corrective

Status: approved by Codex for bounded OFFLINE implementation only.
Coordinate: V3 / V3-5.10 / Stage B / B-6.

## Decision And Evidence

Child-06 is consumed and machine-negative: six failed sources, eight Provider
requests per source, no review. Its 33 recorded temporal-repair stages have
known strictly increasing anchors and both boundary inclusions. The remaining
predicate requires an in-window CITED frame. Diagnostics cannot distinguish
missing frame citations from genuinely absent in-window frames.

Codex reproduced a two-chapter candidate with valid boundary anchors and one
available frame per chapter that fails solely because neither frame is cited.
The diagnostic report is investigator input, not independent acceptance.
Corrections to its overstatements are recorded in the Codex decision.

Restore separation of semantic citation and display representation. Remove
only the B6AC product-side citation predicate and prompt requirement.
Do NOT replace them with another product-level sampled-frame acceptance gate.
Semantically valid text evidence need not cite an unrelated frame.
B6 capture remains strictly fail-closed for any chapter without a real
in-window PNG or without exact screenshot/seek alignment.

## Architecture And Owners

- Product semantic authority: frozen shape, ID membership, text ranges,
  first/last anchors, temporal coverage, balance, conflict and brief/claim
  quality rules remain in their existing owners.
- Display capture authority: review_capture.mjs chooses an in-window
  PNG-backed representative; review_bundle.mjs independently verifies it
  and exact seek time. It can use an available frame not cited by a chapter.
- Availability is not semantic support. Never add frame IDs, move boundaries,
  merge/split chapters or rewrite Provider content locally.
- Missing visual representation remains B6_CAPTURE_SEEK_UNCLOSED-class
  machine-negative. Do not borrow a neighbouring frame or hide a chapter.
- Eight shared Provider requests, 2..12 chapters, six-source denominator,
  protocol, upload boundaries and independent semantic review stay unchanged.

## Approved Files And Implementation Order

1. quality.py: remove only chapters_have_visual_frame_coverage and its
   independent-validator call introduced by B6AC. Preserve adjacent validation.
2. synthesis.py: remove only that import and temporal predicate conjunct.
3. diagnostics.py: remove only the corresponding candidateContract sentence.
4. Replace B6AC Python tests that asserted the erroneous citation restriction
   with actual production regressions for semantic/display separation. Add a
   focused GC-B6AD test file if clearer.
5. Extend focused Node capture/bundle tests with uncited-but-representable and
   sparse-frame cases. Do not change capture/bundle production behavior.
6. Write a bounded implementation handoff with exact files, commands/exits,
   coverage mapping, privacy, cleanup and known limitations.

The three Python files are under
services/local-runtime/navia_runtime/modules/media_companion/comprehension.
Focused Python tests are under services/local-runtime/tests.
Node tests are under scripts/stage_b_b5_3/test.

No service, acquisition, sampling, API/schema, FailureCode, protocol, registry,
threshold, request-budget, authorization, execution-control or historical
evidence edits. Preserve the rest of the dirty worktree. Use apply_patch for
manual edits. Do not restore whole files from historical snapshots.

## Required Tests

| Case | Oracle |
| --- | --- |
| Available uncited frame | Production semantic validation accepts without modifying citations; capture selects the real in-window PNG |
| Sparse catalog / chapters exceed frame count | Semantic validation not rejected solely for frame availability; capture still fails closed |
| Genuine temporal error | Repeated/non-increasing anchors or absent required boundary still rejected |
| Unknown ID / empty IDs / invalid shape | Existing frozen validation remains fatal |
| Text-only / instantaneous frame / last frame | Preserve product semantics; distinguish start from end; half-open capture boundary stays exact |
| OCR and frame share timestamp | Shared time is not a requirement to cite both records |
| Initial and repair production loops | Candidate with non-frame citations does not regenerate solely for frame citation; returned object is unmodified |
| Wrong screenshot / seek mutation | Out-of-window frame and mismatched seek rejected by independent bundle validator |
| Missing PNG vs catalog record | A record alone never proves capture closure |

Use semantic-valid synthetic candidates: keep brief, coverage, balance and
boundary requirements independently satisfied so a different failure cannot
mask the tested path. Mock only Provider/network boundaries, not validators
or the enforcement owner.

Run focused tests after edits, then one combined checkpoint:

```bash
# From services/local-runtime
.venv/bin/python -m pytest tests/test_v3_gc_b6ac_visual_seek_alignment.py -q
# Include any new GC-B6AD test file and affected comprehension tests.
.venv/bin/python -m pytest tests/ -q

# From repository root
node --test scripts/stage_b_b5_3/test/b6_seek_closure.node-test.mjs scripts/stage_b_b5_3/test/b6_review_bundle.node-test.mjs scripts/stage_b_b5_3/test/b6_thumbnail_seek.node-test.mjs
node scripts/stage_b_b5_3/test/run_offline_suite.mjs
python3 scripts/verify_v3_execution_control.py
python3 scripts/verify_v3_stage_packet.py
git diff --check
```

Do not rerun already successful full suites. Failures allow targeted repair
and a consolidated rerun. Record actual counts; do not copy expected counts.

## Behavior And Scope Statement

Public API, frozen schema, FailureCode, protocol and thresholds do not change.
The B6AC internal acceptance restriction IS deliberately removed to restore
the earlier semantic contract; do not call all behavior unchanged.
The capture gate remains stricter than semantic publication and is NOT weakened.

This does not solve sparse sampling. A later product design must consider
chapter-aware local screenshots, media lifetime, task/revision/catalog binding,
request-budget effects, retention and cloud-upload separation before any
implementation. Do not introduce that architecture in this corrective.
Do not start another visible run merely because this rollback passes tests.

## Full ClaudeCode Prompt

```text
Work in /mnt/c/workspace/navia. Execute the approved GC-B6AD bounded offline
corrective in docs/active/project/design/gc-b6ad-representation-coverage-plan.md.
Read that file completely and the current v3-execution-control.json.
The diagnostic phase has ended; this instruction authorizes the explicit
implementation scope in the plan, not visible action or new authorization.

Do not repeat historical searches. The production paths and exact tests are
listed above. Work with existing dirty changes. Remove only the three B6AC
product-side citation additions; preserve capture alignment and all other
frozen rules. Add production-path regressions and run the specified focused
tests followed by one full Runtime and one full Stage B offline checkpoint.

Write the implementation return to
docs/active/project/design/gc-b6ad-implementation-return.md.
Include changed files, exact commands/exits, case-to-owner mapping, behavior
statement, privacy/cleanup facts and sparse-frame limitation. Record real
counts and incomplete checks honestly. Do not alter existing evidence or
authorization/control files, do not commit/push/reset/clean/checkout/revert.

No Cookie access, Chrome, media processing, downloads, Provider/network calls,
candidate entrypoint, child issuance, review, sentinel, B7 or Stage C.
Only owned local offline tests are allowed. No semantic rewriting or lowering
the capture/independent review oracle. Stop after implementation and tests at:
GC-B6AD OFFLINE CORRECTIVE AWAITING CODEX CHECKPOINT.
```
