# GC-B6AE Acceptance Encoding

Activation requires approved root freeze.json and its bound execution-control
gate. This document alone grants no implementation, candidate, review or external action.
All schemas here use Draft 2020-12. Resolve `$id` values from the local sealed
schema registry, never by fetching `navia.local`. Missing references fail closed.
The main session owns the validator and final cross-owner freeze decision.

## Versions and Dispatch

The canonical proposed runtime names are `v3-5.10-b6-review-bundle/v2`,
`v3-5.10-b6-seek-map/v2`, `v3-5.10-b6-capture-receipt/v2`,
`v3-5.10-b6-review-binding/v2`, `v3-5.10-b6-capture-manifest/v2`,
`v3-5.10-b6-blind-projection/v2`, `v3-5.10-b6-candidate-authority/v2`,
`v3-5.10-b6-public-display-projection/v2`, and ledger
`v3-5.10-b5-stage-action/v3`. Protocol is `v3-5.10-b6-review-protocol/v2`.
Product manifest remains `navia-display-manifest/v1` under its own authority.

Existing bundle/seek/capture/binding/blind/authority v1 readers, bytes, meanings
and algorithms are unchanged. Ledger v1/v2 records are read historically and
never rewritten or interpreted as evidence of zero display work. Unknown and
mixed versions fail; no shape guessing, upgrade, fallback-to-latest or repair.
One new candidate uses one protocol and one bundle family across all six rows.

The current public-evidence/v3 publisher must not silently accept these new
shapes. Its old package remains unchanged. A future explicitly dispatched v2
acceptance mode emits this new display projection as a separately named
`08-display-projection.json`, in addition to equivalent existing machine,
ledger, retention, cleanup, scan and review evidence. This candidate specifies
the display document, not a replacement of the whole public-evidence package.
That integration and its sealed execution closure remain unimplemented.

## Types and Canonical JSON

`C(x)` is UTF-8 of recursively sorted JSON object keys, no BOM, no insignificant
whitespace and no trailing LF. Keys in these contracts are ASCII; sort by code
point, not locale. Preserve array order except where explicitly sorted below.
Escape quote, backslash and U+0000..001F using JSON escapes (`\b`, `\t`, `\n`,
`\f`, `\r`, otherwise lowercase `\u00xx`); do not escape slash or other Unicode
scalar values. Reject lone surrogates, invalid UTF-8, duplicate keys at ANY
depth, NaN, Infinity, negative zero, unsafe integers, numeric coercion and
unrecognized fields. New numeric fields are integers; exact times are reduced
decimal-string rationals. This matches Python sort_keys/ensure_ascii=False/
compact separators on the contracted domain; do not assume arbitrary floating
JSON is cross-language canonical. Unchanged derivative bytes may contain its
existing quality ratios and are hashed as bytes, never passed through C.

Canonical base64 uses the standard alphabet, required padding, zero unused
pad bits and no whitespace. Decoding then re-encoding must reproduce the string.
Base64 fields describe binary files in the JSON fixture/parsed-bundle transport;
on disk write decoded bytes, not base64 text. JSON Schema lexical validation
does not decode a PNG or establish the claimed binary content type.
The artifact transport cap is 16 MiB; PNG cap is 8 MiB each. This is an explicit
candidate acceptance resource bound, not a new bound on the existing v1 API.
Total canonical metadata including derived text is at most 16 MiB; display PNG
bytes at most 96 MiB. Refuse oversize before allocation; never truncate to fit.
The full schema subprocess receives at most 256 MiB JSON UTF-8, including all
base64. Metadata here means the total UTF-8 JSON with binary strings replaced
by empty strings; it includes all JSON framing. Twenty PNGs at 8 MiB each plus
the 16 MiB artifact require at most 246065864 base64 bytes; adding 16777216
metadata bytes stays below 268435456. Its distinct validation budget is 20s,
2 GiB child memory and 64 KiB output, not the decoder's resource budget. All
fields still pass the full schema and binary/semantic oracles. P5 must prove
large valid PNG bundles, exact/one-over transport/resource limits and cleanup;
D1 capacity arithmetic and shape fixtures do not prove the subprocess behavior.

`source` is the exact run/registry/order/BVID object. Registry order is STRING
`"1"`..`"6"`; chapter order remains INTEGER 0..11. Source identity must match
the frozen portal/adapter/BVID/playback-unit/part, not just the BVID. IDs and
digests are never synthesized from paths or substituted from current heads.

## Private Payload and Encoder

The review-bundle/v2 schema describes a parsed transport, not a JSON file to
place inside itself. Its fields map to these exact payload files:

| Path | Bytes |
| --- | --- |
| `artifact.json` | decoded artifactBase64, exactly authenticated immutable derivative GET bytes |
| `source.json` | C(source) |
| `semantic-projection.json` | C(semanticProjection), authenticated snapshot with the same binding |
| `evidence.jsonl` | C(record) + LF per evidence record, in catalog order below |
| `display-manifest.json` | C(displayManifest), byte-identical to authenticated product manifest |
| `display-operation.json` | C(displayOperation), exact allowlisted committed durable observation |
| `seek-map.json` | C(seekMap) |
| `thumbnails/<evidenceId>.png` | decoded original semantic thumbnail bytes |
| `display/<frameId>.png` | decoded product generation PNG bytes |

No arbitrary attachments, path fields, symlinks, hardlinks, aliases, extra files,
duplicate names, case variants or unlisted directories. All files are regular
and below a fresh owned private root (0700; files 0600), outside the repository.
The only directories are `thumbnails` when nonempty and `display`. Display
capture never reads raw source media or decodes a video; it reads authenticated
immutable generation routes only. It may decode bounded PNGs for validation.

Evidence is ordered by timestampStartMs, then timestampEndMs, then ASCII
evidenceId. Thumbnail transport entries are ordered by evidenceId. Display PNGs,
manifest chapters/frames, seek chapters and targetChecks are in unchanged
derivative chapter order. No extra evidence, missing catalog record or duplicate
ID is allowed. Original citation arrays preserve order exactly. Display frame
UUIDs never enter any semantic evidence array or the catalog hash.

The private artifact and semantic projection contain their original authorized
Provider receipt/authorization metadata. They are NOT reviewer/public inputs.
No raw Provider response, prompt transcript, credential, absolute/private path,
raw video/audio or unrelated payload is permitted even in the private bundle.
Never redact/rewrite an artifact to pass privacy: refuse capture. Original
semantic thumbnails retain the existing strict ancillary allowlist: fixed pHYs
and exact approved BT.709 cICP/cHRM/gAMA payloads. New display PNGs instead use
the fixed product `navia-rgb24-fit1280-png-v1` transform/encoder policy:
8-bit truecolor RGB, non-interlaced, IHDR,
contiguous IDAT and IEND only, no PLTE and no ancillary chunks (including color,
text and pHYs). This does not restrict source input to BT.709: the product policy
may normalize approved BT.601/BT.709/BT.2020 SDR inputs to its specified RGB
output. No arbitrary metadata or new color chunk is admitted. Both image sets
require CRC/structure validation and bounded full decode; display dimensions
and RGB24 pixel hash must match the product frame. Binary PNG bytes are not
UTF-8 strings for regex scanning; decoded semantic strings are scanned.

## Hash DAG and Cycle Avoidance

`B(bytes)` = lowercase hex SHA-256 over exactly those bytes.
`H(label,x)` = B(UTF8(`navia/gc-b6ae/acceptance/` + label) || byte(0) || C(x)).
Labels are the exact ASCII literals below, with no trailing LF. The NUL is one
byte, not the characters backslash-zero. Do not truncate, concatenate ambiguous
fields, include a hash in its own preimage, or reuse a v1 binding function.

1. Preserve original derivativeSha256 = B(artifact bytes). Preserve original
   evidenceCatalogSha256: B(C(sorted array of exact `{evidenceId, contentSha256,
   timestampStartMs, timestampEndMs}`)), using the catalog ordering above.
   Text content hashes retain v1 `normalizeEvidenceText` semantics: JavaScript
   ECMAScript whitespace split, remove empty tokens, join with one U+0020,
   then B(UTF8(text)). Do not use a language's broader whitespace set or Unicode
   normalization. Frame record content hashes retain original catalog meaning,
   not PNG hashes. Provider receipt hash is B(C(parsed original receipt)), using
   its existing finite numeric domain. Compare it to product Binding; do not
   replace the receipt. Raw source SHA stays exclusively in private Binding.
2. Product displayManifestSha256 = B(C(displayManifest)), per product owner,
   without an acceptance-domain prefix. The manifest contains neither its own
   hash nor displayGenerationId. The authenticated generation UUID is carried
   separately in seekMap/reviewBinding. Decoder/mapping identities remain
   inside the private product manifest and are validated, not inferred.
3. The product seek adapter is the ONLY targetSha256 owner. For each chapter,
   targetSha256 = B(UTF8(`navia-display-seek-target/v1\n`) || C(exact object
   `{binding, displayGenerationId, manifestSha256, chapterId, frameId, seekTarget}`)).
   The prefix ends with one LF byte, not the literal characters backslash-n.
   `binding` is the complete private product Binding from displayManifest;
   `displayGenerationId` is the authenticated generation; product
   `manifestSha256` is populated from acceptance `displayManifestSha256` with
   exact equality. The final three values come from the seek chapter. Acceptance
   recomputes and compares this SAME product hash; there is no acceptance
   seek-target/v2 hash or alternate preimage. Blind projection receives only the
   resulting digest, never Binding. This preimage does not contain targetChecks,
   observations or booleans. Checks report targetBound, commandAccepted,
   observedTimeAvailable and nullable observedTime separately. No framePresented
   field is inferred. seekMapSha256 = H(`seek-map/v2`, seekMap).
4. Encode all payload files above, re-read them, then build captureManifest with
   `files` sorted by ASCII path and entries `{path, sha256:B(file), byteLength}`.
   The file set is exactly seven fixed payloads plus the actual semantic/display
   PNGs. captureManifestSha256 = H(`capture-manifest/v2`, captureManifest).
   Write `capture-manifest.json` = C(captureManifest). It lists no self, binding,
   receipt, outer inventory, blind projection or bundle transport file.
5. Build reviewBinding exactly as its schema: source; complete product Binding;
   display generation and manifest hash; capture-manifest hash; protocol version
   and B(raw rubric bytes)/B(raw prompt bytes). reviewBindingSha256 =
   H(`review-binding/v2`, reviewBinding). Write `review-binding.json` = C(value).
   This commits task/revision/source/raw source/dependency/epoch, immutable
   semantic generation, original D/C/receipt, new display/capture and protocol
   without exposing that preimage to the evaluator or public publisher.
6. bundleSha256 = H(`review-bundle/v2`, exact object
   `{captureManifestSha256, reviewBindingSha256}`). It does not hash the receipt
   that will carry it. Recompute all closure predicates and counts; construct
   captureReceipt; write `capture-receipt.json` = C(captureReceipt).
7. `PRIVATE_MANIFEST.sha256` lists ALL payload files plus capture-manifest.json,
   review-binding.json and capture-receipt.json, sorted by ASCII path. Each line
   is B(file), two spaces, path, LF, including the final LF. The inventory never
   lists itself. Compare exact file set, bytes, length and digest on re-read.
   This outer transport inventory is not bundleSha256 and is never fed back into
   reviewBinding. Hashes are integrity checks, not signatures/authenticity proof.

The resulting dependency order is payload -> capture manifest -> review binding
-> bundle digest -> receipt -> outer inventory. No node depends on a later node.
Computed receipt values are compared to stored values, never trusted or used
to populate missing data. A self-consistent rehash cannot excuse wrong product
identity, catalog, generation, protocol, timestamps, pixels or cleanup.

## Closure and Public Derivation

The receipt's exact counts are `evidence = evidence.length`, `thumbnails =
thumbnails.length` (ORIGINAL semantic PNGs only), `chapters = derivative.chapters
.length`, `displayFrames = displayPngs.length`. Display frames must equal
chapters (2..12); thumbnails stay separately 0..8. Never inflate the legacy
thumbnail count with display PNGs or equate counts to semantic coverage.

Every closure boolean is independently recomputed:

| Field | Required predicate |
| --- | --- |
| identityClosed | source/run/registry/task/revision/full source/dependency match candidate receipts and all captured product objects |
| catalogClosed | all original evidence IDs/text hashes/times/citations close and catalog digest equals original derivative binding |
| thumbnailsClosed | every advertised semantic thumbnail is present, unique, bounded valid PNG, from its authorized original evidence route; none invented |
| seekClosed | original chapter IDs/order/windows/evidence arrays unchanged; bijection to frames; reduced target equals frame timelineTime; strict half-open window; target digest and targetBound correct |
| semanticBytesClosed | exact immutable derivative GET bytes/hash/ETag, original receipt and quality retained; parsed V2.1 oracle and semantic projection agree |
| displayManifestClosed | authenticated committed manifest hash/binding/mapping/policy and PNG hashes/dimensions/lengths agree |
| displayPixelsClosed | complete bounded PNG decode matches same-frame canonical pixel digest/transform identity; provenance/PTS validation is valid |
| generationClosed | exact immutable semantic/display references survive before/after capture fence checks, with no stale/revoked/mixed generation |
| cleanupClosed | durable committed operation has cleanup complete, zero new cloud/input/upload actions, no failure history, all owned decoder/source handles closed |

`captured` iff ALL predicates hold. A schema-shaped failed receipt may describe
a complete-but-invalid payload for diagnostics, but never enters authority or
public success counts. An incomplete payload produces no successful bundle and
no fabricated receipt. The authority/v2 schema is POSITIVE-ONLY: exactly the
six frozen ordered sources, complete machine disposition, all capture predicates,
original Stage A/quality/upload/cleanup/process/ledger invariants, and counts
summed from independently validated receipts. Negative candidates use the public
projection, not a weakened authority. Successful display cannot upgrade limited.

The public document has all six frozen rows even when not attempted. Publish
counts/digests/closure only for a re-read captured bundle; otherwise all three
are null, not zeros and not unverified strings. `failureCode` is null or a fixed
DisplayError, never exception text. Generic capture/runner failures stay in the
existing machine diagnostics rather than being invented as display errors.
`cleanupState` is display-operation cleanup, not a substitute for overall source
cleanup. A later source cleanup failure still makes disposition failed. A
captured display can therefore coexist with a limited or failed source.

`displayActions` is independently observed from the durable operation journal,
or null when unavailable; zero means proved zero. A not-attempted row has proved
zero actions. `summary.total=6`; attempted and disposition counts count rows;
captured counts displayState=captured. Evidence/thumbnails/chapters/displayFrames
sum only captured counts. Every summary.closure field counts captured rows
whose corresponding predicate is true. Nothing is copied from a caller's
summary. Every public digest has the exact definition above; no sourceMediaSha256,
sourceBindingId, providerReceiptSha256, raw content, text, PNG/base64, URL, path,
Provider identity or arbitrary diagnostic field is public. reviewBindingSha256
is the only public commitment to the private Binding preimage.

Publisher must construct an allowlisted object, then validate, recursively scan
all its semantic strings, serialize, re-read and compare all derived facts to
sealed receipts. A hash-looking caller string is not evidence of a computed
digest. Reject leaks rather than masking them. Aggregate machine-positive is
recomputed from the existing complete-source rules AND new display closure;
the new display document alone cannot authorize review. A positive published
review decision still needs six bound independent rows and two bound sentinel
reviews. Negative machine means no projection delivery, review row, score or
sentinel execution; public negative evidence is allowed without inventing them.

## Ledger v3

Retain the existing fifteen event meanings. v3 writes all six record keys;
`detail:null` explicitly means no legacy classification, not missing evidence.
Old v1/v2 parsing retains its original optional detail and count behavior.
New display records require exact order/operationId/sequence/stage details.

`at` is canonical UTC with exactly three fractional digits. In addition to its
lexical schema, require a valid Gregorian calendar/time and exact parse/format
round-trip; impossible dates and leap-second spellings are refused. No optional
JSON Schema format plugin may silently turn that semantic check off.

- displayOperation: count=1 at durable accepted operation reservation; includes
  an operation that later fails. Replayed POST/GET is not another event.
- decodeAttempt: count=1 for each actual durable decoder attempt reservation,
  before decoder entry, including a failed start. Reconcile the sum with
  Counters.decodeAttempts; do not infer it from PNG count or HTTP requests.
- pngPublished: one count=N event at atomic committed generation publication,
  N=2..12. Staging, failed encodes, retired file deletion and rereads count zero.

These are local display events, never runtimeSynthesize/providerCall/download.
Journal sequence is positive and monotonic per operation; deduplicate by
(candidateRunId, operationId, sequence), requiring identical event/count/stage
on replay. Conflicting duplicates or gaps make integrity non-positive; never
drop conflicts silently. Events are projected exactly once from durable facts,
not guessed by runner. Failed attempts remain counted; cleanup-only retries
cannot add decoding. SourceCompletion remains after capture AND all source
cleanup/owned-process/upload assertions, and only for semantic complete.

Candidate totals sum v3 display event counts for this run. Stage totals sum
historical v3 display events independently across all candidates. If any earlier
ledger epoch cannot prove complete display-event coverage, stageTotals=null and
legacyDisplayCoverage=unknown_before_v3; do not pretend absence in v1/v2 means
zero. CandidateTotals=null when malformed/gapped facts prevent exact counting.
Integrity must be true for a positive candidate. Existing lifetime totals for
old events remain mandatory and are not replaced by this display-only view.

## Review Compatibility

Sentinel selection/scheduling is frozen in coordinator-only.v2.md and is never
evaluator input. Both reviewer-facing protocol files are sent unchanged; do not
strip text at runtime. The actual payload must not reveal sentinel selection,
repeat labels, prior judgments or coordinator-only bytes.

Private v2 protocol is a separately sealed successor; never overwrite or freeze
old files. Existing review row and sentinel judgment key sets may be retained
under explicit v2 candidate dispatch: coordinator binds every identity, bundle,
reviewBinding and new protocol digest to authority/v2. No Provider identity is
added to review rows. Existing aggregate v1 must not be invoked on authority/v2
as if its validator supported it. Implement a version-specific adapter later,
preserving four axes >=4, critical=0, complete six-source denominator, order-3
double session/different committed position, identical claim sets/verdicts and
axis drift <=1. No retry or threshold relaxation. Structural defects are invalid
evidence, not publishable semantic NO-GO; genuine low scores/critical findings/
sentinel judgment drift remain publishable negative semantic results.

## Verification Boundaries

`cases.json` tests JSON Schema shape only. It is synthetic documentation, not
a product run, digest/PNG/provenance proof, semantic review or accepted candidate.
`semantic-obligations.json` identifies additional mandatory checks and mutations.
Schema success cannot prove reduced fractions, cross-file identities, hash
correctness, provenance, privacy, exact counts, real cleanup or independence.
Main must integrate local product refs, run its validator, review cross-owner
hash/encoding policy, obtain independent D1 adjudication and only then freeze.
No full suite, decoder, browser, media, Provider or Cookie operation is part of
this authoring task. No execution-control or existing contract bytes are edited.
