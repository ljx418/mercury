# Stable Producer Binding Proposal

Status: PROPOSED / NOT ACTIVE. Codex architecture lane. Do not implement this
document until bounded independent review and explicit machine activation.
Let the current F1 command finish unchanged; retain all partial source edits.
This is an explicit proposed amendment to R1, not a claim R1 already passed.

## The Actual Boundary

Producer work and the final outline/workspace observation are different moments.
MediaTaskStore transitions increment revision. A comment asserting these moments
always have the same revision is not proof. Conversely, accepting any producer
revision or skipping an unknown acquisition comparison violates05.

The producer's stable owner is the acquisition: its taskId, sourceIdentity and
once-created acquisitionRecordId already belong to the coordinator. The owner
can expose them without consulting a source-consumption document that may be
absent at exactly the failure being diagnosed. New private instrumentation must
not depend on successful publication to explain unsuccessful publication.

## Proposed Minimal Internal V2 Contract

Do not introduce a second expected-envelope store or a new public route merely
to reconstruct a moving outline revision. Instead explicitly version the PRIVATE
producer diagnostic to navia-media-source-producer-diagnostic/v2 with exactly:

- schemaVersion: that literal v2 identifier.
- taskId: the actual acquisition task identifier.
- acquisitionRecordId: the existing actual coordinator acquisition identifier.
- sourceIdentityDigest: SHA-256 of that acquisition's actual source identity.
- stages: the existing exact five stage keys and exact outcome/refusal records.

There is NO taskRevision field in this private v2 record. A v1 record, extra
revision field or missing identity is rejected, never accepted by a fallback.
The outer machine receipt, artifact and semantic/display identities keep ALL
their existing revision/generation checks unchanged. This proposal changes no
public contract, frozen schema, quality or candidate-positive rule; it expressly
changes the new internal diagnostic identity contract rather than pretending a
revision comparison occurred. Earlier D1/P1/P2 versioned changes remain declared.

## Actual Owner Wiring

Producer expected tuple comes from a best-effort read-only app-injected resolver
using coordinator.get(task_id). Compare the requested task and selected source
with the actual owner tuple; do not mint a new acquisition id, read credentials,
resolve dependencies again, or copy identifiers out of a diagnostic. Bind a trace
once; mismatched later observations cannot retag it. Unresolvable owner identity
makes diagnostic evidence unavailable without altering the original operation.

The runner independently resolves the current tuple through the EXISTING
authenticated local acquisition GET route while its owned Runtime remains live,
cross-checks task/source against its own current observed task and frozen source,
then compares all three stable components unconditionally before projection.
No source-document directory enumeration, filename heuristic, lexical-last
receipt, new endpoint, public-network request or seeded production authority.
If the existing route cannot provide that tuple in a required failure state,
report the actual gap; do not add an endpoint or silently change the proposal.
Unavailable/malformed/mismatched expected tuple gives unavailable diagnostics.

Authentication is the route's ACTUAL authenticate_bootstrap contract, not an
assumption that arbitrary companion headers are interchangeable. The product
app composes MediaCredentialAuthenticator(companion_session_broker.accepts),
so its existing validated companion-session branch may be used with the exact
owned extension origin. Prove the real GET accepts that real issued session and
rejects missing/invalid authentication and a foreign origin. Do not weaken the
route, read a new master credential, log headers/body or add an auth bypass.
Only the required task/source/acquisition tuple survives the response projection.

This diagnostic describes the actual producer invocation represented by its
trace, NOT the later semantic request or an outline revision. Cache reuse must
not fabricate reached stages or overwrite a valid trace with an unbound trace;
retain real cache/provenance bytes and distinguish skipped/unreached facts from
earlier cold-production evidence. No stage merge across separate executions.

## Decisive Proof And Scope

Within the same nine allowed files and real guarded fixture:

1. Cold DASH: real producer owner tuple, source bytes and independent reader.
2. Source-document ABSENT: expected acquisition still comes from the real owner;
   the actual bound first refusal is readable, not success-only readiness.
3. Outline revision advances: stable producer binding remains valid while the
   outer receipt/TaskStore revision checks still use the correct current owner.
4. Foreign/missing acquisition, task or source; unknown expected owner; v1 or
   extra/missing v2 keys: unavailable, not a partially accepted current record.
5. Existing exact stage/type/refusal-consistency, cold/nonlink writer, diagnostic
   noninterference, partial source/mapping writes and causal progressive negative
   retain their05 obligations. T2 positive stays OPEN under03.

Production proofs may not be replaced by a fake tuple-returning owner; external
network/model/Provider boundaries only are doubled in the real pipeline. Narrow
consumer-negative fixtures must be identified as consumer tests, not acquisition
production proof. Preserve actual before/after source/test pins and every failure.

This proposal does not authorize more files, guarded tool changes or live scope.
After review, update the explicit packet/control amendment and current prompt,
then continue the consolidated offline batch. Hold F4/F5 until focused proof and
static closure. Independent final I1 remains required; no B6/Stage B/V3 PASS.

## Independent Design Review

McClintock01a1c1b0-97f6-7121-84ca-ed15d0f2003d: bounded architecture READY,
actual coordinator/get owner and existing route support the tuple even when the
source document is absent. Stable acquisition binding is not automatically proof
of the latest invocation; preserve explicit invocation/cache fact boundaries.

Planck01a1c1b1-4c92-7c70-ae3d-1eda66fe91f3: separate proposal READY subject to
the explicit existing bootstrap-authentication clarification above. This is not
acceptance of current v1 code or its tests. Both reviews left T2 positive open.
