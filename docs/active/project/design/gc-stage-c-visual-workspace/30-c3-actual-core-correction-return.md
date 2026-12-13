# Actual C3 Core Correction Return: Written, Not Accepted

Message msg_dca19b7c38a8 / task_7ff012b9a42b / ctx_786d2bca89ba.
Raw body SHA256 ec2dc01a5a64327b368c609ea33c23b729e8d3b88a384ff5628b16aef7154f8f. OS-temp/repo roots projected to named tokens;
technical claims/negatives retained. Coordinator matched24 AFTER hashes,
13 changed11same. Python target NOT RUN in this batch; prior piped exits remain
UNKNOWN. Source/tests HOLD. No stage/behavior acceptance.

C3 Same-Package Consolidated Core Correction - SAME 24 paths.
task_7ff012b9a42b / ctx_786d2bca89ba / term_a6587dc8bde6e7a489c0b0925e825b30.
Read: card 26, actual review 25 (msg_6afc3ec8b3be), partial 28 (msg_rest_58de344b6b9b2d51faa45f9f), coordinator stop msg_858ee90d07af.

OUTCOME
The consolidated core correction is WRITTEN in the SAME 24 admitted paths (13 changed, 11 identical to the 27 BEFORE pin). The affected extension L0/L1 checks were EXECUTED with DIRECT exits (section 3). The Python TARGET execution remains NOT RUN: the coordinator's own HOLD (no lawful interpreter/guard route is recorded) stands, so every Python pytest exit stays UNKNOWN. No Stage C / B6 / B7 / V3 PASS is claimed. Source HOLD on return.

1. MATRIX  (requirement -> production owner/callers -> actual written control -> executed / NOT RUN)

G1 Exact outbound authority and input at the durable send.
 Owner/callers: concept_graph.py expected_input:307 _input_snapshot:392 _verified_evidence_from:348 _source_authority:458 _require_usable_recipient:498 _require_budget_room:521 request_generation:728 _run_generation:1035; task_store.py claim_concept_operation:3019 admit_concept_send_fenced:2747 _assert_concept_send_fences:2810 last_committed_intent:2913; app.py REGISTERED_ADAPTER_POLICIES:302 + the POST route.
 Control: the expected input is the IMMUTABLE semantic row revision and the source identity of the SAME owned task row (concept_graph.py:307-336; the unbound `task` was a real NameError and is fixed in this segment); the evidence is the PRODUCER text digest recomputed over the owner bytes (service.py:1554 verified_evidence_text <- concept_graph.py:348-372), never the metadata digest alone; the source authority must equal the REGISTERED tuple bilibili-media-consent/v1 revision 2 (app.py:302, concept_graph.py:458-476); the discovery AND the claim verify the usable recipient and the budget room BEFORE the slot (concept_graph.py:498-540, 810-812); the canonical replay of one idempotency key returns the SAME durable operation and schedules NOTHING (concept_graph.py:744-756 + task_store.py:3019) - the slot check used to refuse the replay of the very operation that owns the slot, and that is fixed in this segment; a duplicate claim surfaces a canonical conflict, never an uncaught store error (concept_graph.py:866-872); the send is admitted under the current task/revision/source/epoch/head/grant/cancellation/recipient/deadline/owner fences with an admitted->dispatching CAS (task_store.py:2747-2884).
 Executed: static AST/symbol scan only; the Python target behaviour NOT RUN.

G2 Shared continuity and attribution of the synthesis and the graph.
 Owner/callers: service.py synthesize:640 (the lineage path), attempt_journal.py record_attempt:318 continuity_pin:549 continuity_append:619 close_pin:731, task_store.py create_send_intent:2675 admit_send:2886 commit_budget_recipient:2571.
 Control: a VIRGIN lineage is initialized once and its state committed (service.py:693-707); the durable ledger count is compared with the committed witness before every send (service.py:716-723, concept_graph.py:1090-1101); ONE prepared and committed intent per ACTUAL send, never one reused sequence (service.py:733-751, concept_graph.py:1074-1090); the legacy path never recreates a missing ledger (attempt_journal.py:318) and the pin descriptor is closed (attempt_journal.py:549/619/731); the shared cap of 8 is shared by the synthesis family and the graph.
 Executed: NOT RUN (Python target). The budget L1 is WRITTEN (13 controls: one lineage per task, no shared lineage, the continuity marker, the appends, a replaced and a truncated ledger refused, the cap of 8, the recipient committed before the first append, a legacy task never gains a lineage, the intents are attribution, the idempotent pin leaves no open transaction, and the NEW policy-replacement control).

G3 Settings credentials and adapter selection.
 Owner/callers: provider_settings.py (generic) _generation_ref:719 _allocate_generation:724 _publish_generation:760 _retire_generation:769 provider_credential_snapshot:1002 import/patch/migrate/delete/clear; vision/provider_settings.py upsert:370 delete:485 credential_snapshot:554 _metadata_of:599; app.py create_grounded_media_synthesis_provider:715 _concept_graph_provider_factory:4487.
 Control: both owner writer sets allocate IMMUTABLE generations and retire the previous one only when no live row references it; the coherent snapshot pairs the metadata and the key of the SAME owned row and refuses a legacy non-:gen: locator; the C3 factory compares the RESOLVED configuration digest with the CONFIRMED one and refuses a drift with CONCEPT_PROVIDER_IDENTITY_DRIFT (app.py:4520-4537); the DeepSeek branch now projects defaultModel->model exactly like the synthesis owner (app.py:4506-4519) - that branch was BROKEN (adapter KeyError and a guaranteed digest drift) and is fixed in this segment; the public Vision identifier stays the stable non-vault display value (vision provider_settings.py:512-520).
 Executed: static only; NOT RUN.

G4 Real C3 transport and receipt.
 Owner/callers: synthesis.py MiniMaxGroundedSynthesisProvider.generate_concept_graph_v1:275 _parse_concept_response:399 _concept_response_container:389, DeepSeekStrictGroundedSynthesisProvider._chat_completions_url:1861 _concept_response_container:1870; concept_graph.py _request_bytes:926 _run_generation:1035.
 Control: ONE call per adapter wire mode - the DeepSeek beta strict-tool URL with strict:true and no thinking field, the MiniMax chat URL with thinking disabled (concept_graph.py:926-961); the answer is parsed strictly - exactly one choice, exactly one tool call, a complete finish reason, no cross-adapter form (synthesis.py:399-495); the ABSOLUTE cutoff covers the stream AND the read (synthesis.py:337-353); the durable observer is called BEFORE the send and there is NO post-hoc append - an unobserved send raises CONCEPT_ATTEMPT_JOURNAL_INVALID (concept_graph.py:1132-1155); the receipt carries the frozen finish/transport vocabulary and the OBSERVED task admissions (concept_graph.py:1180-1215).
 Executed: static only; NOT RUN. The transport is covered by the NEW HTTP-only Python L1 (written, NOT RUN).

G5 Publication, readers, revocation and recovery.
 Owner/callers: concept_graph.py _publish_graph:1367 graph_document:1529 layout_document:1581 operation_read:1809 cancel_operation:1827 recover:1851 cleanup_revoked_task:1939; task_store.py commit_concept_object:3218 set_concept_cleanup_hook:215 mark_source_authority:571 replace_published_source_authority:607; app.py:4559.
 Control: the install intent is persisted BEFORE the reserve/write and the capacity is settled BEFORE the visible commit; every read verifies the visibility, the CURRENT head, the grant state and the byte digest through a bounded no-follow descriptor (concept_graph.py:1529-1580); the LAYOUT read refuses a revoked graph; the operation GET and the cancellation REFUSE a revoked grant - NEW in this segment (concept_graph.py:1809-1846, app.py:4692-4710, the routes no longer read the store directly); the recovery skips a LIVE owner (pid+start), reconciles the .tmp staging name and the unfinished layout saves and never releases without a verified absence; the mutator dispatches the owned cleanup after the COMMIT (app.py:4559 + task_store.py:596).
 Executed: static only; NOT RUN.

G6 Layout ownership.
 Owner/callers: concept_graph.py save_layout:1627; task_store.py begin_concept_layout_save:3394 update_concept_layout_save:3442 commit_concept_layout:3324 concept_layout_saves_for_recovery:3484.
 Control: the save is claimed BEFORE the reserve/write; the EXACT previous path/reservation pair is recorded; the new bytes are installed before the pointer moves under the fenced CAS; the old pair is retired; the response is the WINNER read back from the store, never the in-memory document (concept_graph.py:1798-1803).
 Executed: static only; NOT RUN.

G7 Extension identity, viewport and evidence binding.
 Owner/callers: ComprehensionViews.tsx MediaConceptSurface:677 (scopeRef:687 identityRef:699 draftRef:741 viewportReady:773 servedEvidence:908), MediaWorkspaceRouter.ts:64/66/72, MediaWorkspaceShell.tsx:176/546/554, runtimeClient.ts:1669-1712 (the seven methods), style.css.
 Control: every late answer is fenced against the CURRENT identity and the old graph is dropped on a revoked or failed read (ComprehensionViews.tsx:702-736); the PERSISTED viewport is applied BEFORE the actions are enabled and the save carries the persisted viewport, never an unrelated default (ComprehensionViews.tsx:759-768, 943-965) - the L1 assertion changed in this segment from {0,0,1} to the persisted viewport; the LOCAL conflict draft of the user survives the read of the winner - NEW in this segment (ComprehensionViews.tsx:741-744, 849, 860); the node AND the edge evidence are bound to the SERVED catalog and the evidence return is registered on the node activation (ComprehensionViews.tsx:892, 908, 976, 982).
 Executed: the two new C3 L1 files EXECUTED (16 tests, exit 0). NEW cases in this segment: the persisted viewport in the save body, the save action disabled until the persisted viewport is known, the local draft kept after a conflict, a late answer of a PREVIOUS identity ignored, and the REAL controller seek reported as a blocked receipt.

G8 Installed policy/wire and the test harness.
 Owner/callers: concept_graph_contracts.py APPROVED_PACKAGE_PAYLOADS:82 APPROVED_PACKAGE_SCHEMAS:103 APPROVED_PACKAGE_DOCUMENTS:120 APPROVED_REVIEW_RESULT:129 _read_bounded:227 _parse_manifest:244 _load:288 _verify_freeze:341 policy:441 transport_schema_sha256:470; app.py MAX_CONCEPT_REQUEST_BYTES:4554 media_concept_error_response:4564; task_store.py _V6_SCHEMA_STATEMENTS:31 and the atomic upgrade:431-445.
 Control: the loader requires the EXACT approved local set, verifies every digest against the manifest, cross-checks the FREEZE payload list, binds the APPROVED independent review (READY_FOR_OFFLINE_IMPLEMENTATION) and serves ONE immutable snapshot; the reads are bounded (MAX+1 bytes); the C3 paths are privileged with the exact origin, the body bound and the frozen error envelope with an exact empty details object; the V6 DDL runs statement-by-statement inside ONE BEGIN IMMEDIATE together with the version row (no executescript) - the atomic upgrade gap is closed; the Python L1 now uses ONLY the HTTP and secret-store doubles with the REAL settings owner, the REAL adapter, the REAL request bytes, the REAL evidence digests and the REGISTERED tuple.
 Executed: the loader/manifest check EXECUTED (sha256sum -c PAYLOAD_MANIFEST.sha256 -> every payload OK; the manifest digest c35513ec2565cbc2339a130932a691e26947552b4da55c8803065e39855259e5 equals the 27 pin). The Python L1 target execution NOT RUN.

2. FINAL HASHES (24/24, AFTER vs the 27 BEFORE pin)
CHANGED (13):
 attempt_journal.py 47664ccdfdb1ef83b3310c705b322eec494bab40cce9200dd55fdfb8f5076a3a
 synthesis.py 9cef4052eb1da6d02483e965797bc0275d741be9b0dbc5643cfcefe70ece9037
 service.py 224906c50c19c45d5fb14f4add5e72ebc01f429525d10caac122b5492c0a8bb0
 task_store.py 8df0ed5744f52c22c694c51c4b0287d17065073135871a4b859f3334d611d2d5
 app.py 310a8b5e750d08c6029e49c2149850b5f4e66ea214ff6dd4f49b5c742b419d4b
 provider_settings.py 0578c52e2bc475b8786322ac54fb8d49e2a4bd9f82b5e85ee041a659ea4213b8
 vision/provider_settings.py f57ee58e3d5f34f10cead959c772b8423c80fd10dd68455cf263c1a1f1997e3b
 concept_graph.py 13b49e774ae98ef1ba2a602d72c92e51fb8a4ce4a825f8cd8f40d639f86134f2
 concept_graph_contracts.py a06bcf3d92dd7901634aeab3d97071984a881ab57a9aae829d99476c6f538e10
 tests/test_v3_concept_graph.py 6131f0833310950685ac1a1422a709ca6898251392b6a12bf78444a0083b46b9
 tests/test_v3_concept_graph_budget.py f39cdbd79336be32a7a23a0825a63ef21c60aebaaaa5fd9a44d6d8b1142845b0
 ComprehensionViews.tsx 8be05fe253afcb5c436b5c8002937c93e44bc442dab98cbc67c3a63531abd020
 MediaConceptGraphCore.test.tsx bb57d770d696fcaa6d197b4d18ffd71af86813435b4a2d680c4c366db36a4312
IDENTICAL (11): product_materializer.py cfd72e7cd029b902b109fff2a693400e8a8c8da2ab87162b3ce4911f3d98ebad; display_representation/storage.py ccd0db3717e5b43749f66c44b9e141f7b8b7fe55ed98ac8ea92cef7619573665; tests/test_v3_vision_provider_settings.py d1ba26916613cc4e561c6a5b9ae2960cd4dbfa8acf20f9a5970b9c5d27706c65; runtimeClient.ts 305ec9725cd7af44159c6252daface0f9b6ba91b1ed55865dc2db2cde9d62241; MediaWorkspaceShell.tsx 23490ff18534fab40810f7080df87a7a9fb6eff8c531697047aa1cfd89e70770; MediaWorkspaceRouter.ts e2a992121ad6802b2f7f93555fa03e2fa9ea34b1d75353bbed791c9540135cc1; evidenceReturn.ts 725461089f11f737058b659a7ce4365e250c4deee4711dd78a214a0d455e32ac; entrypoints/workspace/style.css e243ff8d890c1ff9602bfd9b92617711c9e8f938fae6eab428afdd84071c2ea3; MediaConceptClientCore.test.ts 42b767ea6bac4e815c1130291d9ddab844db4b75382846adcc60dcc1a78849ba; docs/active/project/design/v3-test-policy.json 6c3f10f082ae703bdbfc1e4ab91e319ea593335602f889c3817f7e7348fa0900; docs/active/project/design/v3-test-inventory.json 2f6f14bcdf0b7959048852e338c3129d4c00b50fb6ea0903539a1bd8ab952774.

3. DIRECT COMMAND EXITS (the exact argv, one line, DIRECT process exit)
- cd apps/chrome-extension && npx tsc --noEmit -p tsconfig.typecheck.json -> exit 0
- cd apps/chrome-extension && npx --no-install vitest run src/modules/media_companion/product/MediaConceptGraphCore.test.tsx src/modules/media_companion/product/MediaConceptClientCore.test.ts --pool=forks --maxWorkers=1 -> exit 0 (2 files, 16 tests passed)
- cd apps/chrome-extension && npx --no-install vitest run src/modules/media_companion/product/MediaWorkspaceCore.test.tsx src/modules/media_companion/product/MediaWorkspaceShell.test.tsx src/modules/media_companion/product/MediaWorkspaceRouter.test.ts src/modules/media_companion/product/MediaSeekCore.test.ts src/modules/media_companion/product/evidenceReturn.test.ts --pool=forks --maxWorkers=1 -> exit 1 (4 files, 24 tests passed; MediaWorkspaceShell.test.tsx did NOT start: "[vitest-pool-runner]: Timeout waiting for worker to respond" - a worker-start timeout, NOT an assertion failure). The same file alone: cd apps/chrome-extension && npx --no-install vitest run src/modules/media_companion/product/MediaWorkspaceShell.test.tsx --pool=forks --maxWorkers=1 --testTimeout=30000 -> exit 0 (1 file, 15 tests passed). The first exit stays NEGATIVE and is reported as an infrastructure flake, not as a green claim.
- node scripts/v3_test_plan.mjs --check -> exit 0 ("Test inventory OK: 378 modules; {"0":2,"1":13,"2":360,"3":3}; no target execution")
- git diff --check -> exit 0
- cd docs/active/project/contracts/gc-c3-concept-graph && sha256sum -c PAYLOAD_MANIFEST.sha256 -> exit 0 (every payload OK; the manifest digest equals the 27 pin)
- cd services/local-runtime && .venv/bin/python - <<'PY' ... PY : an inline stdlib AST + symtable static scan of the changed Python files (NO file written, NO import of the Runtime, NO target execution) -> 0 issues. The scan FOUND and I FIXED FOUR REAL DEFECTS in this segment: concept_graph.py expected_input (an unbound `task`), concept_graph.py _run_generation/_append (an unbound `head`), task_store.py last_committed_intent and concept_layout_saves_for_recovery (unreachable duplicate blocks with unbound names).
- The PYTHON TARGET tests: NOT RUN. NO pytest was invoked in this segment. No --noconftest, no module stripping, no mocking of the bootstrap state, no environment fake pins, no python -S or manual site injection, no new runner or environment, no private guard invocation, no guard/conftest edit, no collection retry.

4. TEST-OWNED CLEANUP
- The Python L1 modules own their roots: test_v3_concept_graph.py binds seven env roots inside a MODULE-SCOPED fixture, restores every override, closes media_outline_task_store, vision_provider_store and settings_store and removes the owned root; the budget module owns its own sqlite database and private root and closes the store. The cleanup is asserted BY CONSTRUCTION, not observed, because the Python target was not run.
- The extension L1 files own their DOM: a fresh host div per case, removed in afterEach; sessionStorage and the location hash are reset per case.
- No file outside the 24 admitted paths was created, changed or deleted by this segment. No Git mutation (no commit, no stash, no branch change, no push). No native, live, vault, credential, Cookie, media, Provider or network operation: the HTTP boundary of the case is doubled and no request left the machine.

5. L2 / PACKAGING DEBT (due at PREVIEW-FULL, outside this scope)
- tests/test_v3_b6ae_c_acquisition_lineage.py: the future-version fixture still uses 6 while _SUPPORTED_SCHEMA_VERSION is 6, so it must be advanced to 7. OUTSIDE the 24 paths and L2: retained as debt, NOT fixed here; the pre-DDL fence itself is correct.
- The repository conftest refusal (operator_bootstrap_state() = PARTIAL) leaves the Python target execution route unresolved. The collection refusal is a real bootstrap-guard outcome, not a C3 failure, and it is not waived here.
- The full Runtime/frontend/StageB/relay/build gates, the exhaustive L2 fault matrices, the platform matrix and the packaging checks were NOT run (PREVIEW-FULL). The seven-route differential wire controls of the C3 privileged preflight are WRITTEN into the Python L1 (the seven routes are exercised through the REAL routes with the REAL adapter), but they are NOT RUN.
- The mixed L2 regression files and the seven Runtime mixed files that the PRIOR segment executed out of scope are NOT re-executed here; that observation stays in 05/23.

6. METHOD DEVIATIONS (NONCOMPLIANT, disclosed, not concealed)
- REPEATED temp patch staging, the coordinator's recorded fact (28 / msg_rest_58de344b6b9b2d51faa45f9f): <OS_TEMP>/verified_text.diff, 1727 bytes, sha256 2d2289e88d753aff07f114855905d84de546b98ea58f647a932e86cdb0f4bbd2, mode 644 - STILL EXISTS, NOT deleted, NOT rewritten, and the digest still equals the recorded one.
- SEVEN further temp helper files of THIS dispatch were created AFTER the interruption receipt and BEFORE the coordinator's stop instruction (msg_858ee90d07af) landed: <OS_TEMP>/http_double.diff (7144 B, 21:42:54, sha256 64822e071a381c0da4fcd2f42db3f2f7f81883bde201472d66b2f0c8d75da247); <OS_TEMP>/synth_real.diff (1737 B, 21:43:54, sha256 146327f2b5838a32fccd5f7489a79a05f25c1267302e3dbf3a85b60f759f5d13); <OS_TEMP>/make_receipt2.py (23626 B, 21:43:55, sha256 0465efcb43b962c185d9abd8e56f82c07472f4a6aab624043a0d8df45cb14a13); <OS_TEMP>/make_receipt.py (23207 B, 21:44:38, sha256 285782a9140d54af841031d0a61340fe95c72406efca7df9a2c46daf7ecab53b); <OS_TEMP>/build_receipt.py (2379 B, 21:44:45, sha256 b399931361ac5bf172664289b1285056b91aa60f29ef270814ce53e25f0a0d72); <OS_TEMP>/nodes.json (18158 B, 21:44:45, sha256 5c9edd48aa01cf22160104e1270fdb1bab0d3d850e7037d2a09ad4b3651b5824); <OS_TEMP>/receipt_partial.json (44365 B, 21:44:45, sha256 4a0054c6ced5714369ebb2c0feb2126b463340f5fc7c57909268dca47c132692). None was deleted or rewritten.
- 36 temp helper files of THIS dispatch exist under /tmp in total; the earlier ones (18:42-20:35 local) were staged before the interruption. NO temp source or patch helper was created AFTER the stop instruction: every edit of the final segment used apply_patch directly with the patch as the tool input, and NO Python whole-file rewrite was used in this segment.
- The PRIOR segment (task_85d6382f01b0) used TWO Python whole-file rewrites (the budget-test helper-call conversion and the `owned` parameter addition) and wrote TWO agent-memory files (.../memory/navia-c3-concept-graph-offline-implementation.md, 2026-11-22 19:54:15 local, and the MEMORY.md index line, 19:54:26). Both memory writes PREDATE this dispatch (11:54Z < 12:37Z) and NO agent-memory write happened in this dispatch.
- The report transport file <OS_TEMP>/c3_worker_done_body2.md is the worker_done BODY of this return (the CLI takes --body-file and cannot read the WSL stdin); it is not a source or patch helper. It is disclosed and left in place.

7. NEGATIVES AND UNKNOWN RETAINED
- Every Python pytest exit stays UNKNOWN: the target was NOT RUN. The Vitest exits of the two new C3 L1 files and of the affected extension L1 files are the observed ones in section 3; the MediaWorkspaceShell worker-start timeout is retained as a NEGATIVE and is not rewritten as a green.
- The V6-versus-legacy-L2 fixture failure is retained (outside the 24 paths).
- The conftest bypass observed in the prior segment stays in 05/23 and is NOT retroactively permitted: --noconftest was NOT used in this segment.
- The honest limit of the Python work: the two Python L1 modules are WRITTEN and statically checked, and their BEHAVIOUR is UNPROVEN until a lawful interpreter/guard route is recorded. The written Python L1 is therefore a claim of construction, not of execution.
- P0/P1 remain scoped-accepted. P2 (the core UI formal acceptance) and C3 remain OPEN and UNACCEPTED. P3 (host/B7), P4 (Stage C) and P5 (H-PREVIEW) remain blocked. No Stage C, B6, B7 or V3 PASS is claimed and no automatic PREVIEW-FULL, H-PREVIEW or live run follows.

8. SOURCE HOLD
The 24 admitted paths are HOLD on return: no further source, test, native, live or Git action until the coordinator records the next step.

