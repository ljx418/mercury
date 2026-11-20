# GC-B6AE-C Acquisition Proof Lifetime

Implementation clarification of original F2/I1-R01/R02/R07 duties, not a new
gate, retention permission, schema version, budget or supported-domain change.
Authority: the frozen GC-B6AE ADJUDICATION and original 75-duty packet.
This document is not an independent acceptance decision.

## One Acquisition, One Proof

1. The existing coordinator supplies the original acquisition ID, task/source,
   verified dependency generation and consent revision. The existing authorized
   downloader selects the representations; only its projected format fields
   are observed, never URLs, credentials or complete metadata responses.
2. Immediately before an actual mux, the controlled FFmpeg wrapper starts one
   observation budget. It observes the selected video AND audio inputs and
   parses the exact supported option object. Unknown transforms continue legacy
   acquisition but cannot produce a new display mapping.
3. The actual output is independently observed and compared within that SAME
   budget: encoded sample payloads/order, movie times, durations and supported
   audio priming/decoded sample facts. Hash equality does not replace comparison.
4. Existing audio extraction produces the one normal WAV. Bounded in-memory
   diagnostics observe the first final 16 kHz PCM sample after decoding and
   resampling. Bind the actual published WAV SHA and its proved movie origin;
   an encoded AAC packet timestamp is not the WAV origin.
5. Before the vectors expire, finalize the full strict frozen mapping receipt
   under the ORIGINAL acquisition ID. Compare-and-set binds exact task/source,
   acquisition, dependency/consent, cache generation, raw SHA and byte length.
   Persist only that strict receipt and authority digests. Discard vectors on
   success, refusal, cancellation or failure.
6. Actual ASR staging verifies the consumed WAV bytes. Only successful matching
   task/source/acquisition/staging facts permit the audio offset to be applied
   before semantic catalog construction. Missing or conflicting facts keep v1
   behavior but do not manufacture display eligibility.

## Retention And Transport

Pre/post sample vectors are active-acquisition state, not durable cache data.
The pre-mux wrapper uses an owned anonymous Linux memory descriptor; the parent
validates and reads it without a second raw-media copy. The descriptor has a
fixed purpose, private mode and exact owner PID/start identity; wrapper access
is bounded and closed before executing the existing tool. Owner death cannot
turn a leftover disk observation into a future proof. Private wrapper config
and executable paths are never public evidence.

An optional memory-channel failure must not abort the unchanged legacy FFmpeg
operation after valid executable/configuration and live-owner checks. Mapping
still fails closed. In particular, an empty channel is not identity evidence:
the pinned downloader's actual paired postprocessor hooks and completed move
must prove the exact pipeline. A Merger without observations, an unknown fixup,
an incomplete sequence or a substituted completion identity cannot become a
progressive no-remux receipt. Progressive identity is limited to a single
selected direct HTTP(S) representation with the proved unchanged pipeline.

### Selected Metadata Association

`BVID_pN` is the pinned extractor's download ID, not the complete portal
identity. A valid marker for that ID cannot prove the selected CID. The
acquisition observation must bind the actual page/API metadata association to
the current BVID, playback unit and part, and then bind the selected formats
to that metadata. Normal embedded page play-info and already-issued play-info
API calls both remain supported; no extra request is added. Every contributing
format call, including supplementary quality calls, needs that association.

This is source provenance under the existing authorized platform response,
not an independent cryptographic proof that the platform tells the truth.
Object identity may establish transient data flow but is not itself source
authority. Missing/conflicting associations refuse mapping only. Instrumentation
must not change the legacy extractor's returned metadata, selection or control
flow, and must not retain response bodies, URLs, frame objects or full locals
after the acquisition ends. The implementation and actual pinned-library
positive/negative tests remain required; this clarification grants no PASS.

The durable cache accepts only a schema-valid mapping receipt with matching
original authority. Its producer cannot persist arbitrary observation objects.
Repeated same-acquisition access can read the immutable receipt; a NEW task or
acquisition cannot retag it, even when media/WAV bytes happen to match. Normal
v1 cache-hit acquisition remains available. Video-before-audio with observed
audio but no proved WAV mapping is unavailable, not an audio-absent receipt.

## Budget And Stop Semantics

The original 10,000 ms WALL clock starts at the first mapping observation,
after the preceding download. It does not pause/reset around merge, extraction,
transport, hashing, validation or finalization. Actual proof reads share the
4,294,967,296-byte allowance; individual source, sample and metadata bounds
remain unchanged. Transport preserves the original monotonic clock domain,
deadline, sequence and cumulative reads. Cache publication rechecks the same
budget inside its transaction. No new hard-preemption guarantee is claimed for
synchronous OS/SQLite calls.

Unsupported observations fail mapping eligibility without retrying the download,
extending cache lifetime, retaining vectors, extracting an additional WAV or
changing v1 transcript disposition. No fallback ID, guessed offset, silent
normalization, source replacement or consumed authorization reuse is permitted.

## Verification Scope

- `test_v3_b6ae_c_acquisition_lineage.py`: actual local mux/extraction through the
  downloader with only the remote download boundary doubled; exact cache/CAS
  context, discarded vectors and AAC priming. Earlier 8-pass source is NOT a
  pass for the subsequent lifetime correction.
- `test_v3_b6ae_c_remux_boundary.py`: exact transform grammar, selected audio,
  real memory transport, invalidation and owner lifetime.
- `test_v3_b6ae_c_audio_lineage.py`: actual staging/ASR-boundary consumption,
  strict receipt/extraction matching and translation order; not a substitute
  for mux-observer or real-model qualification.
- Observer/temporal/budget suites: structural supported-container proof, actual
  read/time/sample boundaries and frame counters across fallback paths.

Freeze the resulting source inventory only after integration. Run affected and
merged gates serially, preserve original exits and failures, and submit the
original duty mapping to a noncontributor independent I1 reviewer. No fresh
candidate, semantic review, sentinel, B7 or Stage C follows from this document.
