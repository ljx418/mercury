# C3 Bounded Causal Plan (READ ONLY)

This is a READ ONLY causal plan for the six HIGH groups of the actual
review 73 (`msg_1ec22769ca61`).  No source, test, policy, contract or
control was edited, no target was imported or executed, and no test,
typecheck, AST evaluation, native, live, Provider, key, Cookie, vault,
browser, media, private or Git command was run.  The only write of this
plan is this report.

## 0. The exact current state that this plan is bound to

All twenty-four pins of 70 were re-read and hold (the `sha256` of every
file matches `sourceRows[].sha256` of 70), the two guard files are byte
identical (`tests/conftest.py`
`11bb4da7234ead8cab70f38df9451656e0aa1e611b1b88349f1538f7ee519bd2`,
`tests/binding_acquisition_fixture.py`
`df23c245e866afdd2f7fd68bc1cf245e88820aef7d38360796b4a9466523e51a`)
and report 68 is present with the digest that 70 records
(`f3032457593b8ea9d7cf142bf539eeaf29e835514f7b870aea5185b87922d7b2`).
The environment of 42 is untouched and its retention deadline of
2026-11-27T08:09:59Z is unchanged; no root was cleaned.

The finite read-only actions of this plan were: the digests of the
twenty-four paths, of the two guard files and of report 68; the
two-same-cause rule of `development-workflow.spec.md` (lines 131 and 140);
the records 62, 66, 67, 68, 70, 73 and 74; the frozen contract
`docs/active/project/contracts/gc-c3-concept-graph/` (sections 3 and 7);
and the following source regions of the SAME24 owners, read without
execution: `task_store.py` (527, 608, 2818, 2983, 3101, 3391, 3508, 3876,
4157, 4305), `concept_graph.py` (760, 930, 1239, 1503, 1905, 2119, 2184,
2235, 2517, 2532, 2575, 2595, 2629, 2945), `service.py` (723, 843, 869),
`synthesis.py` (299, 326, 335, 460), `vision/provider_settings.py` (370,
584, 790), `provider_settings.py` (442, 579, 722, 780, 1071), `app.py`
(4839) and the ordinary cases of `tests/test_v3_concept_graph.py` (2718,
2797, 2862, 2920, 2994, 3071, 3136, 3172, 3228, 3326).

## 1. Why the repeated reports claimed closed while the same owner
requirements stayed incomplete

Four cross cutting causes explain all six groups, and they are the reason
that two corrections of the same root cause did not move the result.

1. **The proof was taken from the wrong side of the boundary.**  In every
   group the implemented control compares a value that the caller
   supplies, or an EARLIER read, with a LATER state, instead of the LIVE
   owner state at the moment of the transition.  The claim proof
   (`task_store.py` 3508 and 3634-3669) compares the count and the intent
   id that `concept_graph.py` 1049 read BEFORE the transaction with the
   SQL witness inside it; the live marker of the journal is never read
   under the store to journal order.  The B fence (3101) proves the
   persisted grant, the source, the semantic row, the head, the authority
   and the recipient, but the per run worker token is never compared.
   The C fence (2983) makes the worker token optional and never requires
   the consumed grant.  The read fence (3876) yields the authority row
   and the service returns early when that row is missing (2532).
2. **The ordinary case proved a neighbouring branch.**  The failed commit
   case (`tests/test_v3_concept_graph.py` 2718-2794) posts the next send
   at the SAME task, whose concept slot is still held by the failed
   operation, so the refusal is the slot conflict and the budget proof is
   masked (the assertion at 2784-2786 even accepts a null failure code).
   The cancellation case (2994-3068) calls the service cancel method
   directly, so the authenticated DELETE route of `app.py` 4839, its
   origin check and its response envelope are never exercised, and no
   receipt, hash, journal delta or replay fact is asserted.  The fixture
   failure case drives the routine with an id that no other owner holds
   and with the selection disabled, so it cannot restore a shared row.
3. **The counter was derived from the transition, not from the
   observation.**  `concept_graph.py` 1623-1627 sets the HTTP counter
   from the winning dispatch compare and swap, so a deadline that expires
   between the dispatch and the transport counts as one attempt although
   no HTTP was made (the adapter checks the deadline at `synthesis.py`
   329, after the observer at 326).  The candidate validation (1683) and
   the publication (1905) sit OUTSIDE the block that records the failure
   facts, so an invalid candidate loses the receipt and the counters.
   The close result of `synthesis._close_transport` (460) is discarded by
   every caller, and the worker is closed unconditionally.
4. **The ownership decision was written before the effect and then read
   as if it were the effect.**  The install intent of `concept_graph.py`
   1905 records the ownership before the link, and the recovery (2629)
   unlinks the final name on the strength of that recorded intent, so an
   unexpected winner that another writer created between the decision
   and the link is collected by the recovery.  The credential owners
   capture the prior SECRET REF only (`vision/provider_settings.py`
   388-397), so an absent id that is inserted and deleted again is
   indistinguishable from an id that was never used.

## 2. The six groups: one row each

| group | the real producer to state to consumer chain | the branch that still bypasses the invariant | why the current ordinary case passes anyway | the smallest coherent repair in the existing owner and its actual callers | the ordinary falsifier | reusable bytes and the claim that cannot prove this branch |
| --- | --- | --- | --- | --- | --- | --- |
| R73-1 claim and send | the discovery of `concept_graph.py` 760 to the admission 930 to the claim of `task_store.py` 3391 (the durable row `media_concept_operations` and the lineage of `media_provider_budget_lineages`), then the worker 1239 to the admission of 2818 (`media_provider_send_intents` from prepared to admitted and the grant to consumed) and the dispatch of 2983 (phase dispatching), then the append of `attempt_journal.continuity_append` and the answer of the route | the claim proves the count and the intent id that were read BEFORE the transaction (1049) against the SQL witness (3634-3669) and never reads the live marker under the store to journal order; the B fence (3101) omits the worker token; the C fence (2983) takes the token as optional and does not require the consumed grant | the failed commit case (2718) re-posts at the occupied slot, so the slot conflict answers before the budget proof and the assertion accepts a null failure code | the claim takes a LIVE PROOF CALLBACK from the service and evaluates it inside its own transaction, so the marker of the journal is read under the journal lock after the store lock; the B fence compares the persisted worker token of the operation with the token of the caller; the C fence requires the token and the consumed grant | a real synthesis family send of the SAME task after a failed admission commit: the journal is ahead of its witness, the append of the synthesis refuses before the record, no HTTP is attempted and the number of records does not move | the transport, the observer, the admission and the dispatch of the current source are reusable; the current case cannot prove the budget branch because its next send is answered by the slot |
| R73-2 credential custody | the save of `vision/provider_settings.py` 370 (the allocation of `provider_credential_generations`, the set of the secret store, the publication of `vision_providers`) to the retirement of the old reference to the cleanup of `retry_pending_credential_cleanup` 790, and the same chain in `provider_settings.py` 442, 579, 722, 780, 1071 | the captured prior is the secret ref alone (388-397), so an absent id that is inserted and deleted again is not distinguishable from one that was never used; the retirement of the old reference happens after the publication transaction, so an interruption strands it; the stable legacy references have no generation row and therefore no retry ownership; the generic delete (722) and clear (780) read their reference before the first write transaction | the custody case (3326) drives the interleavings on an id that no other owner uses and the failed deletion is repaired by the hook of the same owner, so the shared lifecycle is never observed | the prior identity becomes a persistent LIFECYCLE IDENTITY of the provider (the row identity plus the history of its generations); the publication and the deletion compare it under the owning transaction; the retirement of the old reference joins the publication transaction; a stable legacy reference receives the same durable retired row so that the real retry hook owns it | two REAL connections of the same database: one holds a save that pauses between its read and its publish while the other inserts and deletes the same id; the assert is that the save refuses, that the deliberate reimport after the tombstone is admitted and that the interrupted retirement is repaired by the real hook | the ordinary transaction shape, the row count guards and the retry hook are reusable; the current case cannot prove the shared lifecycle because it never competes for a row that another owner holds |
| R73-3 cancellation and terminal resources | the route `app.py` 4839 to the cancel of `concept_graph.py` 2595 (the state cancelled and `cancel_requested` of `media_concept_operations`) to the managed task and the transport of `synthesis.py` 299 to the close of 460 and the receipt of the intent | the cancel is reachable only through the service in the current case; the HTTP counter comes from the dispatch compare and swap (1623) and not from the entry of the transport; the await of the transport is unshielded, so a child that resists the cancellation can block the timeout; the close result is discarded and the worker is closed unconditionally; the candidate validation (1683) is outside the block that records the facts | the active case (2994) calls the service method directly, so the route, its origin check, the receipt, the hash, the journal delta and the replay are never observed | the counter comes from an observation that the adapter reports at the actual entry of the transport; the adapter awaits its transport through a bounded wait and reports whether the close was proved; the send, the candidate validation and the publication sit inside the block that records the failure facts; the worker close records the proved finality; the ordinary case drives the AUTHENTICATED DELETE route | an active send through the real adapter and a doubled transport, cancelled by the authenticated DELETE route: one HTTP, one charge, the receipt and the journal delta, the finality uncertain, no graph, no refund and no resend | the adapter, the observer, the admission, the dispatch and the close helper are reusable; the current case cannot prove the route, the receipt or the replay because it never calls the route and asserts no receipt |
| R73-4 publication and purge | the publication of `concept_graph.py` 1905 (the intent of `media_concept_operations.install_intent_json`, the link of the final name, the settlement of `storage.py`) to the commit of `task_store.py` and the recovery 2629 and the revoked cleanup 2945 | the ownership of the final name is recorded before the link and the recovery unlinks the final name on that record alone, so an unexpected winner is collected; the failures of the stage unlink and of the fsync are suppressed and the cleanup is still marked complete; the reuse path releases the reservation of the new bytes while the winner keeps the old ones; the purge separates its ownership observations and lets an unknown owner fall through, and the absence of the stage releases the charge of the installed bytes; the replacement of a reservation has no post commit cleanup and the recovery has no revoked sweep | the publication case (2862) injects the failure at the commit of the object row and observes the recovery of one task with a closed worker | the decision and the effect are separated in the durable owner: the intent keeps the planned ownership, the owner records the PROVEN ownership or the reused owner when the link finds an existing target, the recovery collects the final name only when the ownership is proven, a stage failure keeps the charge and the retry owner, and the purge protects the live and the unknown owners before it deletes anything and reuses the existing retry hooks | a link that finds a target that another writer created, plus a stage unlink that fails: the charge stays, the winner is preserved, the recovery collects nothing of the winner and the next save waits for the proved cleanup | the no overwrite install, the intent shape, the settlement order and the recovery skeleton are reusable; the current case cannot prove the unexpected winner because its injection happens after the link proved its own ownership |
| R73-5 read and layout authority | the discovery 760, the replay 930, the operation read 2517, the cancel 2595, the graph read 2119 and the layout read 2184, all of them over the fence of `task_store.py` 3876 and the layout patch 2235 to the layout commit of `task_store.py` 4157 | a missing source authority passes (2532 returns when the row is absent); the parent, the catalog and the visibility of the layout are not proved inside the fence; the discovery, the replay, the operation read and the cancel have no final fence at all; a revoked duplicate is remapped to a conflict by the status mapping; the stage failures of the layout are suppressed and the revoke after the compare and swap is collapsed into a stale answer; the final answer of the patch is a historical read and not the current head, owner, hash, path and reservation inside one transaction; the close of the handler is not proved, so the cleanup of the same Runtime stays blocked | the historical read case (2077) moves the head and reads the exact id, so it never meets a missing authority, a moved catalog or a layout revoke | one SERIALIZED FENCE of the store covers the authority rows, the parent, the catalog and the visibility, and the same fence answers the discovery, the replay, the operation read, the cancel, the graph read, the layout read and the final answer of the layout patch; the historical exact id keeps its own proof and the current generation answers the current head | a layout patch whose generation is revoked between the compare and swap and a read whose authority row is missing: the answers are the known codes, no layout bytes are returned and the historical exact id of an authorized generation still reads | the serialized fence, the historical read and the layout compare and swap are reusable; the current cases cannot prove the missing authority or the post compare and swap revoke because they never create those states |
| R73-6 fixture isolation | the composition of `tests/test_v3_concept_graph.py` 253-368 (the import of the application, the secret store of the owners, the provider row, the selection) to the ordinary cases of the module | the restoration deletes every generation of the shared provider id and cannot restore a row that another owner had; the failure case uses an id that nobody holds and disables the selection, so it masks the shared case; the module globals are mutated before the restoration and only four connections are closed; the fact of the module restoration is a literal and the package binding is left; the DeepSeek row of the other case leaks | the failure case (316) asserts facts that the routine produced for an unused id, so it is green whatever the shared owner state is | the composition OWNS its own database and its own secret stores instead of borrowing the shared application, or it registers the exact row, the exact generations, the exact selection, the exact globals and every connection of the application it borrows; the failure case runs against the SAME shared id and the SAME selection and the normal teardown asserts the observed state of the database, of the module and of the connections | the failure case on the SHARED provider id with the selection active: the row, its generations, the selection, the module binding and every connection of the application are the originals after the failure and after the normal teardown | the scoped composition, the memory secret store and the ordinary cases are reusable; the current failure case cannot prove the shared restoration because it never touches a shared row |

## 3. The concrete transitions of the six groups

### 3.1 The claim and the send authority

The claim of `task_store.py` 3391 opens the store transaction and
compares the `journal_proof` of the caller with the SQL witness of
`media_provider_send_intents` (3634-3669).  That proof was produced by
`concept_graph.py` 1049, which reads the marker of the journal through
`continuity_pin` BEFORE the transaction opens.  The entry assumption is
that the marker cannot move between that read and the transaction, which
is exactly what the shared family can do, because the synthesis family of
the same task appends through the same journal.

The repair keeps the owner and the order: the service passes a CALLBACK
that reads the live marker under the journal lock, and the claim calls it
after its own `BEGIN IMMEDIATE`.  The store to journal order of the
frozen contract (store lock first, journal lock inside) is preserved and
no new owner appears.  Before: the count and the intent id of an earlier
read.  After: the count, the intent id and the marker digest of the live
marker, compared with the witness inside the same transaction.

The B fence (3101) already proves the persisted grant, the persisted
binding, the source identity, the immutable semantic row, the head and
its epoch, the source authority and its epoch and policy, the pinned
recipient and the lineage.  It does not compare the worker token that
`begin_concept_operation` persisted in the column
`media_concept_operations.worker_token`.  Before: the owner pid and the
owner start token, which are the same for every run of one process.
After: the worker token of the run, which is unique per run.

The C fence (2983) takes the worker token as optional and never requires
the consumed grant.  Before: an intent in phase admitted and an optional
token.  After: an intent in phase admitted, a consumed grant and the
mandatory token.  The order stays: the B transaction commits the
admitted witness and the consumed grant, then the C transaction compares
the intent, the lineage, the operation and the grant, then only the
winner enters the transport.

The falsifier for the budget branch is NOT another concept POST: the
concept slot of the task is held by the failed operation, so a second
POST is answered by the slot conflict.  The falsifier is a real
synthesis family send of the SAME task, through
`service.synthesize` 723, after the failed commit of the admission.  The
boundary that is doubled is the network only.  Before the repair the
append of the synthesis finds the journal ahead of its witness; after the
repair the refusal is the journal integrity error, no record is written,
no HTTP is attempted and the count of the records does not move.  This
branch is ordinary, not native and not an exhaustive L2 matrix.

### 3.2 The credential custody of both owners

The Vision owner (370) allocates the generation, sets the secret and
publishes the row.  The captured prior is the secret ref of the row
(388-397); the comparison under the owning write transaction (424-512)
asks only whether a row exists and whether its secret ref is the one
that was captured.  An id that was absent at the capture and that is
inserted and deleted again before the publish is therefore published
again: the ABSENT case has no persistent witness.

The repair gives the owner a persistent LIFECYCLE IDENTITY without a new
table and without a new public contract: the identity of the row and the
history of its generations (`provider_credential_generations`, which the
owner already writes for every save) are captured together with the
secret ref and compared under the owning transaction.  Before: the secret
ref of a row that may or may not exist.  After: the row identity plus the
latest generation of that provider id, so an insert and delete again is
visible as a changed lifecycle.

The retirement of the old reference happens after the publication
transaction commits (532-558).  An interruption between the two leaves
the old generation published and its key in the vault with no owner.  The
repair moves the DB retirement of the old reference into the publication
transaction and leaves only the key collection outside it, where the
existing retry hook (790) owns it.  The stable legacy references never
have a generation row, so they have no retry ownership at all; the
repair gives them the same durable retired row so that the existing hook
owns their collection.  The generic owner keeps its public identifier and
the deliberate same id reimport, and it only moves the read of the
reference of `delete_provider` (722) and `clear` (780) into an explicit
write transaction.

The falsifier uses two REAL connections to the SAME database: one holds a
save between its read and its publish, the other inserts and deletes the
same id.  The assertions are the persisted refs, the persisted
generation states and the custody of the secret store.  Before the
repair the save republishes; after the repair it refuses with the known
conflict code.  No vault and no native store is involved: the memory
secret store of the case is the only boundary that is doubled.  The
interleaving of two processes and the crash between the DB retirement and
the key collection stay an exhaustive L2 duty.

### 3.3 The cancellation and the terminal resources

The DELETE route (`app.py` 4839) authenticates, checks the exact origin
and calls the cancel of the service, which sets the state cancelled and
`cancel_requested` of the operation and signals the managed task.  The
current ordinary case never enters that route: it calls the service
method, so the authentication, the origin check and the response
envelope are unproven, and the receipt, the hash, the journal delta and
the replay are unasserted.

The HTTP counter of the failed send comes from the dispatch compare and
swap (1623-1627) and not from the entry of the transport.  The adapter
calls the observer at `synthesis.py` 326 and checks the deadline at 329,
so a deadline that expires in between is counted as one attempt with no
HTTP at all.  The repair takes the observation from the adapter, which
reports the actual entry of the transport and whether the close was
proved; the service uses that observation for the counter and for the
receipt.  The candidate validation (1683) and the publication (1905) sit
outside the block that records the failure facts, so an invalid candidate
loses the receipt and the counters; the repair moves them inside that
block, so every terminal outcome records the known charge, the stable
code, the receipt and the observed HTTP and close facts.

The await of the transport is unshielded: a child that resists the
cancellation can block the timeout before the bounded close runs.  The
repair lets the adapter await its transport through a bounded wait, so
the close observation is bounded and a close that cannot be proved stays
UNKNOWN and charged.  The close result of `synthesis._close_transport` 460
is discarded today; the repair propagates it into the receipt and into
the close of the worker, so the worker is closed only with a proved
finality.

The falsifier is an active send through the real adapter and a doubled
transport, cancelled by the AUTHENTICATED DELETE route of the real
application.  The observed facts are one attempted HTTP, one charge, the
receipt and its digest, the journal delta, the finality unknown, no
graph, no refund and no resend.  The after-B-before-C barrier keeps its
HTTP zero.  A platform that resists the cancellation of a child is an
exhaustive L2 duty and stays there.

### 3.4 The publication, the recovery and the purge

The publication (1905) commits the intent of the installation, links the
final name, settles the capacity and commits the object row.  The intent
records the ownership before the link, so the recovery (2629) unlinks the
final name on the strength of a decision that the link never confirmed.
An unexpected winner that another writer created in between is collected.
The repair separates the decision from the effect inside the existing
durable owner: the intent keeps the planned ownership, and the owner
records the PROVEN ownership or the reused owner when the link finds an
existing target.  Before: a planned ownership that the recovery trusts.
After: a proven ownership or a named reused owner.

The stage unlink and the fsync failures are suppressed and the cleanup is
still marked complete; the reuse path releases the reservation of the new
bytes while the winner keeps the old ones; the purge of the revoked task
(2945) separates its ownership observations and lets an unknown owner
fall through, and the absence of the stage releases the charge of the
installed bytes.  The repair keeps the charge and the retry owner when
the stage cannot be collected, protects the live and the unknown owners
before any deletion, and reuses the existing retry hooks for the revoked
sweep that the replacement of a source authority (608) leaves behind.

The falsifier is a link that finds a target another writer created, plus
a stage unlink that fails.  The assertions are that the charge stays,
that the winner survives, that the recovery collects nothing of the
winner and that the next save waits for the proved cleanup.  The file
system behaviours of a real namespace, of a full disk and of a power loss
stay an exhaustive L2 duty.

### 3.5 The serialized final response

The fence of `task_store.py` 3876 is a store transaction that yields the
object row, the operation row and the authority row, and the service
validates them (2532).  A missing authority row returns without a
refusal, the parent and the catalog of the object are not proved, and
the visibility of the layout is not part of the fence.  The discovery
(760), the replay (930), the operation read (2517) and the cancel (2595)
answer without that fence at all, and the final answer of the layout
patch is a historical read (2479) instead of the current head, the
owner, the hash, the path and the reservation of the winning row inside
one transaction.

The repair uses ONE fence of the existing owner for all of them: it
proves the authority rows, the parent of the object, the catalog digest
and the visibility of the layout, and it answers the discovery, the
replay, the operation read, the cancel, the graph read, the layout read
and the final answer of the layout patch.  The historical exact id keeps
its own proof: a moved head never denies it and a revoked grant still
does.  Before: a fence that yields rows and a service that returns early
on a missing one.  After: one fence with the refusal of the known
codes.

The falsifier is a layout patch whose generation is revoked between the
compare and the swap, and a read whose authority row is missing.  The
answers are the known codes, no layout bytes are returned and the
historical exact id of an authorized generation still reads.  The
authorized historical snapshot is an ordinary requirement of the frozen
contract, not a native duty.

### 3.6 The ordinary fixture isolation

The composition of the module (253-368) imports the application, binds
the secret store of the owners, saves the provider through the REAL owner
and selects it.  The restoration deletes every generation of the shared
provider id, so a row that another owner had is not restored; the failure
case drives the routine with an id that nobody holds and with the
selection disabled, so it proves nothing about the shared state; the
module globals are mutated before the restoration and only four
connections are closed; the fact of the module restoration is a literal
instead of an observation; and the row of the DeepSeek case leaks.

The repair has two admissible shapes and the coordinator has to pick
one: either the composition OWNS its own database and its own secret
stores, or it registers the exact row, the exact generations, the exact
selection, the exact globals and every connection of the application that
it borrows.  The first shape is smaller and it removes the shared
application from the case entirely; the second shape keeps the shared
application and needs the exact restoration of a row that another owner
holds.  The failure case then runs against the SAME shared id and the
SAME selection, the failure happens AFTER the real mutation and the
normal teardown asserts the observed state of the database, of the module
binding and of the connections.  The ordinary boundaries stay the memory
secret store and the doubled network; the native store and the platform
behaviour of the import stay native duties.

## 4. The ONE deterministic implementation order

The order is by dependency of the proofs, not by file.  Each step names
the owner change and the decisive ordinary oracle that must pass with
it; there is NO independent review and NO separate test gate between the
steps, and the whole package is verified once at the end.

1. **The live claim witness** (`task_store.py` 3391 and 3508 with the
   service at `concept_graph.py` 930).  The claim evaluates a live proof
   callback inside its transaction.  Oracle: the synthesis family send
   after a failed admission commit (the falsifier of 3.1) writes no
   record and attempts no HTTP, and the existing claim cases keep their
   answers.
2. **The B and C fences** (`task_store.py` 3101 and 2983).  The worker
   token becomes mandatory at B and at C, and the consumed grant is
   required at C.  Oracle: the after-B-before-C barrier keeps its zero
   HTTP and its single charge, and a dispatch with a foreign worker
   token is refused.
3. **The observed HTTP entry and the terminal facts**
   (`synthesis.py` 299 and 460 with `concept_graph.py` 1503 and 1239).
   The adapter reports the actual entry of the transport and the proved
   close, the send, the candidate validation and the publication sit
   inside the block that records the facts, and the worker close records
   the proved finality.  Oracle: the active case drives the
   AUTHENTICATED DELETE route and observes one HTTP, one charge, the
   receipt and the journal delta, the finality unknown, no graph, no
   refund and no resend, while the barrier keeps its zero HTTP.
4. **The serialized final response** (`task_store.py` 3876 with
   `concept_graph.py` 760, 930, 2517, 2595, 2119, 2184 and 2479).  One
   fence proves the authority, the parent, the catalog and the layout
   visibility and answers every read surface, with the historical exact
   id keeping its own proof.  Oracle: the revoked layout patch and the
   read with a missing authority answer with the known codes, no layout
   bytes are returned, and the historical read still succeeds.
5. **The publication ownership and the purge** (`concept_graph.py`
   1905, 2629 and 2945 with the storage owner).  The proven ownership
   replaces the planned one, a stage failure keeps the charge and the
   retry owner, the purge protects the live and the unknown owners, and
   the revoked sweep reuses the existing hooks.  Oracle: the link that
   finds a foreign target plus the failing stage unlink keep the charge,
   preserve the winner and let the next save wait for the proved
   cleanup.
6. **The credential lifecycle of both owners**
   (`vision/provider_settings.py` 370, 584, 790 and
   `provider_settings.py` 442, 579, 722, 780, 1071).  The lifecycle
   identity replaces the bare secret ref, the retirement joins the
   publication transaction, the stable legacy references receive the
   durable retry ownership, and the generic reads move into an explicit
   write transaction.  Oracle: the two connection interleaving refuses
   the stale save, the deliberate reimport after the tombstone is
   admitted and the real hook repairs the interrupted retirement.
7. **The owned fixture composition** (`tests/test_v3_concept_graph.py`
   253-368).  The composition owns its database and its secret stores
   or restores the exact shared state, and the failure case runs on the
   shared id with the selection active.  Oracle: the failure case and
   the normal teardown assert the observed state of the database, of the
   module binding and of every connection, and the DeepSeek row does
   not leak.
8. **The whole package verification.**  The affected L0/L1 only: the
   two admitted Python files and the two admitted extension files with
   the typecheck when the extension changed.  Each command is a separate
   direct invocation with its own exit.  PREVIEW-FULL stays later.

Steps 1, 2 and 3 touch the same owner and the same counters and are
therefore taken as ONE change; steps 4 and 5 touch the read and the
publication paths and are taken as ONE change; steps 6 and 7 are
independent of them and are taken as ONE change each.  The result is
four bounded changes and one final verification.

## 5. The relative work and the relative risk

| step | relative work | relative risk |
| --- | --- | --- |
| 1 the live claim witness | small: one callback parameter and one comparison in the existing transaction | medium: the store to journal order is the frozen order of the contract and a wrong lock order breaks the family |
| 2 the B and C fences | small: two comparisons | low: the fences only refuse |
| 3 the observed HTTP entry and the terminal facts | medium: the adapter reports the entry and the close, the service records them everywhere | medium: the counter semantics change and the existing cases read them |
| 4 the serialized final response | medium: one fence answers seven surfaces | medium: the historical read must keep working while the fence becomes stricter |
| 5 the publication ownership and the purge | medium: the intent gains a proven ownership and the recovery reads it | high: the recovery collects bytes, so a wrong ownership loses a winner |
| 6 the credential lifecycle | medium to large: two owners, the lifecycle identity, the retirement, the legacy references | high: the credential owners are shared and a wrong retirement deletes a live key |
| 7 the owned fixture composition | medium: a new owned database or an exact restoration | low: the ordinary cases only move |
| 8 the final verification | small | low |

No date, no quota and no capacity is invented here: the table is a
relative order and a relative weight only.

## 6. The genuine owner and contract conflicts that need a decision

1. **The credential lifecycle identity needs a durable owner that does
   not exist yet.**  The frozen contract names the generation states
   (allocated, published, retired, deleted) and the public identifiers,
   but it does not name a per provider lifecycle identity.  The plan
   proposes to DERIVE it from the row identity and the history of the
   generations that the owner already writes, so that no new table and
   no new public contract appear.  If the coordinator prefers an
   explicit column, that is a contract decision and it is not taken
   here.
2. **The claim needs to read the journal inside the store
   transaction.**  The store does not own the journal, so this is a
   callback from the service into the owner.  The alternative, that the
   service takes the journal lock itself before the claim, would break
   the store to journal order of the frozen contract.  The callback is
   the proposed decision.
3. **The HTTP counter and the close finality need one vocabulary.**  The
   frozen receipt vocabulary is fixed (not_started, closed, unknown) and
   the counters are not part of the frozen contract.  The plan keeps the
   receipt vocabulary and lets the counters carry the observed entry and
   the observed close, so no public value is added.
4. **The fixture ownership has two admissible shapes** (an owned
   database or an exact restoration of a borrowed shared application).
   Both keep the admitted owners and the guard files untouched; the
   choice is the one decision of this list that the coordinator should
   make before the implementation is admitted, because it changes the
   setup of every ordinary case of the module.

No condition of the frozen contract is waived, relaxed or widened by
this plan, and no scope is expanded by it.

## 7. The method, the custody and the retained history

* This plan was produced with read only commands: file reads, digests
  and the line anchors quoted above.  The only write is this report and
  it was made with the REAL apply_patch executable that 42 binds
  (`/home/administrator/.codex/tmp/arg0-linux/codex-arg0zs3Spt/apply_patch`),
  with a SINGLE quoted argument in every invocation, so no shell
  expansion was possible.  No temporary patch input file, no shell
  heredoc, no helper program, no body file and no memory write was
  created, and no removal glob was used.  The harness Edit and Write
  tools were not used on any source, test or report.
* One custody deviation of THIS plan is retained and disclosed: the
  first three patches of this report were applied while the working
  directory of the shell was `services/local-runtime`, so they created
  the same report under
  `services/local-runtime/docs/active/project/design/gc-stage-c-visual-workspace/`.
  That stray copy of this report was removed by an exact single file
  removal, without any glob and without touching any other file, and the
  report was re-applied with the REAL apply_patch at the authorized
  path.  No source, test, guard, policy or contract byte was touched by
  the deviation and no other file was removed.
* The deviation of the earlier segment is retained and was NOT
  reenacted: the double quoted Markdown patch of report 64 caused an
  unintended shell command substitution and the background job
  bkw9no6nl, the TaskStop of that job was acknowledged as successful and
  the descendant side effects and the finality of that job remain
  UNKNOWN beyond the bounded transcript.  No harmlessness is inferred.
* The environment root of 42 stays CODEX owned and retained until the
  actual safe cleanup, at the latest by 2026-11-27T08:09:59Z.  No prefix
  cleanup and no extra root were created, and no other session store was
  touched.
* The historical negatives, the UNKNOWN exits, the repeated core
  NOT_READY records, the actual 429 stops and every method deviation
  remain recorded as they are.

## 8. What this plan is NOT

This plan is not permission to implement and not a READY or PASS state.
The source and the tests stay exactly as 70 holds them.  The coordinator
has to assess this plan before ANY source or test admission, and the
implementation, when it is admitted, is one bounded package with the
affected two Python and two extension L1 files and the typecheck only.
No Stage C, no B6, no B7, no V3, no PREVIEW and no human PASS is
claimed here.
