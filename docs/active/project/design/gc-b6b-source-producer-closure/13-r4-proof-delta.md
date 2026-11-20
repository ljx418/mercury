# Existing R4 Proof Delta

Status: one-file edit and complete F1 passed; R4 dynamically closed by both
noncontributor reviewers. Exact cleanup and final bounded I1 remain pending.
This closes one existing final-I1 finding, not a new production workpack.

## Actual Final Review

Correct complete verification is now F4-02:2345 passed/three skipped,
original/wrapper0/0; F5-03:isolated6/main1493 passed, no skipped Node cases,
original/wrapper0/0, actual readiness, stable assets and closed groups. The
post-F5 comparison checks2140 captured entries plus new-entry discovery in the
declared roots: no drift/new files. These are technical results, not final I1.

Planck01a1c2e5-8d9b-7260-a8de-77cab3338b46 found one existing R4 Major:
test_spc_a_linked_ancestor_refuses_the_write_and_changes_nothing creates an
unbound trace. C1 correctly rejects it at record admission, before the path
boundary. Therefore its old unchanged-outside assertions do not prove that
boundary. No new production defect was found. McClintock's earlier technical
readiness does not override this concrete counterexample.

## Exact Proposed Correction

ClaudeCode may change only the existing linked-ancestor test and its local
malformed-ID/positive-control assertions in:
services/local-runtime/tests/test_v3_b6b_source_producer_closure.py.
All other eight packet files and all tools remain unchanged.

- Bind a valid acquisition/source tuple using the same existing fixture values
  and production bind_owner_tuple owner as the established cold writer positive.
- Assert production record_is_admissible(trace.snapshot()) is true before the
  actual linked-path persistence. Do not mock admission, persist or path owners.
- Preserve the actual link refusal, empty external directory, unchanged sentinel
  and no-escaped-artifact checks.
- Bind otherwise-valid acquisition/source values for malformed-task cases, so
  their nonfatal refusal is specifically canonical-task admission, not missing
  identity. Do not claim those intentionally invalid inputs reach filesystem I/O.
- Remove only the test's own link, then use the SAME original admissible trace
  and owned root to prove successful actual persistence and production reread.
  External bytes still stay unchanged. This makes link presence causal without
  substituting a different trace or a mocked writer.

No production/schema/threshold/owner/guard change is authorized. No new matrix,
directory search, unrelated fixture refactor or original75-duty reopen.

## Proposed Impact-Based Verification Amendment

Revision1.3 would expressly permit composition of unchanged production baseline
full gates with a test-only proof delta, after independent review. Never claim
the full suites were rerun on the changed test snapshot.

After the one-file edit, hold source, capture snapshot03 and obtain independent
exact delta review before execution. Then rerun the ORIGINAL complete F1 command
(three files, total1800, explicit Python off, unchanged isolated wrapper, fresh
focus-python-19). All existing52 cases remain in scope; do not replace this with
one selected case. Preserve true exits, before/after source/tool comparisons and
owned cleanup. A changed case count must be explained, not treated as progress.

The completed F4/F5 on snapshot02 remain the complete baseline for unchanged
product and tools. Only this test file changes; its corrected downstream proof
and all F1 cases run on snapshot03. This is not a product acceptance threshold
waiver, removed test, silent source drift or a single full-suite claim on03.
Any production/tool/other test change invalidates this narrow reuse decision and
requires a fresh relevant impact decision before execution.

After actual F1 success and exact cleanup, the same noncontributor reviewers
recheck the R4 delta and combined evidence for final bounded private diagnostic
readiness only. T2 positive, historical first cause and all downstream product
gates remain open. No live action or new authorization follows automatically.

## Activation And Ownership

Planck01a1c2ee-3510-7402-b68b-e5102eaddb31 and
McClintock01a1c2ee-3549-7660-963a-53d11b316f9b independently accepted the
proof-only correction and explicit baseline-plus-delta composition. Original00
and all full-gate receipts remain unchanged; this is a disclosed verification
plan amendment, not a product/security waiver.

Codex activates only the one existing test-file edit above for the original
ClaudeCode CLI. No tests or other writes in that turn. Return exact changed
function/diff and current hash, then hold. Codex captures snapshot03 and obtains
the exact independent delta review; only then can the original complete F1 be
activated for Codex verification-only operation. This is internal coordination,
not a new user-authorization stop or a separate product phase.

The original writer has now completed exactly that test edit and returned idle.
Snapshot03 was captured BEFORE any new test execution; digest
8d493d27dee39a13fd18eaa2b54511377382500fbf6dcfed1317a9b1826237f9.
Only the named test differs, SHA256
055e3d7bdf4890e37c79b3115e2f85480042bfc6b1ba9ff163f7e5884aa5ad22;
the other eight files and all private tools remain unchanged. Exact static
reviews01a1c2f4-fc98-7d72-906d-532e4b29bac7 and
01a1c2f4-fcba-7613-82f6-07ffba5d285d are READY for the original complete F1.
The2140-entry pre-F1 comparison uses one explicit test-hash override from03;
no other drift. Codex completed the original complete F1 as focus-python-19:
52 passed,239.66 seconds, original/wrapper0/0, explicit Python off, all actual
preparation/main groups closed and proven empty. Log SHA256
3b56748d7dc4510f8408e7da2f219aa9cea83f0c6f85f9ae6a02de655992edca;
raw receipt SHA256
01a9159352ddc0bd9c2d1b56a96bbf4978ca2c4ba3d5d344e82d7ce3277311cf.
Post-F1 independent input comparison reports2140 entries unchanged against the
explicit03 override and no new files in the declared source/test roots.
Planck01a1c2fe-29d8-7210-93f5-3d288ac58d7c and
McClintock01a1c2fe-2a0f-7b40-9321-b3877db53ecb closed the existing R4 proof
finding dynamically. All source/test/tool writes AND tests are now closed.
Final bounded I1 still requires actual exact cleanup and independent signature.

The exact46-root cleanup preserves complete cleanup-time owned trees privately
using no-dereference tar archives and successful full archive comparisons before
removal, with original deadlines and top-level raw receipts/logs unchanged.
The preparation-refused focus-node-01 never started its main command and never
had run.log (raw receipt logSha256=null/logBytes0); preserve that absence rather
than manufacturing a log or marking its main group started/clean. Initial
cleanup prevalidation stopped on this absence before creating archives or
removing anything; the corrected validation permits only that proven exception.
Neither archive migration nor the separate user-requested key verification
changes product acceptance, T2 OPEN or any spent live authorization.
