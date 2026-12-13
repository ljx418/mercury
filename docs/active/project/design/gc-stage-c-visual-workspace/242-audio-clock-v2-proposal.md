# Workpack242: Exact Audio Clock Extension

Status: PROPOSED, NOT FROZEN, NOT implementation or live admission.
Owner: Codex. Contributor: Turing (not independent signoff).
This is a design phase of the existing H-PREVIEW delivery package, not a new stage.

## Decision And Counterexample

Actual242 measured a newly acquired AAC30280 track at44100Hz. Packet249 starts
254976, declares duration1025, and decodes1024 samples; frame250 starts256001.
The exact difference from the preceding PCM endpoint is1/44100 second. Source
241 bytes were already cleaned;242 is a reproduction on a new selection, not a
claim of byte identity. Neither rounding error nor harmlessness is established.

Current frozen MAPPING-01 rejects discontinuities. MAPPING-03 and
`input_authority.audio_origin_milliseconds` require one integer-ms offset.
`observe_audio_container` t169, deserializer t193, extraction's first-sample
observation and the ASR consumer all enforce that model. Removing just t169,
substituting packet duration for decoded sample count, or adding epsilon is wrong.

Requested material decision: permit a NEW nominal decoded-sample-clock mapping
profile for supported AAC, preserving the old affine profile and original media.
This changes qualification semantics; it is not represented as contractChange:none.
No request to relax safety, quality, provenance identities, budgets or retention.

## Options And Cost

| Option | Consequence | Relative work / validation |
| --- | --- | --- |
| A: global cumulative PCM clock plus exact piecewise movie mapping (recommended) | All decoded samples submitted once; original gaps recorded; derived filtering can cross gaps | Medium coordinated Runtime/contract change, affected L0/L1 and one native qualification; no new model/tool |
| B: resampler reset per continuous run | No filter crosses a gap, but repeated priming/edge effects and fractional tails require separate semantics | Higher DSP/edge-validation cost; may exclude a tail per run; not preferred |
| C: insert silence/stretch/drop to make movie-synchronous WAV | Can preserve fixed-offset consumer only after exact transformation proof | Higher transform/content and accumulated-phase validation; no current proof |
| D: keep v1 and refuse this source | Zero contract change; current real H-PREVIEW path remains blocked | Lowest coding cost, no delivery progress; synthetic UI feedback is not the real H-PREVIEW |

No option substitutes a source, Provider, key, model, historical derivative or run.
Costs are engineering/verification categories, not fabricated time or money quotes.

## Scope And Explicit Non-Goals

- AAC with one constant decoded sample rate/layout/format; original packet/sample
  structure and known leading/trailing skip must remain independently proved.
- PCM16 and all currently valid v1 sources retain their old path and exact bytes.
- Original video still uses affine-v1; its timebase/origin/frame/seek rules do not
  change. Audio clock-v2 does NOT mean a piecewise video transform.
- Reject overlaps, unknown trim/priming/delay, missing timing, changed source
  samples, undeclared output transformations and malformed/over-budget maps.
- Positive gaps are explicit data, not ignored differences. No arbitrary maximum
  epsilon makes a gap continuous. Gaps remain within the proved movie domain.
- No changes to V2.1 derivative keys, catalog hash recipe, summary quality rules,
  Provider limits, source registry, semantic review, consent or independent gates.
- No new public endpoint, installation, model download, guard or subprocess owner.

## Exact Clock Model

All arithmetic below is reduced Rational using the frozen magnitude bound
|numerator|,denominator<=2^128-1 and canonical positive denominator. Actual
decoded PTS retains its separate signed-int64 transport bound. No floats enter
qualification. Native indices/counts are strict
nonboolean integers within the existing observation/transport limits.

Let F be the fixed native rate; G=16000 is the derived mono PCM16 WAV rate.
Decode AAC once in source order; never reset the AAC decoder at a gap.
The decoded sequence contains N actual samples. Build maximal continuous runs:

`run = {ordinal, nativeStart, nativeEnd, movieStart}`

Each run covers cumulative native indices [S_i,E_i), not packet-duration ticks.
S_0=0, E_last=N, S_(i+1)=E_i; all runs nonempty. A_i=movieStart is measured
frame PTS minus the proved video's movie origin. Within a run:

`movie(s) = A_i + (s-S_i)/F`.

If the next frame starts exactly at the previous PCM endpoint, join the run.
If later, start a new run and record gap=A_(i+1)-(A_i+(E_i-S_i)/F)>0.
If earlier, refuse overlap. Packet duration and container sample tables remain
separate proved timing facts; they never replace the native count F-clock.
The first/last admitted native movie intervals must be inside proved video bounds;
negative or unsupported postroll is refused, not clamped into eligibility.

The virtual native clock u=s/F is continuous by DEFINITION of the derived
decoded-sample sequence. It is not a claim that original movie PTS is continuous.
Only disposable extraction-frame PTS is set to cumulative native samples at1/F.
Original packet/frame PTS and original media bytes never change.

One pinned PyAV AudioResampler processes all these frames, s16/mono/G, with
timestamp compensation/silence insertion disabled. Submit every decoded sample
once, flush once at EOF, retain every emitted PCM sample, record every output
frame PTS/timebase/count and output PCM hash. Do not reset per run. The profile
requires first output PTS0 and exact contiguous1/G output clock, fixed format and
layout, no unexplained leading delay, missing output or trailing decoder frame.

For output coordinate q (possibly Rational), compose s=q*F/G with movie(s).
Observed output PTS, not duration equality or an endpoint-fitted ratio, must prove
that q is the nominal output clock. Filters mix neighboring input samples: this
defines NOMINAL-CLOCK provenance, NOT one-to-one sample identity, all waveform
contributors, speech occupancy, inaudibility or ASR accuracy.

### Output Domain And Resampler Qualification

Let M be the actually emitted output count. Retain all M samples in the WAV.
Record nativeDuration=N/F, emittedDuration=M/G and their exact difference.
Supported virtual endpoint D=min(N/F,M/G); no ASR endpoint may exceed D.
The admitted resampler profile must emit M in {floor(N*G/F),ceil(N*G/F)}, M>0,
after a complete flush; otherwise refuse. This is an EXPLICIT output-grid
quantization rule for a new transform, not source-clock tolerance. When floor
is emitted, the unrepresented native-time tail is recorded exactly (<1/G);
when ceil is emitted, extra output duration is retained but unqualified.
No tail is silently deleted, padded, stretched or claimed proved. No promise of
lossless acoustic information is made by submitting all native PCM.

Qualification pins PyAV and linked libavcodec/libavutil/libswresample identities,
decoder settings, resampler options/channel mix and output serialization. Native
controls must establish output-origin/phase, flush/count behavior, mono/stereo
mixing and frame-partition invariance for the admitted configuration. Count/PTS
and hashes alone are not filter-phase proof. An unqualified configuration fails
closed; do not expand the rule based on a conveniently passing fixture.

## Interval Consumer And Catalog Publication

Only the selected WAV-local ASR route is converted. Subtitles already use movie
time and must never be shifted. Validate a whole ASR interval before publication:

1. startMs/endMs must be strict integers, 0<=start<end and end/1000<=D. Convert
   q=startMs*16/endMs*16, then exact s=q*F/G; do not clamp a bad endpoint.
2. Intersect [s_start,s_end] with runs. Start at a shared native boundary uses
   the RIGHT run; end uses the LEFT. Preserve each nonempty ordered nominal
   source span and its exact Rational movie endpoints.
3. The published millisecond interval is floor(1000*firstStart),
   ceil(1000*lastEnd). Require nonnegative/increasing and within movie duration.
   Rounding is outward presentation projection only; never feed it back into
   proof. No double offset or modification of a published catalog/derivative.
4. A gap-crossing range is an ENCLOSURE of nominal spans, not proof the gap
   contains speech. Filtering may cross a boundary even for a nearby interval
   wholly inside one nominal span; the spans are explicitly not acoustic-support
   attribution. Existing ASR model uncertainty is not removed by this mapping.
5. Compaction unions ordered nominal spans of its members, preserving exact
   boundaries and gap facts. It must not discard the clock receipt binding when
   merging up to12 segments/45s. The existing catalog projection/hash stays
   evidenceId/contentSha256/startMs/endMs, in the frozen ordering.
6. Before immutable catalog commit, persist an exact evidence-timing receipt
   binding task/acquisition/generation, clock receipt and resulting catalog hash
   to every transcript evidenceId and its nominal spans. Qualifier recomputes
   projection and refuses missing/foreign/altered receipt; legacy fallback times
   may remain legacy_readonly but can NEVER create a qualified v2 source.

Graph, summary, chapters, frame selection and jumpback continue using the same
movie-ms catalog. They neither reinterpret audio samples nor invent a second map.

## Versioned Contract Delta (Prospective, No Old File Edits)

Add a separately frozen `gc-audio-clock-v2` package after USER decision and
independent contract review. Resolve only approved local bytes. Keep the old
gc-b6ae freeze/schema/cases/history immutable. Unknown versions are refused.

| Document | Exact proposed version/shape change |
| --- | --- |
| audio-observation/internal-v2 | v1 facts plus native runs; strict producer AND parser recompute runs/counts/gaps, never accept a supplied positive summary alone |
| navia-audio-clock-receipt/v2 | Exact keys listed below; public contract governing a private path-free receipt, not a public payload of user text |
| navia-audio-extraction/private-v2 | Existing private-v1 identity keys plus audioClockReceiptSha256; audioOutputOrigin removed (a single movie offset no longer represents the track) |
| navia-mapping-receipt/v2 | v1 exact keys except audioOutputOrigin removed, audioClockReceiptSha256 added; schemaVersion v2 and policyId=bilibili-full-part-video-affine-audio-nominal/v2; audio fields mandatory, no null downgrade |
| navia-source-consumption-receipt/v2 | v1 exact keys plus audioClockReceiptSha256; schemaVersion v2; mappingReceiptSha256 points to exact v2 receipt |
| navia-asr-result-binding/private-v2 | Existing consumption owner adds a separate immutable no-text result binding, exact keys below; old private-v1 WAV fact unchanged |
| navia-evidence-audio-timing/v2 | Exact keys listed below; private sidecar validated before catalog commit and on qualification, not Provider prompt content |
| semantics/cases/freeze | New MAPPING-AUDIO-01..06 for nominal/gap/domain/projection/binding/dispatch, shape fixtures and behavioral oracle table, independent review + freeze/manifest |

Clock receipt exact keys: schemaVersion, profileId, acquisitionRecordId,
sourceIdentity, sourceMediaSha256, cacheEntryGeneration, inputAudioObservationSha256,
outputAudioObservationSha256, nativeSampleRate, nativeSamples, runs,
resamplerIdentitySha256, recipeSha256, outputFrameSequenceSha256,
outputSampleRate, outputChannels, outputFormat, outputSamples, outputPcmSha256,
audioOutputSha256, supportedVirtualEnd, nativeTailDuration, outputTailDuration.
profileId=decoded-pcm-nominal-clock/v2; G/mono/s16 fixed. Runs use the four exact
keys above; bounds, canonical rational forms and semantic recomputation mandatory.

Evidence-timing receipt exact keys: schemaVersion, taskId, taskRevision,
acquisitionRecordId, sourceIdentity, cacheEntryGeneration, dependencyGeneration,
audioClockReceiptSha256, audioOutputSha256, asrConsumptionSha256,
asrResultBindingSha256, validatedSegmentProjectionSha256, evidenceCatalogSha256,
evidence. Each evidence row has exactly evidenceId, contentSha256, inputIntervals,
nominalSourceSpans, timestampStartMs, timestampEndMs.
Input interval keys: segmentOrdinal,startMs,endMs. Span keys: runOrdinal,start,end (Rational).
The arrays must exactly match actual selected ASR intervals/compaction membership,
not caller-supplied arbitrary intervals. The current transcript_service result
is IN MEMORY; there is no immutable transcript artifact to hash. Instead bind a
canonical ordered validated-segment projection to validatedSegmentProjectionSha256:
each row is exactly segmentId,startMs,endMs,contentSha256, where the last field
hashes the exact validated UTF-8 text BEFORE any compaction normalization. Array
position is its ordinal; never trim, normalize or sort this original projection.
Materialization snapshots these segments and the matching result binding under
one publication/read boundary, rehashes that SAME snapshot, and uses it throughout
mapping and compaction. Replay grouping with member ordinals, not just duplicate
interval values. Account for every original segment exactly once. Overlapping input
intervals retain membership but their nominal spans use the canonical ordered
union within each run; never bridge distinct runs across a movie gap.
Bound row/count/bytes by existing
catalog/private quota and the observation metadata limit; overflow refuses.

The private-v2 ASR result-binding exact keys are schemaVersion, resultKind,
taskId, sourceIdentity, acquisitionRecordId, sourceSha256, stagedSha256,
byteLength, validatedSegmentProjectionSha256, segmentCount, segments.
resultKind=primary_asr. It binds the same actual WAV fact, successful validated
segment projection and its count. Publish through the existing AudioConsumptionStore
ownership and transcript cancellation/publication boundary after actual provider
and staging cleanup, before exposing an eligible v2 result. Both primary and
auxiliary ASR producers must be audited; auxiliary results cannot authorize the
primary result or subtitle text. Identical publication is idempotent; conflicting
facts refuse. Missing/failed metadata may preserve legacy success but NEVER v2
qualification. asrConsumptionSha256 hashes the existing canonical WAV fact;
asrResultBindingSha256 hashes this separate complete canonical v2 document;
validatedSegmentProjectionSha256 hashes its ordered segments array. No self-hash
or catalog dependency appears in that ASR record.

The existing v1 4096-byte limit remains unchanged. The NEW v2 no-text projection
has an explicit16MiB hard ceiling charged against the EXISTING task/Runtime
semantic quota (including staging/orphans); quota refusal precedes publication,
and this is not an extra16MiB allowance. Respect the tighter remaining quota.
Use bounded owner I/O and exact no-symlink/private identity checks, not a new
unaccounted metadata namespace. No transcript plaintext retention is added.

There is no source/catalog binding cycle: phase1 validates media/acquisition,
clock/extraction and actual consumed WAV to expose an immutable interval mapper;
it does not claim a committed qualified catalog. Phase2 derives evidence and its
canonical catalog hash, writes the bound timing sidecar in owned staging, then
commits both with the task's generation/revision. Phase3 source/display admission
requires the committed catalog plus that sidecar. Failed/cancelled phase2 cannot
leave a qualified head; orphan staging still counts against quota until deleted.
After restart before catalog commit, absent in-memory transcript means unavailable:
no metadata-only reconstruction, automatic ASR rerun or fallback to v1 admission.
After commit, verify stored evidence content/catalog hashes, mapping, immutable
ASR projection and sidecar membership/time replay. Individual text hashes cannot
reconstruct text or re-prove concatenation; do not claim that check was rerun.
The actual live composition check and its generation-bound installed sidecar are
the original publication authority, not a hash-only claim of acoustic identity.

`TimelineMapping.kind=affine-v1` and its schema remain unchanged because they
describe VIDEO; its receipt digest may resolve to v1 or explicitly admitted v2.
The dispatch rule changes prospectively, not by pretending v2 is a v1 receipt.
Display manifest/workspace/semantic-projection/Binding/seek schemas and V2.1
derivative remain byte-identical. Their new-source admission requires v2 source
and evidence-timing validation. Old clients lacking v2 admission fail closed;
no permissive parser fallback. Acceptance schema payloads need no new fields:
existing manifest/binding/catalog digests commit the actual new-source chain.
Acceptance SEMANTICS/registry must explicitly recognize the new package, without
reinterpreting or resigning historical candidates. If schema traversal discovers
a further exact ref dependency, revise draft before freeze, not after execution.

## Producer/Consumer Implementation Map

| Owner | Complete change / decisive consumer |
| --- | --- |
| acquisition/timeline_provenance.py | New explicit observation profile; container/packet/skip/PCM/gaps; strict serializer/deserializer; pre/post compare all original packet and decoded hashes/relativePTS; v1 t169/t193 unchanged |
| acquisition/remux_observer.py, proof_context.py | Carry versioned input observation; compare output under same profile; bind WAV/clock full proof; no source qualification from a first-sample-only observation |
| acquisition/audio_clock.py (new bounded pure/core owner) | Exact run builder, canonical v2 schema checks, endpoint/interval mapping, support-domain calculation; no I/O authority or subprocess lifecycle duplication |
| acquisition/downloaders/yt_dlp.py | Only v2 extraction uses one observed PyAV resampler on actual proved selected audio; write owned WAV atomically after final checks, callback full extraction binding; old v1 CLI route retained |
| input_authority.py | Explicit v1/v2 load/write dispatch, source/cache/acquisition/WAV/actual ASR-consumption binding; v2 exposes interval mapper, never fabricates audio_origin_milliseconds |
| media_cache.py and acquisition/transcript_service.py, audio_consumption.py | Cache mapping dispatch and actual WAV/validated no-text segment binding; same successful result snapshot; both primary/auxiliary producers audited, no invented consumption or transcript file |
| transcript_projection.py and raw transcript GET | Retain legacy WAV-local raw projection semantics; it is not a qualified movie-time catalog. Supply materializer a private bound snapshot/resolver, not a new public field or double shift. Existing raw viewers display local times, do not drive evidence jumpback. |
| product_materializer.py | Select map by qualified source version before compaction; preserve/union nominal spans; evidence-timing atomic commit before immutable catalog; legacy unproved path remains unqualified |
| app.py | Wire typed extraction/interval resolver from same input authority; one owner, no separate clock in routes |
| display_representation/contracts.py, service.py | Local approved-package registry/version dispatch and source admission; retain actual video frame math/reader leases/consent/cancellation |
| outline generator/store and comprehension/service.py consumers | Audit actual catalog construction/rehash callsites; consume transformed committed catalog only; no post-publication repair |
| execution_closure.mjs, display_v2.mjs / capture consumers | Snapshot includes newly frozen contract/core owner; exact source-version/receipt dependency admission where consumed, no static strings as proof |
| tests + contract verifier | Add v2 package checks and affected behavioral controls; original v1 cases/negative results immutable |

Before edits, mechanically inventory actual callers of audio extraction, offset,
mapping/source receipt validation, catalog publication and display consumption.
Compare the inventory to this map; missing ordinary callers are in-package work,
not justification to omit a producer or return only helper tests.

## Bounds, Cancellation, Ownership And Privacy

Reuse current observation input2GiB/sample65536/read4GiB/wall10s/metadata16MiB
bounds; v2 records count against the SAME budgets. No new retry or timeout grace.
Native extraction uses the existing owned worker/cancellation/deadline mechanism,
not an unbounded Runtime-thread PyAV call; actual native exit/reap is required.
Cancel before/after each awaited boundary and before publication. Partial
WAV/map/timing/catalog publication cannot qualify; owner finally removes only
its exact staging resources, cleanup failures remain terminal facts.

Private receipts contain hashes, indices and Rational times, never raw waveform,
Cookie/key/Provider identity/body or paths in public evidence. Existing storage,
consent/revocation, quotas, read leases and retention remain. After the Nov27
deadline use fresh lawful assets; do not copy expired roots or extend deadlines.

## Verification And Activation Sequence

Complete draft + independent noncontributor review -> one material USER decision
on v2 semantics -> exact proposed schemas/fixtures + independent freeze -> whole
coherent implementation with affected L0/L1 -> one concentrated native/integration
qualification -> only then fresh eligible same-source preview preparation.
If review finds an ordinary defect, revise here; no new stage or USER reapproval.
Source/native/live remain OFF while only this prospective design is admitted.

| Level | Decisive ordinary oracle |
| --- | --- |
| L0/pure | Exact contiguous run;242 numeric one-tick boundary; multiple positive gaps; overlap/unknown trim rejection; strict v1/v2 parser roundtrip/missing/extra/count/hash/version negatives |
| L1/consumer | Fractional run boundary start-right/end-left; same-run/cross-run interval; outward-ms exact; domain/tail rejection; subtitle no-shift; no double shift; compaction preserves spans; forged interval/member/catalog binding refusal |
| L1/transaction | Native failure/cancel/cleanup and stale generation cannot publish qualified WAV/map/catalog; prior durable artifacts unchanged; old affine positive/negative readers unchanged |
| Native consolidated | Synthetic continuous AAC/container; exact one-tick packet boundary; container tables equal demux; pinned decoder/resampler PTS/count/flush/phase;44.1k and48k mono/stereo, short/long/chunk partitions and impulse/ramp controls; real worker exit and no paid calls |
| Integrated preview prerequisites | Production acquisition->remux proof->extraction->actual ASR WAV consumption->catalog->source->display projection on synthetic owned data, valid/refused cases driven by real owners, not duplicate fixture logic |
| Real after prerequisites | Fresh identity/root and standing-scope admission; original spent241/242 never replayed; source qualification precedes paid synthesis; actual UI summary/chapters/time/seek/graph/layout and honest cleanup |

Native controls establish the admitted implementation profile, not a universal
proof about all resamplers or codecs. A prior failed source is not retroactively
qualified by new synthetic positives. All old UNKNOWN/negative/method and formal
B6/B7 duties remain. PREVIEW is not Stage C/B/V3 PASS; D/E remain unactivated.

## Primary Technical References

- PyAV audio API: https://pyav.org/docs/stable/api/audio.html (the fetched stable
  page identifies9.0.2; API background only, not proof of the locally pinned build).
- FFmpeg libswresample: https://www.ffmpeg.org/doxygen/trunk/group__lswr.html
  documents buffered delay, flush and noninteger resampling delay. Actual build
  identity plus native controls, not that documentation, proves this profile.

## Review And Decision Ledger

Independent review: Arendt actual READY_FOR_MATERIAL_USER_DECISION for the initial
proposal and five proposed schemas. Static owner census then found that actual
transcript results are memory-only, not a persisted transcript artifact. Arendt
confirmed the no-text binding correction coherent, requiring one additional
private-v2 schema and explicit ordinal shape. Amended exact-package confirmation
is pending; prior reviewed version is preserved in independent-review.proposed.json.
Reviewer caught an inaccurate int64 Rational
description; corrected to the unchanged frozen2^128-1 bound above. This is
prospective design readiness only, not USER approval, freeze or behavior PASS.
Administrative checks:5 metaschemas/68 local refs,5 shape-positive and93
missing/extra-key negatives; exact Fraction counterexample and outward endpoint
checked. These are design checks with zero product imports/native/live calls,
not production equivalence or behavior proof. Implementation: NOT RUN. Native: NOT RUN.
USER v2 decision: NOT GIVEN. No contract byte, source acceptance or live budget
changed by this proposal. Current242 negative facts remain authoritative.
