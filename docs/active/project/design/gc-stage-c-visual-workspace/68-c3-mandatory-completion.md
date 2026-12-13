# C3 SAME24 Mandatory Completion

The actual return of the previous segment (msg_eebe8b2e463d, report 64) was
PARTIAL with four KNOWN mandatory omissions.  This is the SAME24 completion
of those four omissions only: no new architecture, no new purpose, no
threshold, no cap and no USER gate.  The bytes of 66 were the BEFORE of this
package and every useful one of them was preserved.

This is ordinary source evidence about the twenty-four admitted paths.  It is
NOT a stage acceptance: no Stage C, no B6/B7, no V3 and no PREVIEW PASS is
claimed anywhere in this report.

## 1. The actual identities: BEFORE 66 and AFTER

Five of the twenty-four paths changed and nineteen are byte identical to 66;
their evidence is reused by hash.  The extension was NOT touched: its two
C3 L1 files and the typecheck were re-run and stand against the same bytes.

CHANGED (5):

| file | BEFORE 66 | AFTER |
| --- | --- | --- |
| task_store.py | 65dca37bce31a8304b95b3c25f535e9ce617a7e08a8bf0fbe22e16f7d19be893 | 9bacee2dd308614489f0adf4313c6dd0fb4bfa52fedbf3b38fa6262ad21c2ffb |
| navia_runtime/app.py | 7f01fbcd6390653b964964c5abec35da7a44e084b1f93ed54f3e36da2a950819 | 36e5e0c7801c9a83cbad2e202ed19fd650a3eededdabd493199ccbc40c9ae637 |
| vision/provider_settings.py | 77901c381f76a0e50ab8ee3553abc8594a0a43651f8ae6f46bf04917fb781b2a | 87e691b5b37fd4c3bd8300f696d2362dd440ce208a9ec5817698df6b684611f9 |
| comprehension/concept_graph.py | 105b12b784d3b491c8348affd2dbb277a2ab12ad4181005c8933ce4ad21e321e | 0017390bbd1afc8f2d04605125d858be8f5da0d039840cada3b7689721399f83 |
| tests/test_v3_concept_graph.py | 2ec7d05a5ebcac605759fa59451845f688a309ba2fd64465cb7e4e1daa167137 | ba14315127fe550d195d1fda4fab68a09de023985ffeb65b2fe2ad46cb4e6e75 |

UNCHANGED (19): attempt_journal.py
(28191e59eca40c75d89525d63117969a560fb771d488e84932dff1adf850aa09),
synthesis.py
(f3e0cde1b7b33f0a14d32157d6f94a966231827dd3a2e98c77b28c8bd1a8858f),
service.py
(51cd0a45350b9aa168aba95f96f7236be150e8bf9e374eef424db5dc50d14295),
product_materializer.py
(cfd72e7cd029b902b109fff2a693400e8a8c8da2ab87162b3ce4911f3d98ebad),
provider_settings.py
(53fe8a8dea58db4ffa9f242d63e4ed6fba5043659da6aa98f7538f126eb9d6bf),
display_representation/storage.py
(0b37afadff33116d202775c0bb748229ad4f6af77cb90ea7d7b2a6eef734e425),
concept_graph_contracts.py
(a06bcf3d92dd7901634aeab3d97071984a881ab57a9aae829d99476c6f538e10),
tests/test_v3_concept_graph_budget.py
(9fc2ce2db1168deed5245a70ee8169e5c6d4c0c3b6e07c714d8465eab06444f4),
tests/test_v3_vision_provider_settings.py
(d1ba26916613cc4e561c6a5b9ae2960cd4dbfa8acf20f9a5970b9c5d27706c65),
runtimeClient.ts
(ada059e6294b135816f7722a0579f0195b8f4fc1d489616b63087e76afc1f789),
ComprehensionViews.tsx
(eadd008507c7ff0193761ef5ea2fdcf4a8e6ed1c4c84b5501dae7187e9647b0e),
MediaWorkspaceShell.tsx
(23490ff18534fab40810f7080df87a7a9fb6eff8c531697047aa1cfd89e70770),
MediaWorkspaceRouter.ts
(e2a992121ad6802b2f7f93555fa03e2fa9ea34b1d75353bbed791c9540135cc1),
evidenceReturn.ts
(725461089f11f737058b659a7ce4365e250c4deee4711dd78a214a0d455e32ac),
workspace/style.css
(e243ff8d890c1ff9602bfd9b92617711c9e8f938fae6eab428afdd84071c2ea3),
MediaConceptGraphCore.test.tsx
(eff5c604b922ace9326f055bd72446473f55f3fcf8b8090aec722bbac3ac438e),
MediaConceptClientCore.test.ts
(42b767ea6bac4e815c1130291d9ddab844db4b75382846adcc60dcc1a78849ba),
v3-test-policy.json
(6c3f10f082ae703bdbfc1e4ab91e319ea593335602f889c3817f7e7348fa0900),
v3-test-inventory.json
(2f6f14bcdf0b7959048852e338c3129d4c00b50fb6ea0903539a1bd8ab952774).

The guard files are byte identical to 66: tests/conftest.py
(11bb4da7234ead8cab70f38df9451656e0aa1e611b1b88349f1538f7ee519bd2) and
tests/binding_acquisition_fixture.py
(df23c245e866afdd2f7fd68bc1cf245e88820aef7d38360796b4a9466523e51a).

## 2. The four mandatory omissions: CLOSED

| omission | owner | what changed | the decisive ordinary case |
| --- | --- | --- | --- |
| WIRE | the admission of concept_graph and the worker of the same service | the admission returns the PREPARED envelope (the exact wire bytes, their digest, the confirmed input, the verified evidence and the duration) and the existing request, background task, execute and adapter chain carries it; the worker never rebuilds the wire and a missing envelope refuses the operation without a send | test_the_admitted_wire_reaches_the_adapter_without_a_second_build |
| VISION_CUSTODY | the Vision credential owner | the intended prior identity is captured at the owner before the secret side effects, the allocation, the publication and the retirement run under an explicit owning write transaction, the prior state is proved under it and EVERY conflict form is guarded by the row count | test_the_vision_credential_custody_survives_the_real_interleavings |
| CANCEL_ORACLE | the adapter, the transport and the owner of the operation | the case replaces ONLY the network boundary: the real adapter, the real observer, the real admission, the real dispatch and the real DELETE of the owner run against a blocking async transport | test_the_cancellation_of_an_active_send_aborts_it_without_a_refund |
| FIXTURE | the composition routine of the test module | ONE routine composes the application, registers every restoration BEFORE the mutation it protects and restores the provider rows, the selection, the secret stores, the module and the connections; the failing case drives the SAME routine with the failure AFTER its real mutations and the normal teardown proves the same restoration | test_a_failing_setup_restores_the_originals |

The details that the cases prove:

* The serializer of the admission runs ONCE and the observation of the input
  is read ONCE: the bytes that reach the real adapter HTTP are the exact
  prechecked bytes and their digest, and a later observation that would
  rebuild another wire is never used.
* The Vision owner refuses a delete during the secret set, refuses a
  concurrent insert of an absent id, admits the deliberate same id reimport
  after the tombstone and keeps the durable cleanup ownership of a failed old
  deletion until the real retry hook collects it; the persisted refs, the
  persisted generation states and the secret custody are the assertions.
* The cancellation case observes exactly ONE attempted HTTP, one durable
  admission, the UNCERTAIN finality of the interrupted send, no graph, no
  refund and no resend, and the aborted transport is the real one.
* The failing fixture case proves that the provider row, the selection, the
  secret store of the owner, the module of the application and its
  connections are the originals again after a failure that happened AFTER
  the real mutations.

## 3. The ordinary evidence: the actual commands and their direct exits

Each command is a separate direct invocation and the exit of the tool is
the evidence.

    cd services/local-runtime
    ROOT=/tmp/navia-c3-l1-20261123-50a83dfe-dc2f-4d92-bd4b-03bdc35ed954
    HOME=$ROOT/run-home XDG_CONFIG_HOME=$ROOT/run-home/.config \
    XDG_CACHE_HOME=$ROOT/run-home/.cache XDG_DATA_HOME=$ROOT/run-home/.local/share \
    PYTHONDONTWRITEBYTECODE=1 $ROOT/venv/bin/python -m pytest -q \
      tests/test_v3_concept_graph.py tests/test_v3_concept_graph_budget.py

DIRECT exit 0 - 62 passed (47 in test_v3_concept_graph.py, 15 in
test_v3_concept_graph_budget.py), 1 warning (the deprecation of the
environment own starlette and httpx versions).  The scope of 66 was 61: the
difference is the three ordinary cases of section 2 that the previous
segment did not have.

    cd apps/chrome-extension
    npx --no-install vitest run \
      src/modules/media_companion/product/MediaConceptGraphCore.test.tsx \
      src/modules/media_companion/product/MediaConceptClientCore.test.ts \
      --pool=forks --maxWorkers=1

DIRECT exit 0 - 2 files, 22 passed (16 in MediaConceptGraphCore.test.tsx
and 6 in MediaConceptClientCore.test.ts).  No extension byte changed, so
this is the same evidence as the one of 66, re-observed.

    cd apps/chrome-extension && npm run typecheck

DIRECT exit 0.

No full Runtime suite, no frontend suite, no Stage B, no relay, no build, no
L2 execution, no native, no keyring, no Cookie, no media, no real Provider,
no Git mutation and no private operator were touched.  The Vision settings
ownership test stayed L2 and EDIT-ONLY: it is byte identical to 66.

## 4. The red and fixed exits of this package

The RED exits are the failures that the new ordinary cases produced against
the source of 66 and that the transitions of section 2 closed:

* the worker rebuilt the wire from a later observation, so the bytes that
  reached the adapter were not provably the confirmed ones (the serializer
  ran twice and the observation was read again);
* a missing prepared buffer reached the worker, which had no way to send
  the confirmed wire;
* the Vision owner published a generation over a row that a concurrent
  writer had taken, and it published a new row over an id that a
  concurrent writer had deleted;
* the Vision delete removed a replacement that it had not selected;
* the cancellation case replaced the whole adapter, so it proved the
  behaviour of a stub and not the behaviour of the production path;
* the fixture restored only the secret attributes, it left the provider row
  and the selection of the shared application behind, and the failing
  case used its own scope instead of the lifecycle of the module.

## 5. The genuine remaining debt

Only the L2 and L3 obligations and the honest limits of this package
remain; no ordinary core transition of the four omissions is left open.

1. The request buffer is carried in MEMORY through the existing chain, as
   the admission allows.  It is not written into the durable rows and a
   Runtime that restarts between the admission and the worker has no
   buffer to send: the operation stays reserved and the recovery closes it.
2. The close of an interrupted transport stays UNCERTAIN: the owner proves
   that the transport was aborted and it never claims a proved close of the
   client.
3. The native credential store of both owners is still doubled in the L1
   evidence and stays a native and L2 obligation.
4. The real Provider wire, the real timeout family and the real error
   families stay L3.
5. The exhaustive L2 fault matrix, the platform matrix, the packaging
   checks and the complete Runtime, frontend, Stage B and relay gates stay
   due at PREVIEW-FULL and are not ordinary core omissions.
6. The generic credential owner keeps the enabled state of a tombstoned row
   in its compare and swap; the Vision owner removes the row of a deleted
   provider, so its deliberate same id reimport is admitted without a
   tombstone row.

## 6. The method, the custody and the retained history

* Every source edit of this package was made with the REAL apply_patch
  executable that 42 binds
  (/home/administrator/.codex/tmp/arg0-linux/codex-arg0zs3Spt/apply_patch),
  invoked directly with the patch as its argument.  The argument was
  SINGLE quoted in every invocation, so no shell expansion was possible.
  No temporary patch input file, no shell heredoc, no helper program, no
  body file and no memory write was created, and no removal glob was
  used.  The harness Edit and Write tools were not used on any source,
  test or report.
* The known deviation of the previous segment is retained and was NOT
  reenacted: the double quoted Markdown patch of report 64 caused an
  unintended shell command substitution and the background job bkw9no6nl,
  the TaskStop of that job was acknowledged as successful and the
  descendant side effects and the finality of that job remain UNKNOWN
  beyond the bounded transcript.  No harmlessness is inferred and the
  failed attempt stays in the history.
* The environment root of 42 stays CODEX owned and retained until the
  actual safe cleanup, at the latest by 2026-11-27T08:09:59Z.  No prefix
  cleanup and no extra root were created.
* The historical negatives, the UNKNOWN exits, the repeated core
  NOT_READY records and the actual 429 stops remain recorded as they are.

## 7. What this return is NOT

The source and the tests HOLD for ONE concentrated independent impacted
review of this actual delta.  No Stage C, no B6, no B7, no V3 and no
PREVIEW PASS is claimed, no automatic full or live operation is started,
and the evidence of this report is scoped evidence about the twenty-four
admitted paths only.
