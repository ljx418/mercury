# GC-B6AE D1 Policy Decisions

Status: Codex policy decisions, inactive until independent review and freeze.
This record makes author proposals precise; it grants nothing until freeze.json,
policy.json and the independent review are
approved and the execution-control gate binds the complete manifest. Historical
D0 documents remain immutable. This is an explicit product/acceptance contract
change, not a contract-none corrective.

## Decisions P01-P07

- P01: accept the new V2.1-only semantic projection version and derivative-owned
  chapter IDs. Preserve v1 read compatibility and local-import early deletion.
  No provenance backfill; old tasks remain legacy_readonly. Projection warning
  strings are existing product-owned fixed copy, never exception strings.
- P02: accept operation/workspace state mapping in product semantic obligations.
  Cleanup failure dominates stale/revoked/cancelled/decoder results. Otherwise
  the first durable terminal cause wins; a later healthy observation cannot
  replace it. Clean user cancellation has null failureCode. No new quality code.
- P03: opaque generation, operation, frame and request identifiers are non-nil
  lowercase UUIDs. Policy and pixel-transform identifiers are the exact named
  constants in policy.json, not UUIDs. Existing identity grammars remain intact.
  Cache entry generation is minted once by the cache publication owner and
  changes on replacement; no caller-supplied generation or metadata rewrite.
  Decode attempts count chapter reservations; all staged PNG work is charged.
- P04: accept the complete original receipt canonical SHA, immutable derivative
  byte SHA, unchanged catalog algorithm, and product seek-target preimage in
  product/semantic-obligations.json. Acceptance must call the same target owner;
  it does not define another target digest. Mapping preimages follow below.
- P05: pixel transform is navia-rgb24-fit1280-png-v1, specified in policy.json
  and the D1 security document. New display PNG permits only IHDR/IDAT/IEND,
  RGB8 non-interlaced, no ancillary metadata; old semantic PNG rules stay intact.
  Compression uses level 6, with encoder/library content identity sealed.
- P06: accept policy.json resource/retention constraints and local synthetic
  P1 permission only after freeze. Missing enforced OS capabilities stop P1;
  no fallback, automatic installation or relaxed isolation is authorized.
- P07: accept explicit successor dispatch only. The old rubric/prompt/schema
  bytes are immutable. New capture never upgrades semantic quality, changes
  evidence citations, or substitutes display frames for original evidence.

## Mapping Digest Preimages

C is canonical UTF-8 JSON as defined in acceptance/ENCODING.md. For new mapping
records every number is a safe integer; every exact time is a reduced Rational.
H(label,x) = SHA256(UTF8("navia/gc-b6ae/mapping/" + label) + NUL + C(x)).
No URL, Cookie, key, raw payload, private path or arbitrary metadata is stored.

The acquisition owner records the following exact preimages privately from the
selected download and the portal's already authorized metadata response. No
extra metadata request or download is introduced by the mapping observer.

| Receipt field | Label and exact preimage |
| --- | --- |
| pageIdentitySha256 | page/v1: {sourceIdentity, bvid, playbackUnit, part} |
| selectedRepresentationSha256 | representation/v1: {pageIdentitySha256, videoRepresentationId, audioRepresentationId, videoCodec, audioCodec, width, height}; IDs are nonempty bounded strings from selected metadata, audio fields both null only if observed absent |
| inputTrackSha256 | track/v1: {codec, codecExtradataSha256, timeBase, streamIndex, samplePayloadSequenceSha256}; values observed before mux, not copied from output |
| inputPresentationSequenceSha256 | presentation/v1: ordered array of {ordinal, movieTime, duration}; input PTS/timeBase and observed edit origin independently produce movieTime |
| outputPresentationSequenceSha256 | presentation/v1: same structure and order from output PTS/timeBase and independently observed output origin |
| samplePayloadSequenceSha256 | payload/v1: ordered array of {ordinal, byteLength, sha256}; sha256 hashes actual encoded sample bytes, without container headers |
| probeIdentitySha256 | observer/v1: {sourceClosureSha256, interpreterEnvironmentSha256, decoderLibrarySetSha256} |
| remuxIdentitySha256 | remux/v1: {transformClass, executableSha256, configurationSha256}; identity uses the observer executable identity and an explicit no-remux configuration, never a zero placeholder |

Representation IDs/codec names are private identifiers, not permission. Bound
their UTF-8 lengths to 128/64 bytes, refuse unsupported codec mappings, and
validate complete source identity against the product adapter's current part.
The only permitted configuration is full-part identity or timestamp-affine
stream-copy remux with no trim, speed, sample removal/insertion, reencode,
discontinuity or unknown edit. configurationSha256 commits the exact allowlisted
tool option object, excluding destination paths, not arbitrary shell argv.

The sample observer demuxes both actual input and output. Exclude container-only
flush packets; every encoded access unit must have a known PTS and duration.
An encoded packet with several access units, missing timing or a bitstream
rewrite is unsupported unless the sealed parser can prove an unambiguous
one-to-one mapping within the fixed budget. Reject uncertainty; do not synthesize
timings from frame rate, requested seek, duration or sorted PTS. Ordinal follows
decode/sample order, preserving B-frame reorder structure. Sample bytes/durations
and ordering must agree between independently observed input/output. Compare
recomputed payload digests AND exact movie-time sequences; receipt hashes are
commitments to these checks, not a replacement for performing them.

For audio, actual selected input samples and extracted WAV are observed in the
same acquisition. The extraction owner's known resampling/delay rule and initial
input movie-time establish audioOutputOrigin. Transcript local seconds are
translated using that observed offset before semantic catalog publication.
Unknown codec priming, edit lists or resampler delay fail mapping eligibility;
neither silence nor equal duration proves zero offset. The WAV digest binds the
actual ASR input. Lack of eligible new mapping must not change v1 acquisition or
invent a source-consumption receipt. P1 must demonstrate supported audio mapping
with independent offset fixtures; otherwise stop and propose a bounded change.

The input/output timing observations may be ephemeral bounded metadata; retain
only the strict receipt and its digests. No second raw-media copy is permitted.
Finite observation budgets may reject long/complex sources honestly. Successful
synthetic mapping is not proof of real portal seek/frame presentation.

## API And Migration

The seven exact /v2/media routes and status mapping in D0 01-contracts.md section
2 are adopted; schema files here supply the concrete shapes. JSON responses use
the existing authenticated success/error envelope. Derivative/PNG return exact
bytes and SHA ETag with no-store (PNG also nosniff). Errors carry the enum and
fixed generic copy "Display operation unavailable."; clients localize by enum.
No stderr, exception details or path enters any public error. Auth/Origin order
is unchanged. POST duplicates return the existing operation (202 if active,
200 if terminal); no re-admission. DELETE committed is a read-only terminal
response, never a new decode or semantic rollback. Unknown object is 404.

Additive task-store migration creates immutable semantic/display objects,
transactional heads, operation slots, epochs and charged storage rows. One
schema-version transaction and one publication owner govern writes. Existing
V2.1 bytes may be registered only after validation; legacy cannot acquire a
fabricated consumption/mapping receipt. v1 reads the authoritative semantic
head; no second mutable file writer. Crash after file install before DB commit
leaves a charged orphan for cleanup, not a readable generation. Old binaries
must refuse the newer storage version instead of writing through it. Backups or
migration rollback cannot resurrect consumed slots, revoked epochs or deleted
raw input. I1 must exercise these boundaries and concurrent readers.

## Freeze Scope

Freeze covers all schema/fixture/policy/protocol/encoding/semantic-obligation
bytes under this contract root. Reference hashes bind the D1 workpack/security
documents, D0 design and preserved legacy schemas. Independent review is bounded
to this increment; it does not prove product implementation, source support,
resource enforcement, six-source success or V3 completion.
