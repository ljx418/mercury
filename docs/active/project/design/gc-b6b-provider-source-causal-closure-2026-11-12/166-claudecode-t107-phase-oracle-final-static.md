# T107 Remaining Actual Phase-Oracle Misbinding: ONE Test Path

Your actual163 return msg_9c60c1041eaa and original idle are observed. No dynamic
test was run. Production and other source bytes remain held. This is NOT new
feature scope: it finishes the SAME independently required162/163 D/E obligations
that the current actual code still does not establish. Read165/167/current gate.
Only SAME original logical80656c7b/terminal77f700be/incarnation147d07d4, ONE Task.

ONLY writable: services/local-runtime/tests/test_v3_b6b_source_producer_closure.py
Verify its167 BEFORE and all protected167 hashes before edits. In particular do
NOT modify the fixture, selected-download test, production selector, proof owners,
guards, contracts or helpers. Static apply_patch and standard AST only, NO tests/
imports/native/DATA/claim/live. No self-activation or self-acceptance.

## E1: Fix The Known Contradiction Without Weakening Isolation

In test_spc_the_mixed_representations_serve_and_prove_the_supported_variant:
the test correctly asserts downloadCallsBeforeVisual=0, AfterVisual=1,
visualUseServedFromCache=False, before.entryPresent=False, after=True. Immediately
afterwards it INCORRECTLY requires cacheContentUnchanged, cacheEntryGenerationUnchanged,
cacheExpiryUnchanged and proofIdentityUnchanged true. The actual fixture6900+ sets
these four fields by comparing cache BEFORE the FIRST visual download against
cache AFTER it. An absent cache cannot have the nonempty after generation/digest.
These are not second-source isolation facts and requiring true is contradictory.

Replace those FOUR wrong phase assertions with the ACTUAL existing second-source
isolation evidence: require controlCacheUnchangedAfterOtherSource is True and
explicitly compare composition['controlAfterOtherSource'] to composition['after']
for nonempty contentSha256, nonnull entryGeneration, expiresAt and
proofAcquisitionRecordId. Require both dictionaries and fields to be present so
missing==missing cannot pass. Preserve 0->1 / cache absent->present / NOT cache hit.

## E2: Reconcile Observed Phases, Not Two Independent Magic Counts

Fixture already captures otherSourceDelta around the real second-source call,
with servedMediaVariants, ownerEventDelta, downloadCalls. Test currently only
checks a truthy event map then hardcodes global length2/count32=2. Complete the
actual reconciliation using existing fields, no fixture edits needed:

- Require primarySnapshot.downloadCalls == 1. Require primary event map
  network_media_variant == {'32': 1}, second delta map likewise exactly {'32': 1}.
- Require global served rows == immutable primary rows + independently observed
  second delta rows (not only lengths), and actual global per-variant counts equal
  the arithmetic sum of both phase maps. Keep exact one fetch per phase, no >=1.
- Bind delta.downloadCalls to otherSource.downloadCallsForOtherSource plus
  otherSource.downloadCallsForOtherVisual (actual helper keys), and global
  boundaryProbes.downloadCalls to primarySnapshot.downloadCalls + delta count.
  Require actual second acquisition/materialize success and its own nonempty
  cacheAfterVisual digest/generation; bind delta served digest to the actual
  authored video representation used by this fixture. Do NOT equate a served
  elementary representation digest to a remuxed cache-file digest: these are
  different byte domains. Preserve primary authored digest != unsupportedVideo.
- Keep actual primary source/cache nonempty SHA and nonnull generation equality,
  all five producer stages, genuine native finality and pre-mutation workspace
  generation/catalog equality. Do not remove destructive negatives or invent reuse.

## D: Explicit Facts, Not Missing Defaults Or Truthy Refusal Status

In the same file's two early-refusal tests, complete already-required162/163 D:
require key presence/type for servedMediaVariants and workspace before testing
their empty/unbound values; require real materializeRefusal dict with integer
non-2xx status and nonempty stable code, and bind that status to the actually
recorded materialize-visual stage. If exact frozen code can be derived from the
owner, assert it; otherwise disclose uncertainty without inventing an expected
code. Missing dict defaults or a successful truthy HTTP200 must not satisfy a
refusal oracle. Keep required actual producer record/native child report/pread
restoration and genuine source absence/workspace-generated source_unqualified.
Do not loosen five-stage semantics or relabel subtitle success as video fetch.

## Return

Use the SAME supplied apply_patch executable from163. Standard Python AST only,
no target imports/bytecode/tests/native/guard/network/credentials/Provider/browser/
media/grant/live/agents/docs/memory/control/config/git writes. Return ONE BEFORE/
AFTER hash/bytes and protected matches, AST result, exact corrections and residual
gaps; then hold source idle. Coordinator freezes fresh source and separately
admits new inputs/claim/Q0-02. This is no dynamic PASS, no new visible candidate,
no old Q0 retry, no B6/B7/C PASS. NEW429 STOP/no reroute/PRODUCT takeover.
Nov18 cap/deletion receipts and all prior negatives/static errors stay retained.
