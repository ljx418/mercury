# C3 Owner-Ordered Continuous Repair: Delivery (actual)

Task `task_3fd8a230576a` / dispatch `ctx_aab98dd41057`. Authority: card 41,
coordinator 39, causal plan 35, actual review 32, environment 42, BEFORE 43.
Method: the bound `apply_patch` launcher of 42, called directly. No helper
script, no temporary source/patch/body file, no agent memory write, no Git
mutation, no native/live/Provider/media/Cookie operation.

Scope: the SAME 24 paths of 43. Twelve changed, twelve unchanged. The
unchanged ones are the verified improvements that are retained as they are:
the loader/manifest/ref freeze checks of `concept_graph_contracts.py`, the
atomic V6 DDL, the capacity owner of `storage.py`, the producer text domain
of `product_materializer.py`, the Vision ownership assertion file, the
runtime client, the workspace shell/router/evidence return, the stylesheet
and the two test policy documents.

No Stage C / B6 / B7 / V3 PASS is claimed. No automatic PREVIEW-FULL,
H-PREVIEW or live run follows.

## 1. The initial REDs that were actually observed

The Python target had never run. The first execution of the admitted argv
failed before it could reach any behaviour, and each failure was a real
defect of the held source:

| # | observed failure | real cause |
| --- | --- | --- |
| 1 | `KeyError: 'intentId'` at `service.py:749` | `task_store.send_intent`, `concept_layout_save` and `concept_layout_saves` had EMPTY bodies and the real `concept_layout_save` body was stranded UNREACHABLE after the `return` of `update_concept_layout_save`. No send could name its own intent. |
| 2 | `Grounded synthesis candidate shape is invalid` (`brief_value_domain`) | the doubled HTTP boundary answered the REQUEST ENVELOPE instead of the USER PAYLOAD, so every answer carried an empty evidence id array. |
| 3 | the receipt was not on the row the test read | the receipt belongs to the OPERATION, not to the concept object; the test read the wrong owner. |
| 4 | `'str' object has no attribute 'budget_lineage'` | the budget case passed the task id where the store belongs. |
| 5 | `Media outline task was not found` | the policy replacement case never created the task row. |
| 6 | `the continuity marker and the committed witness disagree` | the committed witness was captured ONCE before the sends instead of being read INSIDE the admission transaction. |
| 7 | `UnboundLocalError: cannot access local variable 'handle'` | `continuity_append` closed a possibly unbound descriptor and MASKED the intended refusal. |
| 8 | `CONCEPT_LAYOUT_CONFLICT` on the FIRST layout save | the layout CAS compared the CONCEPT graph generation with the SEMANTIC head. |

Those failures are kept as the initial RED of this package. Every one of them
is closed below.

## 2. The repair, owner by owner

### S0 — both settings owners

- `provider_settings.py` (generic): `_credential_metadata_sha256` is now the
  ONE function that computes the recipient defining digest; the allocation
  (`_allocate_generation`) and the reader (`verified_configuration`,
  `provider_credential_snapshot`) use it, so a drifted row is never a
  verified credential. `import_provider` and `patch_provider` publish in ONE
  committed EXPECTED PRIOR compare and swap (`WHERE id = ? AND api_key_ref IS ?`)
  that also publishes the generation in the same transaction, after a
  VERIFIED vault readback (`_verify_vault_readback`). An unknown commit is
  reconciled by READING the owner row (`_reconcile_failed_publication`,
  `_row_carries_reference`): the winner keeps its key and the loser is
  retired, never erased. `patch_provider` reads the old reference ONLY when
  no fresh key is supplied. `delete_provider` and `clear` commit the
  metadata first and collect the key afterwards, recording `deleted` only
  after the fact.
- `vision/provider_settings.py`: the same protocol — the vault set moved
  inside the guarded block, the readback added, the upsert carries the
  expected prior (`ON CONFLICT ... WHERE vision_providers.secret_ref IS ?`),
  the failure retires the LOSER instead of deleting the winner's reference,
  the previous generation is retired after the metadata commit and becomes
  `deleted` only after the key is gone, and `credential_snapshot` verifies
  the recomputed metadata domain.
- `app.py`: the composition root now owns THREE factories —
  `_composed_grounded_provider` (the shared composition),
  `create_grounded_media_synthesis_provider` (the synthesis family, which
  prefers the verified snapshot and keeps the owner's legacy read as the
  compatibility path) and `create_ask_grounded_media_synthesis_provider`
  (the ASK factory, whose purpose and selection are UNCHANGED), plus
  `_concept_graph_recipient_configuration` (the METADATA ONLY composition of
  a pinned recipient, which never touches the credential store).

### S1 — one shared real-send owner

- `task_store.admit_send` is now the ONE durable admission for the whole
  family. Inside ONE transaction it reads the intent, proves the fences,
  OWNS the intent with a compare and swap (`phase='prepared'` -> `'admitted'`),
  reads the COMMITTED WITNESS in the same transaction, appends through the
  journal and writes the exact admitted sequence before the commit. The
  concept fences live in `_assert_concept_send_fences` and now compare the
  CURRENT state against the PERSISTED GRANT of the operation (the semantic
  row the grant names, the source authority epoch and policy, the head
  epoch, the pinned recipient and the intent binding); the synthesis fences
  live in `_assert_send_intent_fences` (the phase, the worker, the lineage,
  the recipient and the request digest).
- `attempt_journal.continuity_append` is bound to the intent: the marker's
  last admitted intent must be the witness the owner committed, the
  descriptor is bound BEFORE any refusal, and the missing ledger, the
  replaced ledger and the poisoned ledger all refuse.
- `service.synthesize` binds the durable observer to the BYTES that are
  about to be sent, checks the marker's witness against the store's witness
  before every send, and the LEGACY continuation no longer creates a
  missing ledger and no longer ignores a refused observer binding.
- `synthesis.py`: the local attempt counter is POST admission, the observer
  protocol carries the digest of the actual request bytes
  (`_request_body_sha256`), and the dead helpers were removed after the
  caller census (`close_pin`, `continuity_observer`,
  `mark_continuity_blocked`, `read_task_provider_attempt_state`,
  `commit_send_intent_admission`, `send_intents_for_task`,
  `admit_concept_send`).

### S2 — confirmation, send and receipt

- The discovery is METADATA ONLY (`_require_usable_configuration`) and reads
  the allowance with a coherent READ ONLY ready+witness check
  (`_budget_facts`): a missing ledger is not zero, it refuses.
- The confirmed POST captures ONE verified credential and ONE composed
  adapter AFTER the confirmation and BEFORE the slot claim
  (`_capture_provider`), and the CAPTURED adapter is the identity of that
  one action: the send never selects the provider again and an operation
  without its captured adapter fails instead of resolving a new credential.
- The durable admission compares the CURRENT state against the PERSISTED
  GRANT; the caller no longer supplies the epoch or the recipient that the
  grant already carries.
- The transport is bounded by an ABSOLUTE cutoff that owns the await
  (`asyncio.wait_for` around `_read_concept_response`), the transport is
  `closed` only when the owned teardown proved it, and there is no
  background watchdog.
- The receipt is VALIDATED against the frozen `receipt.schema.json`, the
  operation counters are the OBSERVED facts of the receipt, and a failure
  keeps the stable code with the cleanup PENDING.

### S3 — graph and layout ownership

- The publication declares the reservation identity BEFORE the effect
  (`res_` + 32 hex, accepted by the existing capacity owner), installs the
  bytes with `os.link` so a reused generation is NEVER overwritten,
  settles the capacity BEFORE the pointer moves, and publishes the row
  under a FINAL compare and swap (`commit_concept_object`: the head, the
  head epoch, the source authority and its epoch against the grant).
- The layout saves install and settle BEFORE the pointer CAS, compare the
  digest AND the save owner AND the current semantic generation
  (`commit_concept_layout`), retire the old pair only with a COMPUTED
  deletion proof, complete a conflicting save only AFTER the cleanup and
  the charge are reconciled, and hold the single save owner until the
  final authorized winning-row response was read back.
- The exact ID reads are authorized by their OWN grant (`graph_document`
  authenticates the parent generation, not the current head) and the layout
  is authorized AFTER the graph (`layout_document`).
- The recovery acts only on a PROVABLY dead owner (a missing owner
  evidence is UNKNOWN and is retained), reconciles the terminal incomplete
  operations, closes the unproven send intents as `uncertain`, deletes the
  staged and installed bytes with a verified proof, releases a capacity only
  when the deletion was proved and never releases a settled charge, and
  reports what it actually proved. The post-mutator cleanup covers the
  graphs, the layouts and the staged bytes.

### S4 — the real UI state and identity

- Three layout states: `unresolved`, `authorized-null` and `saved`. The
  first save is enabled on an authorized null and carries the ACTUAL
  mounted viewport (`CONCEPT_INITIAL_VIEWPORT`), the drag save uses the
  same gate, and the persisted viewport is restored on a reopen.
- One identity across the read, the generate, the cancel, the poll, the
  save and the conflict: a late answer of another identity never lands and
  a FAILED read clears the stale graph and the stale actions.
- The graph and its layout are accepted together, and the node and edge
  evidence and the seek require the matching served source, catalog and
  generation (`graph.binding` against the current `expectedInput`).

### S5 — ingress and the ordinary integration

- The request cap is a STREAMING bound (`_bounded_concept_body`): an
  oversized body is refused while it arrives and is never materialised.
- The scoped composition no longer reloads a shared application, no longer
  binds the environment or the factory stores at collection time, and
  restores every override through an ExitStack that is registered BEFORE
  the mutation it protects. The application is composed on the roots of
  the UNCHANGED conftest; the case creates and deletes no root of its own.

## 3. The ordinary-oracle map (O1 - O12)

Every oracle is ordinary: only the SecretStore, the HTTP exchange and the
player are doubled, and every assertion ran in this package.

| id | defect it closes | owner assertion | file |
| --- | --- | --- | --- |
| O1 | a SecretStore read during the read-only discovery | the read spy counts zero `get`, `set` and `delete` | `test_v3_concept_graph.py` |
| O2 | a drifted configuration still creates a slot | the discovery reports the drift and the POST creates NO operation and NO send | `test_v3_concept_graph.py` |
| O3 | the canonical replay schedules again | the same key returns the SAME operation and the send counter does not move | `test_v3_concept_graph.py` |
| O4 | the fresh-key repair reads the missing old reference | the old reference is never read and BOTH owners publish the new generation | `test_v3_concept_graph.py` |
| O5 | a generation digest mismatch is a verified credential | the drift refuses the discovery and the POST, with no slot and no send | `test_v3_concept_graph.py` |
| O6 | the shared allowance, a missing ledger, a poisoned ledger, the ninth send, the cancelled grant | the ledger refuses what it cannot prove, the cancelled operation appends NOTHING, and the cap of eight holds | `test_v3_concept_graph_budget.py` |
| O7 | the two real adapters | each keeps its own endpoint and its own strict parser and each refuses the answer form of the other; the absolute cutoff refuses a stalled answer | `test_v3_concept_graph.py` |
| O8 | a failed install publishes and claims a cleanup | NOTHING is published, the failure is the installation, and the cleanup state is not complete | `test_v3_concept_graph.py` |
| O9 | the layout first/replace/conflict/next save | the first save succeeds, the stale save conflicts, the winner stays the truth and the NEXT save is admitted | `test_v3_concept_graph.py` |
| O10 | the current, historical and revoked reads | the exact historical ID survives a moved head, the revoked surfaces refuse and the owned bytes are purged | `test_v3_concept_graph.py` |
| O11 | the delayed identity and the viewport states | a late answer of a previous identity never lands, the unknown layout offers no save, the authorized null offers the first save with the mounted viewport, and a failed read clears the stale surface | `MediaConceptGraphCore.test.tsx` |
| O12 | the request cap and the scoped composition | the oversized body is refused with 413 and the application runs on the conftest roots | `test_v3_concept_graph.py` |

The UI oracle "keeps the SAVE action disabled until the persisted viewport is
known" ENCODED the defect (it made the legitimate first save impossible) and
was replaced by the three state oracle.

## 4. The changed paths (full hashes) and the unchanged ones

CHANGED (12):

| file | sha256 |
| --- | --- |
| services/local-runtime/navia_runtime/modules/media_companion/comprehension/attempt_journal.py | be29b2dbd2d563b9e2d980a09fd26ff9f1be5d423a9cc7296414500ca858113a |
| services/local-runtime/navia_runtime/modules/media_companion/comprehension/synthesis.py | aff0e343a771e3dd37353067122f9fc94e60d3b2c8998732a57ae217f5921647 |
| services/local-runtime/navia_runtime/modules/media_companion/comprehension/service.py | ae86196a3b429f010771d918dca1c59268014785e6055e3acf00efed0e558f7d |
| services/local-runtime/navia_runtime/modules/media_companion/task_store.py | 004914ccd6eea44948f973a82e590243e2cb7cc1d0303843089604dad66d04af |
| services/local-runtime/navia_runtime/app.py | afa2c47377031f38847bc062615c2ea27fc27e621aa6cbcaaf421d57ff0b473a |
| services/local-runtime/navia_runtime/provider_settings.py | 2791b3dc4130c6ad8ebfc2c13d2894dafb0e3eb5dee9b336da926cc91c5eabfb |
| services/local-runtime/navia_runtime/modules/media_companion/vision/provider_settings.py | 8cd20a15f63afc5668334c2633be3b017d8193a6f12fec642d3dc1c17f4a78ca |
| services/local-runtime/navia_runtime/modules/media_companion/comprehension/concept_graph.py | 474ab37fda87b951ab7955c904137e32fad03f2c07321f877e59789e4014590b |
| services/local-runtime/tests/test_v3_concept_graph.py | d71d825f96fc61f24de86089b1a6217996bb225a3f6dd746feb349e8870743b2 |
| services/local-runtime/tests/test_v3_concept_graph_budget.py | 800966a8b5599f0038beaaed2d3fc1407ccaa83b1f547a01ffacac90283cae05 |
| apps/chrome-extension/src/modules/media_companion/product/ComprehensionViews.tsx | ec64c87d701f8ab9b31f0054fc730ca27d618f84344741376d48e56b8bd32c72 |
| apps/chrome-extension/src/modules/media_companion/product/MediaConceptGraphCore.test.tsx | 7b3cf27ec0db61f89d26aaefbef5549e6732ea9579d36a4555ed15eaedf5e2dd |

UNCHANGED (12): `product_materializer.py`
(`cfd72e7cd029b902b109fff2a693400e8a8c8da2ab87162b3ce4911f3d98ebad`),
`display_representation/storage.py`
(`ccd0db3717e5b43749f66c44b9e141f7b8b7fe55ed98ac8ea92cef7619573665`),
`concept_graph_contracts.py`
(`a06bcf3d92dd7901634aeab3d97071984a881ab57a9aae829d99476c6f538e10`),
`test_v3_vision_provider_settings.py`
(`d1ba26916613cc4e561c6a5b9ae2960cd4dbfa8acf20f9a5970b9c5d27706c65`),
`runtimeClient.ts`
(`305ec9725cd7af44159c6252daface0f9b6ba91b1ed55865dc2db2cde9d62241`),
`MediaWorkspaceShell.tsx`
(`23490ff18534fab40810f7080df87a7a9fb6eff8c531697047aa1cfd89e70770`),
`MediaWorkspaceRouter.ts`
(`e2a992121ad6802b2f7f93555fa03e2fa9ea34b1d75353bbed791c9540135cc1`),
`evidenceReturn.ts`
(`725461089f11f737058b659a7ce4365e250c4deee4711dd78a214a0d455e32ac`),
`workspace/style.css`
(`e243ff8d890c1ff9602bfd9b92617711c9e8f938fae6eab428afdd84071c2ea3`),
`MediaConceptClientCore.test.ts`
(`42b767ea6bac4e815c1130291d9ddab844db4b75382846adcc60dcc1a78849ba`),
`v3-test-policy.json`
(`6c3f10f082ae703bdbfc1e4ab91e319ea593335602f889c3817f7e7348fa0900`),
`v3-test-inventory.json`
(`2f6f14bcdf0b7959048852e338c3129d4c00b50fb6ea0903539a1bd8ab952774`).

## 5. The actual commands and their direct exits

The bounded startup check under the bound interpreter of 42 (no
`sitecustomize`, none of the three guard authorities, no ambient
`PYTEST_ADDOPTS`/`PYTHONPATH`, every dependency importable, every resolved
version equal to 42): exit 0. The guard and conftest byte identities are
UNCHANGED (`conftest.py` `11bb4da7...`, `binding_acquisition_fixture.py`
`df23c245...`).

```
cd services/local-runtime
HOME=$ROOT/run-home XDG_CONFIG_HOME=$ROOT/run-home/.config \
XDG_CACHE_HOME=$ROOT/run-home/.cache XDG_DATA_HOME=$ROOT/run-home/.local/share \
PYTHONDONTWRITEBYTECODE=1 $ROOT/venv/bin/python -m pytest -q \
  tests/test_v3_concept_graph.py tests/test_v3_concept_graph_budget.py --maxfail=1
```
DIRECT exit **0** — 44 passed (29 + 15), 1 warning (the starlette/httpx
deprecation of the environment's own versions).

```
cd apps/chrome-extension && npm run typecheck
```
DIRECT exit **0**.

```
cd apps/chrome-extension && npx --no-install vitest run \
  src/modules/media_companion/product/MediaConceptGraphCore.test.tsx \
  src/modules/media_companion/product/MediaConceptClientCore.test.ts \
  --pool=forks --maxWorkers=1
```
DIRECT exit **0** — 2 files, 19 passed (13 + 6).

## 6. Owned cleanup, liveness and the environment

- The two Python L1 files own their roots: the main file uses the roots of
  the UNCHANGED conftest and creates none of its own; the budget file owns
  its own SQLite database, closes it and removes its own root before the
  case ends.
- The conftest root and its own `atexit` teardown are untouched.
- The isolated environment of 42 is CODEX owned and is left in place; it was
  neither installed into, upgraded, duplicated nor removed. Its versions
  and RECORD hashes were verified against 42 before the first target
  execution and were not changed.
- No user profile, product store, model, native keyring or credential was
  read or written; the SecretStore of the case is the ordinary memory store
  of the vision owner with a read spy.
- No Provider call left the machine: the HTTP exchange is doubled with
  `httpx.MockTransport` and no request reached a network.

## 7. What remains

Not closed by this package and honestly named:

1. The DEEPSEEK route end to end: the strict-tool wire is proved at the
   service level (the request shape of the pinned recipient) and at the
   adapter level (the endpoint, the strict parser and the refusal of the
   other form), but the confirmed POST of a DeepSeek provider is not driven
   through the route, because selecting it would change the synthesis
   family of the whole module.
2. The NATIVE credential store of both owners stays unproven: the L1
   doubles the SecretStore. The native proof is a native/L2 obligation.
3. The REAL Provider wire, the real timeout and the real error families
   stay L3; the L1 proves the adapter behaviour with the exchange doubled.
4. The exhaustive L2 fault matrix, the platform matrix, the packaging
   checks and the complete Runtime/frontend/Stage B/relay gates stay due
   once after the package freeze, at PREVIEW-FULL.
5. The legacy L2 fixture `tests/test_v3_b6ae_c_acquisition_lineage.py`
   still carries the future version `6` against `_SUPPORTED_SCHEMA_VERSION
   = 6`; it is outside the 24 paths and it stays untouched.

Retained unchanged: the prior actual429 stop and its receipt, the repeated
core NOT_READY of 32, the method deviations of the earlier segments (the
temp patch staging, the temp helpers, the agent memory writes of
`task_85d6382f01b0`, the earlier conftest bypass observation) as
NONCOMPLIANT, the `MediaWorkspaceShell` worker-start timeout as a negative,
and the extra `38-official-c3-causal-retry-dispatch.json` of the previous
turn as a deviation record outside the one-report whitelist of 34.

P0/P1 remain scoped accepted. P2 and the core UI formal acceptance, C3,
Stage C, B6, B7 and V3 remain open and unaccepted.
