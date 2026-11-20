# Contributor Case Mapping Supplement

Date: 2026-11-06. Role: contributor under main Codex takeover, NOT independent I1.
Status: **STATIC REFERENCES ONLY; EVERY REFERENCED CASE UNVERIFIED HERE**.

This is one unsigned navigation supplement to `takeover-case-index.json`, not
a replacement index, obligation map, frozen packet, source seal or test receipt.
The original 75 duties and the index's 25 ENCODING navigation entries remain
unchanged. No status, execution count, exit, product acceptance or completed-duty
claim is inherited from prior reports. No tests, collection, decoder, browser,
Runtime, Provider, Cookie, authorization or network actions were executed for
this documentation task. Only this supplement is authored.

## Reading Rules

- A mapping identifies assertions worth crosswalking, not closure of the entire
  named duty. All descriptions below mean **what the declaration asserts if
  executed successfully against the bound implementation**, not an observed run.
- Names below are exact source declarations. Parameter descriptions are source
  navigation, not collected pytest node IDs or JUnit names. Node test titles are
  literal registration strings. Do not manufacture parametrized suffixes.
- Source paths, line numbers and hashes are read-time observations in an active
  worktree. They are non-atomic, not authenticated/sealed executed identities.
  Main must rebind current bytes, fixtures/dependencies and retained original
  command/exit/log/JUnit observations after stabilization.
- Helper doubles, controlled clocks and process-fault doubles are identified
  explicitly. Their cases cannot stand in for real decoder/player/resource
  enforcement. An authenticated TestClient fixture is not real user authority.
- An unmapped duty or ENCODING entry keeps the index's UNVERIFIED status. This
  bounded supplement neither establishes its absence nor adds a new requirement.

## Source Observations

Repository-relative paths; lines apply only to this inspection:

| Alias | File | Observed SHA-256 |
| --- | --- | --- |
| INDEX | This directory's `takeover-case-index.json` | `2fca0f8829f5b5b52d1f89efad29252c35fd271914c387a96b3e355e4e91afa6` |
| S | `services/local-runtime/tests/test_v3_b6ae_c_source_lifetime.py` | `6c03ab3fc1fa28fc5a573a8d60c120982c9291444ce02c71cbdc8d13fffea2af` |
| D | `services/local-runtime/tests/test_v3_b6ae_c_source_deletion.py` | `1c66f6d577c7787afde339ee1ed9f17675e5cf1eb27992d408f45d8cc3b90240` |
| L | `services/local-runtime/tests/test_v3_b6ae_c_lifecycle.py` | `a84e7a801087ba12ebf6e23b1c48e928662f777fb77acbe28ee80d5c4866fff6` |
| J | `services/local-runtime/tests/test_v3_b6ae_p4_display_api.py` | `5217bdb24f579c1b2a9c81952be224d53432c50e60afe29047a81d0bb5c9092e` |
| K | `scripts/stage_b_b5_3/test/b6ae_c_product_seek.node-test.mjs` | `57f1a07bd6225d490f54af51e7440ab02812a25059578c42a54386d0f7806aa9` |
| P | `services/local-runtime/tests/test_v3_b6ae_c_input_probe_limits.py` | `4ff830840b923c28d50b2cf0015ce5d65d5c58346b18b92534d89129f401c6cf` |

The normative sources remain the original
`design/gc-b6ae-i1-closure/03-case-file-command-manifest.json`, product and
acceptance `semantic-obligations.json`, original D0 T01..T28 table, and
`contracts/gc-b6ae/acceptance/ENCODING.md` under `docs/active/project/`.

## SOURCE-02 Lifetime Cases

Production observer references: `source_lifetime.py:10` (`parse_source_lifetime`),
`input_authority.py` receipt writer/readers, `media_cache.py:465` (`borrow_exact`),
display `service.py` admission/fence and `task_store.py` commit checks, under
`services/local-runtime/navia_runtime/modules/media_companion/`.

| Exact declaration | Original duty IDs | Assertion scope | Does NOT establish |
| --- | --- | --- | --- |
| S:37 `test_strict_calendar_parsing_preserves_exact_millisecond_instants` | `product/SOURCE-02` | Leap-day and canonical millisecond parsing; historical parsing without an admission clock. | Actual borrowing/publication, complete calendar enumeration, or acceptance ledger timestamp validation. |
| S:47 `test_source_timestamps_are_never_normalized` | `product/SOURCE-02` | Each declared invalid spelling/calendar value in both created/expires positions is refused. | All possible malformed instants, live FD binding, or ENCODING ledger time handling. |
| S:54 `test_creation_must_strictly_precede_expiry` | `product/SOURCE-02` | Equal and reversed lifetime endpoints are refused. | Expiry under actual concurrent decoding. |
| S:59 `test_expiry_boundary_is_exact_and_only_enforced_when_now_is_supplied` | `product/SOURCE-02`, `D0/T04` | Helper expiry at minus one microsecond, exact expiry and plus one; naive clock refused. | End-to-end clock movement during service commit. |
| S:119 `test_record_validates_full_receipt_before_any_file_write` | `product/SOURCE-01`, `product/SOURCE-02` | Listed malformed receipt field substitutions leave private file bytes unchanged. | Complete acquisition provenance, all receipt substitutions, or real downloader/mux lineage. |
| S:138 `test_invalid_durable_receipt_with_real_mapping_cannot_reserve_slot_or_decode` | `product/SOURCE-02`, `D0/T04` | Mutated durable receipt invalidates receipt/mapping reads and admission; no slot, quota charge or decoder entry. Decoder entry is a refusal sentinel. | A successful real decode, every request-body mutation, or every acquisition identity comparison. |
| S:163 `test_original_millisecond_receipt_values_are_copied_exactly` | `product/SOURCE-02`, `D0/T05` | Original created/expires values equal the cache and supplied receipt values. | Zero copy/hardlink counters or deletion/decoder closure. |
| S:173 `test_producer_checks_actual_expiry_boundary_before_writes` | `product/SOURCE-02`, `D0/T04` | Receipt producer boundary at -1/0/+1 microsecond with a controlled producer clock; refusals preserve private files. | Uncontrolled wall-clock timing or the decode-to-commit race. |
| S:197 `test_expired_historical_strict_receipt_remains_loadable_but_raw_borrow_is_refused` | `product/SOURCE-02`, `D0/T04` | Historical valid metadata remains loadable/current-binding-readable while expired raw borrowing is refused. | New display eligibility from that historical binding or a successful display publication. |
| S:220 `test_real_cache_writer_uses_milliseconds_and_borrow_does_not_refresh_ttl_or_access` | `product/SOURCE-02`, `D0/T05` | Actual cache writer and borrow retain original created/expires/accessed values, with a controlled clock. | Every cache hit path, raw copy/hardlink absence, or source deletion while borrowed. |
| S:250 `test_legacy_six_digit_cache_time_remains_v1_readable_without_backfill` | `product/SOURCE-02`, `product/LEGACY-01`, `D0/T28` | Legacy bytes/metadata remain readable and unchanged; new borrow rejects noncanonical lifetime. | The whole seed/OCR/vision/comprehension regression surface or legacy receipt backfill permission. |
| S:273 `test_actual_cache_lifetime_refusal_precedes_slot_quota_borrow_and_decoder` | `product/SOURCE-02`, `D0/T04` | Seven declared cache lifetime mutations refuse admission before borrow/decoder sentinels; no slot, quota or admission intent. | Real decode cancellation, every live source identity, or stale semantic-head races. |
| S:332 `test_real_decode_commit_gap_rechecks_original_created_time_and_calendar` | `product/SOURCE-02`, `product/OPERATION-02`, `D0/T04` | Actual decode followed by listed `before_sql` / `after_dependency` lifetime mutations; exact store error cause, unchanged head, no display object/publication event, retained work and released task charge. | Every Binding field, all crash boundaries, raw FD deletion barriers, or arbitrary concurrent semantic replacement. |

The S:332 decorator contains nine explicit boundary/mutation pairs, not the
Cartesian product of all named boundaries and mutations. Its exact JUnit nodes
must come from the retained run, not an inferred expansion.

## Raw Cache and Namespace Deletion Cases

Production observer references: `media_cache.py:608` (`revoke_source`), `:619`
(`remove`), `:783` (`clear`), durable lease rows and inherited kernel locks;
display `isolation.py`, launcher/bootstrap and worker namespace owners.
**This file alone does not establish service-head nonpublication.**

| Exact declaration | Original duty IDs | Assertion scope | Does NOT establish |
| --- | --- | --- | --- |
| D:89 `test_ordered_cross_process_t06_waits_for_reader_release` | `product/SOURCE-02`, `D0/T06` | Real cross-process raw borrower; declared remove/clear/expiry/LRU/consent modes revoke before ACK, wait for explicit reader release, refuse new borrowing. | Display service cancellation/head behavior. The `consent` mode uses cache clear, not a full consent API interaction. |
| D:163 `test_clear_revokes_every_selected_generation_before_first_wait` | `product/SOURCE-02`, `D0/T06` | Both selected generations revoked before the first ordered wait; removal after releases. | Full service authority revocation or worker termination. |
| D:187 `test_revoke_during_verification_closes_fd_and_registry_before_error` | `product/SOURCE-02`, `D0/T06` | Registered real lease during hashing; controlled verification callback observes revoke; failure closes FD/registry before later removal. | A native decoder cancellation or service head fence. |
| D:215 `test_bare_lease_busy_failure_requires_explicit_release` | `product/SOURCE-02`, `D0/T06` | Real held FD produces bounded BUSY, stays readable/owned, then deletion succeeds after explicit release. | BUSY meaning cleanup complete or forced closure of another owner's FD. |
| D:226 `test_clear_has_one_original_deadline_and_all_entry_revocation` | `product/SOURCE-02`, `D0/T06`; cleanup-bound support for `product/COUNTERS-02` | Controlled monotonic clock checks one original 5s deadline across selected entries and frozen cleanup policy value. | Actual elapsed wall time, the display 120s/probe/decoder budgets, or successful full clear while a reader remains. |
| D:259 `test_known_lease_identity_cannot_be_bypassed_by_recovery_or_replacement` | `product/SOURCE-02`, `D0/T06` | Replacement/missing-path/missing-row mutations cannot discard known lease authority or permit re-download/retagging; unrelated replacement bytes retained. | Task-store migration, service crash recovery or all filesystem alias types. |
| D:286 `test_historical_lifetime_is_not_normalized_and_new_display_never_opens_it` | `product/SOURCE-02`, `product/LEGACY-01`, `D0/T04` | Noncanonical historical lifetime refuses new source open/lease; legacy hit keeps bytes/lifetime. | All legacy product workflows or future display authorization from historical metadata. |
| D:374 `test_real_namespace_inherits_lock_after_parent_lease_release` | `product/SOURCE-02`, `D0/T06`, `D0/T12` | Real launcher/bootstrap/worker **probe-hold** namespace inherits the raw lock; cancel/parent-death/parent-death-with-row cases retain BUSY until closure; owned PID/start-token checks at ACK. | Real video decode, presented pixels, or display service-head publication. A probe-hold worker must not be relabeled a decoded-frame proof. |
| D:443 `test_dead_pid_identity_is_not_fd_closure_proof` | `product/SOURCE-02`, `D0/T06`, `D0/T12` | Substituted owner-start token cannot authorize deletion of an actually held FD. | Every process-death recovery path or real decoder termination. |
| D:456 `test_revoked_pending_source_is_not_served_or_retagged` | `product/SOURCE-02`, `D0/T06` | Pending revoked source under a controlled BUSY fault is not served, redownloaded or retagged. | A successful cleanup or service terminal/head result. |
| D:472 `test_failed_unlink_keeps_revoked_row_and_releases_only_own_handles` | `product/SOURCE-02`, `D0/T06` | Owned unlink fault retains revoked row; deletion owner's FD/lock released; later verified retry removes bytes. | Service accounting/cleanup history or publication after a cleanup failure. |
| D:500 `test_v1_unleased_delete_does_not_require_linux_borrowing_capability` | `product/SOURCE-02`, `product/LEGACY-01`, `D0/T28` | Simulated unsupported borrowing platform refuses new borrow but keeps legacy unleased removal. | A real non-Linux host run or new display capability on that host. |

## Service-Level T06 and Maintained Fence Cases

Production observer references: display `service.py:507`
(`_decode_failure_code`), `:514` (`execute`), actual sandbox cancellation/slot/
collection/cleanup, task-store head/event/counter owners and storage accountant.
These references are current observations, not a sealed implementation identity.

| Exact declaration | Original duty IDs | Assertion scope | Does NOT establish |
| --- | --- | --- | --- |
| L:117 `test_the_commit_fences_a_revoked_source` | `product/OPERATION-02`, `D0/T06` | Real service decode; post-cleanup fence mutation first asserts no active source lease, then removes source; no new display head. | An ACK while holding the source FD or the running-worker cancellation path. |
| L:140 `test_the_commit_fences_a_replaced_cache_generation` | `product/BINDING-01`, `product/OPERATION-02`, `D0/T03` | Same-content replacement after asserted lease closure remains a changed cache generation; no new head. | Every source/Binding substitution or cross-process replacement during an active raw read. |
| L:166 `test_live_fence_is_checked_inside_commit_not_only_before_it` | `product/BINDING-01`, `product/OPERATION-02`, `D0/T03` | Seven declared mutations at the commit boundary, including removal only after lease closure; expected error and absent display head. | An exhaustive all-fields Binding matrix, every CAS ordering or the source FD deletion barrier. |
| L:697 `test_a_revocation_in_another_process_is_observed` | `product/SOURCE-02`, `D0/T06` | Real child removal must first return bounded BUSY while parent's FD remains held; durable revoke and new-borrow refusal; after release a separate child may ACK removal. | Real decoder/service cancellation or a committed display-head check. |
| L:799 `test_real_service_revocation_closes_worker_and_source_before_cache_ack` | `product/SOURCE-02`, `product/OPERATION-02`, `product/COUNTERS-01`, `product/STORAGE-01`, `D0/T06`, `D0/T12`; journal-side support for `acceptance/A17` | Declared cache-clear/consent-revoke modes crossed with worker-poll/slot-wait/frame-collection phases; actual production callback/outcome paths, real source lease, no head, no publication event, retained charges/measurements and no reservation/staging leak. | A full consent route, all crash boundaries, B6 capture predicates, exact ledger projection/replay or candidate/stage totals. No executed service-head proof is claimed here. |

L:799 phase distinctions are mandatory in the eventual crosswalk:

- **worker-poll**: observes the production `/dp/worker.py` exec in the owned
  descendant tree and its inherited source FD, pauses that exact worker, then
  releases the parent's real cancellation callback after cache revoke. It does
  not claim that the stopped worker selected/presented a frame.
- **slot-wait**: a real held exclusive slot lock causes a failed production
  flock and the next cancellation poll. No decoder child should have spawned.
  The service exception must have a `SandboxError` cause with original
  `DISPLAY_OPERATION_STALE`, translated to `DISPLAY_REVOKED` for the service.
- **frame-collection**: the real decoder returns three actual PNGs; signature,
  digest and positive measured work are checked before delegating to the real
  collector. Revocation at the collector callback must take the `SandboxError`
  cause path and preserve actual decoded-frame/PNG/read measurements. Staged
  `pngCount` is not publication: no `pngPublished` event or display head may exist.
- At the actual cache clear return boundary, the declaration checks closed
  worker/lease/owned inode FDs and no display head. Post-join checks separately
  inspect terminal cleanup, durable event charges and storage reconciliation.
- Both modes run the cache clear owner; consent-revoke additionally changes the
  real task-store source authority to cancelled. This is not the user-facing
  consent/API/browser workflow. No fake decoder outcome is substituted.

The original 75-duty denominator is unchanged by six source-parameter
combinations in one declaration. No collected or executed case count is asserted.

## Raw JSON API Admission Cases

Production observer references: display `contracts.py:118`
(`strict_request_json_loads`) and the existing authenticated Runtime display
request route in `app.py`. Tests use owned TestClient/session fixtures.

| Exact declaration | Original duty IDs / ENCODING navigation | Assertion scope | Does NOT establish |
| --- | --- | --- | --- |
| J:20 `test_request_transport_parser_keeps_finite_ratios_and_integral_float_domain` | `product/JSON-01`, `ENCODING/STRICT-JSON` | Pure transport parser keeps finite existing ratios, integral-float token domain and a legal surrogate pair; rejects listed negative-zero/overflow/unsafe-integer/lone-surrogate inputs. | HTTP admission for every token, permission for floating new canonical contract fields, or canonical C/hash parity. |
| J:84 `test_json_admission_refuses_duplicates_and_nonfinite_before_service` | `product/JSON-01`, `D0/T02`, `ENCODING/STRICT-JSON` | Actual authenticated request route refuses the listed raw duplicate/numeric/surrogate payloads before operation lookup/reservation sentinels; fixed approved 400 response. | Every UTF-8/base64/missing-local-ref mutation, successful decode, full v1 compatibility or all acceptance/A01 documents. |
| J:103 `test_schema_failure_never_echoes_caller_values` | `product/SECURITY-01`, `D0/T02` | Caller-controlled invalid policy remains an invalid request with approved error handling rather than caller text disclosure. | Recursive privacy injection across every private/blind/public artifact or all route authorization checks. |
| J:124 `test_public_display_error_copy_never_forwards_internal_exception` | `product/SECURITY-01` | Injected service failures with declared codes must produce fixed public copy, not internal exception details. | Real decoder failure/cleanup, every error code, or recursive privacy of every artifact. |

Source timestamp parser cases do not substitute for ledger Gregorian-time
validation, and these request-parser cases do not substitute for canonical
base64 or the prepared acceptance schema-child transport.

## Product Seek Owner Cases

Production observer references: `scripts/stage_b_b5_3/lib/product_seek.mjs:85`,
`:93`, `lib/python/product_seek.py`, `lib/display_v2.mjs` and
`lib/display_capture.mjs`; actual product
`services/local-runtime/navia_runtime/modules/media_companion/display_representation/seek.py:48`.
All titles below are exact `node:test` registrations in K.

| Exact title | Original duty IDs / ENCODING navigation | Assertion scope | Does NOT establish |
| --- | --- | --- | --- |
| K:47 `actual sealed product seek owner matches the literal shared LF six-field golden` | `product/SEEK-01`, `acceptance/A11`, `ENCODING/PRODUCT-SEEK-HASH` | Actual prepared child/product owner matches the literal shared golden; chapter/epoch changes affect digest; missing private source hash refused. | Current Runtime/page authority, all Binding mutations, real command acceptance, durable adapter observation or presented pixels. |
| K:61 `one batch uses only the explicit prepared interpreter and derived sealed source root` | `acceptance/A11`, `ENCODING/PRODUCT-SEEK-HASH`; dependency-boundary support for `D0/T26` | Spawn-argument double checks one twelve-target batch, exact prepared interpreter/source root, private payload, timeout and kill signal. | An actual twelve-target child run, official snapshot closure, actual timeout/kill/reaping or sealed dependency drift detection. |
| K:83 `missing authority, wrong batch size and oversized input refuse before any spawn` | `acceptance/A11`, `ENCODING/PRODUCT-SEEK-HASH` | Refusal sentinel checks missing/relative interpreter, unrelated contract root, batch bounds and reduced input cap before spawning. | Actual full-capacity acceptance transport, its 2GiB memory enforcement, or all malformed target inputs. |
| K:98 `process and pipe faults cannot become successful digest batches` | `acceptance/A11`, `ENCODING/PRODUCT-SEEK-HASH` | Controlled process/pipe result doubles cover status/signal/timeout/EPIPE/output/stderr failures and thrown spawn detail. | Actual OS fault injection, child cleanup/reaping or memory enforcement. |
| K:112 `the private child response is exact typed bounded digests, never arbitrary output` | `acceptance/A11`, `ENCODING/PRODUCT-SEEK-HASH`, `ENCODING/STRICT-JSON` | Controlled child responses refuse malformed JSON, duplicate keys, wrong digest count/case and extra output fields. | All raw token failures at every external reader or real child process behavior for those faults. |
| K:140 `actual sealed seek loading bypasses aggregate Runtime initializers` | `acceptance/A11`, `ENCODING/PRODUCT-SEEK-HASH`; import-isolation support for `D0/T26` | Actual copied product modules load through the child without running trap aggregate initializers or writing pycache; per-target owner markers. | A fully sealed candidate snapshot or the absence of every possible package side effect. |
| K:154 `capture and both rereaders batch the actual product owner with no local fallback` | `acceptance/A11`, `ENCODING/PRODUCT-SEEK-HASH` | Authored capture fixture, instrumented real owner and actual private child batches; creation/rereads use owner; missing/broken owner refuses rather than local digest fallback. | Production semantic-generation publication required by T01/T20, current Runtime authority, actual player execution or an independent semantic review. |

The product LF target domain is not the acceptance H(label, value) NUL domain.
These cases cannot alone close `acceptance/A06` or `ENCODING/HASH-DOMAIN`.
The separate main-owned headless player script remains necessary for original
T24 presented-frame evidence; no player run/result is imported by this document.

## Decoder Input and Probe Boundaries

Production observer references: display `isolation.py` `SandboxLimits` and
payload owner; `worker.py:54` (`_MediaProbeBudget`), `:86`
(`_check_input_dimensions`), stream/frame guards and `CountingSource`.

| Exact declaration | Original duty IDs | Assertion scope | Does NOT establish |
| --- | --- | --- | --- |
| P:35 `test_limits_match_frozen_resource_fields_and_cannot_be_raised` | `product/COUNTERS-02`, `D0/T18` | Input width/height and probe limits equal frozen policy; attempts to raise them refused. | Kernel enforcement, actual wall time or every policy cap. |
| P:46 `test_private_payload_transports_reduced_limits_without_new_allowance` | `product/COUNTERS-02`, `D0/T18` | Controlled child double inspects private reduced width/height/probe payload and no extra allowance. | A real child, media decode or process/resource cleanup. |
| P:64 `test_exact_corner_and_one_over_input_guard` | `product/COUNTERS-02`, `D0/T18` | Pure input guard at 7680x4320 and each one-over corner. | Real full-corner media decoding or pixel conversion. |
| P:75 `test_every_oversized_decoded_frame_is_rejected_before_rgb_conversion` | `product/COUNTERS-01`, `product/COUNTERS-02`, `D0/T18` | Controlled container/frame doubles exercise oversized missing/preroll/out-of-window PTS; RGB sentinel not entered; frame charge retained. | Real native oversized frames or missing-PTS temporal policy generally. |
| P:90 `test_advertised_stream_dimensions_are_guarded_before_decode` | `product/COUNTERS-02`, `D0/T18` | Codec-context double rejects each oversized advertised axis before decode. | Actual stream probing or proof that all codecs advertise trustworthy dimensions. |
| P:100 `test_real_media_exact_and_one_over_each_input_axis` | `product/COUNTERS-01`, `product/COUNTERS-02`, `D0/T18` | Authored actual media rechecks encoded dimensions; real sandbox handles exact/one-over axis fixtures, charged reads, bounded output and refused-case scratch cleanup. | Real 7680x4320 corner decoding: the real fixtures are 7680/7681 by 16 and 16 by 4320/4321. Also not all codec/color/rotation/resource combinations. |
| P:121 `test_probe_allowance_is_cumulative_exact_then_one_nanosecond_over` | `product/COUNTERS-02`, `D0/T18` | Controlled nanosecond clock accumulates 6s+4s probe sections; one further ns is charged and refused. | Actual 10s wall-clock preemption or OS enforcement. |
| P:141 `test_actual_read_is_counted_before_probe_return_boundary_failure` | `product/COUNTERS-01`, `product/COUNTERS-02`, `D0/T18` | Real owned bytes plus controlled read-return clock check exact/one-over probe boundary; consumed five bytes stay charged. | Real native media probing, all hashing reads or end-to-end durable service counters. |
| P:175 `test_real_native_probe_return_exact_and_over_preserve_measurements` | `product/COUNTERS-01`, `product/COUNTERS-02`, `D0/T18` | Real authored media/native av.open with controlled return-time clock; exact boundary succeeds, one-over returns measured reads and no frame/PNG; owned cleanup checked. | Actual long native probe interruption, the independent mapping observer's limits or a service commit/head proof. |

These are product decoder/probe resource references, not direct closure of the
distinct acceptance schema-child budget in `ENCODING/RESOURCE-BOUNDS`. They also
do not replace original `D0/T19` actual OS-isolation/memory/CPU/read enforcement.

## ENCODING Crosswalk Limits

Use only existing index IDs; none below is a new duty or changed status:

| Existing navigation ID | New supporting declarations | Still separate |
| --- | --- | --- |
| `ENCODING/STRICT-JSON` | J:20, J:84; K:112 for its private result parser only | All acceptance entrypoints, UTF-8/base64/local-ref checks, canonical number domain and per-case exits. |
| `ENCODING/PRODUCT-SEEK-HASH` | K:47/61/83/98/112/140/154 | Actual command/observation receipts, fresh authoritative source/task/epoch checks, real presented pixels. |
| `ENCODING/RESOURCE-BOUNDS` | P cases are adjacent product-limit references, not direct schema-child closure | Real large legal acceptance bundle, exact/one-over child input/output/stderr/memory/time and actual child cleanup. |
| `ENCODING/LEDGER-EVENTS` | L:799 journal-side retained accepted/decode events and no publication event | Projector exact replay/gaps/conflicts, failed spawn coverage outside these phases, candidate/stage reconciliation. |
| `ENCODING/NINE-CLOSURES` | L:799 resource/head facts are supporting cleanup inputs only | Actual authenticated capture/reread recomputation of every predicate, including before/after generation fences. |
| `ENCODING/VERIFICATION-BOUNDARY` | This supplement's static-only reading rule | Main's exact executed case/source/JUnit binding and fresh noncontributor independent I1. |

No other ENCODING entry is upgraded by analogy. In particular, source UTC
parsing is not `ENCODING/LEDGER-SHAPE-TIME`, product seek parity is not the
acceptance NUL-domain proof, and real local decoder dimensions are not proof
of the acceptance subprocess's full legal-capacity behavior.

## Main's Later JUnit Crosswalk

For each applicable collected case, main still needs the exact collected node
ID/title and parameters, declaration/current-source identity, implementation and
fixture/dependency identities, original command, retained original exit/log and
JUnit record, actual assertions/observations and explicit remaining gaps. Keep
failed attempts; do not replace a failed original exit with accumulated counts.
This document supplies navigation only and records none of those executions.

Coordinate remains V3 / V3-5.10 / Stage B B-6 / GC-B6AE-C contributor closure.
Last passed product gate remains GC-B6AD; last contract milestone is GC-B6AE D1.
Main owns serial stabilization/verification and the final per-case crosswalk;
fresh noncontributor independent I1 remains a separate subsequent gate. This
supplement grants no candidate, review, sentinel, B7, Stage C or external action.
