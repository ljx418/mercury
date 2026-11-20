# Source-Proof Policy Amendment P1/P2

Status: proposed exact policy under the user's 2026-11-08 P1/P2 approval.
Not active before noncontributor review, approved freeze and machine dispatch.
This explicitly amends product purpose and expiry/handoff behavior. Do not
report contract change none. Old D1, legacy contracts/protocols and evidence
remain unchanged; this package supersedes only the rules named below.

## Adoption and Compatibility

The active profile is `navia-media-source-proof/v1`, bound to the same five
consent scopes with `bilibili-media-consent/v1` revision **2**. New processing
under this profile requires fresh revision-2 consent; do not silently upgrade
old grants or source authorities. Legacy reads remain valid; old tasks, source
receipts and semantic/display generations are never rewritten or backfilled.
No new public DTO fields, endpoints, cloud permission, credential name or model
are introduced. New internal browser registration has its own versioned schema.

The application explicitly composes the approved profile. Environment toggles,
user-authored receipt JSON and a self-declared profile name do not enable it.
The frozen package must be sealed as data in the executed snapshot. A shape
fixture is not behavior proof; a handoff projection is not an authorization.
The private UTC format `navia-utc-millisecond` is an asserted canonical real UTC
instant with exactly three fractional digits, checked by the standard-library
calendar parser and exact roundtrip. Register it explicitly; never silently
ignore unknown formats or install an optional date-time dependency to proceed.

## P1: Proof-Only Native Consumption

Primary route arbitration is unchanged. On successful subtitles, visual
materialization may perform at most one same-acquisition auxiliary native ASR
to establish the current D1 qualification. It performs actual WAV extraction,
stage/read/hash, the verified provider's `load/transcribe`, transcript validation,
provider close and exact staging/input-WAV cleanup before publishing the existing
`TranscriptAudioConsumption`. No self-test/hash-only success, new public ASR
task, auxiliary transcript publication, subtitle replacement or primary-ASR slot.
Additional local inference cost must be disclosed by the revision-2 consent copy.

Reserve the task before staging and use the same native lane. Conflicting
primary/proof requests reject before touching foreign staging. Waiting consumes
the one bounded ASR operation budget; never reset a full timeout after waiting.
Apply the existing maximum/formula and native resource limits, not new ceilings.
Only the owning downloader deletes its WAV; no whole-visual-sandbox cleanup by
the auxiliary consumer. Cleanup failure dominates optional proof failure.

New proof requires the original fresh pending acquisition observations. Complete
same-acquisition proof can be reused without another ASR/download. Partial or
foreign warm cache cannot be retagged, re-observed as original input, redownloaded
for proof or given a new TTL. Unsupported/non-speech/failure/cancellation yields
no newly eligible proof; preserve honest legacy subtitle capability.

Subtitle times are already movie-time and remain unchanged. Only primary
WAV-local ASR segments receive the proved offset, once, before catalog creation.
The actual selected-input owner supplies the basis; presence of a new audio
proof alone must not select it. Existing D1 proof and admission checks are intact.

## P2: Credential Access and Local Input Handoff

The existing credential resolver owns an explicit task-bound acquisition access
context. Select exactly one authority before retrieval: an explicit short lease
or the verified configured persistent session generation. Do not catch expiry
or revocation and silently switch authorities. The materializer must not receive
or retain an unowned naked credential list while local ASR is running.

The existing downloader completes its credential-dependent acquisition and
cookiefile cleanup; the access owner clears/releases its temporary credential
containers. This means reference/container release, not a claim of physical
erasure of immutable Python/JavaScript strings. The persistent OS secret itself
is not deleted merely to release a task copy. No values or value-derived digests
enter handoff metadata, logs or public evidence.

The input handoff is the **verified full video**, not subtitle JSON, a lookup
record, a download-start event or a claimed WAV. Its actual regular owned bytes,
digest/size/cache generation, task/source/acquisition, current dependency,
consent revision and source authority are verified. WAV extraction is a later
local derivation and still independently satisfies every D1 requirement.

Commit the handoff only after credential-dependent work and copy cleanup are
complete, while the selected authority is still valid and not revoked. Serialize
the selected lease's expiry/revoke check with this commit. Persistent settings
use a non-secret generation invalidated by disable/delete/replace; timestamps
alone must not allow disable/re-enable or delete/recreate resurrection.
Use consistent credential/settings-to-task-store lock order. Callbacks latch stop
outside owner locks; never wait for materializer/native cleanup under those locks.

Before commit, natural expiry aborts and requires owned cleanup, including a
download or validation still in progress. Do not grandfather in-flight downloads
or extend the 60-second lease. After commit, natural credential expiry destroys
credential access but permits already-authorized local work within its existing
budgets and original source lifetime. The local handle never authorizes new
network/credential work. Same-acquisition local cache use must not reacquire
Cookie unnecessarily. New acquisition still needs current valid authority.

The handoff is held by current task/source ownership, with a private audit row
and runtime owner epoch. Its serialized projection cannot be replayed as a handle.
After Runtime restart, unfinished handoffs support cleanup/audit only, never
automatic processing resume. Completed consumption facts remain readable through
their existing strict owner; they do not grant processing or credential access.

## Revocation Is Not Natural Expiry

For an actually consumed handoff, retain only an in-memory verifier of the
original revocation token and exact originating authority/task relationship.
It is not a Cookie hash, is not persisted, and grants no network access.
Natural expiry still clears credential values and the original token material.
An authenticated DELETE using that same original token may revoke its associated
local work after expiry: return the existing successful response shape with
lease state `revoked`, without changing its original expiry or reactivating it.
Wrong tokens remain refused. An expired lease with no consumed handoff keeps the
legacy expiry response. This conditional behavior change is explicitly amended.

Unused/attached/published-attempt lease cleanup cannot revoke an unrelated
existing task. Stop only handoffs that actually consumed that authority. A
configured persistent authority similarly signals only its bound tasks when
disabled, deleted or replaced. Do not poll Cookie/OS key to discover revocation.

Source cancellation/replacement, consent/permission revocation, original page
closure/semantic source navigation, explicit credential revoke, source expiry,
resource deadline and shutdown monotonically stop affected local work. Check
before/after waiting, staging, load/inference and before proof publication.
Existing final source/display fences still apply; one pre-write check is not an
atomic cross-owner publish grant. Facts already durably written do not make a
revoked source eligible. No actor deletes another actor's live sandbox.

## Browser Lifetime Registration

Before executing a newly created portal acquisition, the production client
registers its task/source and original tab with the Background owner through
`navia.mediaProcessingOwner/v1`. Background accepts only trusted extension
documents, resolves the actual tab and full page source identity and verifies
the actual Runtime acquisition source/current task. Bind the exact tab event
epoch across asynchronous validation. Wrong/missing/changed bindings refuse
before acquisition execution; do not infer the owner from whichever tab is
active later. Registration is immutable/idempotent for the same binding.

On that tab's closure or semantic BVID/part navigation, call the existing
authenticated task-projection cancellation owner. Other tabs and harmless URL
tracking/hash changes do not cancel it. Permission/policy revocation cancels the
registered adapter's tasks and revokes their actual credential handles. Normal
attached/published lease release must not be confused with such revocation.
Terminal unregistration requires actual authoritative terminal/cleanup evidence,
not a caller's `complete` label. No public page message, content script or
unrelated tab may register/drop another task's lifetime binding.

## Recovery and Residuals

The current staging owner writes bytes before its ownership manifest. A crash
in that gap remains CLEANUP_INCOMPLETE/BLOCKED; do not invent ownership, delete
by prefix or claim zero residue. Completed owned manifests use existing exact
cleanup/recovery. Preserve immutable semantic bytes, original cache lifetime,
old evidence and cleanup-failure dominance. Broader staging redesign is excluded.

## Implementation and Acceptance Boundary

The exact allowed file/case/command manifest and complete ClaudeCode prompt are
reviewed together. Offline owned synthetic media, real local decoder and
loopback Runtime are allowed only after freeze/dispatch. Models and final HTTP
transports remain named model-free doubles; no real Cookie, user media, Provider,
public network or visible Chrome. No child, candidate, review, sentinel/B7/C.
One focused repair gate, one Runtime full gate, affected frontend type/build/tests
and consolidated Stage B gate run serially with original exits retained. Prior
75 duties stay scoped accepted, not automatically re-passed by this amendment.
