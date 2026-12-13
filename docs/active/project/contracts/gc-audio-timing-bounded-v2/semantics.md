# Bounded B Recipe Revision 2: Known AAC Tail Alignment

Same USER-selected10ms TOTAL/local1ms policy. This is an ordinary decoder-alignment
correction in workpack242, not another Stage, budget change or live grant.
Revision1 remains immutable and its native5fail result remains negative.

Inherit the rules of ../gc-audio-timing-bounded/semantics.md SHA256
a5d0b88257a604ff0c01294274745b81193e72665e696f11207338ac126129f1,
except the following explicit recipe/version additions and replacements.
All previous identity, budget, count/flush/domain/offset/ownership rules stand.

## Actual Cause

Two generated AAC controls proved that PyAV's presented final frame is shorter
than systemFFmpeg's padded decoded final frame:44100Hz8820 vs9216 samples,
last628 vs1024;48000Hz9600 vs10240,last384 vs1024. No midstream change or rounding
permission follows from these examples. Revision2 requires the SAME relation on
the actual source, not an assumption that every mismatch is tail padding.

## Exact Known-Tail Rule

Before extracting, read native presented count N from the acquisition's actual
bounded input observation. Missing observation never authorizes a new proof.
The finalizer must revalidate N against the exact post-remux native observation.
Observe the CLI decoder's native frames BEFORE any trim/conversion. Their exact
objects are {ordinal,pts,samples,rate,channels,format}; pts is reduced seconds.
They must have the same frame count/order and rate/channels/format as the native
observation. The native probe first uses asettb=1/sr: its PTS is an integer at
timebase1/F and MUST equal nearest-to-original(P_i*F), ties away from zero,
divided byF. Verify equality with that exact rescale, not an epsilon band.
This observed representation is not a new error allowance: output origin error
is still compared directly to original P0 within the existing shared62.5us.
All frame sample counts except the final one must match exactly. On the final
one, CLI samples must be>=native presented samples. Any excess may ONLY be that
final frame's tail, and native presented samples must equal that packet's
duration*F-skipStart-skipEnd exactly. Further, raw final samples must equal the
actual AU's declared complete decode length minus its known leading skip:
the bounded-v2 native observer admits AAC-LC only, context.profile="LC",
AudioSpecificConfig audioObjectType=2, indexed native frequency matchingF,
channelConfiguration1 or2 matching channels, dependsOnCoreCoder=0 and
extensionFlag=0. The GASpecificConfig frameLengthFlag declaresK=1024 when0,
960 when1. Retain accessUnitSamples=K in the bounded-v2 observation. Missing,
contradictory or extended unknown configuration refuses this trim profile.
Every full nonterminal AU must agree withK (modulo separately proved leading
skip); raw final frame cannot invent2048samples whereK=1024. For an excess,
require rawLastSamples=K-skipStart and nativeLastSamples=presented packet extent;
the permitted excess is EXACTLY their difference. No excess requires no tail
exclusion but still uses known declared AU geometry. Otherwise refuse.
Leading padding, whole missing frames, internal sample changes and compensation
are not covered. Codec-independent unknown tails are never normalized away.

Only after the original raw clock budget has been checked, the declared derived
recipe selects end_sample=N, thereby excluding exactly this independently proved
padding beyond the presented native domain. It submits every presented sample
once. It never changes original AAC/video bytes or their timestamps. Final
output M still must equal floor(N*16000/F) or ceil thereof; no count tolerance.

## Exact Recipe And Digest

recipeSha256 hashes canonical JSON with exactly schemaVersion=
navia-audio-extraction-recipe/v2, profileId=bounded-audio-10ms/v2,
executableSha256=actual verifiedFFmpeg SHA256, nativeSamples=N (strictinteger),
filterGraph=the following literal with <N> replaced by its canonical decimal
integer (no signs/spaces/leadingzeroes), copyTimestamps=true,
outputCodec=pcm_s16le,outputRate=16000,outputChannels=1:

`[0:a:0]asplit=2[navia_native][navia_derived];[navia_native]asettb=1/sr,ashowinfo@navia_native,anullsink;[navia_derived]atrim=end_sample=<N>,asetpts=N/SR/TB+STARTPTS,aformat=sample_fmts=s16:sample_rates=16000:channel_layouts=mono,asplit=2[navia_pcm][navia_probe];[navia_probe]ashowinfo@navia_output,anullsink`

The existing owned FFmpeg process executes that graph. Its two named probes are
parsed separately; every native/output frame and overflow/malformed observation
refuses proof. decoderInputSequenceSha256 hashes canonical JSON of the complete
ordered exact native CLI frame objects above. extractionSequenceSha256 continues
to hash only the output {ordinal,pts,samples} list. Hashes never substitute for
validating these actual observations. Original PCM/WAV digest preimages unchanged.

## Version Coupling And Compatibility

New profile bounded-audio-10ms/v2. Wrapper config schemaVersion=
navia-remux-config/bounded-audio-v2 plus audioTimingProfile with that profile.
Nested audio observation schemaVersion=navia-audio-observation/bounded-v2 plus
matching timingProfile plus accessUnitSamples=the actual declaredK; same six-key
premux envelope internal-v1 remains. Parser requiresK in{960,1024}, packet and
frame geometry agree; finalizer verifies actual pre/postK and extradata identity.
Final mapping schemaVersion=navia-mapping-receipt/bounded-audio-v2 and
policyId=bilibili-full-part-bounded-audio/v2. Its summary adds exactly
decoderInputSequenceSha256. Unknown/mixed/older bounded versions refuse; exact
legacy-v1 remains supported unchanged. No bounded revision1 eligible source was
published, and it must not be relabelled as revision2.

Required native controls: partial final AU for44.1k/48k mono/stereo, complete
final AU, raw probe count/order/PTS and last-packet extent, rejection of missing
native frames/changed midstream samples/extra head samples, and unchanged final
count/flush/WAV/domain/budget rejection. Complete the affected producers and
consumers together before another native qualification batch.
