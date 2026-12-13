# C3 Bounded Causal Plan (actual source, read-only)

Task `task_9a34eebffbb5` / dispatch `ctx_e4627058b978`. Read-only causal
planning over the held 24-path source set, plus this DATA-only report.
No product, test, guard, environment, native, live or Git write or execution
was performed. Python target: **NOT RUN** (no lawful interpreter/guard route
is admitted yet — see §5). No Stage C / B6 / B7 / V3 PASS is claimed.

Inputs actually read: `development-workflow.spec.md`, `v3-preview-acceptance.spec.md`,
`contracts/gc-c3-concept-graph/{README.md,policy.json,receipt.schema.json,definitions.schema.json}`,
card `26-c3-consolidated-core-correction.md`, actual `25`, actual `30`, actual `32`,
pins `33-c3-causal-held-source.json`, stop `36`, restoration `37`, work card `34`,
and the held source itself (24/24 pins re-verified by sha256 before planning).

Method deviation, disclosed: the work card asks for `apply_patch`. This
machine has no `apply_patch` executable (`which apply_patch` → not found), so
this report was written with the harness file-write tool as one NEW file, with
no helper script, no patch staging file and no whole-file rewrite of any
existing source. No product path was touched.

---

## 1. Why the same eight groups keep coming back (the causal failure)

Review 25 → correction 30 → review 32 did not fail for eight independent
reasons. They are the surface of **one** deeper defect: *no owner was made the
single authority of its own transition, so every decisive fact was re-derived
at the point of use instead of being compared against the persisted record
that granted it.* Four mechanisms produce all eight groups:

**M1 — re-derivation instead of persistence.**
The facts that decide a transition were read *again*, from the current world,
at the use site:

- `concept_graph.py:1131-1135` passes `sourceAuthorityEpoch` into the fence as
  `self._store.source_authority_epoch(task_id)` — the epoch read **now**. The
  granted epoch lives in the operation's persisted `grant_json`/`live_json`
  (`task_store.py:3069-3087`). `_assert_concept_send_fences`
  (`task_store.py:2810-2884`) therefore compares *current with current* and
  never *current with granted*.
- `concept_graph.py:2880-2884` compares the operation's `recipient_snapshot_json`
  against a fence value that the same operation supplied
  (`concept_graph.py:1136`) — a self-comparison that cannot fail.
- `concept_graph.py:1094-1101` compares `pin["count"]` with
  `last_committed_intent(...)`, but `pin` is taken at `concept_graph.py:1086-1090`
  and the ledger is re-read by `continuity_append` under its own lock; the
  durable count, the intent witness and the marker are three readers of one
  fact and no owner reconciles them.

A fence that compares a value with itself passes. The reviewer sees "the fence
is present" and the behaviour is still wrong — which is exactly why the same
wording returns in 25, 30 and 32.

**M2 — assertions of facts the caller never verified.**
The storage owner is honest: `release_owned` refuses a release without a
deletion proof (`display_representation/storage.py:388-398`). The **caller**
asserts the proof: `concept_graph.py:1756-1758` and `1786-1791` pass
`verified_deleted=True` after a swallowed `unlink()` (`except OSError: pass` at
1754 and 1782). The same shape recurs everywhere:

| asserted fact | where asserted | what was actually verified |
| --- | --- | --- |
| "the staged bytes are deleted" | `concept_graph.py:1756-1758`, `1786-1791` | nothing — the unlink error was swallowed |
| "the cleanup is complete" | `concept_graph.py:1030` (`_fail_operation`) | nothing — no cleanup ran |
| "the layout pointer is the installed file" | `concept_graph.py:1740` before the install at `1770` | the SQL row was written first |
| "durableAdmissions/httpAttempts/taskAdmissions" | `concept_graph.py:1492-1498` | literals `1`, `1`, `1` |
| "the receipt is a receipt" | `concept_graph.py:1189-1238` | never validated against `receipt.schema.json` |

The correct helper already exists and is used correctly elsewhere:
`_owned_bytes_absent` (`concept_graph.py:275-283`) is used in `recover()` at
`1892` and `1927`. The defect is not a missing capability; it is that the
callers assert instead of calling.

**M3 — a duplicate was added next to the broken owner instead of fixing it.**
The correction introduced parallel mechanisms while the old ones kept running:

| new mechanism | old mechanism still live | caller that keeps using the old one |
| --- | --- | --- |
| `task_store.admit_concept_send_fenced` (2747) | `task_store.admit_send` (2886, no fences at all) | `service.py:749` |
| `attempt_journal.continuity_append` (619) | `attempt_journal.record_attempt` (318) / `observer` (386) | `service.py:783` (legacy path) |
| `attempt_journal.initialize_continuity` (500) | `attempt_journal.ensure` (255, *creates* a missing ledger) | `service.py:765` (legacy path) |
| `provider_settings._allocate_generation/_publish_generation/_retire_generation` (724/760/769) | the original three-commit publish in `import_provider` (464/466/490) | `provider_settings.py:464-490`, `patch_provider` (542-563), `delete_provider` (587-605) |

Two owners for one fact means the invariant is enforced only in the one nobody
calls. Dead-but-present duplicates add noise and give a reviewer the false
impression of two authorities: `task_store.commit_send_intent_admission` (2706),
`attempt_journal.close_pin` (731), `attempt_journal.continuity_observer` (747),
`attempt_journal.mark_continuity_blocked` (757),
`attempt_journal.read_task_provider_attempt_state` (776) and
`task_store.create_concept_operation` (3013) have **no production and no test
caller** (verified by grep over `navia_runtime/` and `tests/`).

**M4 — the oracles were written to the interface, not to the transition.**
Every new assertion checked an HTTP status or a JSON shape. The defects live
*below* the interface: a vault `get` during a read-only `GET`
(`concept_graph.py:598` → `498-519` → `app.py:4499/4516` → `secret_store.get`),
a durable count compared with a fresh value, a file published before it is
installed, a UI that cannot make its first save. No status code can see any of
them. The three oracles that *would* have caught them were never written, and
the harness made them hard to write: `tests/test_v3_concept_graph.py` reloads a
shared imported app (`:106-110`), installs global overrides before a guaranteed
teardown (`:96-104`, `:137-142`), and its "discovery never reads a key" case
(`:776-780`) asserts only the status code and the cache header. And because the
Python target never ran at all, even the green was unproven: **16** TypeScript
assertions executed, **0** Python assertions ever executed.

**Why the loop repeats.** Every new review re-derives the invariants from the
contract *text*, finds the same missing checks, and issues another patch list.
Nothing in the workflow attaches an invariant to an owner, so the next patch
lands at the same layer. The repair must therefore be ordered **by owner, not
by finding**, and every step must (a) put the fact in the owner's durable row,
(b) make that owner the only reader of the fact, (c) force the caller to pass
only the owner's own verified proof, and (d) be falsifiable by one ordinary
oracle at the owner's boundary.

**One additional defect this plan found, outside the wording of review 32.**
`_assert_concept_send_fences` fences the task revision with
`SELECT revision FROM media_tasks` (`task_store.py:2849-2855`), while the fence
value is `expected["taskRevision"]`, i.e. the **semantic row's** immutable
revision (`concept_graph.py:330` from `task_store.semantic_generation`,
`task_store.py:2416-2426`). These are two different rows. For a task that moved
on after its semantic publication — exactly the case `expected_input`'s own
docstring (`concept_graph.py:307-315`) says must keep working — the fence
compares the semantic revision against the current task revision and refuses a
legitimate send with `CONCEPT_STALE_BINDING`. The fence must bind the row the
grant names (`media_semantic_objects.task_revision`), not the task's live
revision. This is M1 in its purest form and must be repaired in S1/S2.

---

## 2. Transition and callsite map (real owners, real rows, real order)

Column meaning: **Authority** = the durable row that owns the fact;
**Mandatory inputs** = what must be read from the *persisted* grant/lineage
(not re-derived); **Order** = lock/transaction order; **Failure** = the
durable failure state; **Consumer** = who reads the outcome.

### F1 — confirmation / discovery (read-only; no send, no key, no lock)

| item | fact |
| --- | --- |
| Real callers | `app.py:4617 v2_media_concept_representations` (GET) → `ConceptGraphService.current_status` (`concept_graph.py:564`) → `expected_input` (307) · `_recipient` (483) · `_source_authority` (458) · `_input_snapshot` (392) · `_require_usable_recipient` (498) · `_require_budget_room` (521) |
| Authority rows | `media_tasks` (revision, source_identity) — `task_store.get` (938); `media_source_authority` (state, consent_policy_id, consent_policy_revision, authority_epoch) — `source_authority_by_task` (463); `media_provider_budget_lineages` (lineage_id, state, recipient_json) — `budget_lineage` (2553); `media_semantic_objects` (task_revision, evidence_catalog_sha256, derivative_sha256) — `semantic_generation` (1317); semantic head — `head` (1125) |
| Mandatory inputs | recipient **only** from the pinned `recipient_json` of the lineage (already: `concept_graph.py:490`); source tuple **only** from the registered acquisition tuple (`app.py:300 REGISTERED_ADAPTER_POLICIES`, checked at `concept_graph.py:466-474`); the journal count **only** from the ledger that the lineage owns, and it must be *present and valid*, never "absent = 0" (`concept_graph.py:543-549` treats `state.count or 0` for an absent file) |
| **Defect** | `_require_usable_recipient` (498-519) calls the real provider factory, which calls `settings_store.provider_credential_snapshot` / `vision_provider_store.credential_snapshot` (`app.py:4499`, `4516`) → `secret_store.get(...)` (`provider_settings.py:1038`, `vision/provider_settings.py:588`). A read-only `GET` therefore performs a **SecretStore GET**, against the frozen policy `keysReadOnDiscovery:false` (`policy.json`) and the contract rule that the published recipient comes from `stored_provenance_not_current_settings`. |
| **Defect** | `_require_budget_room` (521-554): a *missing* ledger is accepted as count zero (absent → `int(state.count or 0)` → `0 >= 8` false) and the ledger/witness agreement is only checked later, at send time (`concept_graph.py:1094-1101`), so discovery can report "eligible" for a task whose allowance is already lost |
| Order | **read-only**: per-row `store._lock` reads only; NO DB transaction, NO journal `flock`, NO vault access, NO HTTP |
| Failure | the status document's `availability.failureCode` (`concept_graph.py:578-602`) — a refusal, not an exception; the discovery must not raise for a missing/invalid ledger |
| Consumer | the extension `MediaConceptSurface` (`ComprehensionViews.tsx:677`, `read` at 702) → the confirmation panel (928-935) |

### F2 — the actual synthesis-family send (the shared outbound allowance)

| item | fact |
| --- | --- |
| Real callers | `service.py:640 synthesize` → `bind_attempt_observer(provider, _append_synthesis, pin.count)` (753) → adapter `bind_attempt_observer` (`synthesis.py:260`) → `_record_outbound_attempt` (`synthesis.py:497-513`) → the observer → `_append_synthesis` (`service.py:733-751`). Per-attempt sites: `synthesis.py:1744/1763` (MiniMax) and `synthesis.py:2018/2055` (DeepSeek strict) |
| Authority rows | `media_provider_budget_lineages` — `budget_lineage` (2553); `media_provider_send_intents` (intent_id, phase, admitted_sequence, owner_pid/owner_start, recipient_sha256, request_sha256) — `create_send_intent` (2675), `admit_send` (2886), `last_committed_intent` (2913); ledger + marker files `diagnostics/<task>/provider-attempt-journal.jsonl` / `provider-attempt-continuity.json` — `ProviderAttemptJournal` (`attempt_journal.py:229`), `initialize_continuity` (500), `continuity_pin` (549), `continuity_append` (619) |
| Mandatory inputs | the pinned lineage recipient (`recipient_json`), **not** the adapter's current snapshot; the intent's `recipient_sha256` must equal the pinned `providerConfigSha256`; the intent's `request_sha256` must be the digest of the **actual** request bytes (C3) or the canonical outbound (synthesis); the ledger count must equal the **persisted** witness `last_committed_intent(...).admittedSequence` **before** the append, and the append's sequence must be `witness + 1` |
| **Defects** | `service.py:765` calls `attempt_journal.ensure()` → `attempt_journal.py:255-273` **creates a missing ledger**, resetting the count to zero (a recreated ledger is a fresh allowance); `service.py:783` binds the observer but **ignores the binding result** (an adapter that refuses the observer still sends, with no durable count); `task_store.admit_send` (2886-2909) appends **before** any fence — no phase check, no owner check, no recipient check, and the witness `UPDATE` has no rowcount check; `synthesis.py:1744/2018` increment the local request counter **before** the durable observer (`1763/2055`), so the local count and the durable count can disagree; `attempt_journal.continuity_append` (619-729) checks only `phase == READY` and never binds the appending intent to the marker's `lastIntentId`/`pendingIntentId` nor to the committed witness; its `finally` at 725-728 does `os.close(handle)` when `handle` may be **unbound** (the `os.open` at 639 can raise first) → an `UnboundLocalError` masks the intended `ProviderAttemptJournalError` |
| Order | **store → journal, and the journal is the LAST irreversible act**: `store._lock` + `BEGIN IMMEDIATE` → fence assertions → CAS → `journal.continuity_append` (which takes the journal `flock` **inside**) → witness update → `COMMIT`. If the `COMMIT` fails after the file append, the ledger is one ahead of the witness: the next send is **refused** (fail-closed) and the recovery reconciles it. The ledger is never reset to "fix" it. |
| Failure | `ProviderAttemptJournalError` (integrity) → `MediaTaskStoreError("V352_SYNTHESIS_RESPONSE_INVALID", 502)`; the caller MUST NOT send. Cap: `PROVIDER_ATTEMPT_JOURNAL_MAX_RECORDS = 8` (`attempt_journal.py:71`) = `policy.sharedSynthesisFamilyAllowance = 8`; the 9th send is refused with **zero transport and zero replacement** |
| Consumer | `service.py` → the semantic publication; `concept_graph.py` → the graph send |

### F3 — the graph send (the C3 provider call)

| item | fact |
| --- | --- |
| Real callers | `app.py:4635 v2_media_concept_request` (POST) → `ConceptGraphService.request_generation` (728) → `claim_concept_operation` (`task_store.py:3019`) → `app.py:4677 background_tasks.add_task(execute)` → `ConceptGraphService.execute` (984) → `_run_generation` (1035) → `provider.generate_concept_graph_v1` (`synthesis.py:275`; DeepSeek inherits it, `1846`) → `_publish_graph` (1367) |
| Authority rows | `media_concept_operations` (state, grant_state, cancel_requested, owner_pid/owner_start, deadline_monotonic_ns, binding_json, grant_json, live_json, recipient_snapshot_json, input_sha256, receipt_json, counters_json, cleanup_state, install_intent_json, storage_reservation_id) — `claim_concept_operation` (3019), `update_concept_operation` (3101); `media_provider_send_intents` — `create_send_intent` (2675); `media_concept_objects` — `commit_concept_object` (3218) |
| Mandatory inputs | **every fence value from the persisted grant/live of the operation**, never re-read: `grant.sourceAuthorityEpoch`, `grant.semanticAuthorityEpoch`, `grant.acquisitionPolicyId/Revision`, `grant.expectedInput` (immutable), `grant.recipient` (must be byte-identical to `recipient_snapshot_json`), `operation.inputSha256` (the confirmed payload digest). The **current** world is only the thing being *compared against* the grant. The task-revision fence must bind `media_semantic_objects.task_revision` (the row the grant names), not `media_tasks.revision` |
| **Defects** | the fence *values* are freshly substituted (`concept_graph.py:1131-1135`, 1136) → self-comparison (M1); the task-revision fence compares two different rows (§1, last paragraph); `admit_concept_send_fenced` (2747-2808) performs the **durable append** (2787) *before* the operation CAS (2793-2803) — a `ROLLBACK` cannot undo the file append, so a failed CAS leaves the ledger one ahead of the witness; the intent `UPDATE` at 2788-2792 has no rowcount check; `_fail_operation` (1016-1033) writes `cleanup_state="complete"` although nothing was cleaned, and swallows `MediaTaskStoreError`; the receipt (1189-1238) is **never validated** against the frozen `receipt.schema.json`; the operation counters (1492-1498) are the literals `1/1/1` instead of the observed facts; `_publish_graph` (1367) writes the **final** file with `os.replace(temporary, final)` (1462) over a **reused** generation path, destroying the previous winner's bytes, while `commit_concept_object` (3218) refuses an existing row only *after* the file was overwritten; the capacity reservation (1436) is taken **before** its id is durably bound to the owner (the id is written at 1439-1446, after the reserve) |
| Order | claim (one transaction, `claim_concept_operation`) → intent (`create_send_intent`, own transaction) → **admission**: `store._lock` + `BEGIN IMMEDIATE` → fence assertions against the persisted grant → **CAS `confirmed` → `dispatching`** → `journal.continuity_append` (journal `flock` inside) → witness update → `COMMIT` → **only then** the HTTP → then the receipt → then the publication. The CAS before the append is what keeps the file and the DB from diverging. |
| Failure | `MediaTaskStoreError` → the stable `CONCEPT_*` code; the operation goes to `failed` with a **truthful** `cleanup_state` (`pending` unless a verified cleanup ran) and the observed counters; `receipt.failureCode` carries the code |
| Consumer | `_publish_graph` → `media_concept_objects` → `graph_document` (1529) → the extension |

### F4 — retirement / read / recovery

| item | fact |
| --- | --- |
| Real callers | `graph_document` (1529), `layout_document` (1581), `save_layout` (1627), `operation_read` (1809), `cancel_operation` (1827), `recover` (1851), `cleanup_revoked_task` (1939); the post-mutator hook `task_store.set_concept_cleanup_hook` (215) wired at `app.py:4559` → `task_store._run_concept_cleanup` (596) |
| Authority rows | `media_concept_objects` (visibility, relative_path, storage_reservation_id, owner_operation_id, graph_bytes_sha256, semantic_generation_id) — `concept_object` (3179); `media_concept_layouts` (layout_payload_sha256, relative_path, storage_reservation_id) — `concept_layout` (3300); `media_concept_layout_saves` (phase, new_path, previous_path, reservations, owner_pid/owner_start, install_intent_json) — `begin_concept_layout_save` (3394), `update_concept_layout_save` (3442), `complete_concept_layout_save` (3518), `concept_layout_saves_for_recovery` (3484); `media_concept_operations` — `recover_concept_operations` (3531) |
| Mandatory inputs | the **operation's own grant** authorizes its graph and its layout (`grant_state`), the object's own `owner_operation_id` names the operation, the layout's own `graph_generation_id` names the graph; the capacity release must carry a **computed** deletion proof (`_owned_bytes_absent`, `concept_graph.py:275-283`) |
| **Defects** | `graph_document` (1551-1556) refuses an otherwise lawful **historical** exact-ID read only because the head moved; `layout_document` (1588-1590) returns `None` **before** the graph authorization, so a revoked graph with no layout row answers "no layout" instead of "revoked"; `save_layout` (1739-1773) publishes the **SQL pointer** (`commit_concept_layout` at 1740) **before** the file is installed (`os.replace` at 1770) and before the capacity is settled (1771); the conflict path (1752-1761) releases with an unproven `verified_deleted=True` and marks the save `phase="incomplete"` — and the partial unique index `media_concept_layout_saves_live_owner ... WHERE phase <> 'complete'` (`task_store.py:125-126`) then **blocks the next save for that generation forever**; the old pair is retired after a swallowed unlink (1777-1793) with the same unproven `verified_deleted=True`; the ownership is released (`complete_concept_layout_save(save_id, phase="complete")` at 1794) **before** the final winner read (1798); `commit_concept_layout` (3324-3392) compares only the layout hash — not the save owner, not the source, not the generation; `commit_concept_object` (3218-3298) has no live-authority / semantic-head final CAS; `recover()` (1851) treats **missing owner evidence as a dead owner** (1870: `if owner_pid is not None and _owner_is_live(...)` → a `NULL` owner falls through to cleanup); `recover_concept_operations` (`task_store.py:3543-3546`) excludes terminal operations, so a published operation with `cleanup_state != 'complete'` is never reconciled; the `send_intent` entries the store returns (`task_store.py:3572-3584`) are **silently skipped** by `recover()` (`concept_graph.py:1859-1862` skips every entry without an `operationId`), so an intent stuck in `dispatching` is never closed; `cleanup_revoked_task` (1939-1968) walks only `concept_objects` — the **layout** bytes and the **staging** bytes are not covered |
| Order | the capacity owner is called with a **computed** proof, never a literal; the durable intent precedes the effects; the install precedes the pointer; the pointer CAS precedes the retirement of the old pair; the ownership is released **after** the final winner read |
| Failure | `StorageQuotaError` (the owner refuses an unproven release — `storage.py:395-398`); `MediaTaskStoreError("CONCEPT_LAYOUT_CONFLICT")`; the save stays `phase <> 'complete'` **only** while it is genuinely unfinished, and a conflict is a **completed** attempt (`phase='complete'`, `cleanup_facts={"conflict":true}`) so the next save is admitted |
| Consumer | the extension (`ComprehensionViews.tsx` save/read/conflict paths) and the startup/post-mutator recovery |

---

## 3. Topological repair order — ONE continuous workpack, ONE owner

No new independent/USER gate between the steps below. The steps are ordered by
**dependency of owners**, not by review finding: S0 fixes the credential owner
because S1/S2 compare against what it publishes; S1 fixes the shared
allowance owner because S2/S3 charge against it; S2 fixes the transport
because S3 publishes what it returns; S3 fixes the artefact owner because S4
reads it; S4 fixes the client because S5's oracles drive it.

### S0 — coherent settings owner (both owners)

Files: `services/local-runtime/navia_runtime/provider_settings.py`,
`services/local-runtime/navia_runtime/modules/media_companion/vision/provider_settings.py`,
`services/local-runtime/navia_runtime/app.py` (the two factories only).

- **Replace** the split publication with ONE atomic protocol in each owner:
  allocate the generation row (`allocated`) → vault `set` → **one** transaction
  that (a) CAS-updates the provider row onto the new reference, (b) marks the
  generation `published`, (c) records the previous reference for retirement →
  commit → **then** retire the previous generation (vault `delete` **after**
  the metadata commit, with a `retiring` state so an interrupted retirement is
  reconcilable). Today `import_provider` splits it into three commits
  (`provider_settings.py:464` vault set, `466-489` the row, `490` publish) and
  `patch_provider` repeats it (`542`, `543-562`, `563`).
- **Replace** the failure cleanup: `provider_settings.py:494-498` and
  `564-570` **delete** the allocated generation row after a failed SQL and
  lose the vault-set evidence (the secret stays in the vault with no owner
  row). The generation row must move to a discoverable `failed`/`orphan`
  state instead of being erased.
- **Replace** `delete_provider` (587-605) and vision `delete` (485-510): the
  metadata update (retire the generation) happens **first**, the vault delete
  **second**; a failed vault delete leaves `pending_delete`, not a silent gap.
  Today the generic owner deletes the key at 593 **before** the metadata
  update at 596-605, and the vision owner deletes the key at 506 **after**
  retiring the row but treats a failed delete as a hard error.
- **Replace** `patch_provider` (523-585): the old key must be read **only**
  when no fresh key is supplied. Today `get_provider(provider_id,
  include_secret=True)` at 524 always reads the vault, even when the body
  carries a fresh key.
- **Replace** the two snapshot readers so they are *coherent* and *verified*:
  `provider_credential_snapshot` (1002-1050) and vision `credential_snapshot`
  (554-597) must (i) read the row **and** the generation in ONE transaction
  (today they take the lock twice, generic 1012/1023, and a concurrent patch
  can pair a new locator with an old generation), and (ii) **recompute the
  recipient-defining metadata digest and compare it with
  `generation.metadata_sha256`** — a mismatch is not a verified credential.
  Add a **metadata-only** variant next to `provider_metadata` (984) / vision
  `metadata` (527) that resolves the *configuration* (base url, model,
  structure mode) with **no** vault access; this is what S1's discovery uses.
- **Replace** `app.py:715-758` + `843`: **split the factory**. The synthesis /
  C3 family uses the strict verified snapshot; the **Ask** path keeps its
  **unchanged** selection (`settings_store.get_provider(..., include_secret=True)`
  and `vision_provider_store.get(..., include_secret=True)`), because
  `policy.askPurposeChanged` is `false` and the current shared factory changed
  Ask's behaviour (a legacy locator or an unverified generation now refuses
  Ask). One factory, two behaviours, is the defect.
- **Replace** the vision `upsert` failure path (443-451): it **deletes the new
  reference** on an ambiguous publication failure — the winner's key can be
  destroyed — and the vault `set` at 411 is **outside** the `try`, so a failed
  vault set leaves an `allocated` row forever. The new reference is retired,
  never deleted, on an ambiguous outcome; the owner keeps a discoverable row.
- **Keep (verified, reusable):** the immutable generation references
  (`_generation_ref` 719, `_generation_reference` 522), the stable public
  Vision symbol (`_public_secret_ref` 512, `policy.publicVisionSecretRef`), the
  metadata-only readers, the legacy-locator refusal for C3 (":gen:" required),
  the same-row snapshot direction, the pinned-recipient digest
  (`recipient_config_sha256`, `service.py:70`).

### S1 — shared journal / send gate (the one allowance owner)

Files: `.../comprehension/attempt_journal.py`, `.../media_companion/task_store.py`
(the intent section), `.../comprehension/service.py` (the synthesize path),
`.../comprehension/synthesis.py` (the attempt counter).

- **Remove the recreation** from the production path: `service.py:761-783`
  must stop calling `attempt_journal.ensure()` (`attempt_journal.py:255-273`),
  which creates a missing ledger and thereby **resets the count to zero**.
  `ensure()` itself stays (its own legacy L2 file
  `tests/test_v3_gc_b6q_provider_attempt_journal.py` owns it and is **outside**
  the 24 paths), but no production caller may create a ledger: only
  `initialize_continuity` (500) may, and only for a provably virgin lineage.
  A task without a trusted lineage is **refused** for the synthesis family
  (it cannot prove its attempt accounting) — it is never given a fresh
  allowance.
- **Remove the unbound observer**: `service.py:783` ignores the result of
  `bind_attempt_observer`; the binding must be **mandatory** on the legacy path
  too (as it already is at 753-760 on the lineage path), and an adapter that
  refuses the observer must not send.
- **Unify the append**: `continuity_append` (619) becomes the **only**
  production append; `record_attempt` (318) / `observer` (386) are reduced to
  the same primitive so there is no second append logic, and the legacy L2 file
  keeps exercising the owner.
- **Bind the append to the intent**: `continuity_append` must require that the
  appending intent is the **current prepared** intent of the lineage — the
  marker's `pendingIntentId`/`lastIntentId` must agree with the intent the
  store admitted, and the intent's `recipient_sha256`/`request_sha256` must be
  bound in the marker. Today only `phase == READY` is checked (632).
- **Fix the masked refusal**: `continuity_append`'s `finally` (724-729) must
  not `os.close(handle)` when `handle` was never assigned (the `os.open` at
  639 can raise) — the intended `ProviderAttemptJournalError` must survive.
- **Give the synthesis admission the same fences**: `task_store.admit_send`
  (2886) must assert, **before** the append, that the intent is `prepared`,
  that it belongs to this lineage/task, and that it is owned by the current
  pid/start — or it is **replaced** by one fenced owner method shared with
  `admit_concept_send_fenced` (2747) (one method, a `purpose` parameter, no
  second framework).
- **Fix the counter order**: `synthesis.py:1744` and `2018` must not increment
  the local request counter before the durable observer (`1763`, `2055`); the
  local accounting is **post-admission**.
- **Remove the dead duplicates**: `task_store.commit_send_intent_admission`
  (2706), `attempt_journal.close_pin` (731), `continuity_observer` (747),
  `mark_continuity_blocked` (757), `read_task_provider_attempt_state` (776),
  `task_store.create_concept_operation` (3013) — all have no caller.
- **Keep (verified, reusable):** the ledger validation matrix
  (`parse_provider_attempt_state` 183), the cap 8, the virgin/initialized/blocked
  lineage states, `initialize_continuity`, `continuity_pin`, the marker as a
  **private witness and never a second ledger**, the bounded lock, the
  closed-descriptor lifecycle.

### S2 — graph transport and truth

Files: `.../comprehension/concept_graph.py` (`_require_usable_recipient`,
`_require_budget_room`, `_run_generation`, `_append`, the receipt, the
counters, `_fail_operation`), `.../comprehension/synthesis.py`
(`generate_concept_graph_v1`).

- **Replace** `_require_usable_recipient` (498-519) with a **config-only**
  composition check: resolve the provider id / type / structure mode /
  base url / default model from the **metadata-only** owner and compare them
  with the pinned `recipient` (endpoint origin, model id, structure mode) —
  **no** `secret_store.get`, ever. The vault is touched only inside the
  bounded send, after the admission.
- **Replace** `_require_budget_room` (521-554): a lineage-backed task whose
  ledger is **absent** is an integrity failure (`CONCEPT_ATTEMPT_JOURNAL_INVALID`),
  not "count zero"; the count must be the ledger's own count **and** must
  equal the persisted witness (as at send time, `1094-1101`), and the refusal
  must be reported as the status `availability.failureCode`, not raised.
- **Replace** the fence values in `_append` (1125-1137) with the **persisted**
  grant/live values, and fix the task-revision fence to bind
  `media_semantic_objects.task_revision` (see §1).
- **Replace** the admission order inside `admit_concept_send_fenced`:
  **CAS → append → witness → commit**, and check the intent `UPDATE` rowcount.
- **Replace** the transport bound in `generate_concept_graph_v1`
  (`synthesis.py:275-382`): the total bound must be **absolute**
  (`policy.operationDeadlineSeconds = 210`), not a per-phase timeout
  (`httpx.Timeout(min(180.0, remaining), connect=min(30.0, remaining))` at
  311 — a slow-drip response can outlive the total bound because the deadline
  is only checked *between* chunks at 341); the client close must be bounded;
  and `transportFinality` must be recorded from the **owned teardown** (it is
  set to `"closed"` at 336 *before* the body is read).
- **Replace** the receipt (1189-1238): validate it against the frozen
  `receipt.schema.json` (`self._package.validate(CONTRACT_RECEIPT, receipt)`),
  and derive `durableAdmissions`, `httpAttempts` and `taskAdmissions` from the
  **observed** facts (the admitted sequence, the observed attempt count) —
  never the literals `1`/`1`/`1` of 1492-1498.
- **Replace** `_fail_operation` (1016-1033): a truthful `cleanup_state`
  (`pending` unless a verified cleanup ran) and the observed counters.
- **Keep (verified, reusable):** the DeepSeek beta strict-tool wire and the
  MiniMax one-JSON mode, the strict parser (`synthesis.py:399-495`), the
  single-call discipline (`policy.maxGraphCompletions = 1`,
  `automaticTransportRetries = 0`), the no-post-hoc-append rule
  (`concept_graph.py:1149-1163`), the request-bytes-before-admission rule
  (`_request_bytes` 926), the producer-text digest recomputation
  (`service.py:1554-1573` + `concept_graph.py:348-372`).

### S3 — graph / layout ownership and the final response

Files: `concept_graph.py` (`_publish_graph`, `graph_document`,
`layout_document`, `save_layout`, `recover`, `cleanup_revoked_task`),
`task_store.py` (`commit_concept_object`, `commit_concept_layout`,
`begin/update/complete_concept_layout_save`, `recover_concept_operations`).

- **Replace** the publication order in `_publish_graph` (1367): the install
  intent **with its reservation id** is persisted before the reserve; the new
  bytes are installed at a **unique** final path (never `os.replace` over a
  reused generation path — a reused winner must be preserved); the capacity is
  **settled** before the object becomes visible; the row is published only
  after the settle; the counters and the cleanup state are truthful.
- **Replace** `commit_concept_object` (3218): add the live-authority /
  semantic-head final CAS (current head + source authority epoch + grant
  state), so a row never becomes visible against a moved head.
- **Replace** the layout order in `save_layout` (1627):
  claim → reserve → write+fsync staging → **install the new file** →
  **settle** → **pointer CAS** → retire the old pair with a **computed**
  proof → **read the winner** → **then** release the ownership. The SQL
  pointer is published **after** the file is installed (today: 1740 before
  1770), the old pair is retired only after a **verified** deletion (today a
  swallowed unlink plus `verified_deleted=True`), and the conflict path marks
  the save `phase='complete'` with `cleanup_facts={"conflict":true}` so the
  **next save is admitted** (today `phase="incomplete"` at 1760 keeps the
  partial unique index `WHERE phase <> 'complete'` armed forever).
- **Replace** `commit_concept_layout` (3324): the CAS compares the expected
  hash **and** the save owner (`save_id`, `owner_pid`, `owner_start`) **and**
  the current source/generation, not the hash alone.
- **Replace** the read authority: `graph_document` (1529) authorizes the
  **exact ID** by the object's **own** owner operation's grant and its own
  semantic generation, not by the current head (1551-1556); the head decides
  the *slot*, not an exact-ID read. `layout_document` (1581) performs the
  graph authorization **before** it may answer "no layout" (1588-1590).
- **Replace** the recovery: `recover()` (1851) must
  (a) treat **missing owner evidence as UNKNOWN, not dead** (1870),
  (b) reconcile the terminal-but-incomplete operations that
  `recover_concept_operations` (`task_store.py:3543-3546`) excludes,
  (c) **close** the `send_intent` entries the store returns
  (`task_store.py:3572-3584`) and that `recover()` currently skips
  (`concept_graph.py:1859-1862`), marking an unproven send `uncertain`,
  (d) cover the **layout** bytes and the **staged** bytes of the graph, not
  only `concept_objects` (`cleanup_revoked_task` 1939).
- **Keep (verified, reusable):** the bounded no-follow owned reader
  (`_read_owned_bytes` 240), the byte-digest verification, the contract
  validation of the graph/layout, the immutable object and the store's
  reused-generation refusal (3259-3266), the post-mutator cleanup hook
  (`app.py:4559` + `task_store.py:596`), and the recovery's **correct**
  verified-deletion proof (`concept_graph.py:1892`, `1927`) which becomes the
  pattern for every release.

### S4 — UI identity, first layout and source-bound evidence

Files: `apps/chrome-extension/src/modules/media_companion/product/ComprehensionViews.tsx`
(+ the two admitted L1 files `MediaConceptGraphCore.test.tsx`,
`MediaConceptClientCore.test.ts`).

- **Replace** `read` (702-731): the **failure** path must drop the previous
  graph, layout and actions (today the catch at 727-730 keeps them); the graph
  must not be committed before its layout (today `setGraph` at 722 precedes
  `getMediaConceptLayout` at 723); the whole read must be fenced against the
  **current identity including the generation** (`scopeRef` today only tracks
  the read sequence, not the `${taskId}:${revision}:${generationId}` identity
  at 694-700).
- **Replace** `requestGeneration` / `cancelOperation` (790-829): the identity
  is captured at call time and compared at completion; `pollOperation`
  (1163) must stop when the identity changed (it currently polls up to 225 s
  regardless).
- **Replace** the viewport state machine (773-779, 949-965): **three**
  states — `unresolved` (the viewport is not known: no save is offered),
  `authorized-null` (the graph exists and the layout is legitimately absent:
  the save is **enabled** and carries the **actual** initial viewport), and
  `saved`. Today `viewportReady` stays false when `layout` is null
  (776-777) so the explicit first save is impossible (965), while the
  **ungated** drag-stop (953-955) writes the default/stale viewport `{0,0,1}`
  (692) — the opposite of the intent.
- **Replace** the evidence binding: `activateNode` (883-904) must take the
  fallback evidence from the **served catalog** (today the raw cited id
  `node.evidenceIds[0]` at 889), and both the node and the edge evidence and
  the seek must require the **matching served catalog**, bound to the graph's
  `binding.evidenceCatalogSha256` / `binding.semanticGenerationId`
  (`runtimeClient.ts:1601-1612`) — not an id-membership filter against an
  unrelated projection (908-911, 976, 982).
- **Replace** the UI oracle "keeps the SAVE action disabled until the persisted
  viewport is known" (`MediaConceptGraphCore.test.tsx:246`): it **encodes** the
  defect. It becomes the three-state oracle of §4 (O6).
- **Keep (verified, reusable):** the scope/identity fencing, the persisted
  viewport application, the local conflict draft (741-744, 849, 860), the
  evidence-return registration (892), the real controller seek (897-903), the
  served-catalog filter as the first half of the binding, and the real
  component + router + controller wiring with only the player doubled.

### S5 — bounded ingress and the ordinary real-owner harness

Files: `app.py` (the two C3 body readers), `tests/test_v3_concept_graph.py`,
`tests/test_v3_concept_graph_budget.py`.

- **Replace** the body handling: `app.py:4654-4655` and `4781-4784` read the
  **whole** body and only then compare it with `MAX_CONCEPT_REQUEST_BYTES`
  (65536). The cap must be enforced **while** reading (a bounded streaming
  read), so an oversized body is refused without being materialised.
- **Replace** the harness: no `importlib.reload(sys.modules["navia_runtime.app"])`
  (`:106-110` — a shared imported app is reloaded without restoring its
  globals); every override is registered **before** any mutation and restored
  in a `finally` that runs even when a setup step fails (today the
  `create_system_secret_store` overrides at `:96-104` are installed before the
  `try` at `:137`, so an exception in `upsert` leaks them); the owned roots are
  closed and removed only after the verification.
- **Replace** the "no key on discovery" oracle (`:776-780`) with the
  SecretStore read spy of §4 (O1) — the current assertion cannot see the
  defect it names.
- **Keep (verified, reusable):** the freeze/manifest/local-ref loader
  validation and the single immutable snapshot
  (`concept_graph_contracts.py`), the atomic V6 DDL + version row in one
  `BEGIN IMMEDIATE` (`task_store.py:431-445`), the seven-route differential
  wire controls, the HTTP/SecretStore/player-only double boundary, the
  request-vs-response digest separation, the policy-replacement control.

---

## 4. Ordinary-oracle map (decisive, ordinary, one owner per oracle)

Every oracle is an **ordinary** test at the owner's boundary. Only HTTP, the
SecretStore and the player are doubled. "Written" = the assertion exists in
the admitted L1 file after the correction; "Executable" = it can actually run.

| id | defect exposed (actual32 group) | oracle | before repair (RED) | after repair (GREEN) | file | executable now? |
| --- | --- | --- | --- | --- | --- | --- |
| **O1** | g1/g3 — a SecretStore GET during a read-only discovery | a `SecretStore` read spy around `GET /v2/media/tasks/{id}/concept-representations` counts every `get`; the C3 positive case | the spy counts ≥ 1 `get` (the current `concept_graph.py:598` → `498-519` → `app.py:4499/4516` → `provider_settings.py:1038` / `vision/provider_settings.py:588`) | the spy counts **exactly 0** `get` and **0** `set`/`delete`; the status still reports `canGenerate` | `tests/test_v3_concept_graph.py` | **written, not executable** (no admitted interpreter) |
| **O2** | g1 — a stale/rotated configuration or a cancelled grant still creates a slot | the pinned recipient is resolved against a **rotated** configuration (the owner changed the model/base url) and against a **cancelled** operation; both must be counted | a slot is claimed / a request is admitted, or the failure code is a generic one | the request is refused with the stable code; **zero** HTTP sends; **zero** slots | same | written, not executable |
| **O3** | g1 — the canonical replay is not stable | the same idempotency key is posted twice with the same body, then once with a different body | the replay schedules a second creator / the mismatch raises an uncaught store error | the replay returns the **same** operation and schedules **nothing**; the mismatched key is `CONCEPT_OPERATION_CONFLICT` | same | written, not executable |
| **O4** | g3 — a fresh-key repair reads the old key | `patch_provider` with a **fresh** key, under the SecretStore read spy; and a patch where the old key is **missing** | the spy counts a `get` of the **old** reference; the missing old key aborts the repair | the spy counts **0** `get` of the old reference; the fresh key is published under a new generation; the old generation is retired only after the metadata commit | `tests/test_v3_vision_provider_settings.py` + the generic owner | written, not executable |
| **O5** | g3 — the generation metadata and the key may disagree | the owner recomputes the recipient-defining metadata digest and compares it with `generation.metadata_sha256`; a drifted row must not resolve | the drifted row still yields a credential → a slot is created and a send happens | the drift is **not** a verified credential → **zero** slot, **zero** send, stable refusal | same | written, not executable |
| **O6** | g2 — a missing / poisoned / cap-bound ninth send | (a) the ledger file is deleted; (b) a malformed line is written; (c) eight records exist and a ninth send is attempted | (a) the count is treated as **zero** and the send proceeds; (b) the poisoned ledger is treated as absent; (c) the ninth send is attempted, or the refusal hangs | (a)+(b) → `CONCEPT_ATTEMPT_JOURNAL_INVALID`, **zero** transport; (c) → `CONCEPT_BUDGET_EXHAUSTED`, **zero** transport, **no replacement**, and the **following** refusal does not hang | `tests/test_v3_concept_graph_budget.py` | written, not executable |
| **O7** | g4 — only one adapter wire is proven; the terminal facts are not | both real adapters are driven with **only** the HTTP exchange doubled: MiniMax answers one JSON `content`, DeepSeek answers one **strict tool call**; each is refused when given the other's form | the DeepSeek path is never exercised (the test double always answers `content`, and DeepSeek's container is `tool_call` → `synthesis.py:445-470`); the receipt is not validated | exactly **one** admitted send per adapter; the endpoint is `/chat/completions` vs `/beta/chat/completions`; `strict:true` and no `thinking` on the DeepSeek wire; the receipt validates against `receipt.schema.json`; `transportFinality` is `closed` only on a proven close; `taskAdmissions` equals the **shared** sequence after prior synthesis sends | `tests/test_v3_concept_graph.py` | written, not executable |
| **O8** | g4/g5 — a failed publication is reported as complete | a failed settle / a failed install must not publish and must not report `cleanup_state=complete` | the operation is `failed` with `cleanup_state="complete"` (`concept_graph.py:1030`) although nothing was cleaned | the operation is `failed` with the truthful cleanup state; the receipt's `failureCode` carries the stable code; the ledger count and the witness agree | same | written, not executable |
| **O9** | g5/g6 — the layout pointer is published before the file; a conflict blocks the next save | first save (no layout) → replace → a **rejected** stale save → a **successful next save**; plus a post-CAS revoke | the first save is refused (`phase="incomplete"` blocks the next save through the partial unique index); the pointer can precede the install; the release asserts an unproven deletion | the first save succeeds; the stale save is `CONCEPT_LAYOUT_CONFLICT` and the **next** save succeeds; the pointer is published only after the install; every release carries a **computed** deletion proof; after a revoke the response withholds the bytes and the recovery preserves the winner | same | written, not executable |
| **O10** | g5 — the revoke / historical / current responses | revoke the grant, then read the operation, the graph and the layout; then read a **historical** exact ID and the **current** one | a revoked ref is returned or the historical read is refused solely because the head moved; the layout of a revoked graph answers "no layout" | every revoked surface refuses with the stable code and returns **no** reference; the **historical** exact ID stays readable (its own grant authorizes it); the current one stays readable; after a purge the exact ID is absent (404, `policy.postPurgeGraphStatus`) with the bytes and the charges reconciled | same | written, not executable |
| **O11** | g7 — a delayed identity mutates the wrong surface | a delayed completion of task **A** while the surface is on task **B**; plus the three viewport states (unresolved / authorized-null / saved) | the late answer of A lands in B; the explicit first save is impossible on a legitimate null; an ungated drag-stop writes the default viewport | the late answer of A is ignored; the save is enabled on a legitimate null and carries the **actual** initial viewport; a conflict keeps the local draft and the persisted viewport is restored on reopen; an evidence/seek action opens only when the **matching served catalog** authorizes it | `MediaConceptGraphCore.test.tsx` / `MediaConceptClientCore.test.ts` | **executable NOW** (installed `npx vitest run … --pool=forks --maxWorkers=1`, direct exit) |
| **O12** | g8 — the ingress cap and the harness composition | a body above `MAX_CONCEPT_REQUEST_BYTES` must be refused **while** it is read; the harness must not reload a shared app and must restore every override | the whole body is buffered before the cap is compared; the shared app is reloaded and the overrides can leak | the oversized body is refused without being materialised; the scoped composition restores every override even when a setup step fails | `app.py` + `tests/test_v3_concept_graph.py` | ingress: written, not executable; harness: written, not executable |

**Coverage note.** O1–O12 map one-to-one onto the eight groups of actual 32
plus the three defects this plan adds (the wrong-row task-revision fence, the
unbound `os.close` in `continuity_append`, the first-save/`viewportReady`
contradiction). No exhaustive platform/fault expansion is proposed now.

---

## 5. One lawful Python L1 environment plan (not a bypass)

### 5.1 The facts actually observed on this machine (read-only probes)

| fact | observed |
| --- | --- |
| system interpreter | `/usr/bin/python3` → **3.12.3**; it loads `/usr/lib/python3.12/sitecustomize.py` (the distro apport hook) → `sitecustomize` **is** in `sys.modules` |
| project venv | `services/local-runtime/.venv/bin/python` → a symlink to `/usr/bin/python3` → 3.12.3 → the same `sitecustomize` |
| standalone interpreters | `uv python find 3.11` → **3.11.15**, and `uv python find 3.13` → 3.13.13, both **uv-managed**; both load **no** `sitecustomize` (`'sitecustomize' in sys.modules` → `False`) |
| the three operator authorities | `NAVIA_VALIDATION_GUARD_ACTIVE`, `NAVIA_VALIDATION_GUARD_SOURCE_SHA256`, `NAVIA_VALIDATION_GUARD_ROOT` — **all absent** from this environment |
| the guard's rule | `tests/binding_acquisition_fixture.py:5073-5107`: all four authorities absent → `{"state":"absent"}` (ordinary mode, the conftest proceeds); **any** partial authority → `RuntimeError("the operator guard authority is PARTIAL: the bootstrap refuses immediately")` |
| the consequence | the 3.12 interpreters are **partial** (a `sitecustomize` module without the three markers) → the unchanged `tests/conftest.py:45-65` refuses at collection. This is a **real bootstrap-guard outcome**, not a C3 failure |
| the 3.11.15 interpreter | **no** `sitecustomize`, no operator authority → **all four absent** → the unchanged conftest/guard runs in the ordinary mode; but **pytest, httpx, fastapi, jsonschema, pydantic, starlette, numpy, cv2, PIL are all missing** there |
| the target's import surface | an AST scan of the module-level imports of `navia_runtime/` gives exactly: `fastapi`, `starlette`, `httpx`, `jsonschema`, `referencing`, `numpy`, `cv2`, `PIL`. `navia_runtime/app.py:145` imports `navia_runtime.modules.adapters.media_vision`, which pulls `cv2` + `numpy` at module level. **No** `av`, `faster_whisper`, `rapidocr` or `onnxruntime` is a module-level import → **no ASR/OCR/model package is needed** |
| the versions already proven on this checkout | system 3.12: `pytest 8.4.2`, `httpx 0.28.1`, `fastapi 0.141.1`, `jsonschema 4.23.0`, `referencing 0.37.0`, `starlette 1.7.0`, `anyio 4.13.0`, `pydantic 2.13.4`, `numpy 2.4.4`, `opencv-python 5.0.0.93`, `pillow 12.2.0`, `iniconfig 2.3.0`, `pluggy 1.6.0`, `packaging 26.2` |
| offline cache | `~/.cache/uv` holds `httpx 0.28.1`, `jsonschema 4.26.0`, `referencing 0.37.0`, `pydantic 2.14.4`, `starlette 1.10.0`, `anyio 4.16.0`, `uvicorn 0.54.0`, `python-multipart`, `python-dotenv`, `mcp`, … It does **not** hold `pytest`, `fastapi`, `numpy`, `opencv-python` or `pillow`; the cached binary wheel (`pydantic_core 2.50.5-cp313`) is a **cp313** build and is not reusable on 3.11 |

**Conclusion.** An offline build of the target's dependency set is **not
feasible today** (`pytest` and `fastapi` are absent from every local cache).
The only interpreter that satisfies the **unchanged** conftest/guard on this
machine is the uv-managed 3.11.15, and it needs an explicitly admitted
dependency install.

### 5.2 The proposed route (one isolated ordinary environment, no bypass)

**Admission required from the coordinator before anything is installed:** one
isolated ordinary dependency environment, created from the **existing
uv-managed CPython 3.11.15** (`uv python find 3.11`), containing only the
minimal dependency set of §5.1, used **only** to run the three admitted C3 L1
files with the **unchanged** repository `conftest.py` and the **unchanged**
`binding_acquisition_fixture.py`. This is **not** a qualification platform, not
a new runner, not a new conftest and not a product change.

Explicitly **not** used, because they are bypasses: `--noconftest`, `-S`,
`PYTHONPATH`/`PYTHONSTARTUP`/`sitecustomize` injection, `-p no:...` for the
guard, `PYTEST_ADDOPTS` faking, module stripping, mocking the bootstrap state,
editing `conftest.py` or `binding_acquisition_fixture.py`, invoking the
operator guard, and re-running collection after a refusal.

**Ownership and cleanup.** The environment lives **outside** the repository
and outside every private data root (an owned directory beside the tool root,
created by the admitted command). It contains **no** copy of `navia_runtime`:
the target source is bound through `PYTHONPATH` to the held repository
checkout, so the tests exercise the **held** source. The environment is
deleted after the admitted run (or handed to the coordinator as the single
admitted L1 environment); the test-owned roots are created and removed by the
**unchanged** conftest's own `atexit` hook (`tests/conftest.py:41-44`), and the
per-case roots by the scoped fixture of each L1 file.

**Minimal compatible set (pinned to the versions already present on this
checkout, so the L1 runs against the same dependency behaviour the repository
already exercises):**

```
pytest==8.4.2
httpx==0.28.1
fastapi==0.141.1
jsonschema==4.23.0
referencing==0.37.0
starlette==1.7.0
anyio==4.13.0
pydantic==2.13.4
numpy==2.4.4
opencv-python==5.0.0.93
pillow==12.2.0
```

plus the transitive wheels pytest/anyio need on 3.11 (`iniconfig`, `packaging`,
`pluggy`, `sniffio`, `idna`, `h11`, `httpcore`, `certifi`, `typing-extensions`,
`annotated-types`, `pydantic-core` (a **cp311** build), `exceptiongroup` is
**not** needed on 3.11). **No** `av`, `faster-whisper`, `rapidocr`,
`onnxruntime`, no model, no ASR/OCR download.

**Direct-exit commands** (exact argv, one line each, the process exit captured
directly — no `| tail`, no `| head`, no pipeline that loses the exit):

```
uv venv --python 3.11 <owned-env-dir>
uv pip install --python <owned-env-dir>/bin/python pytest==8.4.2 httpx==0.28.1 fastapi==0.141.1 jsonschema==4.23.0 referencing==0.37.0 starlette==1.7.0 anyio==4.13.0 pydantic==2.13.4 numpy==2.4.4 opencv-python==5.0.0.93 pillow==12.2.0
```

(the `uv pip install` requires the network — this is precisely the admission
that is being requested; the offline alternative is **not** currently
available, see §5.1.)

The bounded **pre-target refusal probe** (ordinary, read-only, run *before*
the target and never repeated):

```
<owned-env-dir>/bin/python -c "import sys,os;assert 'sitecustomize' not in sys.modules;assert not any(k in os.environ for k in ('NAVIA_VALIDATION_GUARD_ACTIVE','NAVIA_VALIDATION_GUARD_SOURCE_SHA256','NAVIA_VALIDATION_GUARD_ROOT'));import pytest,httpx,fastapi,jsonschema,numpy,cv2,PIL;print(sys.version)"
```

**Refusal condition (bounded, single-shot):** if the probe raises (a
`sitecustomize` present, any operator authority present, or a missing
dependency), **STOP and report**. Do not retry with another interpreter, do not
switch to `--noconftest`, do not edit the guard, do not run the target. If the
target's collection raises the PARTIAL-guard `RuntimeError`, that is a **real
guard outcome**: report it and stop — do not retry the collection.

The admitted L1 run itself (three files only; no full suite, no L2, no
Stage B, no relay, no frontend):

```
PYTHONPATH=services/local-runtime <owned-env-dir>/bin/python -m pytest services/local-runtime/tests/test_v3_concept_graph.py services/local-runtime/tests/test_v3_concept_graph_budget.py services/local-runtime/tests/test_v3_vision_provider_settings.py -q --maxfail=1
```

with the **direct** process exit captured (and recorded as UNKNOWN until the
exit is actually observed). The extension side is separate and already
lawful: `npm run typecheck` and `npx --no-install vitest run
src/modules/media_companion/product/MediaConceptGraphCore.test.tsx
src/modules/media_companion/product/MediaConceptClientCore.test.ts --pool=forks
--maxWorkers=1`, each with a **direct** exit.

---

## 6. Genuine blockers to the approved design — none

**None.** Every one of the eight groups of actual 32 is an *implementation*
defect against the already-approved design in `24` / the frozen contract and
`policy.json`; none of them requires a new architecture, a new purpose, a new
threshold or a new contract clause. In particular:

- `keysReadOnDiscovery:false` and `readOnlyPublishedRecipient:
  "stored_provenance_not_current_settings"` make the metadata-only discovery
  and the pinned-recipient comparison **implementable as designed** — the
  owner already has the metadata-only readers (`provider_metadata` 984,
  vision `metadata` 527).
- The shared cap 8 is implementable with the existing ledger + intent tables.
- The first save with a **null** layout is expressible today: the layout
  request's `expectedLayoutPayloadSha256` is nullable and
  `commit_concept_layout` (3349-3353) already treats `None` as "no layout
  exists yet".
- The historical exact-ID read is authorized by the object's own grant, which
  the existing `media_concept_objects.owner_operation_id` → `media_concept_operations.grant_state`
  relation already carries.
- The Python L1 route is an **environment admission**, not a design change:
  the ordinary mode of the **unchanged** guard is reachable with the existing
  standalone interpreter.

Two places where the **contract is silent** and the implementation must make
an explicit, recorded choice (neither is an architecture change):
1. whether an exact-ID graph read of a **non-head** generation is authorized
   by its own grant — the plan answers **yes** (the head decides the slot, not
   an exact-ID read), consistent with the contract's "Status combines
   identity-capability and actual slot state" and with review 32 group 5;
2. whether a *conflict* of a layout save leaves the generation saveable — the
   plan answers **yes** (a conflict is a completed attempt), which the frozen
   contract's nullable `expectedLayoutPayloadSha256` already implies.

**Due later, not deferrable to "core" and not part of this workpack**
(the exhaustive L2 / packaging / native semantic proof, all **before
preview**, per `v3-preview-acceptance.spec.md`):

- the legacy L2 fixture `tests/test_v3_b6ae_c_acquisition_lineage.py:744-751`
  still uses `6` while `_SUPPORTED_SCHEMA_VERSION = 6` → it must advance to
  `7`; it is **outside** the 24 paths and is L2;
- the full Runtime / frontend / Stage B / relay / build gates, the exhaustive
  fault matrices, the platform matrix and the packaging checks → **PREVIEW-FULL**;
- the **native** credential store proof: the C3 L1 doubles the SecretStore, so
  the real OS vault behaviour of both owners remains **unproven** until the
  native/L2 stage;
- the **real** Provider wire: the C3 L1 doubles the HTTP exchange, so the
  genuine DeepSeek beta strict-tool and MiniMax responses, the genuine
  timeout/close behaviour and the genuine error families remain **L3 / live**
  obligations;
- the **L3 semantic quality** proof: the cited text must really support the
  relation — an id membership is not a proof.

---

## 7. Retained negatives, unknowns and boundaries

- Python target: **NOT RUN** in this turn and in every turn since. All pytest
  exits remain **UNKNOWN**. The 16 TypeScript assertions of the two C3 L1
  files were executed in the prior segment (exit 0) and are **not** re-executed
  here (this turn is read-only).
- The prior method deviations (repeated temp patch staging, the seven temp
  helpers of `ctx_786d2bca89ba`, the two agent-memory writes of
  `task_85d6382f01b0`, the `--noconftest` observation of the earlier segment)
  remain **NONCOMPLIANT and retained**; nothing here waives or repeats them.
- The `MediaWorkspaceShell.test.tsx` worker-start timeout stays a **negative**
  (infrastructure flake), not a green.
- All 24 pins were re-verified **unchanged** before planning; this turn wrote
  **no** product, test, guard, environment, native, live or Git artefact, and
  **no** agent-memory entry.
- This document is a **plan**, not an acceptance: no Stage C / B6 / B7 / V3
  PASS is claimed, and the C3 group remains unaccepted.
- The single method deviation of this turn is disclosed in the header (no
  `apply_patch` executable on this machine; one new DATA-only Markdown file
  written with the harness file-write tool).
