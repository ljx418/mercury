# Risk-Based Human Preview Admission

Date: 2026-12-02
Coordinate: V3 / V3-5.10 / Stage C / H-PREVIEW
Owner: Codex project lead
Authority: USER message on 2026-12-02 authorizing removal of the corresponding qualification check and delegating development/workspace authority to Codex.
Status: policy amendment recorded; core admission evidence and a fresh bounded preview operation are still required.

## Decision

Remove the consolidated 411-module L0-L2 qualification matrix as a blanket
precondition to a bounded human-feedback preview. Preserve the matrix and all
historical outcomes exactly. This decision does not convert failed, incomplete,
invalid, or unrun checks to PASS and does not waive any formal release gate.

The amendment applies only to scheduling a feedback preview. It does not itself
authorize or execute a live browser, Provider, Cookie, video, download, graph, or
media operation. Existing scoped authorizations remain bounded and spent
operations remain spent.

## Non-Waivable Admission Checks

Before a fresh feedback preview can be admitted, the coordinator must verify:

1. Exact current source and build identity, with no unreviewed drift.
2. Passing focused L0/L1 checks for the previewed path: source/task/revision
   binding, summary/chapters publication, same-task evidence/seek, and current
   workspace navigation. Actual media input must be provenance-bound to the
   transcript/summary/publication. If the operation uses S5 model inference that
   has not been qualified, that path stays unqualified and the output is not
   presented as verified model quality.
3. Passing privacy, authorization, request-budget, cancellation, and owned
   process/profile/root cleanup boundaries.
4. No known broken normal user path, source identity defect, secret/raw-media
   exposure, unauthorized action, data-loss risk, or cleanup defect.
5. A fresh run identity, bounded deadline, explicit operation scope, and named
   cleanup owner. No operation is retried or expanded by this amendment.

If any non-core L2 check is failed or unrun, its status remains `FAIL` or
`NOT_RUN`; the preview handout may classify it `RISK_ACCEPTED` only with causal
evidence, user-visible impact, mitigation/rollback, and a named owner. Core-path
failures cannot be risk-accepted to start the preview.

## Preserved Qualification Facts

The latest consolidated run remains as recorded in
`242-consolidated-qualification-resume-result-2026-12-02.md`:

- Frontend: typecheck, 102 files / 1026 Vitest tests, production build and E2E
  build passed for that pinned run.
- Other applicable Node: 22 modules passed. Other Python: fresh-root run passed
  405 tests plus 123 subtests.
- Runtime: authoritative full run recorded 1433 passed, 1 failed, 1 skipped;
  it is not relabeled PASS. The specific catalog bijection owner was subsequently
  corrected and its fresh focused test passed 1/1.
- Harness: 1821 tests, 1795 passed and 26 failed/incomplete. The 26 are retained;
  they were attributed to missing qualification environment plus one synthetic
  Chromium SIGTRAP. The consumed one-shot is not repeated.
- Three L3 modules and real interaction/private-recorder checks remain
  `NOT_RUN`. No live action or semantic review occurred in that batch.

These facts are not a substitute for current focused checks if their source/build
pins changed. Verify hashes before reuse.

## Current Focused Admission Evidence

Recorded after the USER's policy authorization, without any live action:

- All 9 preview-package source pins match the current workspace.
- Stage B development selector: 14 selected modules, 82 deferred; 201 tests
  passed, 0 failed. Runner reported `DEVELOPMENT L0/L1 PASSED (NOT FULL ACCEPTANCE)`.
- Frontend targeted current core: 9 Vitest files, 85 tests passed, 0 failed.
- `npm run typecheck`: exit 0.
- `npm run build:e2e`: exit 0; 99-file unpacked artifact aggregate SHA-256
  `2a7747a9618f08d5312c67e835b060e550af288f75ba545ee21cdb5613e1f28a`;
  `background.js` SHA-256 `4244ab733c692fc53a5b02c97b950f86419f89e6662c5e00f3cdc221a24e9bbf`.
  Build emitted the existing >500 kB chunk advisory; build completed successfully.
- Execution-control and Stage Packet validators passed; their focused governance
  regression set passed 56/56; `git diff --check` passed.
- The S5 model files at the cataloged project asset path match all three declared
  byte lengths and SHA-256 values. This proves asset identity only: **no model
  inference or S5 qualification was run**.
- The future preview must prove actual-media-to-derived-content provenance in its
  own fresh run. Byte identity does not qualify the inference path.
- Independent review judged the Runtime full-suite failure to be corrected by the
  subsequent exact owner test (1/1 under the original carrier and verified guard),
  sufficient for bounded feedback-preview risk disposition but not for rewriting
  the original full-suite result.

No Cookie, key, Provider, video, real browser, graph, download, or media task was
used by these focused checks. The already-consumed synthetic Chromium one-shot
remains `NOT_RUN` in this continuation.

## Still Required Before Formal Release

The full applicable regression matrix, formal B6/B7 and independent host/semantic
review, Stage C exit criteria, Stage D/E, V3-6, V3-7 and closeout remain open.
This amendment does not claim Stage B, Stage C or V3 PASS.

## Next Execution

Codex prepares a fresh bounded `full_primary_core_secondary` operation under the
USER's existing Option B scope (order 5 primary, order 6 secondary; primary
graph maximum 1; primary synthesis+graph shared maximum 8; secondary core family
maximum 8 with graph 0; retry 0). A non-contributing reviewer must review the
exact source/build/operation plan before control can permit activation. Current
execution-control still forbids visible actions; this record alone cannot launch
anything. Existing full-matrix failures and NOT_RUN items must accompany the
eventual preview handout. No child agent may perform live work unless the
operation's own current control explicitly permits it.
