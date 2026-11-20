# Causal Ownership And Decisive Oracles

## Provider Track

Product store/factory -> locked adapter -> existing request guard/journal ->
actual HTTP boundary -> existing frozen error mapping -> terminal service
diagnostic -> existing authenticated private read -> runner sanitizer.

Record validated status/null and a closed error family at that real boundary.
Families: none, http_error, timeout, transport_error, response_invalid, unknown.
At most8 records PER adapter instance, ordered by actual send sequence, no
generated request IDs and no new cross-instance/global-limit claim.
Null means no HTTP response observed, not upstream200/503. Do not change either
adapter's current retry/error semantics or select another Provider. Support the
actual selected MiniMax route; any other adapter coverage must be explicit, not
assumed from shared class inheritance.

Required tests drive actual adapter sends through an in-memory HTTP transport:
200,400,401,403,402,413,429,5xx; timeout, transport and invalid response;
strict type/bounds and max8 accounting; initial/repair terminal collection;
no response text/header/URL/path/model/id/key values/length/digest; unchanged
failure mapping, no extra request, no local semantic rewrite or publication on
failure. A helper dict constructor alone is insufficient.

Credential origin/backend and proxy/trust settings remain NOT MEASURED unless
the existing safe facts establish them. No credential fingerprints, fallback
source or secret-store changes in this batch. They are configuration surfaces,
not established causes of the actual HTTP rejection.

## Producer Track

Actual _download_video_file -> owner token/recorder prerequisites -> memfd create
-> chmod -> pinned selected extractor/observer -> transport budget import ->
video/audio observation -> serialization -> pending proof -> mapping/provenance
-> callback -> qualification/write. Preserve first refusal and current lifecycle.

Closed descriptorState:
not_checked, owner_unavailable, recorder_unconfigured, create_failed,
permission_failed, ready.

Closed lastObservationPhase:
not_entered, selection, postprocessor, transport_read, budget_import,
video_observation, audio_observation, serialization, complete.

Closed exceptionFamily: none, attribute, os, timeline, value, other.
Closed causeClass: none, time_exhausted, size_exhausted, invalid, untagged.
Use owned type/cause classification only, never dynamically named classes,
exception messages, errno detail, paths, IDs, source formats or text.

Decisive composition retains production _run's actual argv/env/CWD and trusted
executable/import boundary. Its OS boundary may supply authored short A/V/DASH
instead of external transport, but must forward the observed production launch
environment rather than inherit the test parent's. Explicitly distinguish
owner-bound environment from guard bootstrap rewriting of disabled HOME or
Python isolation; do not claim unmodified native child environment from a spy.

Required cases: genuine A/V positive through actual observation -> WAV/mapping/
source write; DASH/reuse/current negative obligations retained; descriptor setup
failure versus actual untagged observer exception distinguishable; absent/
ambiguous audio still rejected; budget/stop/owner tuple mismatches/late callback
remain fail closed and preserve cleanup. Facts must come from actual stage
boundaries, not callback-only fake successes or direct store seeding.

If this composition proves a bootstrap/owner mismatch, fix only its demonstrated
owner within declared scope and prove the original failing case first. No
speculative admission relaxation or unsupported source normalization.

## Reader And Privacy Track

Exact current chapter raw envelope keys: schemaVersion, taskId, stages;
schema v3-media-grounded-chapter-diagnostic-set/v2. Each current stage schema
v3-media-grounded-chapter-diagnostic/v2 has exact keys schemaVersion, stage,
failureCode, candidateShape, evidenceCapacity, anchors, chapterBalance, quality,
repair, providerOutboundHttpAttempts, providerTransport. Existing task binding
is checked before the runner's existing identity redaction; no comparison skips.

providerTransport is required on EVERY v2 stage and nowhere on the envelope.
Its exact keys/schema are schemaVersion=navia-private-provider-transport/v1,
attemptCountKnown (strict boolean), attempts (array). Every attempt has exactly
upstreamHttpStatus (null or integer100..599, booleans refused) and errorFamily
from the closed enum above. At most8 per adapter; ordering is actual send order,
no IDs. Known=false requires attempts=[] and indicates unavailable instrumentation;
it cannot meet a current instrumented-MiniMax proof. Known=true length must agree
with the actual nonnegative integer providerOutboundHttpAttempts when the current
instrumented provider is present. family=none requires an observed HTTP status;
unknown/transport/timeout may carry null, never an inferred successful response.
An early no-provider stage uses known=false/[] and its original null count.

Historical envelope-set/v1 permits ONLY exact diagnostic/v1 stages with their
old ten fields and no providerTransport. Current set/v2 permits ONLY exact
diagnostic/v2 stages. v1/v2 mixing, unknown/missing versions or a transport field
in the wrong place are negative oracles. An explicit historical read never
satisfies current dispatch's v2 expectation; no runtime-inferred expected schema.

Explicit private v4 producer and v2 chapter profiles, exact fields/types/enums;
current dispatch must require current facts, historical v3/v1 never upgraded
implicitly. Keep all source/task/generation checks, first-failure preservation
and unknown-key dropping. Test raw secret/path/text/Provider-body poison objects
through the actual runner sanitizer and failure finalization, not helper-only
JSON scans. No new public fields, schema, endpoint, bytes or protocol refreeze.

## Full Acceptance Boundary

Focused actual compositions -> final static review -> impact-required serial
complete Runtime/StageB -> exact cleanup -> concentrated independent I1.
No green-count target. Diagnostics-only PASS is not actual support, Provider
restoration or B6. A future one-use observation must actually establish both
tracks' required facts before another six-source quality candidate is justified.
