# GC-B6AD Offline Implementation Return

- Workpack: `docs/active/project/design/gc-b6ad-representation-coverage-plan.md`
  (approved by Codex for bounded OFFLINE implementation)
- Decision: `docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6ad-offline-diagnostic-2026-11-04/00-codex-decision.md`
- Coordinate: V3 / V3-5.10 / Stage B / B-6
- Status: **GC-B6AD CODEX CORRECTIVE PASS** (accepted by Codex; the execution
  control now records `GC-B6AD CODEX CORRECTIVE PASS / GC-B6AE DESIGN
  REQUIRED`, state `offline_design_required`)
- Mode: offline implementation only. No REAL candidate or external action: no
  real BVID run, no real Provider request, no real Cookie read, no real Chrome
  launch, no real media task or download, no candidate entrypoint, no
  authorization consumption, no blind review, no sentinel, no B-7, no Stage C.
  The offline gates do drive the REAL runner and sequencer against synthetic
  boundaries (synthetic catalogue, synthetic PNG, mock Provider transport).
  No commit, push, reset, clean, checkout or revert. No existing evidence,
  authorization or execution-control file was altered.

---

## 1. What was implemented

Only the three B6AC **product-side** removals, plus the focused production-path
regressions that lock them. The GC-B6AC **display** oracle was not touched.

| # | File | Change | Owner restored |
|---|---|---|---|
| 1 | `services/local-runtime/navia_runtime/modules/media_companion/comprehension/quality.py` | removed `chapters_have_visual_frame_coverage` and its call in `_prepare_candidate` | product semantic authority |
| 2 | `services/local-runtime/navia_runtime/modules/media_companion/comprehension/synthesis.py` | removed the import and the conjunct in `_stage_b_temporal_candidate_valid` | adapter pre-enforcement |
| 3 | `services/local-runtime/navia_runtime/modules/media_companion/comprehension/diagnostics.py` | removed the candidate-contract sentence that stated the frame-citation duty | Provider request contract |
| 4 | `services/local-runtime/tests/test_v3_gc_b6ac_visual_seek_alignment.py` | rewritten: the erroneous citation assertions replaced by separation regressions (4 → 6 cases) | focused Python regression |
| 5 | `services/local-runtime/tests/test_v3_gc_b6ad_representation_coverage.py` | **new**: 16 production-path cases | focused Python regression |
| 6 | `scripts/stage_b_b5_3/test/b6_seek_closure.node-test.mjs` | +5 cases (uncited-but-representable, half-open boundary, capture closure, sparse chapter, missing PNG) | focused Node capture regression |
| 7 | `scripts/stage_b_b5_3/test/b6_review_bundle.node-test.mjs` | +2 cases (out-of-window representative, seek/representative mismatch) | focused Node bundle regression |
| 8 | `docs/active/project/design/gc-b6ad-implementation-return.md` | this report | handoff |

**Not changed by this corrective:** `scripts/stage_b_b5_3/lib/review_capture.mjs`,
`scripts/stage_b_b5_3/lib/review_bundle.mjs` (their GC-B6AC in-window-PNG and
exact-seek rules are the pre-existing dirty-worktree state and stay as they are),
the runtime service, the acquisition path, the extension, every schema,
FailureCode, protocol, registry, threshold, request budget and every
authorization/control/history file.

### 1.1 Byte-level receipt of the removal

The three production files are now **byte-identical** to the pre-B6AC sealed
snapshot of the child-05 run (`diff -q` → `IDENTICAL` for all three). The
revert therefore removed exactly the B6AC delta and nothing else:

```
SNAP=<child-05 sealed snapshot>/services/local-runtime/navia_runtime/modules/media_companion/comprehension
diff -q $SNAP/quality.py      services/local-runtime/.../quality.py      → IDENTICAL
diff -q $SNAP/synthesis.py    services/local-runtime/.../synthesis.py    → IDENTICAL
diff -q $SNAP/diagnostics.py  services/local-runtime/.../diagnostics.py  → IDENTICAL
```

### 1.2 Mutation receipt (the new tests really lock the correction)

A **disposable copy** of the runtime package and tests was created outside the
repository, the B6AC predicate was restored *in that copy only*, and the 22
focused cases were run against it: **13 failed, 9 passed**. The 13 failures are
exactly the cases that assert the restored separation; the 9 that still pass
are the genuine-defect cases that must fail in both worlds (non-increasing
anchors, unknown id, empty ids, invalid shape, absent boundary evidence,
text-only catalogue, sparse catalogue without frames). The copy was deleted
(`rm -rf /tmp/gc-b6ad-regress`, verified absent). No repository file was
mutated for this proof.

---

## 2. Commands and exits (actual, not expected)

| Command | Working directory | Result | Exit |
|---|---|---|---|
| `.venv/bin/python -m pytest tests/test_v3_gc_b6ac_visual_seek_alignment.py tests/test_v3_gc_b6ad_representation_coverage.py -q` | `services/local-runtime` | `22 passed in 4.07s` | pipeline (`\| tail -40`); summary shows 0 failed / 0 errored |
| `timeout 3000 .venv/bin/python -m pytest tests/ -q 2>&1 \| tail -15` | `services/local-runtime` | `1383 passed, 3 skipped, 55 warnings in 1694.57s (0:28:14)` | pipeline (`\| tail -15`); **limitation recorded in §6** |
| `timeout 3000 node scripts/stage_b_b5_3/test/run_offline_suite.mjs > /tmp/gc-b6ad-offline-suite.log 2>&1; echo "EXIT=$?" >> …` | repository root | **isolated Runtime API 6/6 + main 993/993 (fail 0) → 999 total** | **EXIT=0 (explicit marker, no pipeline)** |
| `node --test scripts/stage_b_b5_3/test/b6_seek_closure.node-test.mjs scripts/stage_b_b5_3/test/b6_review_bundle.node-test.mjs scripts/stage_b_b5_3/test/b6_thumbnail_seek.node-test.mjs` | repository root | `# tests 64 / # pass 64 / # fail 0` | pipeline (`\| tail -35`); the same files pass inside the consolidated suite above |
| `python3 scripts/verify_v3_execution_control.py` | repository root | `V3 execution control OK: 13 roadmap items, current=Stage B/B-6 semantic review` | 0 |
| `python3 scripts/verify_v3_stage_packet.py` | repository root | `V3 stage packet OK: 3 workpacks, status=offline_corrective_required` | 0 |
| `git diff --check` | repository root | no output | 0 |

The Runtime suite count moved from the previously recorded 1365 passed / 3
skipped to **1383 passed / 3 skipped**; the delta is the corrected B6AC file
(+2) and the new B6AD file (+16). The Stage B offline gate output is **6
isolated Runtime API assertions + 993 main assertions = 999 in total**. This
workpack contributes **7 Node cases (+5 in `b6_seek_closure.node-test.mjs`,
+2 in `b6_review_bundle.node-test.mjs`)**. Codex's parallel workflow tests
are Python tests and do not contribute to either Node phase. Historical
single-phase counts must not be compared with this combined total as though
they were the same denominator; no additional count delta is attributed here.

No suite was re-run for a second receipt. The two verifiers and `git diff
--check` were executed again at the end of the workpack because Codex added a
bounded `offline_design_required` workflow validation and design documentation
in parallel; those additions were **not edited or reverted** by this corrective.

---

## 3. Case-to-owner mapping

| Required case (plan §Required Tests) | Owner exercised | Test |
|---|---|---|
| Available uncited frame — semantic validation accepts without modifying citations | `quality.validate_grounded_comprehension` / `_prepare_candidate` | `test_b6ad1_an_available_uncited_frame_does_not_block_the_validation`, `test_b6ad1_the_published_derivative_keeps_the_provider_citations`, `test_a_visual_catalogue_does_not_constrain_the_semantic_citations` |
| Available uncited frame — capture selects the real in-window PNG | `review_capture.buildSeekMap` + `captureReviewBundle` | `B6 seekcls 14`, `B6 seekcls 16` |
| Sparse catalogue / chapters exceed the frame count — semantics not rejected for availability | `validate_grounded_comprehension` | `test_b6ad2_chapters_beyond_the_frame_count_are_not_rejected`, `test_b6ad2_a_sparse_catalogue_without_any_frame_remains_supported` |
| Sparse catalogue — capture still fails closed | `review_capture.buildSeekMap` / `captureReviewBundle` | `B6 seekcls 17` |
| Genuine temporal error — repeated / non-increasing anchors | adapter pre-enforcement + validator | `test_b6ad3_non_increasing_anchors_are_still_refused`, `test_a_genuine_temporal_error_is_still_fatal` |
| Genuine temporal error — absent required boundary | adapter pre-enforcement | `test_b6ad3_an_absent_boundary_evidence_is_still_refused` |
| Unknown ID / empty IDs / invalid shape remain fatal | `quality._ids`, `_prepare_candidate` | `test_b6ad4_an_unknown_evidence_id_remains_fatal`, `test_b6ad4_an_empty_evidence_id_array_remains_fatal`, `test_b6ad4_an_invalid_candidate_shape_remains_fatal` |
| Text-only catalogue | validator | `test_b6ad5_a_text_only_catalogue_remains_supported`, `test_text_only_candidate_remains_supported` |
| Instantaneous frame — another cited interval satisfies the overlap rule | validator (pre-existing interval rule) | `test_b6ad5_an_instantaneous_frame_alone_fails_the_interval_overlap` |
| Last frame — start and end stay distinct; a frame that ends at the span end is accepted | validator | `test_b6ad5_a_frame_that_ends_at_the_span_end_is_accepted` |
| Half-open capture boundary stays exact | `review_capture.buildSeekMap` | `B6 seekcls 15` |
| OCR and frame share a timestamp — no duty to cite both | validator | `test_b6ad6_an_ocr_and_a_frame_at_the_same_timestamp_need_not_be_cited_together` |
| Initial production loop — no regeneration for a frame citation | `synthesis.MiniMaxGroundedSynthesisProvider.synthesize_v2` (+ `_enforce_candidate`) | `test_b6ad7_the_initial_route_does_not_regenerate_for_a_frame_citation`, `test_b6ad7_the_enforcement_owner_never_rewrites_the_candidate` |
| Repair production loop — no regeneration for a frame citation | `synthesis.repair_v2` (+ `_enforce_candidate`) | `test_b6ad7_the_repair_route_does_not_regenerate_for_a_frame_citation` |
| Wrong screenshot / seek mutation — out-of-window frame and mismatched seek refused | `review_bundle.validateReviewBundle` (independent validator) | `B6 display: a representative OUTSIDE its chapter window is refused`, `B6 display: a seek target that differs from its representative is refused` |
| Missing PNG vs catalog record — a record alone never proves closure | `review_capture.captureReviewBundle` | `B6 seekcls 18` |
| The removed owner is gone; the contract states no frame duty | module surface + `diagnostics.candidate_contract_requirements` | `test_the_product_side_frame_predicate_is_gone`, `test_the_candidate_contract_no_longer_states_a_frame_citation_rule` |

Only the Provider/network boundary is faked (an `httpx.MockTransport` in front
of the REAL production adapter); no validator and no enforcement owner is
mocked.

---

## 4. Behaviour and scope statement

* **Unchanged:** public API, frozen schema, every FailureCode, the review
  protocol, the frozen thresholds (2..12 chapters, brief/claim text ranges,
  balance thresholds), the eight shared Provider requests, the six-source
  denominator, the upload boundaries, the request budget, the registry, the
  authorization model and the independent semantic review.
* **Deliberately changed:** the B6AC *internal acceptance restriction* is
  removed. The product again accepts a candidate whose chapters cite no frame,
  which is the earlier semantic contract. This is **not** "all behaviour
  unchanged" and it is recorded as a deliberate contract restoration.
* **Not weakened:** the capture gate stays stricter than semantic publication.
  A chapter without a real in-window PNG-backed frame, a representative outside
  its window, a seek target that differs from its representative and a declared
  but uncaptured PNG all remain refused with the existing stable codes.
* **Not added:** no alternative product-level sampled-frame acceptance gate, no
  sampling architecture, no chapter-aware capture, no local semantic rewriting,
  no frame ids injected into chapters, no boundary moved, no chapter merged or
  split.

---

## 5. Privacy and cleanup facts

* **Zero REAL candidate or external actions in this workpack**: no real BVID
  run, no real Provider request, no real Cookie read, no real Chrome launch,
  no real media processing or download, no candidate entrypoint
  (`prepare_candidate.mjs`), no authorization consumed or issued, no blind
  review, no sentinel, no B-7, no Stage C. The Stage B offline gate DOES drive
  the REAL runner and the REAL sequencer against synthetic boundaries
  (synthetic catalogue, synthetic PNG bytes, mock Provider transport); those
  are owned local offline tests, not candidate or external actions.
* No existing evidence, authorization or execution-control file was created,
  edited or removed. The new repository files of this workpack are
  `services/local-runtime/tests/test_v3_gc_b6ad_representation_coverage.py`
  and this report; the B6AC test file was rewritten in place (it already
  existed in the worktree).
* The disposable mutation copy `/tmp/gc-b6ad-regress` (runtime package + tests,
  with the B6AC predicate restored for the mutation proof) was deleted and its
  absence verified.
* The temporary suite log `/tmp/gc-b6ad-offline-suite.log` was deleted after
  the summary was captured.
* The new tests carry synthetic fixture content: synthetic evidence TEXTS,
  synthetic evidence identifiers, synthetic PNG bytes and mock Provider
  response bodies, with the Provider transport mocked. What they do **not**
  carry is any REAL secret, credential, private path, private media, real
  Provider response or real run identifier; no real request or response data of
  any run is embedded, copied or asserted.
* The repository worktree keeps its pre-existing dirty state; nothing was
  restored from a historical snapshot file (the snapshot was used only as a
  byte-comparison oracle).

---

## 6. Known limitations and incomplete checks

1. **The Runtime suite exit code was not captured separately.** The command was
   `… | tail -15`, so the pipeline status is `tail`'s. The receipt is the pytest
   summary `1383 passed, 3 skipped, 55 warnings in 1694.57s`, which contains
   no failure and no error; a pytest run with failures or errors cannot
   produce that summary. The suite was **not** re-run to obtain a second
   receipt. The consolidated Stage B gate was run without a pipe and its
   `EXIT=0` was captured explicitly.
2. **The retained Codex reproduction script**
   `…/gc-b6ad-offline-diagnostic-2026-11-04/03-codex-reproduction.py` imports
   the removed predicate and therefore no longer executes against the corrected
   product. It is historical evidence of the pre-correction defect; it was
   **not** modified, and it is expected to be non-runnable now.
3. **No real candidate was run and none was implied.** The child-06 run stays
   consumed and machine-negative; this corrective does not reinterpret it and
   does not predict the machine gate of a future child. The standing
   authorization stays active, but the spent child cannot be reused and a new
   one-use child is derived only after the GC-B6AE design/contract checkpoint
   and the implementation checkpoint have both passed.
4. **Sparse sampling is NOT solved.** The product still samples at most the
   PRD-capped number of frames per task while a legal candidate may have 2..12
   chapters. A chapter whose window holds no PNG-backed frame is an honest
   machine-negative (`B6_CAPTURE_SEEK_UNCLOSED`-class) — never a borrowed
   neighbouring frame and never a hidden chapter. A later product design must
   consider chapter-aware local screenshots, media lifetime, task/revision/
   catalog binding, request-budget effects, retention and cloud-upload
   separation before any implementation; this corrective introduces none of
   that architecture.
5. **The causal classification of the child-06 terminal code is out of scope
   here.** The removal restores the semantic contract, but the mapping of a
   `V352_SYNTHESIS_*` refusal to the Provider-plane `V3510B_PROVIDER_RESPONSE_INVALID`
   is unchanged and was not touched by this workpack.
6. **Tooling note:** no `apply_patch` binary exists in this environment
   (`command -v apply_patch` → not found), so the manual edits were applied
   with the harness exact-string replacement tool (patch semantics, minimal
   hunks, no whole-file restore).
7. **Fixture hygiene:** the shared B6 bundle fixture still contains one
   PNG-backed frame per chapter, because the *capture* oracle needs an
   in-window frame to close. The new GC-B6AD cases add the sparse shapes
   explicitly instead of relying on the shared fixture's geometry.
8. **Codex's parallel additions** (bounded `offline_design_required` workflow
   validation, 17 tests passing, plus design documentation) were left untouched
   and are not reverted by this corrective; the two verifiers and
   `git diff --check` were re-run after them and pass.

---

## 7. Coordinate note

B-6 remains incomplete. The GC-B6AC semantic NO-GO, the child-06 machine
negative and the consumed child are unchanged history.

* **Authorization:** the standing authorization remains ACTIVE
  (`active_until_stage_c_complete_or_user_revocation`). The spent child
  `authorization-stageb-20261103T190349Z-06` and its run
  `gc-b6b-20261103T190349Z` cannot be reused. A fresh one-use child is derived
  only AFTER the design/contract checkpoint and the implementation checkpoint
  have both passed — never from this checkpoint alone.
* **Next step: GC-B6AE, an OFFLINE PRODUCT DESIGN gate — not a fresh
  candidate.** It is owned by Codex, its entrypoint is
  `docs/active/project/design/gc-b6-next-visual-coverage-design-gate.md`, and
  it carries `visibleActionAllowed: false`,
  `implementationAllowed: false`, `semanticReviewAllowed: false`. Its scope is
  read-only product architecture and contract/security design. For that gate
  `scripts/stage_b_b5_3/prepare_candidate.mjs`, `sequencer.mjs` and
  `run_one_bvid.mjs` remain forbidden entrypoints.
* **Current coordinate** (`docs/active/project/design/v3-execution-control.json`):
  checkpoint `GC-B6AD CODEX CORRECTIVE PASS / GC-B6AE DESIGN REQUIRED`, state
  `offline_design_required`, last passed gate GC-B6AD — Runtime 1383 passed /
  3 skipped, Stage B 6 isolated + 993 main passed (exit 0), workflow 17
  passed.

`GC-B6AD CODEX CORRECTIVE PASS / GC-B6AE DESIGN REQUIRED`
