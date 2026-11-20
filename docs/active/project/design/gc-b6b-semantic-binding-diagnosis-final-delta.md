# Submission02 Remaining Deterministic Delta

Same seven paths, original S1-S12 and C1-C5. No new macro gate or live scope.
Reviews: Runtime 01a1c0ad-0572-7950-8a28-536b6c2a158f; harness
01a1c0ad-05c2-7c01-a9c8-9059ac57d30f plus input
01a1c0ad-b22d-7561-ac58-fc5110a0e304. No tests executed.

Keep the corrected first workspace consumer, fixed state enum, stable existing
failure code, separated positive/BD05 snapshots and exclusive private temporary
write. Do not undo those working changes or rewrite unrelated parts.

## D1: Call-Scoped Collector, Not Task Cache

Use a fresh invocation-scoped collector (ContextVar with a token reset in
finally is suitable) around the original validation pipeline. Return a copied
fixed-fact snapshot. Do NOT store/reuse the mutable dict by task ID on the
authority object. Subsequent calls must not mutate an earlier result, and
independent contexts must not share observations. Invalid input such as []
must retain the original None result rather than reaching a hash-key TypeError.
Preserve the original source-document input guard and exceptions.

Every existing validation point may observe into the current collector; outside
that collector it keeps the original behavior without a new task cache or I/O.
Nested context restoration must be explicit. Do not add an observer-dependent
authorization branch. Test sequential snapshots, invalid inputs and separated
contexts using actual owner methods, not a second validator.

## D2: Per-Predicate Facts

Do not mark extraction and ASR invalid together for every matcher failure.
If resolver fails before extraction is read, extraction remains not_checked.
If extraction is validated but a different consumption field mismatches, do not
invalidate extraction. Record each fact only at the original reached predicate;
preserve the joint qualification refusal and its original evaluation order.
Do not add reads, reset a valid fact to fit another failure, or use a broad catch
to claim unperformed checks. Extend real negative-case assertions to exact facts.

## D3: Complete Owned Reader and a Non-Vacuous Link Test

Validate all components between the actual owned media root and the diagnostic,
including product-evidence and diagnostics, not just the final task directory
and file. Reject links/foreign roots before reading. The linked-file negative
must point to a VALID matching diagnostic JSON, not invalid text that would fail
parsing even if followed. Assert the link target stays unchanged. Keep exact
schema/required facts and fixed semanticState filtering already implemented.

## D4: Bind Every Node Prerequisite Explicitly

The runner prepares Provider metadata BEFORE it reaches the Runtime proxy.
Bind an owned metadata SOURCE via NAVIA_WP_B_VISION_PROVIDER_DB and all relevant
owned dependency roots; otherwise the resolver falls back to repository DB.
Reuse the existing createOwnedPrerequisiteState / bootstrapHandoffProviderMetadata
in test/_fixtures/sealed_v2_handoff.mjs and its genuine SQLite metadata-only
fixture as appropriate. Read their actual return fields; do not author a parallel
provider resolver or fabricate a capability proof. Use the prepared interpreter
and existing operator bootstrap, never an installation or real Vault/Provider.

The synthetic Cookie alias is already valid: owned_session resolves
NAVIA_BILIBILI_COOKIE_FILE before NAVIA_V3_BILIBILI_COOKIE_FILE. Do not change
that correct part or perform an extra credential check.

## D5: Ownership From First Acquisition Through Final Return

Node setup must enter one ownership-aware try/finally BEFORE SQLite seeding,
helper preparation, starting listeners or consuming a synthetic grant. Await
both owned listeners closing. Capture actual diagnostic/cleanup receipt facts
before deleting exact roots, then assert actual roots are gone after the helper
returns. Do not require a deleted diagnostic file to exist afterward. A setup
failure must also close resources/remove the exact owned roots. No prefix sweep.

Python _spawn_route_child must similarly finalize the actual newly created
child root on success AND failure. Assert child ownership inside that child
using its real configured private root and actual diagnostic path, not a fixed
privateRootOwned=True. Parent receives structural facts only. Replace task-ID
self-comparison with actual diagnostic.taskId vs returned task.taskId.

Limit the call recorder to exactly ONE tested source decision and restore its
wrappers in finally. Earlier fixture calls to audio_origin_milliseconds must not
pollute the expected sequence. Keep positive diagnostic captured before BD05
and negative after the real mutation, never manufacture the positive record.

## D6: Finish the Existing Behavioral Oracles

S1 compares original observables/call order, not a method with its own delegate.
S3 asserts exact reached source/mapping/extraction/ASR facts in existing real
mutations. S8 must cover a real bound return and original refusal/exception
under a failed diagnostic sink, with unchanged authority target bytes and raw
cleanup behavior. Add diagnostic consistency to existing stop/revoke/expiry
controls; do not replace them with names, comments, static regex or skips.

No test claim is accepted until Codex actually executes it in the isolated
serial lane. Do not run it yourself. If one shared fixture outside the seven
paths truly must change, return that concrete dependency before any extra write.

## Writer Boundary

Only after exact machine activation, complete D1-D6 continuously, STATIC ONLY.
No tests/imports/probes/build/model/Runtime/browser/public network/Provider,
credentials/user media, candidate, dependency install, git, historical artifact,
evidence/docs/control/private-tool changes. The earlier five draft edits remain
a recorded scope deviation, not a permission. Return exact seven hashes and
actual proof mapping as WRITTEN_NOT_EXECUTED; then idle. No root-cause/PASS claim.
