# C3 SAME24 Late Finality Completion

## 1. The scope and the actual state

This is the DATA report of the ONE admitted implementation of the card
120.  It finishes the mandatory item 116.C.4 that the return 117
declared UNIMPLEMENTED: the narrow completion callback of the EXISTING
owned transport task and the ordinary automatic reconciliation that it
drives.

The work continues the SAME24 workpack of the ORIGINAL ClaudeCode chain.
The USER restoration 124 re-opened the SAME task after the HTTP429 of the
dispatch ctx_95819d177e70.  The partial bytes of 123 are the CURRENT
BEFORE of this segment: all four interrupted changes are PRESERVED,
nothing of 112, 117 or 119 was rolled back and no old patch was replayed.

What this segment found and did:

* The callback producer, the identity compare and swap and the
  reconciler were ALREADY implemented in the partial bytes of 123.  They
  are read, verified and NOT rewritten here.
* The three ordinary cases of 120 that cover the callback were already
  written in 123.
* ONE required ordinary case was still MISSING and is written here: the
  completion-order inversion, where the callback of the send runs
  BEFORE the owner of the send records its failure.

This is NOT an acceptance.  The source and the tests HOLD for ONE
concentrated independent review of the WHOLE claimed owner package.  No
Stage C, no B6/B7, no V3 and no PREVIEW PASS is claimed anywhere in this
report, and the groups of 106, 80, 88, 95 and 99 that this workpack did
not touch keep their CLAIMS without being independently accepted here.

## 2. The twenty-four identities: BEFORE 123 and AFTER

ONE of the twenty-four paths changed in this segment and TWENTY-THREE are
byte identical to the partial 123.  The changed path is the test file of
the C3 L1 suite.  The two guard files are byte identical to 123.

| file | BEFORE 123 | AFTER | |
| --- | --- | --- | --- |
| services/local-runtime/navia_runtime/modules/media_companion/comprehension/attempt_journal.py | 28191e59eca40c75d89525d63117969a560fb771d488e84932dff1adf850aa09 | 28191e59eca40c75d89525d63117969a560fb771d488e84932dff1adf850aa09 | same |
| services/local-runtime/navia_runtime/modules/media_companion/comprehension/synthesis.py | def8bbb6b43579f1a32f7b24a6d583fd164bb7ee333170150def577199f0ce29 | def8bbb6b43579f1a32f7b24a6d583fd164bb7ee333170150def577199f0ce29 | same |
| services/local-runtime/navia_runtime/modules/media_companion/comprehension/service.py | 6bd586bb9d15ff1b3743a14db9898141755ecd71ee441c75e85a053d256aca06 | 6bd586bb9d15ff1b3743a14db9898141755ecd71ee441c75e85a053d256aca06 | same |
| services/local-runtime/navia_runtime/modules/media_companion/task_store.py | 9b45dbc42763ba5bd0221233e6a9440945e3bdc93fc728d487a1701b488ec13b | 9b45dbc42763ba5bd0221233e6a9440945e3bdc93fc728d487a1701b488ec13b | same |
| services/local-runtime/navia_runtime/modules/media_companion/product_materializer.py | cfd72e7cd029b902b109fff2a693400e8a8c8da2ab87162b3ce4911f3d98ebad | cfd72e7cd029b902b109fff2a693400e8a8c8da2ab87162b3ce4911f3d98ebad | same |
| services/local-runtime/navia_runtime/app.py | 9eff30e7a367c87f5c97a7c1a1be00ed75b93498342cb2d224346be5e3c2968f | 9eff30e7a367c87f5c97a7c1a1be00ed75b93498342cb2d224346be5e3c2968f | same |
| services/local-runtime/navia_runtime/provider_settings.py | 97364e38956df271480b74bfa50953fb011ceb27aeae42b0215326e603dcd698 | 97364e38956df271480b74bfa50953fb011ceb27aeae42b0215326e603dcd698 | same |
| services/local-runtime/navia_runtime/modules/media_companion/vision/provider_settings.py | 9b4a29663be9e3e7ba9dcbfeec00bd62a2be26da449a6e102f0dfb9ed312959a | 9b4a29663be9e3e7ba9dcbfeec00bd62a2be26da449a6e102f0dfb9ed312959a | same |
| services/local-runtime/navia_runtime/modules/media_companion/display_representation/storage.py | e8f28c954a4ab3f46b735e8ed226a87f761d8c0fc9d9a014d608652b6d1ecbfd | e8f28c954a4ab3f46b735e8ed226a87f761d8c0fc9d9a014d608652b6d1ecbfd | same |
| services/local-runtime/navia_runtime/modules/media_companion/comprehension/concept_graph.py | a2e4a2c3d0c4483f83ebf22ed6a6f062fb457d05c5af623eabad1a221a99b4c3 | a2e4a2c3d0c4483f83ebf22ed6a6f062fb457d05c5af623eabad1a221a99b4c3 | same |
| services/local-runtime/navia_runtime/modules/media_companion/comprehension/concept_graph_contracts.py | a06bcf3d92dd7901634aeab3d97071984a881ab57a9aae829d99476c6f538e10 | a06bcf3d92dd7901634aeab3d97071984a881ab57a9aae829d99476c6f538e10 | same |
| services/local-runtime/tests/test_v3_concept_graph.py | 7d43b78b7b8c8530e87a0be73d182d3cb252477845d673ba7be3a055287a116f | 907b87cd5ca48c3c7297319f87542965dc8edec494d2ccc3f77beeb38989acca | CHANGED |
| services/local-runtime/tests/test_v3_concept_graph_budget.py | 8c5076b08862c71f90990ebd75cbe828059238c3f6cdb5403e10bf09e6b3dec0 | 8c5076b08862c71f90990ebd75cbe828059238c3f6cdb5403e10bf09e6b3dec0 | same |
| services/local-runtime/tests/test_v3_vision_provider_settings.py | d1ba26916613cc4e561c6a5b9ae2960cd4dbfa8acf20f9a5970b9c5d27706c65 | d1ba26916613cc4e561c6a5b9ae2960cd4dbfa8acf20f9a5970b9c5d27706c65 | same |
| apps/chrome-extension/src/runtimeClient.ts | ada059e6294b135816f7722a0579f0195b8f4fc1d489616b63087e76afc1f789 | ada059e6294b135816f7722a0579f0195b8f4fc1d489616b63087e76afc1f789 | same |
| apps/chrome-extension/src/modules/media_companion/product/ComprehensionViews.tsx | eadd008507c7ff0193761ef5ea2fdcf4a8e6ed1c4c84b5501dae7187e9647b0e | eadd008507c7ff0193761ef5ea2fdcf4a8e6ed1c4c84b5501dae7187e9647b0e | same |
| apps/chrome-extension/src/modules/media_companion/product/MediaWorkspaceShell.tsx | 23490ff18534fab40810f7080df87a7a9fb6eff8c531697047aa1cfd89e70770 | 23490ff18534fab40810f7080df87a7a9fb6eff8c531697047aa1cfd89e70770 | same |
| apps/chrome-extension/src/modules/media_companion/product/MediaWorkspaceRouter.ts | e2a992121ad6802b2f7f93555fa03e2fa9ea34b1d75353bbed791c9540135cc1 | e2a992121ad6802b2f7f93555fa03e2fa9ea34b1d75353bbed791c9540135cc1 | same |
| apps/chrome-extension/src/modules/media_companion/product/evidenceReturn.ts | 725461089f11f737058b659a7ce4365e250c4deee4711dd78a214a0d455e32ac | 725461089f11f737058b659a7ce4365e250c4deee4711dd78a214a0d455e32ac | same |
| apps/chrome-extension/entrypoints/workspace/style.css | e243ff8d890c1ff9602bfd9b92617711c9e8f938fae6eab428afdd84071c2ea3 | e243ff8d890c1ff9602bfd9b92617711c9e8f938fae6eab428afdd84071c2ea3 | same |
| apps/chrome-extension/src/modules/media_companion/product/MediaConceptGraphCore.test.tsx | eff5c604b922ace9326f055bd72446473f55f3fcf8b8090aec722bbac3ac438e | eff5c604b922ace9326f055bd72446473f55f3fcf8b8090aec722bbac3ac438e | same |
| apps/chrome-extension/src/modules/media_companion/product/MediaConceptClientCore.test.ts | 42b767ea6bac4e815c1130291d9ddab844db4b75382846adcc60dcc1a78849ba | 42b767ea6bac4e815c1130291d9ddab844db4b75382846adcc60dcc1a78849ba | same |
| docs/active/project/design/v3-test-policy.json | 6c3f10f082ae703bdbfc1e4ab91e319ea593335602f889c3817f7e7348fa0900 | 6c3f10f082ae703bdbfc1e4ab91e319ea593335602f889c3817f7e7348fa0900 | same |
| docs/active/project/design/v3-test-inventory.json | 2f6f14bcdf0b7959048852e338c3129d4c00b50fb6ea0903539a1bd8ab952774 | 2f6f14bcdf0b7959048852e338c3129d4c00b50fb6ea0903539a1bd8ab952774 | same |

The two guard files are byte identical to 123: tests/conftest.py
(11bb4da7234ead8cab70f38df9451656e0aa1e611b1b88349f1538f7ee519bd2) and
tests/binding_acquisition_fixture.py
(df23c245e866afdd2f7fd68bc1cf245e88820aef7d38360796b4a9466523e51a).

The lineage of the four paths that the interrupted attempt of 123 had
already changed is UNCHANGED by this segment: synthesis.py
(def8bbb6b43579f1a32f7b24a6d583fd164bb7ee333170150def577199f0ce29),
task_store.py
(9b45dbc42763ba5bd0221233e6a9440945e3bdc93fc728d487a1701b488ec13b),
concept_graph.py
(a2e4a2c3d0c4483f83ebf22ed6a6f062fb457d05c5af623eabad1a221a99b4c3) and
tests/test_v3_concept_graph.py.  The first three are byte identical to 123
and the last one is the single path of this segment.

## 3. The producer, the identity compare and swap and the reconciler

The late known finality of ONE send is produced, identified and reconciled
by the EXISTING lifecycle.  No new watchdog, no new loop, no new framework,
no new send, no new generation, no retry and no refund were added.

* The PRODUCER is the owned transport task of the adapter itself:
  `MiniMaxGroundedSynthesisProvider.generate_concept_graph_v1` creates the
  child with `asyncio.ensure_future(self._read_concept_response(...))` and
  registers `transport.add_done_callback(_late_done)`.  The callback
  captures the PER SEND observation record of that call and the completion
  callback that was bound to that send BEFORE the call; the state of a
  later request is never read.  The done callback retrieves the
  exception of the child safely and never re-raises it, and the facts it
  reports are read from the own record of that send: the HTTP entry, the
  completeness of the body, the digest of the full body and the NORMAL
  exits of the owned response and of the owned client.  A task that is
  DONE, a cancellation and a timeout are NEVER a close proof.
* The IDENTITY COMPARE AND SWAP is
  `MediaTaskStore.refine_concept_transport_finality`.  In ONE transaction
  it compares the exact worker token of the operation, refuses a
  published operation, refuses an operation whose finality is already
  known, refuses an intent that belongs to another operation and refuses
  a terminal intent.  An UNKNOWN closure refines to a known one ONLY on
  an actual exit proof.  The outcome, the failure, the cancellation, the
  counts, the digest, the budget and the newer owner identities are never
  rewritten by it.
* The RECONCILER is the EXISTING one of the owner:
  `ConceptGraphService._reconcile_after_finality` reads the operation and
  its source authority and invokes the EXISTING `cleanup_revoked_task`
  with the EXACT per generation eligibility and the proofs of the owner.
  It never deletes the rows of a task and it never touches a LIVE or an
  UNKNOWN owner.  The handler finally of the send and the late completion
  of the child BOTH invoke it, so either ordering of the two completions
  triggers the SAME reconciler after the durable owner facts.

## 4. The ordinary oracle table of the callback

| case | the producer | the identity compare and swap | the reconciler | the decisive ordinary test |
| --- | --- | --- | --- | --- |
| a child that OUTLIVES the bounded close and the source is revoked | the done callback of the owned child, after the case releases its own response and client exits | the worker token, the intent and the UNKNOWN finality of the send are compared and the finality refines to closed | the SAME reconciler collects the revoked rows and the charges of that generation, and the pending custody stays protected until the proof | test_the_late_exits_of_a_child_that_outlived_the_close_prove_the_finality |
| a child that OUTLIVES the bounded close and FAILS when it is released | the done callback of the owned child, with its own exception and its own exits | the CAS is NOT reached with a known finality: an unproved close refines nothing | nothing is collected: the revoked rows and the charges of the task stay protected | test_the_late_completion_without_an_exit_proof_keeps_the_finality_unknown |
| a LATER request of the SAME adapter | the done callback reads the OWN per send record of the EARLIER send | the CAS of the earlier send touches the earlier operation only | the later operation keeps its own finality, its own count and its own receipt | test_a_later_request_never_contaminates_the_earlier_late_facts |
| the callback runs INSIDE the bounded close, BEFORE the owner fails | the done callback of the owned child, while the operation of the send is still GENERATING | the CAS accepts the late fact while the state of the operation is still generating and its finality is still UNKNOWN | the failure of the owner never downgrades the late proof, and the intent is never resurrected | test_the_late_completion_inside_the_bounded_close_runs_before_the_failure (this segment) |

The last case is the ONE that was missing.  Its double answers INSIDE the
bounded close of its owner, so the callback of the send runs before the
owner records the failure.  The compare and swap is spied and the state
of the operation is read at the moment of the swap itself: the operation
is still GENERATING and its finality is still UNKNOWN at that moment, and
the final facts of the send are persisted afterwards as closed while the
receipt of the failure keeps the observed finality and the digest of a
body that never completed stays absent.

## 5. The caller and oracle checklist of 120 against the written tests

Every required ordinary case of 120 has a written test inside the SAME24
workpack.  NONE of them was relabeled L2 and NO approved absence is
claimed.

| required ordinary case | the written test |
| --- | --- |
| the REAL refusal of the registration of the worker | test_the_refused_registration_of_the_worker_settles_the_new_claim |
| the NEW head move at the FINAL response | test_the_new_admission_refuses_a_head_move_at_its_final_response |
| the INDEPENDENT failures of the route | test_the_adapter_failures_keep_the_observed_facts, test_the_read_failure_of_the_provider_keeps_the_exact_facts, test_the_raising_exit_of_the_response_keeps_the_full_body_digest |
| the EXACT digest of the response | test_the_raising_exit_of_the_response_keeps_the_full_body_digest |
| the MISSING observation after the dispatch | test_an_admitted_and_dispatched_send_without_an_observation_stays_unknown |
| the EARLY expiry after an earlier send | test_an_early_expiry_after_a_successful_send_uses_its_own_facts |
| the DENIED and MOVED binding refusals of the replies | test_the_operation_read_and_the_replay_refuse_a_moved_source_epoch, test_the_delete_write_fence_refuses_a_moved_authority, test_the_discovery_projects_only_the_verified_references |
| the late exit proof of a resistant child | test_the_late_exits_of_a_child_that_outlived_the_close_prove_the_finality |
| the late completion WITHOUT an exit proof | test_the_late_completion_without_an_exit_proof_keeps_the_finality_unknown |
| the LATER request does not contaminate the earlier late facts | test_a_later_request_never_contaminates_the_earlier_late_facts |
| the completion ORDER INVERSION | test_the_late_completion_inside_the_bounded_close_runs_before_the_failure |
| the revoked surfaces, the exact purge and the blocked final unlink | test_the_revoked_surfaces_and_the_exact_purge, test_the_layout_stage_failure_keeps_the_charge_until_the_owner_retry |

The frozen graph schema does NOT waive the denied and moved binding reply
refusal tests: they are written and they are green.

## 6. The direct commands and their actual exits

Every command below is a SEPARATE direct invocation in the ordinary
environment 42 with the UNCHANGED conftest and an isolated HOME, XDG
CONFIG, XDG CACHE and XDG DATA.  The exit of the tool is the evidence.
There was NO pipe, NO head, NO tail, NO grep, NO combined script and NO
trailing echo in any gate of this segment: the pytest process is the last
command of the gate.

The RED of the new ordinary case against a PRE-FIX source was NOT RUN and
none is invented: the card forbids resetting the dirty source.  The REDS
that really happened in this segment are retained below with their exact
exit and their exact cause.

1. FOCUSED run of the late cases against the partial 123 bytes, exit 0:
   4 passed, 73 deselected, 1 warning.  The four cases are the late exit
   proof, the late completion without an exit proof, the later request and
   the resistant child.
2. TWO FILE gate over the partial 123 bytes, exit 0: 93 passed, 1 warning.
3. FOCUSED run of the NEW case, exit 1: the failure is a REFUSAL of the
   frozen status contract.  The source identity of the case used a
   thirteen character video identifier and the frozen status schema
   refuses it.  The bytes of the case were corrected and the case was run
   again.
4. FOCUSED run of the new case with a selector that matched NOTHING,
   exit 5: 78 deselected and no test ran.  The selector was wrong, not
   the case.
5. FOCUSED run of the new case with the corrected selector, exit 0:
   1 passed, 77 deselected, 1 warning.
6. TWO FILE gate with the new case, exit 1: the case collided with the
   task identity of an EARLIER case of the same file inside the same
   session, and the store refused the binding of the task to another
   source with the stable code TASK_IDENTITY_MISMATCH.  The task identity
   and the source identity of the new case were moved to identities that
   no other case of the file uses.
7. FINAL TWO FILE gate, exit 0: 94 passed, 1 warning, 59.55 s.  The
   warning is the deprecation of the environment own starlette and httpx
   versions.  78 of the cases are in tests/test_v3_concept_graph.py and
   16 in tests/test_v3_concept_graph_budget.py.

The exact final gate command:

    cd services/local-runtime
    ROOT=/tmp/navia-c3-l1-20261123-50a83dfe-dc2f-4d92-bd4b-03bdc35ed954
    HOME=$ROOT/run-home XDG_CONFIG_HOME=$ROOT/run-home/.config \
    XDG_CACHE_HOME=$ROOT/run-home/.cache XDG_DATA_HOME=$ROOT/run-home/.local/share \
    PYTHONDONTWRITEBYTECODE=1 $ROOT/venv/bin/python -m pytest -q \
      tests/test_v3_concept_graph.py tests/test_v3_concept_graph_budget.py

The EXTENSION was NOT touched: its two C3 L1 files and the typecheck are
REUSED BY HASH from the evidence of 68, 86, 97, 101 and 112.  The six
extension and policy paths are byte identical to the digests that 68
recorded and to the digests of 119 and 123, so the 22 vitest cases and the
typecheck 0 of 68 stand against the same bytes and were NOT re-run.

The Vision settings ownership test (tests/test_v3_vision_provider_settings.py)
is byte identical to 123: it stays L2 and EDIT-ONLY and it was NOT
executed.

No full Runtime suite, no frontend suite, no Stage B, no relay, no build,
no L2 execution, no native tool, no keyring, no Cookie, no browser, no
media, no real Provider, no Git mutation and no private operator was
touched.

## 7. The honest unfinished items

1. The RED of the new ordinary case against a PRE-FIX source does not
   exist: the dirty source was never reset.  The FIXED exit is the final
   gate above, and the exact FACT of the branch is what the case asserts:
   the compare and swap of the late fact observes an operation that is
   still GENERATING with an UNKNOWN finality.
2. The UNKNOWN custody of a child whose close is not proved stays
   PROTECTED until its finality is proved.  The callback never promotes
   a DONE, a cancelled or a timeout child to a clean exit and it never
   reclaims a custody on a guess.
3. The CRASH WINDOW between the link of the final name and the proof of
   its ownership stays the UNKNOWN branch of the report 117.  It was not
   touched by this segment.
4. In the INVERTED order the reconciler of the late callback runs while
   the operation of the send is still GENERATING, so a revoked task is
   skipped there and the reconciler of the handler finally collects it
   after the durable owner facts.  The revocation driven collection of
   the revoked rows is proven by the HANDLER FIRST case of the table of
   the section 4 and NOT by a separate revocation inside the inverted
   case: the case cannot revoke the source of a send that is still inside
   its own deadline without a race.  This limit is stated, not hidden.
5. The NESTED reference leak of a suppressed graph stays closed by the
   projection, and the frozen contract still makes the state of a
   published operation REQUIRE its visible graph, so the illegal state
   itself stays unreachable.
6. The exhaustive matrices of the race between a revocation and a reply,
   of the OS level failures of the transport and of the platform matrix
   stay L2.  The exhaustive L2 fault matrix, the platform matrix, the
   packaging checks and the complete Runtime, frontend, Stage B and relay
   gates stay due at PREVIEW-FULL.
7. The native credential store of both owners is still doubled in the L1
   evidence and stays a native and L2 obligation; the real Provider wire
   and the real error families stay L3.
8. The groups of 106, 80, 88, 95 and 99 keep their CLAIMS and they are
   NOT independently accepted here.  The whole claimed owner package
   still awaits ONE concentrated independent acceptance.

## 8. The method, the custody and the retained history

* EVERY source and test edit of this segment was made with the REAL
  apply_patch executable that 42 binds
  (/home/administrator/.codex/tmp/arg0-linux/codex-arg0zs3Spt/apply_patch),
  invoked directly with the patch as its argument and with an explicit
  workspace working directory before every patch.  Four patches were
  applied and ONE patch application was REFUSED by the tool because its
  context did not match; the refused application changed no byte.  There
  was NO temporary patch input file, NO shell heredoc, NO helper program,
  NO body file, NO memory write, NO draft file and NO removal glob.
* The disclosed deviation of the segment 117 is RETAINED, disclosed and
  NOT approved and NOT reverted: one source edit, the delegation of the
  binding predicate of the service to the store owner, was written with
  a short in-process Python rewrite instead of the apply_patch
  executable.  The bytes of that region were read back and verified.
* The syntax check of this segment was the py_compile of the four
  touched paths.  It wrote the interpreter bytecode caches of those
  four paths into the __pycache__ directories that already existed in
  the tree; the caches are ignored by the repository, they are not a
  source artifact and NO file was removed to hide them.  Every pytest
  gate of this segment ran with PYTHONDONTWRITEBYTECODE set, so no
  bytecode of a gate run was written.
* The custody deviation of the segment 86 is retained and NOT approved:
  the harness Edit tool of that segment wrote the agent memory file
  /home/administrator/.claude/projects/-mnt-c-workSpace-navia/memory/navia-patch-method-disclosure.md
  (mode 0644, 2035 bytes, mtime 2026-11-23T22:24:12.645419691+08:00).
  That file is outside the twenty-four admitted paths.  THIS segment
  wrote NO memory file at all.
* The custody deviations of the plan 75 and of the report 64 stay
  recorded and were NOT reenacted: no report was written below
  services/local-runtime, no file was removed, no background job was
  started and no other path was touched.
* The actual HTTP429 of the dispatch ctx_95819d177e70 and the exact
  guarded STOP of it are the recorded history of 123 and 124.  The
  backend recovery is NOT proved by the USER restoration: it is proved
  only by the actual worker return of this segment.
* The owned composition roots of the cases are created by the cases
  themselves under the pytest owned root of the UNCHANGED conftest and
  they are removed EXACTLY, one path at a time, by the teardown of the
  cases; the pytest root itself is removed by the UNCHANGED conftest at
  the exit of the session.  No shared store of another session was
  touched.
* The environment root of 42 stays CODEX owned and retained until the
  actual safe cleanup, at the latest by 2026-11-27T08:09:59Z.  No
  prefix cleanup, no extra root and no extension were created.
* The historical negatives, the UNKNOWN exits, the repeated core
  NOT_READY records, the actual 429 stops and every method deviation
  remain recorded as they are.

## 9. What this return is NOT

This segment closes the mandatory item 116.C.4 of the card 120 over the
SAME24 scope: the narrow completion callback of the EXISTING owned
transport task, the exact owner and intent compare and swap of the late
fact, the SAME reconciler of the owner and the ordinary cases of the
callback, including the completion order inversion that was missing.

The source and the tests HOLD for ONE concentrated independent acceptance
of the WHOLE claimed owner package.  No Stage C, no B6/B7, no V3 and no
PREVIEW PASS is claimed, no automatic full or live operation is started,
and the evidence of this report is scoped evidence about the twenty-four
admitted paths only.
