# Subtitle Source-Proof Recovery

Status: P1/P2 USER APPROVED; EXACT POLICY AND PACKET AWAIT INDEPENDENT FREEZE.
Owner: Codex. Read `01-policy-decision.md` and `02-independent-design-review.md`.
The exact successor proposal is
`../../contracts/gc-b6b-source-proof/ADJUDICATION.md`; it resolves the detailed
handoff/revocation and revision-2 adoption rules absent from the initial design.
Coordinate: V3 / V3-5.10 / Stage B / B-6. This is one repair inside the existing
B6 plan, not a new release stage or replacement for the original 75 I1 duties.

## Evidence and Objective

The corrected owned-synthetic diagnosis is accepted with disclosed recording
gaps. ASR reaches a real semantic generation and display binding. Primary
subtitles publish semantics but do not obtain an eligible mapping/binding.
The exact historical child08 routes remain unknown. Read the diagnostic
corrective review; do not convert that evidence into historical attribution.

Repair the production subtitle-to-display path while keeping the first successful
subtitle route authoritative. Its text and movie-time timestamps must remain
unchanged. Do not replace subtitles with ASR output, fabricate an audio fact,
reinterpret null audio, extend raw lifetime or weaken display admission.

## Proposed Candidate and Rejected Shortcuts

The candidate supplies genuine auxiliary audio consumption during the existing
visual full-video acquisition. It uses the same acquisition and actual observed
WAV, the current native ASR provider, transcript validation and cleanup owners.
The auxiliary text is discarded and never becomes semantic evidence or a public
transcript task. This is source verification, not a second competing input route.

No D1 bytes, schemas, public endpoints, quality thresholds, request cap of eight,
registry denominator, model selection or protocols are proposed to change.
Independent review found that the product-purpose and credential-to-local-work
handoff rules need a narrow versioned policy decision; overall contract change
cannot be called none. The user explicitly approved P1/P2 on 2026-11-08;
exact versioned policy and implementation packet still require independent
freeze. Standing retry permission was not used as a substitute for that decision.
The existing `TranscriptAudioConsumption` must continue to mean real successful
ASR consumption and cleanup, not a generic WAV hash check. A non-ASR verifier
would need a separate versioned contract decision and is not this candidate.

An auxiliary ASR operation adds real CPU/model work. It is not free, and its
invocation must be distinguishable from the primary transcript route in private
structural diagnostics/tests. No claim of zero ASR work merely because no public
ASR task was created. Existing native memory, CPU and deadline ceilings remain.

## Ownership and Sequence

1. `MediaProductMaterializer` holds its existing task lock and checks current
   source authority. Local imports resolve first and never enter this path.
   Existing text-only materialization and subtitle acquisition are unchanged.
2. Its snapshot-resolved `YtDlpMediaDownloader.acquire_video` obtains the actual
   full part through the existing cache/download owner and an explicitly pinned
   acquisition-access context, not a materializer-owned naked credential list.
   After acquisition/cookiefile/copy cleanup, verify actual full-video bytes and
   commit the local handoff while that authority remains valid. On an existing
   complete same-acquisition proof/handoff, reuse it without Cookie, extraction,
   ASR or another download.
3. Only a fresh active pending observation may produce new proof. If the actual
   selected audio requires it, extract a real WAV in this visual sandbox, read
   its actual shape/duration/hash, and finalize the existing physical mapping
   while the original bounded observations are live. Record actual extraction.
   No re-probe of old input history, second raw video or saved sample vectors.
4. The downloader invokes one injected, private source-proof consumer with an
   exact task/source/acquisition/dependency/consent/cache/content binding and the
   actual `AcquisitionAudioRef`. No client path or free-form request is accepted.
5. `SenseVoiceTranscriptService` owns a private synchronous proof operation.
   It shares the existing native execution lane, provider factory, staging byte
   checks, `transcribe`, validator, close and durable consumption owner. It does
   not create entries in public `_tasks/_requests/_private_results`, expose
   auxiliary text, change the projection, or call coordinator complete/cancel.
6. A composition-root injected `TaskAudioStager` reads from the visual sandbox,
   but uses the original ASR task-root and receipt DB. Every before/after staging
   validation must use that same injected instance, not the primary stager by
   accident. The native provider uses the existing ASR root and verified model.
7. Cleanup ownership is split precisely: provider closes its owned process and
   output; stager removes its own staged WAV; downloader deletes only the input
   WAV it just published, using the existing artifact owner. Neither auxiliary
   participant cleans the whole visual sandbox or another task's directories.
   All three cleanups must succeed before publishing a new durable consumption
   fact. Cleaned-up video/frame processing continues under the materializer.
8. The normal source-consumption recorder rechecks current acquisition/cache
   facts. Materializer builds the catalog, then existing semantic/display owners
   publish and admit it. Source proof never substitutes for those live fences.

## Task Reservation, Cancellation and Failure

The execution lock alone is insufficient: primary `create()` stages before
taking it. Reserve auxiliary use under the service's state lock BEFORE staging.
Reject an existing primary request, conflicting proof, in-flight use or an
already-owned staging directory. Primary creation must also respect a live proof
reservation. A caller that never owned a directory may not clean it up. Remove
the short-lived reservation in `finally`; do not build a second durable job lane.

Compute one monotonic proof-operation deadline from the existing ASR timeout
formula and actual WAV duration, no larger than its existing ceiling. Waiting
for the shared lane, staging and inference consume that budget; do not start a
fresh full timeout after waiting. Take the lock in bounded cancellable waits.
Pass at most the remaining budget to the native host and retain its existing
termination/cleanup grace. Deadline expiry never authorizes publishing proof.

Cancellation is monotonic and fail-closed. An Event-compatible internal object
may delegate `is_set()` to current source authority and local cancellation;
the actual native host already polls it. Check before/after waiting, staging,
model load, inference and before durable publication. A missing/throwing authority
check cancels. Do not poll OS credentials, read Cookie values repeatedly, renew
leases or install a new authorization owner. Final source/display publication
fences still reject changed source, consent, generation or expired cache.

Auxiliary success means actual `load -> transcribe -> validate_transcript`, not
`self_test`, a hash-only read or a fabricated success state. Empty/non-speech,
wrong model, unsafe input, failure or cancellation produces no new qualified
consumption fact. An actual audio track with no speech is NOT audio absence.
Keep the existing source eligibility for truly absent audio; do not broaden
silent-source transcript eligibility in this repair.

An unsupported optional proof leaves legacy subtitle capability honest and
unbound; no hidden retry, subtitle replacement or false display success. Cleanup
failure is different: propagate the existing cleanup-failure terminal behavior
through materializer, never swallow it in an optional-proof exception handler.
Completed descriptive facts are not capabilities: cancellation after a fact was
written must still make it unusable at the actual live publication/admission
fence; do not claim one pre-write check is an atomic cross-owner transaction.

## Cache, Recovery and Timeline

A same-acquisition complete proof can be reused. A warm cache with no matching
acquisition proof cannot be retrofitted, retagged or redownloaded to manufacture
that history. Partial mapping without actual successful consumption is not a
complete proof. Do not retry auxiliary work on a second materialization attempt.
Keep original cache creation/expiry and access semantics; no TTL refresh.

Use the existing task-scoped audio-consumption metadata and recovery owners.
After cleanup/restart, an honestly completed fact can be read without raw media;
partial or conflicting state cannot become success. Existing exact manifests
can authorize owned cleanup, never path-prefix sweeps. The current stager creates
and writes WAV before publishing its owner manifest: a crash in that gap has
insufficient recovery ownership and remains CLEANUP_INCOMPLETE/BLOCKED with
honest residual evidence, not automatic deletion or claimed zero residue. A
broader staging-ownership redesign is not silently part of this repair. Old
immutable semantic artifacts and prior failed evidence are untouched.

Materializer must select the time basis from the authoritative selected input,
not the mere presence of an audio proof: primary subtitles are already movie-time
and retain their timestamps; primary ASR's WAV-local segments receive the actual
proved offset once before catalog creation. Do not rewrite an existing catalog
or derivative to repair times. A real nonzero-offset fixture is required.

## Bounded Implementation Shape

The complete explicit file allowlist is in `03-implementation-packet.json`.
It includes the original four proof owners plus credential/settings/task-store
handoff composition and the narrow browser cancellation bridge. New work uses
consent revision 2; old grants are not upgraded. Current public DTO shapes stay
unchanged, but expired-lease authenticated revocation for an actually consumed
handoff has explicitly amended behavior. Do not modify D1, the mapping validator,
InputAuthority qualification, ASR engine or primary input selection to force a
binding. Only data declarations may change in execution closure; do not weaken
the closure algorithm or unrelated harness. Report an actual owner gap instead
of silently widening the packet.

Tests may extend the two diagnostic files only to make the intended-positive
target green under the repair and to observe actual owners; preserve all prior
run evidence. Add one focused source-proof test module. Do not weaken existing
negative tests or turn red into expected-null. The old diagnostic-only BD04
terminal assumption must be adjusted to observe either an honestly bound result
or its actual refusal, not require a rejection after the repair succeeds.

## Decisive Verification Groups

- SR1: real production app acquisition/materialize/synthesize/workspace with
  subtitles, genuine local remux/WAV/staging/cleanup and model-free boundary
  inference that consumes that WAV; original route/text/time retained, binding
  succeeds. Keep the original ASR positive control with no extra auxiliary work.
- SR2: real nonzero audio-origin fixture; subtitle movie-time unchanged and
  primary ASR offset applied once, catalog and binding agree.
- SR3: same-task primary/proof conflicts and cancelled waiting; no foreign
  directory deletion, simultaneous native lane, indefinite queue or fresh timeout.
- SR4: inference/validation and each of provider close, staging cleanup, input
  WAV deletion failure; no eligible new proof, cleanup failures remain terminal.
- SR5: cancellation/authority change at inference exit and publication; no new
  display binding after cancellation, no exposed auxiliary transcript.
- SR6: complete same-acquisition cache reuse versus partial/unproved or foreign
  cache; no extra download/ASR, retag or raw lifetime extension.
- SR7: actual metadata recovery after cleanup/restart, interrupted staging remains
  unqualified and owned cleanup works; immutable semantic bytes remain unchanged.
- SR8: local import, text-only, primary ASR, frozen native resource and HTTP
  request bounds remain unchanged; structural proof diagnostics contain no text,
  media, private path, Cookie, key or Provider identity.

These are regression groups inside one repair, not a new release denominator.
Run focused checks while implementing, then one full Runtime suite at batch
close because shared production Python changes. The exact packet now also
touches Background cancellation and closure data declarations: run frontend
typecheck/build/tests and one consolidated Stage B suite, serially, once after
the whole delta stabilizes. Do not rerun unrelated relay suites unless their
frozen scope changes. Real candidate only after scoped independent review.

## Required Design Decisions Before Dispatch

Resolve these in the bounded independent design review, not inside production:

1. Confirm that auxiliary local verification under the existing five consent
   scopes preserves `firstSuccessfulRouteIsAuthoritative` and does not violate
   the PRD's limited ASR-fallback promise. The auxiliary result cannot compete
   with or replace that successful route. If this is a product-promise change,
   state the exact versioned decision needed; do not call it none.
2. Identify the existing handoff between credential access and task-local
   processing. Credential lease TTL is 60s; existing full-length primary ASR
   can outlast it. Do not silently renew/ignore a lease or impose a guessed 60s
   inference budget. Bind local processing to the actual existing task/consent
   authority while retaining credential access and expiry cleanup rules.

No implementation prompt is active until these are resolved, this exact design
is independently reviewed, and execution-control binds one complete packet.
No new candidate, child, Provider probe, browser, real media or review is enabled.

## Conditional Batch Order After the Policy Decision

Prepare one consolidated packet, not one approval per file:

1. F1: write the explicit versioned purpose/handoff amendment with exact
   compatibility and adoption rules; retain old policy bytes and evidence.
   Independently freeze it before production. Approval of P1/P2 alone is not
   an implementation or candidate dispatch.
2. F2: specify the credential-to-input handoff owner before proof integration.
   Trace the actual short-lease and persistent-setting paths separately, the
   release of caller credential copies/cookiefile, expiry before handoff, and
   all task cancellation/revocation connections. The current plain credential
   list is not itself a revocable processing capability. If changes to
   `credential_transport.py`, `portal_settings.py` or acquisition coordinator
   are needed, list them explicitly in that reviewed packet; the current
   four-owner implementation estimate does not silently authorize those edits.
3. F3: implement the real auxiliary-consumption path and route-specific timeline
   handling under the frozen handoff. Preserve exact ownership, single native
   lane, cancellation/publication fences and no cache/history backfill.
4. F4: run the decisive SR groups and existing diagnostic positive target, then
   one recorded full Runtime gate for the shared production delta. Keep actual
   original exits and all corrective logs. Independent noncontributor review
   closes the whole batch. Do not resume the original CLI on an incomplete
   packet or add an unapproved default timeout/install to make it run.

Only an accepted implementation checkpoint can enable a new fresh candidate
under standing authorization. Candidate identity/budgets, independent semantic
review, B7 and Stage C remain their existing separate obligations. There is no
new release stage or denominator in F1..F4, and no current product progress is
claimed merely because this conditional sequence has been written.
