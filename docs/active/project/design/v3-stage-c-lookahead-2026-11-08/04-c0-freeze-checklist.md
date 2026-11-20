# C0 Freeze Checklist: Proposal Only

This consolidates the existing four lookahead proposals, not a new stage or
activation. B6 is negative and B7/C remain unpassed. No schema, route, budget,
policy or implementation is frozen by this checklist. Read-only advice:
McClintock submission 01a1c0b7-3bea-7291-af87-f8c08da0e208.

## One Freeze Package After B7

| Existing decision | Required exact frozen artifact | Actual production seam |
| --- | --- | --- |
| Graph-purpose authorization | issuer, purpose=concept_graph, policyVersion, consent receipt identity, task/revision/semantic binding, input scope, revoke/read-only rules; recheck before send and publish | Runtime consent/input authority plus MediaComprehensionService |
| Immutable concept graph | exact artifact schema/version/key sets; generation/hash algorithm; task/revision/source/semantic/derivative/catalog/authorityEpoch; node/edge references, relations, bounds, honest no-reliable-relation result | MediaComprehensionService.semantic_projection, graph adapter, immutable TaskStore artifacts |
| Shared eight-request continuity | durable task/root/locked-Provider anchor owner; journal identity/sequence, initialization, absent/reset/replacement refusal, crash recovery and legacy-task handling | ProviderAttemptJournal actual send boundary and MediaTaskStore transaction |
| Graph vs layout CAS | operation states/codes/idempotency/replay/cancel, input+consent+generation fence, CAS winner/recovery/loser cleanup; separate graph generation/hash and layout revision/coordinates/viewport | New graph transaction using existing TaskStore patterns; separate layout owner |
| Legitimate H-preview input | one fresh predeclared authorized same-build task, actual remaining budget, source/purpose, lifecycle/retention and exact cleanup; usable live TaskStore for preview | Official product task creation, Runtime/extension/session owners |

The existing consent:true synthesis call is not graph-purpose consent. Natural
raw expiry is not a consent revocation, but it never renews Cookie/media access.
Existing chapter/keypoint trees are not concept graphs. Graph publication does
not rewrite semantic bytes/head; layout does not change graph meaning or cross
generations. B6 private bundles after ordinary cleanup are not live tasks and
must not be restored into a database. Repeated task creation is not a budget
reset strategy. Any actual new policy boundary must be explicitly adjudicated,
not reported as contract-change none.

The current journal can recreate missing state; therefore the graph path needs
the durable anchor checked at EVERY outbound send, including observer-binding
failure. File presence once or HTTP-count summary is not sufficient. Freeze
the missing/invalid/unknown behavior before writing the adapter or UI.

## Small Mandatory Proof Set

Keep the existing sixteen-row case manifest, without another speculative matrix:

- Real authorized graph generation, independent relation/grounding checks, valid
  references and honest rejection/no-reliable-relation behavior.
- Shared request boundary and missing/replaced/reset journal: zero unauthorized
  sends, no hidden reset and no purpose substitution.
- Both orders of cancel/generation change vs publish; CAS loser and crash recovery
  cleanup without changing the accepted semantic head.
- Same-generation layout reopen and conflict; cross-generation refusal.
- Legitimate fresh preview task with actual budget and real node seek, followed
  by the existing route/PNG/timeline/wrong-source/offline/four-viewport/keyboard
  checks. Source provenance and cleanup requirements remain unchanged.

These are behavioral proofs, not schema fixture counts or source string scans.
The existing display transaction is a pattern, not an already implemented graph
CAS. Source reads and advice do not establish a product PASS.

## One Continuous Implementation Batch

C0 must bind exact API/schema/fixtures, the reviewed source before-hashes,
production/test support allowlist, owner-to-case mapping and actual command
argv/cwd/deadline/original-exit evidence. Then one writer completes continuously:

1. C1: Router/Shell/ComprehensionViews semantic text and diagram surfaces.
2. C2: timeline/Jumpback/bridge and actual seek behavior.
3. C3: graph service/adapter/journal/TaskStore/runtimeClient/React Flow and layout.
4. C4: official entrypoint progress/cancel/offline/focus integration.

Stable-source serial verification and one concentrated independent review follow
the batch; H-preview is early user feedback, not E3 formal signoff or V3 PASS.
This preparatory checklist does not enable any implementation before B7 and the
exact C0 contract/security review. Later D/E, full real matrix, V3 exit and the
mandatory V3-CLOSEOUT-R retrospective remain on the delivery plan.
