# C3 SAME24 Owner-Transition Completion

Actual independent review 62 (msg_48dc4441172a) was PARTIAL/NOT_READY against
source 59 and the full actual 51/53.  This is the ONE admitted SAME24
completion under the unchanged approved contract: no new architecture, no new
purpose, no threshold, no cap and no USER gate.  The bytes of 59 were the
BEFORE of this package and they were preserved; the ten partial edits of 56
are part of that BEFORE.

This is ordinary source evidence about the twenty-four admitted paths.  It is
NOT a stage acceptance: no Stage C, no B6/B7, no V3 and no PREVIEW PASS is
claimed anywhere in this report.

## 1. The actual identities: BEFORE 59 and AFTER

Thirteen of the twenty-four paths changed, eleven are byte identical to 59
and their evidence is reused by hash.

CHANGED (13):

| file | BEFORE 59 | AFTER |
| --- | --- | --- |
| attempt_journal.py | cd64f778fac7eb0cdc3071624213073ba5c6ae5fdd3d871752f80887f64eae77 | 28191e59eca40c75d89525d63117969a560fb771d488e84932dff1adf850aa09 |
| synthesis.py | c5b7972e6717e24a324fdcfab612853ce9618503afb246af07ac621663fb763c | f3e0cde1b7b33f0a14d32157d6f94a966231827dd3a2e98c77b28c8bd1a8858f |
| service.py | feae0ef754efaa0834c5d0b0ca0b455def66093bda5ed8649f8cee37194f431a | 51cd0a45350b9aa168aba95f96f7236be150e8bf9e374eef424db5dc50d14295 |
| task_store.py | ad0ea6ea9654354927e2275f0f9cc5fdeb117a81b94bac4aec61c2b1e767d6f3 | 65dca37bce31a8304b95b3c25f535e9ce617a7e08a8bf0fbe22e16f7d19be893 |
| navia_runtime/app.py | b193740fa094df13be98c0fb1b4f453e0f76d81a6435ad2bbcfa5d069810787c | 7f01fbcd6390653b964964c5abec35da7a44e084b1f93ed54f3e36da2a950819 |
| provider_settings.py | 594302c44c42f6eae28fbd2c51d8c914dda2438ba67b9a8e9479484fef7e2484 | 53fe8a8dea58db4ffa9f242d63e4ed6fba5043659da6aa98f7538f126eb9d6bf |
| vision/provider_settings.py | 421b2510dd246af5a89ba0dc2c21bcea87ef2f1bf206ecd40e4c1e3d44ca426c | 77901c381f76a0e50ab8ee3553abc8594a0a43651f8ae6f46bf04917fb781b2a |
| display_representation/storage.py | ccd0db3717e5b43749f66c44b9e141f7b8b7fe55ed98ac8ea92cef7619573665 | 0b37afadff33116d202775c0bb748229ad4f6af77cb90ea7d7b2a6eef734e425 |
| comprehension/concept_graph.py | fb3504eabf4b4eee6ebaa7e5e71b37e3afbdc52865c6702aea5f1ed6d7a72c9b | 105b12b784d3b491c8348affd2dbb277a2ab12ad4181005c8933ce4ad21e321e |
| tests/test_v3_concept_graph.py | 47c509f76612f9693e0e8cc9f21af347c72585b2d286b1ba0d2c98a63b5c8a02 | 2ec7d05a5ebcac605759fa59451845f688a309ba2fd64465cb7e4e1daa167137 |
| tests/test_v3_concept_graph_budget.py | 9830ed17914442690a325a8cbc936af3466c7c7267086b77bd565ecfaf367a99 | 9fc2ce2db1168deed5245a70ee8169e5c6d4c0c3b6e07c714d8465eab06444f4 |
| ComprehensionViews.tsx | 81b53f0a7e12cd54206b787fd46856c227253b42bd09c22334849852a11d9006 | eadd008507c7ff0193761ef5ea2fdcf4a8e6ed1c4c84b5501dae7187e9647b0e |
| MediaConceptGraphCore.test.tsx | 306747544bfb9f8f2eb2cb69063175bcfd2eabaa3f040606314fe44959b6a3e4 | eff5c604b922ace9326f055bd72446473f55f3fcf8b8090aec722bbac3ac438e |

The names of the CHANGED paths are the paths of the twenty-four admitted
files: the Python ones live under services/local-runtime and the two
extension ones under apps/chrome-extension/src/modules/media_companion/product.

UNCHANGED (11): product_materializer.py
(cfd72e7cd029b902b109fff2a693400e8a8c8da2ab87162b3ce4911f3d98ebad),
concept_graph_contracts.py
(a06bcf3d92dd7901634aeab3d97071984a881ab57a9aae829d99476c6f538e10),
tests/test_v3_vision_provider_settings.py
(d1ba26916613cc4e561c6a5b9ae2960cd4dbfa8acf20f9a5970b9c5d27706c65),
runtimeClient.ts
(ada059e6294b135816f7722a0579f0195b8f4fc1d489616b63087e76afc1f789),
MediaWorkspaceShell.tsx
(23490ff18534fab40810f7080df87a7a9fb6eff8c531697047aa1cfd89e70770),
MediaWorkspaceRouter.ts
(e2a992121ad6802b2f7f93555fa03e2fa9ea34b1d75353bbed791c9540135cc1),
evidenceReturn.ts
(725461089f11f737058b659a7ce4365e250c4deee4711dd78a214a0d455e32ac),
workspace/style.css
(e243ff8d890c1ff9602bfd9b92617711c9e8f938fae6eab428afdd84071c2ea3),
MediaConceptClientCore.test.ts
(42b767ea6bac4e815c1130291d9ddab844db4b75382846adcc60dcc1a78849ba),
v3-test-policy.json
(6c3f10f082ae703bdbfc1e4ab91e319ea593335602f889c3817f7e7348fa0900),
v3-test-inventory.json
(2f6f14bcdf0b7959048852e338c3129d4c00b50fb6ea0903539a1bd8ab952774).

The guard files are byte identical to 59: tests/conftest.py
(11bb4da7234ead8cab70f38df9451656e0aa1e611b1b88349f1538f7ee519bd2) and
tests/binding_acquisition_fixture.py
(df23c245e866afdd2f7fd68bc1cf245e88820aef7d38360796b4a9466523e51a).
The environment of 42 was used as it is and was neither installed into nor
upgraded.

## 2. The owner, its caller and the decisive case

| owner | the transition it owns | the decisive ordinary case |
| --- | --- | --- |
| attempt_journal.continuity_append | the admission B: the append is refused BEFORE the record is written when the ledger does not carry the expected sequence | test_the_failed_final_commit_keeps_the_charge_and_sends_nothing |
| task_store.admit_send | the committed witness of B: the expected sequence is handed to the append and the grant is consumed in the same commit | test_the_barrier_between_the_admission_and_the_dispatch_charges_once |
| task_store.begin_concept_dispatch | the compare and swap of C: the initialized lineage, the pinned recipient, the worker token and the cancel and revoke facts are proved | test_the_barrier_between_the_admission_and_the_dispatch_charges_once |
| task_store.claim_concept_operation | the atomic claim: the duplicate runs the authoritative source and grant checks, exactly ONE handler owns the rollback and the journal proof is proved inside the transaction | test_a_revoked_matching_replay_refuses_and_sends_nothing |
| concept_graph._run_generation | the immutable buffer: the worker rebuilds the input from the NAMED generation and the observed facts of a failed send are recorded | test_the_failed_final_commit_keeps_the_charge_and_sends_nothing |
| concept_graph.execute | the managed owner of a running operation: the DELETE signals the task and the worker closes itself | test_the_cancellation_of_an_active_send_aborts_it_without_a_refund |
| concept_graph._publish_graph | the owned install: the ownership decision is durable before the irreversible link and a reused winner keeps its own bytes, row and charge | test_the_failed_final_publication_keeps_the_charge_until_the_bytes_are_gone |
| concept_graph.recover | the startup cleanup: the FINAL name and the STAGE name are reconciled before a release and a closed worker is finished | test_the_failed_final_publication_keeps_the_charge_until_the_bytes_are_gone |
| concept_graph.cleanup_revoked_task | the post mutator cleanup: the unfinished saves are protected before the deletion and only the proven rows are purged | test_the_revoked_surfaces_and_the_exact_purge |
| task_store.concept_read_fence | the serialized read: the fence is a frozen store transaction and the original policy, revision and epoch are proved inside it | test_the_historical_exact_id_read_survives_a_moved_head |
| concept_graph.save_layout | the layout save: the prior pair is bound in the claim transaction and an unproved cleanup answers 503 | test_the_layout_cleanup_refusal_keeps_the_charge_and_the_retry_owner |
| provider_settings (generic and Vision) | the credential custody: the expected prior row, ref and state are compared and mutated in the SAME transaction | test_the_credential_custody_owner_survives_the_real_interleavings |
| storage.was_released | the capacity owner: a repeated cleanup recognises its own release and never releases the same charge twice | test_the_revoked_surfaces_and_the_exact_purge |
| synthesis._close_transport | the owned transport: the close is observed under a bounded wait that never awaits an indefinitely cancelling child | test_the_concept_transport_cutoff_is_absolute |
| ComprehensionViews | the surface fence: the graph is bound to the displayed task, the served source and the served catalog | MediaConceptGraphCore.test.tsx: the stale projection and the lagging projection cases |

## 3. The defects of 62 that this package closed

1. The expected sequence was checked only after the append.  The store now
   hands the expected sequence to the append and the journal refuses the
   record BEFORE it is written when the ledger does not carry it.
2. The dispatch omitted the initialized trusted state.  The compare and swap
   of C now proves the initialized lineage, its pinned recipient, the
   exact worker token and the current cancel and revoke facts.
3. The failure path copied the sequence from the file and counted
   httpAttempts=1.  The counters of a failed send are now the observed
   facts: the committed witness, the transport that was really entered and
   the stable code.  An admission failure is never one HTTP attempt.
4. The duplicate inside the claim bypassed the replay authorization and
   rolled back twice.  The duplicate now runs the authoritative source and
   grant checks inside the claim and exactly ONE handler owns the rollback.
5. The claim relied on the SQL count alone.  The claim now proves the
   ACTUAL journal (the count and the last admitted intent) and the trusted
   lineage with its pinned recipient.
6. The immutable buffer was rebuilt from mutable reads.  The worker rebuilds
   its input from the NAMED generation of the operation and the confirmation
   digest of the operation still proves it.
7. The cancel did not signal the active transport.  The DELETE now signals
   the managed owner of the operation, the transport is aborted within a
   bounded observation and the allowance is never refunded.
8. The failed branch overwrote a cancelled operation and dropped the
   terminal receipt.  The failure is a terminal preserving compare and
   swap and a finished send keeps its receipt.
9. The receipt was closed after the graph became visible.  The receipt of a
   healthy send is committed BEFORE the publication.
10. The final link and the charge happened before the CAS and the recovery
    released the charge while the final bytes remained.  The ownership
    decision is durable before the link, the recovery reconciles the FINAL
    name and the STAGE name before a release and a reused winner keeps its
    own bytes, row and charge.
11. The purge deleted the task wide grant and operation audit.  The purge
    now removes only the proven graph and layout rows, keeps the operation
    and send audit and never purges a generation that an unfinished save
    owns.
12. A completed worker appeared live.  The worker closes itself and the
    recovery and the cleanup treat a closed worker as finished.
13. The credential owners selected the prior ref outside the transaction.
    The generic owner reads the current references inside the clearing
    transaction, compares the expected prior STATE of the row (a deliberate
    same ID reimport after a tombstone is admitted, a stale in-flight save
    is not) and the retry hook collects the key of a disabled row.  The
    Vision owner reads the expected prior row inside the transaction that
    publishes the new generation.
14. The layout cleanup answered 200 for an incomplete cleanup.  The frozen
    answer is 503 CONCEPT_CLEANUP_INCOMPLETE, the winner stays durable and
    the next save waits for the real cleanup.
15. The surface bound the graph to the projection but not to the displayed
    task.  The fence now binds the graph to the identity of the task that
    produced it and to the source of the displayed task.
16. The fixture case restored its own test globals and failed before any
    real mutation.  The case now mutates a REAL row of the REAL settings
    owner, registers its cleanup BEFORE the mutation, fails after it and
    proves the restoration of the REGISTERED path.

## 4. The ordinary evidence: the actual commands and their direct exits

Each command is a separate direct invocation and the exit of the tool is
the evidence.

    cd services/local-runtime
    ROOT=/tmp/navia-c3-l1-20261123-50a83dfe-dc2f-4d92-bd4b-03bdc35ed954
    HOME=$ROOT/run-home XDG_CONFIG_HOME=$ROOT/run-home/.config \
    XDG_CACHE_HOME=$ROOT/run-home/.cache XDG_DATA_HOME=$ROOT/run-home/.local/share \
    PYTHONDONTWRITEBYTECODE=1 $ROOT/venv/bin/python -m pytest -q \
      tests/test_v3_concept_graph.py tests/test_v3_concept_graph_budget.py

DIRECT exit 0 - 60 passed (45 in test_v3_concept_graph.py, 15 in
test_v3_concept_graph_budget.py), 1 warning (the deprecation of the
environment own starlette and httpx versions).  The scope of 59 was 54:
this package adds the six ordinary cases of section 2 and corrects the two
ordinary expectations that the frozen contract changed (the layout cleanup
from 200 to 503 and the purged graph read from 410 to 404).

    cd apps/chrome-extension
    npx --no-install vitest run \
      src/modules/media_companion/product/MediaConceptGraphCore.test.tsx \
      src/modules/media_companion/product/MediaConceptClientCore.test.ts \
      --pool=forks --maxWorkers=1

DIRECT exit 0 - 2 files, 22 passed (16 in MediaConceptGraphCore.test.tsx
and 6 in MediaConceptClientCore.test.ts).  The scope of 59 was 21: the
difference is the lagging projection case of section 2.

    cd apps/chrome-extension && npm run typecheck

DIRECT exit 0.

No full Runtime suite, no frontend suite, no Stage B, no relay, no build, no
L2 execution, no native, no keyring, no Cookie, no media, no real Provider,
no Git mutation and no private operator were touched.  The Vision settings
ownership test stayed L2 and EDIT-ONLY: it is byte identical to 59.

## 5. The red and fixed exits of this package

The RED exits of this package are the failures that the new ordinary cases
produced against the source of 59 and that the owner transitions of
section 3 closed:

* the layout cleanup answered 200 where the frozen contract demands 503
  (the ordinary case of the cleanup refusal now expects 503 and keeps
  every safety assertion);
* the revoked graph read answered 410 after the proven purge where the
  contract demands 404 (the audit of the operation and of the replay keeps
  its 410);
* the recovery skipped a worker that had CLOSED ITSELF while its process
  was alive (the failed install case now proves that the cleanup and the
  charge are reconciled);
* the claim, the dispatch and the failure counters of an interrupted
  admission are now proved by the new cases of section 2.

## 6. The honest debt that remains

1. The active transport of the real provider is still doubled: the
   cancellation case proves the behaviour of the owner with a local async
   double, not the real HTTP stack.
2. The native credential store of both owners is still doubled and stays a
   native and L2 obligation.
3. The real Provider wire, the real timeout family and the real error
   families stay L3.
4. The exhaustive L2 fault matrix, the platform matrix, the packaging
   checks and the complete Runtime, frontend, Stage B and relay gates stay
   due at PREVIEW-FULL and are not ordinary core omissions.
5. The request buffer is rebuilt by the worker from the NAMED generation
   and proved by the confirmation digest of the operation; it is not
   carried as an opaque byte buffer through the durable rows.
6. The same ID reimport is admitted by the generic owner only: the Vision
   owner proves the expected prior row inside its transaction but does not
   carry the enabled state of a tombstoned row.

## 7. The method, the custody and the retained history

* Every source edit of this package was made with the REAL apply_patch
  executable that 42 binds
  (/home/administrator/.codex/tmp/arg0-linux/codex-arg0zs3Spt/apply_patch),
  invoked directly with the patch as its argument.  No temporary patch
  input file, no shell heredoc, no helper program, no body file and no
  memory write was created, and no removal glob was used.  The harness
  Edit and Write tools were not used on any source, test or report.
* The prior deviations of the earlier segments (the temp patch staging,
  the temp helpers, the agent memory writes, the conftest bypass
  observation) and the ownership impact of the earlier tmp patch input
  staging and deletion remain UNKNOWN and are NOT retroactively approved
  by this package.
* The environment root of 42 stays CODEX owned and retained until the
  actual safe cleanup, at the latest by 2026-11-27T08:09:59Z.  No prefix
  cleanup and no extra root were created.
* The historical negatives, the UNKNOWN exits, the repeated core
  NOT_READY records and the actual 429 stops remain recorded as they are.

## 8. What this return is NOT

The source and the tests HOLD for ONE concentrated independent impacted
review of this actual delta.  No Stage C, no B6, no B7, no V3 and no
PREVIEW PASS is claimed, no automatic full or live operation is started,
and the evidence of this report is scoped evidence about the twenty-four
admitted paths only.
