# GC-B6AE-C F4 Read-Only HTTP Diagnostic

Observed report: 2026-11-05 09:40:07 UTC. Reconciled: 2026-11-05 10:09 UTC.
This is same-packet diagnostic support, not independent I1 or product acceptance.
ClaudeCode remains the sole implementation writer. Frozen parent packets are unchanged.

## Provenance

- Run: run_8ca603432ca8.
- Original dispatch/task: ctx_ef76dcdff3b9 / task_59d7f46eca20.
- Original completed report: msg_16cc9824ec0c.
- Pointer-only follow-up: ctx_c1f7ddb45615 / task_d2710fb42260 / msg_22a44182f075.
- Follow-up performed no new substantive analysis; later results were supplied by the coordinator.

## Original Report (Unchanged)

I completed the read-only bounded GC-B6AE-C/F4 source/log analysis without writes, imports, tests, processes or external calls; observations are non-atomic while ClaudeCode edits, and inspected synthetic attempts six5-2026-11-05T092519Z, six6-2026-11-05T092810Z and six7-2026-11-05T093249Z each retain original exit 1, while six8-2026-11-05T093742Z had only a 15-byte TAP header and no observed exit receipt.

Finding 1 — CURRENT proven publisher family mismatch: scripts/stage_b_b5_3/publish_public_evidence.mjs:124 now correctly chooses display-* directories for v2, crediting the repair consistent with the earlier six5 PUBLIC_EVIDENCE_BUNDLE_MISSING symptom, but lib/public_evidence.mjs:331,358,364 still unconditionally invokes readReviewBundle and validateReviewBundle and its call at :453 passes no family, so existing v2 bundles enter the v1 inventory/schema path and fail as PUBLIC_EVIDENCE_BUNDLE_INVALID, consistent with six6; fix direction is explicit sealed-family dispatch through this verification boundary using the complete validated v2 bundle and review-binding identity/receipt projection while preserving v1 and all frozen validation, then prove the actual publisher CLI accepts the owned six-source v2 set and rejects mixed, missing and corrupt sets; Finding 2 — CURRENT diagnostic loss, transport cause UNPROVEN: six7 failed in readDisplayWorkspace before generation with B6_DISPLAY_REQUEST_FAILED, and lib/display_v2.mjs:277-282 discards the original exception/cause while the six-source test :219-222 accumulates Runtime output without persisting it and :264 logs only seeder results, so no allowed receipt identifies the failing source ordinal or whether failure preceded headers versus occurred during body consumption; minimally preserve private allowlisted route-kind/method/source-order, request phase, elapsed/remaining time, exception-name/cause-code, status-if-seen, bytes-read and Runtime original exit/signal counters plus bounded owned diagnostic logs in failure/finally, then verify socket-close GET/POST, stalled body and Runtime exit failures at the real transport entry with one POST and no retry; credit unified finally timer/body cleanup at display_v2:283-295 and no explicit replay, and note CURRENT source has additionally introduced closedConnectionHeaders at :237 via lib/http_client.mjs:29-46 since the supplied c7b3e793 probe hash, so neither stale keepalive nor Connection-close behavior is proved to be the six7 root cause by these logs.

Remaining work belongs to sole writer ClaudeCode inside existing F4, followed by stable final gates and independent I1; no product/I1/B6 PASS is claimed, the one-source slice is not six-source proof, and SHA-256 observations under scripts/stage_b_b5_3/ are lib/display_v2.mjs=26b339ebb166b3b3f69133e588e21a0029cb2b83df043e04453f4405e0bc7ef5, lib/http_client.mjs=0be3e6d0d13d9d0bd799215f56731a44a9f9028597787f6872c8d7163aa9ea22, lib/public_evidence.mjs=794b00ab967571200509a74904fada38ba351ee183c31eec84cadad269bb68e6, publish_public_evidence.mjs=9be913458c584902efd6d820dc0b9141ee5c7b448f73b019f4cb8ab18a48533c, lib/display_capture.mjs=1628d408ba1f9ed75d8e0de80331007085a1b8f531478a5b949d8299dfde46b6, lib/b6_authority_v2.mjs=7c1f8eed781189771a8ba8009e0e008811e42b76c52231a1c5a767c9f83838e1, lib/review_capture.mjs=c77f324b6e590078f5cafe7008a73e5485a181b59883ea9349f2dad9f081bead, test/b6ae_c_six_source.node-test.mjs=d453b3cb6ace140ed4fa749d1933d803e1d640d6fc9ddd87625fd81a283a1de7, test/_fixtures/seed_display_task.py=4e88b4f63516f0bd0a4b74843d35b5520817fc7bc971241a5a7a39d4d18f06e0 and test/_fixtures/seed_machine_row.mjs=de9555c2557540187e274e03dd3bc8c7e0c165ff33c39f30903b16e7156f83ba; current coordinate remains Stage B/B-6 GC-B6AE-C offline closure after I1 NO-GO, D1 is a contract milestone and GC-B6AD remains last passed product checkpoint, with B7/Stage C and human H-preview downstream and final E3 acceptance still owed.

## Subsequent Evidence And Disposition

The word CURRENT above refers to the worker's non-atomic observation, not a frozen current baseline.
The publisher and public-evidence reader subsequently changed. The coordinator inspected the
retained six11-2026-11-05T095721Z TAP and original exit receipt: 1 passed, 0 failed,
exit 0, 117144.101752 ms. Log SHA-256:
f836d6f1688af1ab1703ae64a923773d65b9c2153781bc1e5648bd4e01e65084.
Exit receipt SHA-256:
71170be8524653f0038f5820ae634f5044bf9296db26d18ba0af584ed4b97417.
Credit the explicit-family repair; do not resend the old mismatch as a current finding.
This authored local six-task test uses a real Runtime and product routes with synthetic
Provider/evaluator data. It is not a visible candidate, host review or all-duty proof.

At reconciliation, display_v2.mjs still had the original reported hash, and its generic
transport catch discarded the underlying cause. A safe private structural diagnostic remains
appropriate within the original observability duties. It must not expose exception messages,
URLs, headers, credentials, response/request text or paths, or add a public endpoint.
The stale-pool explanation remains unproven for six7. Direct timer-cleanup and no-replay
probes prove their narrower regressions only.

Observed hashes at reconciliation (active-writer source, not final seal):

- lib/display_v2.mjs: 26b339ebb166b3b3f69133e588e21a0029cb2b83df043e04453f4405e0bc7ef5
- lib/public_evidence.mjs: 16de7c085f10264c551a71982772bbb6b1f6e1c43f01bdc0ea136dabec6a0ee0
- publish_public_evidence.mjs: 3c21b48f3481518032845dd876ef60359f75902d23ec3ee982296e531b5de56f

## Later Bounded Resource-Test Observation

The retained p5b/p5c/p5d attempts each exited 1: their large legal bundle,
component-boundary and misbehaving-child cases passed, but the intended OS-limit
failure case still returned success. The coordinator reproduced the test-shell
setup alone: lowering only `ulimit -H -v 1048576` returned 1 while both soft and
hard limits remained unlimited. Its semicolon-separated exec ignored that failure.
This is a fixture setup defect, not evidence that production RLIMIT failure was
exercised. Request edd57c4e-2b79-44e4-8f89-01fc01f370c5 directs the sole writer
to prove the inherited limits and use fail-fast setup before the same production
owner test, without changing frozen limits or broadening accepted outcomes.
The separate Runtime-focused receipt records 70 passed, original exit 0; it is
not the stable-source final full Runtime gate.

## Remaining Original Work

Complete the actual large legal full-bundle/resource proof and original negative matrix,
then freeze the implementation inventory, run serial stable-source batch gates and request
fresh noncontributor independent I1 against all 75 duties plus ENCODING. Preserve failed
attempts and their original exit facts. No new external action, child authorization, B6,
B7, Stage C or product PASS is granted by this note.

