# Bounded Audio Timing Contract

USER selected B on2026-11-27. This package becomes normative only with actual
independent review and approved freeze; no automatic real operation is granted.
It extends qualification semantics, not request/custody/quality/retention budgets.
Existing gc-b6ae exact-v1 schema/policy/evidence bytes stay unchanged.

1. Native decoded audio: F constant, sample layout/format stable, decoder
   priming/trim explained. Original packet/container/decoded identities and
   remux-relative PTS are still compared EXACTLY. Audio timestamp approximation
   never permits remux mutation, video discontinuity or unknown sample loss.
2. Cumulative native count C_i, first decoded PTS P0, actual PTS P_i:
   r_i=P_i-(P0+C_i/F). Observe every frame and final endpoint. Require increasing
   frame starts, maximum absolute residual preliminary<=10ms and adjacent
   residual jump<=1ms. Never reset the anchor or fit a drift-removing line.
   Preliminary acceptance is not final eligibility: the final sum below must fit.
3. Derived extraction uses one declared continuous nominal sample clock
   P0+C_i/F, one rate/layout/format conversion to mono16kPCM16 and one EOF flush.
   Original source PTS/bytes are retained. No async compensation, fill/drop,
   stretching or undeclared filter. Every source sample enters this recipe once.
4. Observe every actual output frame. O=first output PTS, Q_j=cumulative output
   samples, G=16000, g_j=T_j-(O+Q_j/G). B_out=abs(O-P0)+max(abs(g_j))<=1/G.
   This shared bound includes both origin/grid errors. Contiguous timestamps,
   config digests or counts alone are not proof: the active extraction owner
   binds actual input, output WAV and the complete declared recipe/observations.
5. Input N samples; output M>0 with M=floor(NG/F) or ceil(NG/F), including flush.
   The qualified implementation must demonstrate this profile for its pinned
   decoder/resampler. Reject unknown/short/extra counts. Keep all output bytes;
   supported local duration D=min(N/F,M/G). Unqualified tail is not clamped or
   hidden. Counts do not alone prove correct acoustic content or filter phase.
6. o=observed O minus actual output video origin; integer-ms offset uses nearest
   with ties away from zero, once. B_offset=abs(round_ms(o)/1000-o)<=0.5ms.
   B_total=maxabs(r)+B_out+B_offset<=10ms. There is not a separate10ms allowance
   for each component. Store all errors and recompute their sum on every read.
7. Bounded receipt has the old mapping fields, explicit new schema/policy and
   exact audioTiming object. Old readers fail on the new version. New readers
   dispatch only registered exact-v1 or this profile; unknowns refuse. Keep
   source-consumption-v1 and VIDEO affine-v1 schema unchanged: their mapping
   digest binds the explicitly versioned receipt; it is not a new video mapping.
8. Private extraction receipt still binds exact rational o and actual WAV hash
   to acquisition/source/cache generation. For bounded mapping only, the input
   authority computes rounded offset and validates actual ASR WAV consumption.
   Each WAV-local ASR interval must satisfy0<=start<end,end/1000<=D and mapped
   integer endpoints within movie duration BEFORE catalog commit, even offset0.
   Subtitles already movie-local stay unchanged. Missing proof remains legacy
   and can never confer bounded qualification; invalid bounded intervals refuse.
9. Qualified mapping facts remain path/secret/content-free; ephemeral native and
   output vectors count against current16MiB metadata/sample/read/wall budgets.
   Final receipt remains<=32768, private extraction<=4096. Reuse existing owned
   extraction process/cancel/cleanup and atomic cache/source publication owners.
   Failure/cancel/cleanup never becomes success due to low timing error.
10. New acquisitions opt in through explicit downloader/app wiring and a
   validated versioned premux config. Legacy constructor/function defaults stay
   exact-v1. Both observation producer and strict parser use the same pure
   clock assessor, with independent tests of cumulative drift and peak return.
11. Develop affectedL0/L1 only, then one consolidated native/actual-owner proof
   and impacted preview qualification. Synthetic/schema positives do not claim
   actual241/242 eligibility, speech accuracy, perceptual accuracy or stagePASS.

Implementation scope: acquisition/audio_timing.py (new pure owner),
timeline_provenance.py, remux_observer.py, proof_context.py,
acquisition/downloaders/yt_dlp.py, input_authority.py, media_cache.py,
product_materializer.py, display_representation/contracts.py, app.py,
scripts/stage_b_b5_3/lib/execution_closure.mjs, affected tests and this new
contract package. No new ASR model/Provider or second subprocess/qualification
framework. Exact-callsite census242 is retained; ordinary necessary consumers
must be completed together, not helper-only code.

Decisive controls: continuous/single positive and negative tick, cumulative
small-step overflow, peak returning zero, exact total/local boundaries, false
summary/version/identity, full output origin+grid/shared budget, floor/ceil/tail/
flush/count failures, subtitle no-shift, offset applied once including0, source
and movie domain refusal, cancellation/cleanup and unchanged old source bytes.
Native controls cover44.1k/48k actual extraction and copy-remux under the existing
owners. Actual waveform/filter/native correspondence remains a required proof,
not inferred from this prospective contract review.

## Exact Digest Preimages

All JSON preimages use the unchanged gc-b6ae canonical encoder: UTF-8,
ensure_ascii=False, sorted keys, separators comma/colon, no nonfinite numbers.
Rationals use reduced signed decimal numerator/positive denominator strings.

- nativeAudioPcmSha256 is the existing selected-audio observation pcmSha256:
  SHA256 of concatenated decoded frame ndarray bytes in source decode order,
  each in C order with the actual stable PCM format/layout recorded in that
  observation. For this bounded profile the admitted host/decoder PCM byte order
  is little-endian; planar format uses channel-major rows, packed format uses
  interleaved samples. No header, padding or JSON separators enter this preimage.
  Pre/post observations must agree in format/layout and each frame bytes/hash;
  this new field never converts unlike layouts into an apparently equal hash.
- outputPcmSha256 is SHA256 of concatenated actual WAV data samples, mono signed
  16-bit little-endian, excluding RIFF/container headers. WAV header rate/layout/
  sample count/data length must be verified. audioOutputSha256 separately hashes
  the COMPLETE actual WAV file including headers and ancillary chunks.
- extractionSequenceSha256 is SHA256(canonical_bytes(sequence)), where sequence
  is the ordered list of exact objects {ordinal,pts,samples}. ordinal starts0
  and is contiguous, pts is actual absolute output seconds as Rational, samples
  is the strictly positive actual per-channel output count. Every emitted frame
  including flush output is present; count equals the observed WAV sample count.
- recipeSha256 is SHA256(canonical_bytes(recipe)), with exactly these fields:
  schemaVersion="navia-audio-extraction-recipe/v1",
  profileId="bounded-audio-10ms/v1", executableSha256=actual verified FFmpeg
  bytes SHA256, filterGraph equal to the literal below, copyTimestamps=true,
  outputCodec="pcm_s16le", outputRate=16000, outputChannels=1.
  The exact declared filterGraph is:
  `[0:a:0]asetpts=N/SR/TB+STARTPTS,aformat=sample_fmts=s16:sample_rates=16000:channel_layouts=mono,asplit=2[navia_pcm][navia_probe];[navia_probe]ashowinfo,anullsink`
  The producer must execute that graph with -copyts and -map [navia_pcm], not
  merely author its digest. This recipe allows no timestamp-driven compensation.
  Actual output observations and input PCM proof remain required independently.

## Exact Internal Version Coupling

- Existing legacy/current wrapper-config shapes remain exact-v1 with NO new
  field; legacy function/downloader defaults remain exact-v1.
- Bounded wrapper config is the existing CURRENT_CONFIG_KEYS plus exactly
  schemaVersion="navia-remux-config/bounded-audio-v1" and
  audioTimingProfile="bounded-audio-10ms/v1". Missing/extra/unknown values refuse.
- The premux transport stays `navia-premux-observation/internal-v1`: it describes
  the SAME six-key bounded transport envelope, not an audio-continuity promise.
  Its inputObservation remains the unchanged video observation. The bounded
  config makes its non-null inputAudioObservation exactly
  `navia-audio-observation/bounded-v1`, with the same old audio-observation fields
  plus exactly timingProfile="bounded-audio-10ms/v1". The strict parser derives
  all residuals from frame facts; no caller-authored pass boolean is accepted.
- Exact-v1 callers may consume only internal-v1 audio; bounded callers require
  bounded-v1 audio when audio exists. A null audio observation cannot authorize
  a mapping with actual audio. Unknown/mixed/profile-missing documents refuse;
  an old internal-v1 observation is never retagged or upgraded after the fact.
- Final mapping schemaVersion is `navia-mapping-receipt/bounded-audio-v1` and
  policyId=`bilibili-full-part-bounded-audio/v1` ONLY after that same bounded
  input observation, exact output comparison and actual full extraction proof.
  Explicit no-audio mappings retain old-v1 rules and cannot claim this profile.
