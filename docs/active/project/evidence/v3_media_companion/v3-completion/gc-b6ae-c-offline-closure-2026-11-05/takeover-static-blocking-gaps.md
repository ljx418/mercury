# GC-B6AE-C: bounded static coverage blockers

Contributor observation, 2026-11-05. NOT final independent I1. No tests,
decoder, ffmpeg, browser, Provider or external actions were executed. Only
this new note is written. Existing index, code, tests and historical evidence
are unchanged by this task. Main's serial matrix must remain undisturbed.

These are five missing-code/assertion groups, not a repetition of generic
UNVERIFIED execution status. Source line numbers are read-time observations
in an active worktree. Static control-flow conclusions below have not been
confirmed by a newly executed mutation. No all-75 acceptance claim is made.

## 1. Major: disk reader does not rederive acceptance facts

Original duties: acceptance/A05, A06, A12, A15; D0/T20; ENCODING DAG steps
4-7 and Closure/Public Derivation.

Production: `scripts/stage_b_b5_3/lib/display_capture.mjs:877`
(`readDisplayBundle`). It verifies bytes against the caller-editable outer
inventory, parses seven JSON documents, checks only receipt.status=captured,
then returns stored counts/digests/closure at lines 974-976. It does not call
`recomputeClosure`, reconstruct the capture manifest, recompute its H digest,
review-binding/bundle/seek digests, or fully decode PNGs during this reread.
`lib/public_evidence.mjs:429` calls this reader; line 439 treats captured plus
order/BVID equality as validation and copies the receipt values.

Existing case: `b6ae_c_vertical_slice.node-test.mjs:214`,
`the real route -> capture -> complete re-read -> publisher slice`.
Its second negative repairs hashes after changing the review-binding task;
line 652 explicitly expects the disk reader to accept that internally
inconsistent binding. The publisher then rejects the task/machine mismatch.
That is useful publisher coverage, NOT independent semantic reader closure.

Minimal action: from a production-published bundle, mutate an operation fact
or PNG/seek/catalog value, repair the complete DAG and outer inventory using
an independent test encoder, and require refusal at the reader AND publisher.
Also falsify one stored receipt count/digest while repairing its outer hash;
the reader must compare derived values, not simply return the stored values.
Do not rely only on a wrong task, since the publisher already catches that.

## 2. Major: semantic and catalog predicates omit required comparisons

Original duties: acceptance/A03, A04, A06, A12; product/PROJECTION-01..03;
D0/T01 and T20; ENCODING original D/C/receipt algorithms.

Production: `lib/display_capture.mjs:757` (`catalogClosed`) validates record
shape plus the catalog tuple digest. It does not recompute each text content
hash or validate derivative citation resolution/catalog completeness.
At line 791, `semanticBytesClosed` checks the derivative version, receipt and
quality object presence, and only brief.text and quality.status parity with
the projection. It does not compare raw artifact SHA to Binding.derivativeSha256,
recompute the original receipt digest, validate the original V2.1 semantic
oracle, or compare claims/chapters/regions and their ordered citations.
The prepared child, `lib/python/schema_validate.py:283`, performs JSON Schema
validation, not these binary/semantic algorithms. Artifact bytes are base64
inside that transport; schema success cannot supply the missing comparisons.

Existing cases: `b6ae_c_t01_composition.node-test.mjs:118`,
`the original semantic bytes survive the display generation (${chapterCount} chapters)`,
has real positive preservation assertions. `b6ae_display_capture.node-test.mjs:288`,
`the capture writes the COMPLETE v2 bundle and proves the pixels`, checks
positive closure. Neither supplies the following v2 capture/reader negatives.

Minimal actions: (a) append legal JSON whitespace to artifact bytes while
retaining the original Binding derivative hash; (b) alter a receipt value
without changing brief/quality; (c) change evidence.text while retaining its
contentSha256/catalog digest; (d) alter a projection claim or citation while
preserving brief.text and quality.status. Require specific semantic refusal,
no captured bundle/authority, and no public success. The runner's upstream
text-hash check at `run_one_bvid.mjs:2710` does not validate a later disk reread.

## 3. Major: nine-predicate negative coverage is not a production mutation matrix

Original duties: acceptance/A07..A13, product/MANIFEST-01/02, FRAME-01,
TIME-01..03; D0/T17/T20; ENCODING nine independent closure predicates.

Existing case: `b6ae_display_v2.node-test.mjs:333`,
`the capture receipt requires all nine closure predicates`, supplies booleans
directly to `buildCaptureReceipt` and flips ONLY cleanupClosed. This proves
the receipt builder's conjunction, not the predicates' derivation.
`b6ae_c_t22_negative.node-test.mjs:32`,
`all four real negative inputs refuse publication before synthetic review/sentinel evaluation`,
adds a real cleanupState=failed capture refusal at lines 174-184. Preserve it.
It does not establish the other predicate-specific semantic mutations.

| Predicate | Concrete missing mutation/assertion or code comparison |
| --- | --- |
| identityClosed | Change authorityEpoch/raw source digest consistently inside bundle objects but not the authoritative product snapshot. Producer line 734 checks selected truthy/identity fields, not a complete fresh Binding comparison. Test must distinguish full identity closure from task/BVID-only matching. |
| catalogClosed | Change a record's text without its content hash; remove an uncited original record and repair catalog-related hashes. Check normalized content and completeness, not tuple-hash self-consistency alone. |
| thumbnailsClosed | Supply a semantic PNG with valid structure/CRC but corrupt compressed pixels. Lines 313 and 770 use isStrictPng plus header dimensions/presence; `review_bundle.mjs:222` checks chunks/CRC but does not inflate. Require bounded full semantic-thumbnail decode, preserving the existing ancillary allowlist. |
| seekClosed | Reorder chapter evidenceIds or alter original chapter windows/IDs coherently with the new manifest while leaving the derivative unchanged; separately change decodedPts/requestedTarget without changing timelineTime. Line 778 does not compare derivative chapters or prove the PTS affine equation/midpoint formula. |
| semanticBytesClosed | Raw-byte/receipt/projection mutations in group 2. Presence of receipt/quality and equal brief.text do not close original D/C/receipt semantics. |
| displayManifestClosed | Set nonnull sourceEvidenceId to an unknown or wrong-kind catalog reference, retaining valid shapes/hashes. Line 810 checks policy/mapping presence and frame fields, not this catalog provenance or full mapping-to-frame consistency. |
| displayPixelsClosed | Existing producer negative `b6ae_display_capture.node-test.mjs:366`, `the capture refuses a frame whose pixels do not match`, is real coverage. Add POST-CAPTURE PNG mutation with repaired outer hashes; the disk reader must redo bounded decode and manifest pixel comparison. Do not report this predicate wholly untested. |
| generationClosed | Move/revoke the semantic/display head AFTER the last frame fetch and BEFORE source completion. Line 843 compares an in-memory operation state/generation/hash, not fresh before/after authority. Runner line 2678 reads workspace before capture, but the inspected v2 capture block has no matching final workspace fence. |
| cleanupClosed | Keep committed/cleanup=complete/failureCode=null but set counters.elapsedMs=120001. Line 854 omits the frozen successful-operation <=120000 check; product definitions allow larger elapsed values for failed work. Test restored cleanup after recorded failure separately using actual durable history, not an invented schema field. |

Minimal action: exercise invalid underlying facts at the production capture
entry and again after a repaired disk rewrite. For each predicate assert the
existing stable refusal, absent successful receipt/bundle, and no authority or
publication promotion. A helper-level false flag alone cannot close this row.
Some mutations may fail at an earlier valid guard; assert that concrete guard
instead of requiring a fabricated per-predicate error code or new schema field.

## 4. Major: exact filesystem inventory authority is incomplete

Original duties: acceptance/A05, A12; D0/T20; ENCODING private payload/layout
and outer inventory rules.

Production: `lib/display_capture.mjs:909` parses inventory into a Map after
trimming, so duplicate names/order/final-LF spelling are not validated.
The walk at line 919 classifies directories versus everything else, then
line 939 follows files with readFileSync: no regular-file/link-count/symlink
policy is enforced at that reread. It also never requires the complete frozen
payload set: the required JSON loop at line 944 omits artifact.json,
semantic-projection.json and evidence.jsonl. Matching an edited outer inventory
is not matching the frozen payload/capture-manifest authority.

Existing cases: `b6ae_display_capture.node-test.mjs:418`,
`the capture root must be a private directory outside the repository`, checks
the root, not payload substitutions. T22's removed PNG at lines 129-141 leaves
the original inventory, so it proves missing-listed-file rejection only.

Minimal actions: remove artifact.json AND its outer inventory line while
leaving capture-manifest.json inconsistent; add a raw attachment AND list it;
replace a payload with a same-byte symlink/hardlink under owned test roots;
duplicate/reorder an inventory entry or remove its final LF. Require explicit
reader refusal, including after every relevant digest is repaired. Reuse the
existing production reader; do not create another inventory authority.

## 5. Required assertion gap: independent acceptance hash vectors are partial

Original duty: acceptance/A06; ENCODING C, B, H and DAG steps 1-7.

Existing case: `b6ae_c_closure.node-test.mjs:57`,
`the capture commits to the frozen hash DAG`, computes expected values using
production acceptanceHash at lines 78/84/90/96. A domain/NUL/canonicalization
defect shared by producer and expected calculation can therefore pass.
`b6ae_display_v2.node-test.mjs:382`, `the review binding uses its own domain`,
only asserts a 64-hex shape and even uses a non-schema binding object.

Important correction to a blanket gap claim: the COMPLETE bundle case at
`b6ae_display_capture.node-test.mjs:350` manually constructs the review-binding
prefix + NUL + written bytes and hashes with node:crypto. This IS independent
of production acceptanceHash for that label. The product seek digest also has
an existing fixed golden vector at `b6ae_display_v2.node-test.mjs:370`.
Neither proves the remaining three acceptance H labels or independent C.

Minimal action: add fixed canonical UTF8 byte strings and externally calculated
SHA256 literals for ALL FOUR exact acceptance labels: seek-map/v2,
capture-manifest/v2, review-binding/v2, review-bundle/v2. Expected bytes/digests
must not call production canonicalBytes/acceptanceHash/derived digest helpers.
Include wrong NUL/backslash-zero, accidental LF, wrong label, reordered keys,
array order, control escapes and Unicode scalar vectors. Test the bundle
preimage contains ONLY the two predecessor digests, not a receipt/later node.
Keep manifest SHA unprefixed and the product seek LF domain distinct.

Add v2-entry vectors/mutations for unchanged raw D bytes, catalog tuple ordering,
ECMAScript whitespace (including U+0085, which must NOT be treated as JS
whitespace), original finite-domain receipt hashing, and raw rubric/prompt bytes.
The v1 catalog case `b6_review_bundle.node-test.mjs:439` uses production
normalizeEvidenceText/evidenceCatalogSha256 and is adjacent regression coverage,
not an independent v2 algorithm vector. Do not invoke a v1 whole-bundle reader
on v2 to fill this gap.

## Handoff

Suggested order for main after its current serial matrix: reader revalidation
and exact-layout owner first, then producer semantic/closure comparisons,
then the independently authored hash and per-predicate negative matrix. These
are original duties, not new thresholds, contracts or another corrective gate.
All proposed mutations above are recommendations, NOT existing executed test
names. No implementation permission or new external authorization is granted.

Coordinate: V3 / V3-5.10 / Stage B / B-6 / GC-B6AE-C offline closure.
Last passed product checkpoint GC-B6AD; D1 is a passed contract milestone only.
Main owns repairs and serial receipts; fresh noncontributor I1 owns acceptance.
WP0/A/B and B5 scoped passed; 0X/1/2-4 final integration unverified; Stage A
limited; B6 current; candidate/review/B7/C blocked; companion/Chat/Know acceptance
pending; D/E/6/7 blocked; closeout retrospective pending; WP-C deferred.
H-preview follows Stage C prerequisites; final E3 includes Chat/Know and
Manual Runtime. Existing authorization boundaries and consumed child remain.
