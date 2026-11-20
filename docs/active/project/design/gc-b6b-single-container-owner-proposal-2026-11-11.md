# S1: Actual Single-Container Audio Evidence

Status: PROPOSED FOR INDEPENDENT OWNER/CONTRACT REVIEW. No extra-owner edits or
tests enabled. SAME source-readiness batch; do not create a new macro stage.
Current eight-file C2-C8 correction is separate and cannot close S1 by itself.

## Actual Source Facts

Static01 S1 is NOT READY: an undeclared audio codec cannot be invented to match
physical media. Current proof_context.py requires selected audio metadata to
match the observed audio; the fixture has no such selected audio evidence.

The actual frozen yt-dlp archive was read as SOURCE ONLY, not imported/executed.
In yt_dlp/extractor/bilibili.py, extract_formats lines76-106:
audio representations declare vcodec=none; video declares acodec=none IF an
audio list exists, OTHERWISE acodec=None. That None is UNSPECIFIED, not a proven
absence of audio. Durl lines111-131 provides no codecs. Existing video-only
declaration and absent codec MUST NOT be conflated. Neither observation proves
what the real consumed order2 selected; historical first cause stays UNKNOWN.

Frozen gc-b6ae/ADJUDICATION.md lines49-86 requires representation IDs from the
already selected metadata, actual before/after sample/time equality and actual
audio/WAV/delay proof. IDs/codec names are private identifiers, not permission.
The proposal preserves those exact hash preimages, limits, identities and proof
obligations; it does not treat missing proof as eligibility.

## Bounded Eligibility Profile

New PRIVATE profile: `single-container-audio-unknown/v1`. This is an explicit
versioned internal eligibility/evidence extension, NOT a blanket contract-none
claim. Independent review must decide whether it fits the frozen normative
semantics; no historical manifest/schema refreeze is authorized by this proposal.

Only admit ALL of the following:

1. Exactly ONE format selected by the unchanged pinned downloader, already
   attributed to the real authorized BVID/CID/part via existing code-origin and
   metadata observer. No new metadata request, format selection, download,
   retry, fallback, cache retag or source substitution.
2. Original extractor declaration has known video codec and dimensions under
   existing bounds/resolution selection, but audio codec is genuinely absent/
   null. Literal `none`, known conflicting codec, malformed fields, unknown
   video/dimensions and separate selected audio do NOT enter this profile.
3. Direct HTTP(S) whole-container input, no fragmented/concatenated protocol,
   trimming, fixup or merger: existing completed identity postprocessor proof
   and explicit no-remux configuration still required. No generic retry after
   ordinary DASH proof failure.
4. The SAME existing bounded observer independently proves exactly one actual
   video and one actual audio stream, supported real codecs, complete timing,
   payload/sample identity and no external media reference. Stream ambiguity,
   unsupported codec/priming/edit/delay or any resource-limit uncertainty refuses.
5. Actual extracted WAV digest and its first decoded/resampled origin must pass
   all existing audio comparisons. Never assume zero offset from duration or
   silence. Actual selected source/cache/acquisition/consent/dependency/ASR and
   source-write qualification remain unconditional.

No semantic candidate/title/claim rewrite, quality change, request-cap change,
public route/store change or Provider call is included.

## Owner/Data Flow

### Selected metadata owner

selected_download.py captures an immutable bounded declaration at the real
extract_formats return, BEFORE later generic normalization can mutate it.
Bind that original declaration to the actual selected format ID through the
existing attributed objects/unique IDs. It is not copied from a caller label,
later container output or fabricated CLI field. An invalid/foreign/ambiguous
observer emits no eligible record, as before.

For this profile ONLY, emit exact PRIVATE `navia-selected-source/internal-v2`:
the seven existing v1 root keys, plus selectionProfile and selectedDeclaration.
selectionProfile is exactly the new profile name. selectedFormatIds has exactly
one nonempty bounded real ID. selectedDeclaration has EXACT keys:
formatId, videoCodec, audioCodec, width, height, protocolClass.
formatId equals that real ID; videoCodec is the original known bounded string;
audioCodec is a REQUIRED null; dimensions are original positive bounded integers
(not bool); protocolClass is exactly direct-http. No URL or response text.

Keep v1 key set/meaning unchanged for existing strict paths. Version-specific
validation, never a v1/v2 union vocabulary. V1 missing codec metadata cannot
silently activate the profile. V2 source identity, actual selected ID and known
video declaration must cross-bind the actual completed download projection.
Keep original-unknown audio distinct from normalization defaults; a real
declared absence/conflict cannot be relabeled unknown. No caller flag authorizes
the profile, and no codec/dimension is inserted into raw selected metadata.

### Downloader and mapping owner

yt_dlp.py consumes one exact validated selected-source record. Keep original
declaration and subsequent physical observations SEPARATE in ephemeral evidence.
Activate the new profile only from the qualified v2 evidence and complete
identity/transport predicates, not merely `acodec is None` in an arbitrary dict.

proof_context.py has an explicit profile branch, not a skipped equality check.
Known video codec/dimensions still match actual input. Actual audio is admitted
only under the qualified original-unknown declaration AND complete unique-A/V,
before/after sample/time, WAV digest/origin and source hash proof. All provided
declarations must still match; explicit none/conflict rejects. Do not rewrite
raw metadata to say AAC or invent a second representation.

For representation/v1, videoRepresentationId AND audioRepresentationId use the
SAME actual selected container ID. Actual observed codecs and dimensions provide
their existing exact preimage fields. Audio fields cannot be null when observed
present. This is one selected representation containing two proved streams, not
an invented audio format ID/suffix or a borrowed DASH audio representation.

### Observer owner

timeline_provenance.py adds only an explicit strict single-A/V eligibility
option to the existing same-reader observation path. Validate real stream counts
inside the already open container BEFORE selecting/iterating streams; thread the
typed option through the existing observe_container/read-stream functions.
Require one video and one audio for this profile at both original and finalized
observation. Default behavior for existing paths is unchanged.
No new read/probe, separate budget, clock reset, decoder/library replacement,
PTS sorting/synthesis, sample comparison change, offset tolerance, worker or
resource-limit relaxation. Existing observer identity naturally commits changed
source bytes. Do not add count fields to public mapping receipts or change their
canonical serialization/hash labels.

## Proposed Extra Scope

Original eight files remain the same batch. ONLY these THREE additional
EXISTING owners are proposed; they are currently read-only:

| File | Before SHA-256 |
| --- | --- |
| acquisition/selected_download.py | 7296c12e9f4b160343ac4abf0ef98efe501bda3f7f612ba9adfb788306d5923e |
| acquisition/proof_context.py | 391b5f835311c819f7b28ec1926a04084b7d0efc4af604846bb0c5571723154f |
| acquisition/timeline_provenance.py | 78de59ed4268a1c52c8c90d2f4b8b07b188390490e891aad23d9b8c3efa58e1d |

Paths are under services/local-runtime/navia_runtime/modules/media_companion/.
Existing eight fixture/lineage/producer/runner tests carry the focused cases;
no new helper framework, product writer or private tool is proposed. Verify and
archive these exact before bytes BEFORE any future extra-owner activation.
All source/test writing remains exclusively the original CLI after actual
machine scope activation. This proposal alone enables none.

## Essential Proof, Not An Expanded Generic Matrix

- Real cold single-format A/V, original unknown-audio declaration and actual
  pinned selection; unique streams, real durable source/semantic publication and
  independent workspace reader bound to same acquisition/source/cache generation.
- Explicit none/wrong codec or dimensions, two selected formats, wrong source/
  part, ambiguous streams and unsupported/fragmented/edited/budget paths refuse;
  reuse existing relevant negatives rather than multiplying permutations.
- Unknown declaration never bypasses actual audio/sample/WAV/offset proof;
  one mismatched physical/audio consumption case must reach the real owner.
- Old audio-only Durl negative remains honest; no video/dimension inference for
  that input. Existing cold DASH/reuse, revoke/stop/expiry and offset fixtures
  remain authoritative. No declared metadata is rewritten to pass.
- Full S5 real coordinator readiness remains independently mandatory; this
  profile does not replace it. Impacted focused owner/consumer cases precede
  stable-source serial complete Runtime/whole Stage B and concentrated I1.

No actual capability, live observation, candidate, B6, B7, C or H-preview PASS
follows from static proposal approval. Reviewers must call out any normative
contract conflict BEFORE activation; do not silently broaden frozen policy.
