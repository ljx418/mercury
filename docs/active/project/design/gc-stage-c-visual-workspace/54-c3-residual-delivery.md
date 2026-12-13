# C3 Same-Workpack Final Residual Delivery

Actual SAME task `task_3c3f09845ed6`, restored by 56/57 after the actual
429 of 55 (`msg_rest_2a56281a986c82d48224d150`).  The ten PARTIAL edits of
the stopped attempt were PRESERVED (all 24 pins of 56 matched the tree at
the first read) and the residual workpack of 53 was finished on top of
them.  This is an ordinary source correction with ordinary evidence.  It
is NOT a stage acceptance: no Stage C, no B6/B7, no V3 and no PREVIEW PASS
is claimed anywhere in this report.

## 1. The actual source identities: BEFORE 56 and AFTER

The BEFORE is the actual partial state of 56 (ten files already changed
since 52).  The AFTER is the tree at the moment of this report.  Nine of
the twenty-four paths changed in this package; fifteen are byte identical
to 56 and their evidence is reused by hash.

CHANGED (9):

| file | BEFORE 56 | AFTER |
| --- | --- | --- |
| `services/local-runtime/navia_runtime/modules/media_companion/task_store.py` | `d55a9fd7ced905b18ddcb869eb7086bb17717fa4b5e17ecd6682f0c15e2f45fe` | `ad0ea6ea9654354927e2275f0f9cc5fdeb117a81b94bac4aec61c2b1e767d6f3` |
| `services/local-runtime/navia_runtime/modules/media_companion/comprehension/concept_graph.py` | `51f7efa8306ff24e8c5e724f783e194663f444b5945e5dfd558e52ff7e4049d7` | `fb3504eabf4b4eee6ebaa7e5e71b37e3afbdc52865c6702aea5f1ed6d7a72c9b` |
| `services/local-runtime/navia_runtime/modules/media_companion/comprehension/service.py` | `acdd2f8ebe5696299c42f6a84ad6b3a48c41ad314ce4b08fd5dff0302498b568` | `feae0ef754efaa0834c5d0b0ca0b455def66093bda5ed8649f8cee37194f431a` |
| `services/local-runtime/navia_runtime/provider_settings.py` | `31e75fa28bff957a469b761d15c7ea2a7912538c447e99951642c0fbe5f88100` | `594302c44c42f6eae28fbd2c51d8c914dda2438ba67b9a8e9479484fef7e2484` |
| `services/local-runtime/tests/test_v3_concept_graph.py` | `23b068e6bfdaf5b0f42b96dddb9c35f8c32a9ca081d76b244d3552294c015d3c` | `47c509f76612f9693e0e8cc9f21af347c72585b2d286b1ba0d2c98a63b5c8a02` |
| `services/local-runtime/tests/test_v3_concept_graph_budget.py` | `5b837437ae98078038cc27f6ce49c648720d4c7e5d45cbe03a56915c3b672ba2` | `9830ed17914442690a325a8cbc936af3466c7c7267086b77bd565ecfaf367a99` |
| `apps/chrome-extension/src/runtimeClient.ts` | `305ec9725cd7af44159c6252daface0f9b6ba91b1ed55865dc2db2cde9d62241` | `ada059e6294b135816f7722a0579f0195b8f4fc1d489616b63087e76afc1f789` |
| `apps/chrome-extension/src/modules/media_companion/product/ComprehensionViews.tsx` | `ec64c87d701f8ab9b31f0054fc730ca27d618f84344741376d48e56b8bd32c72` | `81b53f0a7e12cd54206b787fd46856c227253b42bd09c22334849852a11d9006` |
| `apps/chrome-extension/src/modules/media_companion/product/MediaConceptGraphCore.test.tsx` | `7b3cf27ec0db61f89d26aaefbef5549e6732ea9579d36a4555ed15eaedf5e2dd` | `306747544bfb9f8f2eb2cb69063175bcfd2eabaa3f040606314fe44959b6a3e4` |

UNCHANGED (15), reused by hash: `attempt_journal.py`
(`cd64f778fac7eb0cdc3071624213073ba5c6ae5fdd3d871752f80887f64eae77`),
`synthesis.py`
(`c5b7972e6717e24a324fdcfab612853ce9618503afb246af07ac621663fb763c`),
`product_materializer.py`
(`cfd72e7cd029b902b109fff2a693400e8a8c8da2ab87162b3ce4911f3d98ebad`),
`app.py`
(`b193740fa094df13be98c0fb1b4f453e0f76d81a6435ad2bbcfa5d069810787c`),
`vision/provider_settings.py`
(`421b2510dd246af5a89ba0dc2c21bcea87ef2f1bf206ecd40e4c1e3d44ca426c`),
`display_representation/storage.py`
(`ccd0db3717e5b43749f66c44b9e141f7b8b7fe55ed98ac8ea92cef7619573665`),
`concept_graph_contracts.py`
(`a06bcf3d92dd7901634aeab3d97071984a881ab57a9aae829d99476c6f538e10`),
`tests/test_v3_vision_provider_settings.py`
(`d1ba26916613cc4e561c6a5b9ae2960cd4dbfa8acf20f9a5970b9c5d27706c65`),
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

The guard files are byte identical to 56: `tests/conftest.py`
(`11bb4da7234ead8cab70f38df9451656e0aa1e611b1b88349f1538f7ee519bd2`) and
`tests/binding_acquisition_fixture.py`
(`df23c245e866afdd2d7fd68bc1cf245e88820aef7d38360796b4a9466523e51a`).
No conftest, no guard, no policy and no inventory was edited.

## 2. The ordinary failure of 55 was a real defect, and it is fixed

55 recorded the actual ordinary layout failure:
`begin_concept_layout_save` supplied 16 SQL bindings to a statement with 15
placeholders (`sqlite3.ProgrammingError`).  It was a producer defect, not
a quota symptom.  The INSERT of
`media_concept_layout_saves` bound `install_intent_json` as a literal
`NULL` while the statement still carried the value, so the durable install
intent of a layout save could never be written.  The statement now binds
the intent as the sixteenth placeholder.  The ordinary layout save, the
replacement, the stale conflict and the next save are all green again.

## 3. What this package closed, owner by owner

### 3.1 The layout save (review 51 group 6)

* The PRIOR PAIR of a generation is now bound INSIDE the claim
  transaction (`task_store.begin_concept_layout_save`): the current layout
  row is read there, the expected digest is proved there and the old path
  and its capacity reservation are recorded there.  The read that happened
  BEFORE the claim no longer decides the pair.
* The POINTER CAS (`task_store.commit_concept_layout`) now proves the save
  owner, the CLAIMED prior pair, the current semantic generation and the
  REVOKE of the graph and of its grant.  A layout that moved after the
  claim never loses its bytes, and a revoked generation never receives a
  layout.
* The retirement of the old pair is never a swallowed unlink any more: a
  cleanup that cannot be PROVED keeps the charge and the retry owner, and
  the save row is recorded `incomplete` with the exact cleanup facts
  (`previousDeleted`, `previousCapacityReleased`).  The facts never claim a
  release that did not happen.
* The RECOVERY retires the exact old pair of a COMMITTED save: its bytes
  are collected and its capacity is released, and a save that cannot be
  proved stays `incomplete`.

### 3.2 The claim and the trusted lineage (review 51 group 1)

* The claim compares the PINNED RECIPIENT of the trusted lineage with the
  recipient that the operation claims, inside its own transaction
  (`_assert_claim_facts`).  A lineage that moved after the capture never
  admits an operation of the old recipient, and a task without a trusted
  lineage never admits one at all.

### 3.3 The observed request bytes (review 51 group 2)

* The synthesis family no longer GUESSES the digest of the request it is
  about to send: the observer must report the digest of the REAL bytes
  (`service._append_synthesis`).  An unobserved attempt is refused before
  the send, never charged with a digest that resembles the sent one.

### 3.4 The credential owner (review 51 group 3)

* The METADATA ONLY edit of an UNVERIFIED row is whole again: the commit
  time of the metadata was read AFTER the branch that writes it, so the
  path raised `UnboundLocalError` and every metadata-only edit of a legacy
  row crashed.  The new ordinary case of this package found that defect
  and it is fixed (`provider_settings.patch_provider`).
* A concurrent DELETE can no longer strand the key of a REPLACEMENT: the
  save of the generic settings owner moves the row onto its new generation
  only when the row is still enabled and still carries the reference that
  was read before the write (`WHERE id = ? AND api_key_ref IS ? AND
  enabled = 1`, in the import and in both patch paths).

### 3.5 The served catalog of the surface (review 51 group 7)

* The status grant's OWN catalog is no longer the catalog that the
  evidence routes serve.  `runtimeClient.ts` computes the identity of the
  SERVED catalog (the SHA-256 of the canonical JSON of the served rows,
  the same domain the Runtime computes) and the surface binds the graph to
  it, to the served task and to the served source.  A projection of
  another catalog never becomes valid by repeating an evidence id.
* BOTH seek controls are behind the SAME fence: the node activation and
  the direct seek button are offered only for a bound graph.
* The conflict keeps the LOCAL VIEWPORT DRAFT of the user as well as the
  local positions: the winning layout never throws away the view that the
  user can still resolve.

The identity of the served catalog is a CROSS LANGUAGE fact: the fixture
of the extension test carries the digest that the Runtime computes over
the very same rows (`d329baa12c3861352d79a9a61d326743e889794be6cc99b3f1834263226282e8`),
and the surface only offers its actions when the digest it computes
matches it.  A wrong digest would disable every action and the ordinary
cases of the extension would fail.

## 4. The ordinary evidence: the actual commands and their direct exits

The bound interpreter of 42 and the isolated HOME/XDG of 42, from
`services/local-runtime`, with the UNCHANGED conftest:

```
ROOT=/tmp/navia-c3-l1-20261123-50a83dfe-dc2f-4d92-bd4b-03bdc35ed954
HOME=$ROOT/run-home XDG_CONFIG_HOME=$ROOT/run-home/.config \
XDG_CACHE_HOME=$ROOT/run-home/.cache XDG_DATA_HOME=$ROOT/run-home/.local/share \
PYTHONDONTWRITEBYTECODE=1 $ROOT/venv/bin/python -m pytest -q \
  tests/test_v3_concept_graph.py tests/test_v3_concept_graph_budget.py
```

DIRECT exit **0** — **54 passed** (39 in `test_v3_concept_graph.py`, 15 in
`test_v3_concept_graph_budget.py`), 1 warning (the deprecation of the
environment's own starlette/httpx versions).  The scope of 48 was 45; the
partial state of 56 carried 46; this package adds the eight ordinary
cases of §5 and fixes the two production defects of §2 and §3.4.

The extension evidence, REUSED BY HASH for the unchanged files and re-run
for the affected ones:

```
cd apps/chrome-extension && npx --no-install vitest run \
  src/modules/media_companion/product/MediaConceptGraphCore.test.tsx \
  src/modules/media_companion/product/MediaConceptClientCore.test.ts \
  --pool=forks --maxWorkers=1
```

DIRECT exit **0** — 2 files, **21 passed** (15 in
`MediaConceptGraphCore.test.tsx`, 6 in `MediaConceptClientCore.test.ts`);
the scoped 19 of 45 stands against the same bytes for the seventeen
unchanged cases and the two new cases of §5 are the difference.

```
cd apps/chrome-extension && npm run typecheck
```

DIRECT exit **0**.

No full Runtime suite, no frontend suite, no Stage B, no relay, no build,
no L2 execution, no native, no keyring, no Cookie, no media, no real
Provider, no Git mutation and no private operator was touched.  The Vision
settings ownership test stayed L2 and EDIT-ONLY: it is byte identical.

## 5. The ordinary cases and the owner that owns each

| case | owner that owns it | ordinary evidence |
| --- | --- | --- |
| the layout save, the replacement, the stale conflict and the next save | `task_store.begin_concept_layout_save` / `commit_concept_layout` | `test_the_layout_save_survives_a_conflict_and_admits_the_next_save` |
| a cleanup of the old pair that cannot be proved | `concept_graph.save_layout` + the store row | `test_the_layout_cleanup_refusal_keeps_the_charge_and_the_retry_owner` (NEW) |
| the committed recovery of an abandoned owner | `concept_graph.recover` + the store row | `test_the_committed_recovery_retires_the_exact_old_pair` (NEW) |
| a matching replay of a revoked operation | `concept_graph._authorize_operation_read` | `test_the_revoked_matching_replay_refuses_and_sends_nothing` (NEW) |
| a healthy send and its terminal intent | `task_store.close_send_intent` + the grant | `test_the_healthy_send_closes_its_own_intent_with_a_receipt` (NEW) |
| a ledger that moved without its witness | `attempt_journal.continuity_append` + `_budget_facts` | `test_the_unwitnessed_marker_refuses_the_next_send` (NEW) |
| a wire that exceeds the bounded size | `concept_graph._request_bytes` before the claim | `test_the_oversized_wire_leaves_the_slot_empty_and_sends_nothing` (NEW) |
| a metadata-only edit of a legacy row | `provider_settings.patch_provider` | `test_the_metadata_only_edit_of_a_legacy_row_stays_untrusted` (NEW) |
| the claim of a task without a trusted lineage | `task_store._assert_claim_facts` | `test_a_cancelled_grant_refuses_the_send_before_the_append` (the budget file, the pinned recipient of the lineage) |
| a stale projection with overlapping ids | the surface fence of `ComprehensionViews.tsx` | `MediaConceptGraphCore.test.tsx`: "offers NO link and NO seek of a STALE projection with OVERLAPPING ids" (NEW) |
| the draft of a conflict | the draft refs of `ComprehensionViews.tsx` | "keeps the LOCAL VIEWPORT draft of the user when a layout save conflicts" (NEW) and the existing position case |
| a setup that fails | the fixture of the module | `test_a_failing_setup_restores_the_originals` (NEW) |

## 6. The truthful gaps that remain OPEN

The residual package is finished for the owners it touched; the following
oracles of 53 §8 and of 51 are implemented in the source but are NOT
yet proved by an ordinary case, and they are stated here instead of being
claimed:

1. The DB FAILED APPEND variant: a failure of the store commit AFTER the
   durable append (the ledger ahead of its witness) is refused by the
   next send, but the failure INJECTION is not an ordinary case yet.  The
   unwitnessed marker that produces the same refusal IS asserted.
2. The SAVE versus DELETE race of the credential owner: the compare and
   swap that closes it is implemented (`enabled = 1` in the three CAS
   updates of the generic owner), but no ordinary case runs two writers
   against one row.
3. The CANCEL variant of the admitted send: a best-effort cancel after the
   admitted B never refunds and never publishes a graph, and the timeout
   variant is asserted (`test_the_concept_transport_cutoff_is_absolute`),
   but the cancellation of an ADMITTED send is not asserted yet.
4. The CHARGE retention of an installed final CAS that fails: the failed
   install is asserted (`test_a_failed_install_publishes_nothing_and_claims_no_cleanup`),
   but the exact "the charge is held until the owned bytes are absent"
   transition is not asserted.
5. The exact POST PURGE read: the revoked surfaces and the purge of the
   owned bytes are asserted, but the read of a purged generation is not
   asserted to be 404 rather than 410.
6. The NATIVE credential store of both owners, the REAL Provider wire, the
   exhaustive L2 fault matrix, the platform matrix, the packaging checks,
   the complete Runtime/frontend/Stage B/relay gates and the separate real
   L3 quality stay due at their own gates (PREVIEW-FULL).

## 7. The method, the environment and the custody

* Every source edit of this package was made with the REAL apply_patch
  executable that 42 binds
  (`/home/administrator/.codex/tmp/arg0-linux/codex-arg0zs3Spt/apply_patch`,
  `b76a027d6b210f9a8da7aaf321dd235c700f0ef7a794d4a5314b9af6c134f0f0`).
  The harness Edit/Write tools were NOT used on any source, test or
  report, no Python or shell string rewriting touched a source file, no
  temporary helper program was written and no body, memory or operator
  file was created.  The patch bodies were staged as transient files under
  `/tmp` (patch INPUTS only) and were removed before this return.
* The environment of 42 was used as it is: no install, no upgrade, no new
  interpreter, no `PYTHONPATH`, no `PYTEST_ADDOPTS`, no `--noconftest`, no
  `-S`, no module stripping and no guard modification.  The conftest ran
  normally and its two guard files are byte identical to 56.
* The environment root stays CODEX owned and retained until the actual
  safe cleanup, at the latest by 2026-11-27T08:09:59Z.  No prefix cleanup
  and no extra root were created.
* The prior negatives, the UNKNOWN exits, the method deviations of the
  earlier segments (the temp patch staging, the temp helpers, the agent
  memory writes, the conftest bypass observation) and the actual 429
  stops remain recorded as they are.  Nothing was rewritten to conceal
  them.

## 8. What this return is NOT

The source and the tests HOLD for ONE concentrated independent impacted
review of this actual delta.  No Stage C, no B6, no B7, no V3 and no
PREVIEW PASS is claimed, no automatic full or live operation is started,
and the ordinary evidence of this report is scoped evidence about the
twenty-four admitted paths only.
