# C3 Architecture Outline

PROPOSED ONLY. Raman read-only contribution
01a1c9fc-cf8c-7942-924b-d48b338cbd57, based on actual PRD section18/current owners.
Not C0 freeze, an implementation dispatch or independent acceptance. B7/C0 must
first bind exact final sources/contracts/cases/commands and resolve the decisions
below. The contributor cannot independently approve future C implementation.

## Reuse And Gaps

| Actual owner | Reuse | Missing |
| --- | --- | --- |
| comprehension/service.py::_mindmap | Existing chapter/keypoint tree | Concept objects and grounded concept relationships |
| product/ComprehensionViews.tsx::mindmapFlow / InteractiveMindmapView | React Flow, evidence navigation, seek | Genuine relation projection and persisted layout |
| comprehension/service.py::semantic_projection | Actual derivative/catalog identity | Separate graph producer and validator |
| task_store.py::commit_display_generation / cancel_display_operation | Transactional fence/cancel/recovery patterns | Graph operation/CAS/artifact and separate layout records |
| app.py / runtimeClient.ts synthesis API | Privileged transport and exact validation | Versioned graph API and graph-purpose authorization |

## Proposed Data And Ownership

Keep the graph an ADDITIONAL immutable artifact, not a replacement derivative,
semantic head or renamed chapter chain. Proposed binding contains task/revision/
source, semantic generation, derivative/catalog hashes and BOTH distinct semantic
and source authority epochs. They are not interchangeable authority counters.

Proposed nodes contain id/label/evidenceIds/jumpEvidenceId; edges contain id/
source/target/relation/evidenceIds. Runtime resolves jump source/time from the
bound catalog. All endpoints and references close; one node's jump reference
belongs to that node. Generation-local unique IDs make no cross-generation claim.
Proposed relation vocabulary is supports/contrasts_with/causes/example_of/part_of,
with explicit direction semantics; no automatic co-occurrence/related edges.
Exact vocabulary, bounds, canonicalization, generation/hash derivation and receipt
keys remain C0 decisions, not approved constants imported from this proposal.

Relations require genuine grounded edges. An explicit no_reliable_relation result
with empty edges is honest but NOT positive C3 acceptance. Provider/validation
failure remains failed, not relabelled no-relation. Preserve the original tree.

Extend existing comprehension service and SAME locked Provider adapter. Opening
a view/GET never generates. Proposed authenticated start/read/cancel operation,
immutable graph read, and layout read/update must use versioned exact contracts.
Server derives authoritative source/Provider bindings, not client-supplied text.

Explicit graph-purpose consent produces a durable server-bound receipt checked
before every send and publication. MediaInputAuthority.require_current_input
proves identity, not graph-purpose consent. Old synthesis consent:true cannot
silently authorize this new operation. Natural raw expiry does not renew access
or automatically revoke still-lawful derivatives.

## Budget And Publication Decisions

ProviderAttemptJournal already locks/checks/fsyncs attempts, but missing state can
be recreated by ensure(); observer binding's Boolean needs actual consumption.
These are reuse limitations, NOT established historical B6 causes or new current
B6 blockers. C0 must explicitly review the impact on the original synthesis path.

Propose one TaskStore continuity anchor for journal ID, locked Provider binding,
monotonic charged sequence and canonical prefix digest. Initial synthesis, repair
and graph share the original task ceiling8; no adapter/new graph resets. Freeze
lock ordering, durable reserve/append/anchor updates and crash recovery together.
Uncertain charge is never refunded; disagreement/missing/replaced history blocks
sends, not empty-history recreation. Trusted initialization precedes first send;
legacy unproved tasks are graph-ineligible, not retrospectively zeroed. No network
under a DB lock. These are a design candidate, not an accepted transaction design.

Graph CAS must check cancellation, revision, both epochs, semantic/catalog hashes,
purpose authority and expected graph head before installing validated bytes. Do
not call publish_semantic_generation to publish graph: it moves semantic head and
clears display head. Graph publication changes neither. Cancel/commit ordering is
reported honestly; stale/CAS losers clean only owned staging, with visible failure.

Layout is a separate same-TaskStore generation-bound CAS record: positions by
existing node IDs and finite viewport, independent layout revision. Reopen keeps
the same graph meaning; another generation cannot inherit positions silently.

## Concentrated Proof And Preview Plan

Reuse the existing C case manifest, not a second exhaustive matrix:

1. Genuine independently checked relations/closed grounding and real node seek;
   honest no-relation/invalid relation paths, original semantic bytes unchanged.
2. At seven charges concurrent sends permit at most one further charge; lost
   response/restart retains consumption, broken journal/observer permits no send.
3. Both cancel/generation-change versus publish orderings and crash recovery;
   stale/CAS loser cleanup without unowned deletion or changed semantic head.
4. Layout save/conflict/reopen/cross-generation refusal, four viewport keyboard/
   geometry/Axe observations, with actual same-build correct-source seek.

After B7 and C0 activation predeclare one lawful same-build OFFICIAL product task,
source/purposes, real remaining budget, retention and exact cleanup owner. Keep
its live TaskStore/journal/authorized derivatives/session recovery through C and
H-preview; raw-media lifetime remains independently bounded. No bundle-to-DB
injection, test-root masquerade, counter reset or replacement-task loop. Missing
lawful lifecycle/budget blocks the preview. Apply retention/deletion receipts
after preview; actual human feedback is not Agent-authored E3/V3 signoff.
