# Runtime Duty Reconciliation

Date: 2026-11-06. Contributor navigation under main Codex takeover, **not I1**.
Status: **STATIC SOURCE RECONCILIATION; EXECUTION AND DUTY CLOSURE UNVERIFIED**.

This new, unsigned document supplements, but does not update or supersede,
`takeover-case-index.json`, `02-obligation-map.json`, or the historical
`takeover-contributor-mapping-supplement.md`. The original packet's 75 duties
and ENCODING remain unchanged. Scope here is every original product duty and
D0/T01..T20, T24, T27, T28, with the T24 player script distinguished below.
No acceptance matrix or additional gate is created.

Only documentation is authored for this task. No test collection, test,
decoder, Runtime, build, browser, Provider, Cookie or network action was run.
No current or historical run outcome, running-suite progress, case total or
per-case execution claim is imported. Main must bind terminal original exits,
logs, JUnit declarations/parameters and the actual stable executed inputs.
All names and line references are non-atomic read-time source observations,
not an atomic seal. A declaration describes assertions, not observed behavior.

## Authority And Notation

Normative references under `docs/active/project/` remain:

- `design/gc-b6ae-i1-closure/03-case-file-command-manifest.json` and adjacent
  original findings/packet, not this navigation document.
- `contracts/gc-b6ae/product/semantic-obligations.json`, the original D0 duty
  table, frozen schemas/policy and `contracts/gc-b6ae/acceptance/ENCODING.md`.
- Current execution-control and the takeover packet. Coordinate is GC-B6AE-C
  offline closure within Stage B/B-6; main owns serial execution, followed by
  fresh noncontributor independent I1. Last accepted product checkpoint remains
  GC-B6AD; D1 is a contract milestone. This document grants no external action.

`AL::test_name` means the exact Python declaration in the aliased file,
**not** a collected node ID. Parameters described here are literal source
sets/loop values; generated JUnit suffixes must not be guessed. Node template
titles are quoted as templates, with the inspected loop values separately.
An authored media input is not a mocked decoder. Conversely, a real file or
process around a replaced decoder/transport boundary does not make that
boundary real. All descriptions below inherit these distinctions.

### File Registry

Python aliases below are relative to `services/local-runtime/tests/`:

| Alias | Exact file |
| --- | --- |
| CT | `test_v3_b6ae_p2_contracts.py` |
| API | `test_v3_b6ae_p4_display_api.py` |
| OP | `test_v3_b6ae_p2_display_operation.py` |
| DEC | `test_v3_b6ae_p1_decoder.py` |
| EDGE | `test_v3_b6ae_p1_decoder_edges.py` |
| ISO | `test_v3_b6ae_p1_isolation.py` |
| CLOSE | `test_v3_b6ae_c_duty_closures.py` |
| LIFE | `test_v3_b6ae_c_lifecycle.py` |
| SRC | `test_v3_b6ae_c_source_lifetime.py` |
| DEL | `test_v3_b6ae_c_source_deletion.py` |
| SELECT | `test_v3_b6ae_c_selected_download.py` |
| AL | `test_v3_b6ae_c_acquisition_lineage.py` |
| MUX | `test_v3_b6ae_c_remux_boundary.py` |
| AUDIO | `test_v3_b6ae_c_audio_lineage.py` |
| TIME | `test_v3_b6ae_c_provenance.py` |
| PIX | `test_v3_b6ae_c_budgets.py` |
| INPUT | `test_v3_b6ae_c_input_probe_limits.py` |
| OBS | `test_v3_b6ae_c_observer_budget_edges.py` |
| PHASE | `test_v3_b6ae_c_phase_watchdog.py` |
| CLOCK | `test_v3_b6ae_c_operation_deadline.py` |
| MOVE | `test_v3_b6ae_c_sandbox_physical_moves.py` |
| INSTALL | `test_v3_b6ae_c_installation_moves.py` |
| CLEAN | `test_v3_b6ae_c_sandbox_cleanup.py` |
| RACE | `test_v3_b6ae_c_duty_interleavings.py` |
| REC | `test_v3_b6ae_c_takeover_recovery.py` |
| SEM | `test_v3_b6ae_c_semantic_publication.py` |
| INTENT | `test_v3_b6ae_c_admission_intent.py` |
| PROJ | `test_v3_b6ae_c_projection_identity.py` |
| COUNT | `test_v3_b6ae_c_workspace_counters.py` |
| ATOM | `test_v3_b6ae_c_measurement_durability.py` |
| GOP | `test_v3_b6ae_c_duty_composition.py` |
| SEEKPY | `test_v3_b6ae_p4_seek_target.py` |
| LEG | `test_v3_gc_b6ad_representation_coverage.py` |

Node aliases are relative to `scripts/stage_b_b5_3/test/`:

| Alias | Exact file |
| --- | --- |
| T01JS | `b6ae_c_t01_composition.node-test.mjs` |
| CAP | `b6ae_c_takeover_capture.node-test.mjs` |
| SLICE | `b6ae_c_vertical_slice.node-test.mjs` |
| SEEKJS | `b6ae_c_product_seek.node-test.mjs` |

Other exact paths:

- PLAYER: `apps/chrome-extension/e2e/v3-b6ae-local-player.mjs`.
- CTRL: `apps/chrome-extension/src/modules/media_companion/tests/MediaJumpbackController.test.ts`.
- TARGET: `apps/chrome-extension/src/modules/media_companion/product/mediaDisplayTarget.ts`.
- BRIDGE: `apps/chrome-extension/src/contentBridge.ts`.

### Production Owners

These references locate the assertions' production targets, not separate proof:
under `services/local-runtime/navia_runtime/modules/media_companion/`,
`display_representation/contracts.py:118` parses request bytes; `rational.py:90`
checks exact rational input; `worker.py:180`, `:210`, `:245` implement timeline,
selection and decode windows; `pixels.py:283`, `:320`, `:334` transform/encode/
fully decode pixels. Paths in this paragraph after the first are relative to
`display_representation/`.

In that same display directory, `service.py:507`, `:514`, `:791`, `:1031`,
`:1341` own decoder failure translation, execution/finalization, failure
accounting, workspace and current binding. `storage.py` owns physical capacity,
reservation and durable journal. In the parent media module,
`task_store.py:1118`, `:1180`, `:1706` own state/counters transitions, final SQL
publication fences and atomic counter/measurement-marker persistence;
`media_cache.py`, `source_lifetime.py`, `input_authority.py` own actual cache
leases, canonical lifetime and consumption authority.

Acquisition proof owners are `acquisition/timeline_provenance.py`,
`acquisition/audio_consumption.py`, `acquisition/transcript_service.py`, the
downloader/remux observation boundary and `product_materializer.py`.
`comprehension/service.py` owns immutable semantic projection/publication.
Isolation/phase progress/launcher/worker owners must be read alongside their
tests; checking a capability fact is not exercising every resource limit.

## Product Duties

### product/JSON-01

- `API::test_json_admission_refuses_duplicates_and_nonfinite_before_service`
  feeds raw duplicate/nonfinite/negative-zero/unsafe-number/surrogate payloads
  into authenticated routes, with service-entry refusal sentinels.
  `API::test_request_transport_parser_keeps_finite_ratios_and_integral_float_domain`
  preserves permitted finite values and valid UTF-16 pairs; parser tests are
  distinct from route effects.
- `CT::test_every_frozen_case_agrees_with_the_production_validator` iterates
  each declared `cases.json` and each row through the complete production
  validator. `CT::test_an_unknown_schema_is_refused` tests unknown schema ID,
  **not a missing referenced local resource**.
- Concrete remaining assertion: no dedicated missing-local-`$ref` fixture/
  receipt assertion was located in CT. Production registry has no retrieval
  callback; that code fact is not a test of the missing-reference error path.

### product/RATIONAL-01

- `DEC::test_rational_is_reduced_and_bounded` checks 4/8 -> 1/2, zero -> 0/1,
  sign normalization, zero denominator and numerator 2^128 refusal.
  `TIME::test_the_rational_object_is_reduced_and_canonical` and
  `EDGE::test_a_sub_millisecond_target_is_not_rounded_into_the_window`
  supplement exact arithmetic. CAP's `exact PTS oracle rejects unreduced,
  end-boundary and rounded targets` rejects noncanonical timing in capture.
- Limit: normalization by `canonical` is not rejection of unreduced input by
  `to_fraction`. These references do not independently enumerate both signs,
  denominator magnitude, coprimality and textual negative-zero in the
  production input parser. Do not replace semantic checks with schema rows.

### product/BINDING-01

- `OP::test_every_binding_field_is_compared` mutates independently taskId,
  taskRevision, sourceIdentity, sourceBindingId, sourceMediaSha256,
  dependencyGeneration, semanticGenerationId, evidenceCatalogSha256,
  derivativeSha256, providerReceiptSha256, authorityEpoch; each request must
  raise `DISPLAY_STALE_BINDING`/409. This is admission, not every commit race.
- `LIFE::test_live_fence_is_checked_inside_commit_not_only_before_it` parameters
  cache-removal, cache-expiry, dependency, missing-consent, cancelled-consent,
  task-revision, expiry-during-dependency exercise live authority within commit.
  `COUNT::test_workspace_does_not_project_s1_display_under_s2` checks an actual
  same-revision new semantic head cannot project the old display.
- Part identity is additionally exercised by AL selected-marker mutations and
  PLAYER's real receiver source-switch faults. Neither replaces an independent
  race for each immutable binding field; only the declared mutations are mapped.

### product/SOURCE-01

- `OP::test_the_acquisition_records_the_consumption_receipt` targets acquisition
  composition, while `AL::test_cache_lineage_is_per_source_generation_not_last_download`
  prevents sharing the last download's proof across source generations.
- `SELECT::test_actual_pinned_extractor_attributes_embedded_api_and_quality_formats`
  runs the actual pinned extractor against authored request responses, including
  embedded/API/quality and materializer modes. It is not public-site acquisition.
  `SELECT::test_unproved_source_never_emits_marker_but_preserves_actual_legacy_extraction`
  covers wrong-cid, missing-current-page, wrong-page-index, wrong-returned-page,
  unattributed-formats, wrong-extra-quality, two-extractors, callback-failure.
- `AUDIO::test_finalized_proof_records_before_asr_but_translation_waits_for_actual_consumption`
  distinguishes acquisition proof from later consumption. Its ASR text adapter
  is authored; the staged PCM read and durable receipts are actual owners.

### product/SOURCE-02

- `SRC::test_source_timestamps_are_never_normalized` varies each invalid calendar/
  spelling in created/expires positions; `test_creation_must_strictly_precede_expiry`
  checks equal/reversed; `test_expiry_boundary_is_exact_and_only_enforced_when_now_is_supplied`
  checks expiry -1/0/+1 microsecond and naive-clock refusal.
- `SRC::test_actual_cache_lifetime_refusal_precedes_slot_quota_borrow_and_decoder`
  leaves no slot, reservation intent or decoder/borrow entry on invalid cache
  lifetime. `SRC::test_real_decode_commit_gap_rechecks_original_created_time_and_calendar`
  uses actual decode, then before_sql/{created_drift,expiry_drift,created_calendar,
  expiry_calendar,missing_observed_created}, after_dependency/{created_drift,
  expiry_drift,created_calendar,expiry_calendar}; these are explicit pairs.
- `CLOSE::test_the_cache_lease_copies_nothing_and_rewrites_nothing` observes
  copy/copy2/copyfile/copytree/link calls plus inode/link count, files, bytes,
  timestamps, original TTL/accessed on successful and refused borrow.
  `LIFE::test_the_commit_fences_a_replaced_cache_generation` catches same-content
  replacement after ordered lease release, not an impossible synchronous ACK
  while still holding the source FD.
- DEL proves durable raw-cache and inherited-SH barriers; LIFE's actual service
  cancellation/head assertions are separately mapped in T06.

### product/MAPPING-01

- `AL::test_selected_source_marker_binds_every_original_identity_and_format`
  parameters none,cid,bvid,part,partIndex,partCount,duration,format,extra,missing,
  duplicate,boolean require only the unchanged marker to agree.
- `AL::test_actual_frozen_downloader_reports_completed_postprocessor_chain`
  parameters identity,affine_remux; `AL::test_real_mux_captures_predeleted_inputs_and_compares_actual_output`
  observes actual ffmpeg inputs before deletion and actual output afterward.
- `TIME::test_actual_non_affine_mp4_edit_is_explicitly_unsupported`,
  `test_actual_mp4_packet_with_two_access_units_is_explicitly_unsupported`,
  `test_actual_fragmented_avc_has_explicit_sample_mapping` (discontinuous false/
  true), `test_a_trimmed_remux_is_refused`, `test_a_re_encoded_remux_is_refused`
  address actual container transforms. Authored metadata/network responses are
  not a live acquisition/consent grant; unsupported proof must retain v1 flow.

### product/MAPPING-02

- TIME exact preimage declarations: `test_the_mapping_hash_uses_the_frozen_domain_and_one_nul`,
  `test_the_page_identity_preimage_is_exact`, `test_the_representation_preimage_is_exact`,
  `test_the_track_preimage_is_exact`, `test_the_remux_preimage_never_uses_a_zero_placeholder`.
  These independently reconstruct hash bytes; they are not acquisition by themselves.
- AL real mux/downloader cases above and `MUX::test_real_ffmpeg_observes_selected_video_and_audio_before_mux`
  supply actual input/output lineage. `MUX::test_path_free_configuration_commits_actual_alias_order_maps_and_options`
  binds actual private dispatch configuration. `MUX::test_original_budget_read_counter_is_carried_and_cannot_be_refilled`
  prevents resetting observer allowance across mux phases.
- Proof-channel failure tests preserve legacy execution without granting proof;
  an optional observation failure must not be described as source eligibility.

### product/MAPPING-03

- `AL::test_actual_decoded_pcm_pts_matches_resampled_timeline_without_extra_probe`
  parameters offset 0,2 observes actual decoded PCM/resampling timeline.
  `AUDIO::test_exact_wav_source_and_acquisition_bind_before_one_time_catalog_translation`
  binds WAV digest/source/acquisition and applies offset once.
- `AUDIO::test_wrong_extraction_binding_keeps_v1_times_and_disables_display`,
  `test_wrong_asr_consumption_fact_keeps_v1_times_and_disables_display` use their
  explicit field/value lists; `test_missing_asr_owner_cannot_use_an_encoded_packet_origin_as_offset`,
  `test_rehashed_wrong_wav_in_mapping_is_still_rejected`,
  `test_unproved_or_fractional_millisecond_offset_is_not_rounded` refuse inference.
- `AUDIO::test_asr_receipt_persists_after_cleanup_and_restores_fresh_display_binding`
  checks restart; corrupt-receipt parameters digest,task,source,acquisition,staged,
  bytes,extra,whitespace check durable bytes rather than an in-memory fallback.
  Limit: `AuthoredAsrBoundary` really reads staged PCM but supplies authored SRT;
  this is not model accuracy, Provider use, or one uninterrupted live downloader-
  extractor-ASR-publication run. Do not conflate the separate boundary cases.

### product/TIME-01

- `TIME::test_encoded_temporal_observer_preserves_actual_packet_timeline` and
  `test_encoded_temporal_worker_selects_real_pts_and_pixels` use fixture
  cfr_30000_1001,vfr,b_reorder,negative_origin. Packet facts include actual
  selected timebase, origin, ordinal and exact seconds; worker windows are
  (101,301),(0,300),(0,1) ms with encoded/pixel oracles.
- `TIME::test_encoded_negative_origin_rewinds_same_source_for_later_windows`
  checks later seeks; `test_the_observed_times_are_in_seconds` prevents a unit
  scale substitution. `DEC::test_requested_target_is_not_substituted_for_the_decoded_time`
  distinguishes actual PTS from requested midpoint.
- Section offset in these encoded worker payloads is zero. Nonzero audio
  offset does not itself demonstrate nonzero video sectionOffset selection.

### product/TIME-02

- `DEC::test_window_is_half_open`, `test_window_membership_is_exact_rational`,
  `EDGE::test_the_window_boundary_is_exact_at_one_tick`,
  `test_a_sub_millisecond_target_is_not_rounded_into_the_window` target exact
  half-open membership; real encoded worker cases above test actual selection.
- TARGET checks the actual sent IEEE-754 double against the window without
  integer-millisecond rounding, separately requiring exact rational intent.
  CTRL's `sends a legal sub-millisecond target with source guards on both v2 player messages`
  covers 2499/2500 seconds; PLAYER's roundedOutside refuses a double that leaves
  the interval. Unit bridge responses are doubles; PLAYER is the separate effect proof.
- Limit: no exhaustive encoded +/-tick parameter set for every original/final
  chapter boundary is asserted by these representative helper/window cases.

### product/TIME-03

- `DEC::test_window_selection_prefers_the_midpoint_and_breaks_ties_early` tests
  actual decode selection. `TIME::test_encoded_missing_pts_is_refused_without_fps_inference`
  and `test_encoded_multistream_worker_selects_exact_track_pixels` (stream 0,1)
  extend the earlier helper-only evidence; missing-track has exact refusal.
- `EDGE::test_two_different_frames_with_one_timestamp_are_ambiguous` and
  `test_the_same_pixels_with_one_timestamp_are_deduplicated` use frame/container
  doubles, not an encoded equal-PTS file. A concrete remaining assertion is the
  original encoded equal-PTS same/different-pixel case; the current temporal
  fixture list does not include it. Likewise no nonzero sectionOffset fixture
  was located in the mapped encoded tests.

### product/FRAME-01

- `PIX::test_real_worker_png_matches_independent_geometry_oracle` actual namespace
  decode parameters (width,height,rotation,SAR -> output) are
  (64,48,90,1/1 -> 48,64), (64,48,180,1/1 -> 64,48),
  (64,48,-90,1/1 -> 48,64), (64,48,0,1/2 -> 32,48),
  (2560,96,0,1/1 -> 1280,48), (2560,96,90,1/2 -> 96,1280).
  Independent coordinate/box oracle checks every RGB byte and full PNG decode.
- `PIX::test_real_worker_sdr_png_matches_explicit_pinned_cli_oracle` matrix/
  primaries/transfer tuples bt709/bt709/bt709, smpte170m/smpte170m/smpte170m,
  bt2020nc/bt2020/bt2020-10, each tv/pc range. CLI oracle uses FFmpeg lineage;
  it is not an independently implemented color converter.
- `PIX::test_the_colour_facts_must_be_present_and_sdr` refuses missing,
  contradictory and HDR transfer facts. `test_the_library_identity_covers_the_transform_content`
  checks nonempty transform identity, separate library digest and empty-input
  identity; **it does not mutate actual scaler/encoder content and observe drift**.

### product/MANIFEST-01

- `OP::test_display_operation_publishes_a_real_generation` checks actual
  production publication; T01JS checks authenticated 2/8/12-chapter composition,
  actual frame bytes, unchanged original D/catalog/receipt/citations.
- CAP template `capture closure refuses rehashed ${mutation} corruption`, loop
  PNG,seek,receipt,projection,claims,chapters,receiptHash,PTS, rejects repaired
  outer commitments; chapters changes evidence order/window. CAP's `all nine
  derived predicates refuse underlying corruption after complete DAG repair`
  checks independently recomputed facts, not caller booleans.
- Limit: CAP uses authored complete capture fixtures, not newly decoded
  publication for each mutation. These declarations do not individually assert
  every product-manifest bijection/order/unique-ID field mutation.

### product/MANIFEST-02

- CAP `nonnull source evidence closes pixels/time without requiring chapter citation`
  establishes no added frame-citation policy; template `sourceEvidenceId refuses
  ${reference} after DAG repair` uses unknown,wrong-kind,wrong-time-pixels.
- `LEG::test_b6ad1_the_published_derivative_keeps_the_provider_citations` and
  `test_b6ad6_an_ocr_and_a_frame_at_the_same_timestamp_need_not_be_cited_together`
  preserve original citation semantics. Catalog identity is checked separately
  by PROJ and T01JS; no permission to rewrite catalog/citations follows from
  adding display frames. CAP negatives are reader/fixture proofs, not all
  possible production publisher sourceEvidenceId mutations.

### product/PROJECTION-01

- `PROJ::test_real_seeded_publication_preserves_derivative_ids_and_v1_bytes`
  uses actual seeder/store/comprehension publisher with authored semantic input;
  compares grounded brief/claims/regions and quality status/failureCodes to D.
- `PROJ::test_head_change_during_projection_refuses_stale_document` moves actual
  head during the get boundary. `COUNT::test_workspace_does_not_project_s1_display_under_s2`
  refuses stale display reuse. `API::test_the_display_api_requires_a_companion_session`
  supplies route auth coverage, not Provider/model or human semantic acceptance.

### product/PROJECTION-02

- `PROJ::test_real_seeded_publication_preserves_derivative_ids_and_v1_bytes`
  explicitly has legacy IDs different from immutable D IDs, preserves chapter
  ID/order/title/thesis/window/evidence/relation, summary=brief text,
  keyPoints=[thesis], parent=null, depth=1, evidenceNote=""; original D and v1
  bytes stay unchanged. This supersedes treating same-ID fixtures as sufficient.
- `PROJ::test_projection_refuses_workspace_chapter_field_substitution` parameters
  chapterId,order,title,thesis,startMs,endMs,evidenceIds,relationToPrevious;
  `test_projection_refuses_mismatched_count_catalog_revision_or_summary`
  parameters count,catalog,revision,summary. These replace the get projection
  boundary, rehash its outline, and assert production refusal; they do not
  mutate a real Provider response or demonstrate rendered UI by themselves.
- `PROJ::test_old_id_replay_cannot_replace_new_derivative_chapter_identity`
  moves real D IDs/head then supplies an old get result. The separate frozen UI
  regression file is outside this Runtime navigation's execution claim.

### product/PROJECTION-03

- PROJ's same exact real-seeded-publication declaration invokes `_assert_sections`:
  catalog ordered parity, timeline chapterIds=D IDs and moment membership,
  mindmap unique nodes/one root/depth-parent/evidence membership, common outlineId
  and canonical section hashes. It also checks v1 sections other than necessary
  new identity/hash remain intact.
- Limit: those assertions must be read literally; depth-parent and valid
  evidence membership do not alone enumerate every malicious cycle/tree/hash
  substitution. Frozen shape fixtures are complementary, not semantic parity.

### product/OPERATION-01

- `LIFE::test_concurrent_identical_admission_replays_one_slot_and_one_reservation`
  orders concurrent requests; `CLOSE::test_the_same_key_with_a_different_body_is_a_conflict`
  uses real API admission, changes valid body/epoch, expects conflict and no
  second operation. `OP::test_the_operation_slot_is_single_and_permanent`
  asserts the permanent slot independently of body replay.
- `RACE::test_a_hard_crash_is_recovered_by_a_fresh_production_process`
  boundary set admission,slot,sandbox,write,fsync,install,rename,commit,committed,
  response uses real owned process crashes/fresh recovery, not exception-only
  recovery. `CLOCK::test_async_queue_and_duplicate_replay_cannot_extend_deadline`
  prevents budget renewal. Not every crash label means every syscall variant.

### product/OPERATION-02

- `LIFE::test_the_cleanup_is_verified_before_the_publication`,
  `test_an_unverified_cleanup_dominates_and_keeps_the_capacity`,
  `test_recovery_retries_failed_cleanup_without_releasing_capacity` check
  history/charge retention; real crash boundaries in RACE complement them.
- `CLEAN::test_real_multithreaded_launcher_and_owned_namespace_parent_death`
  parameters progress,death exercises production launcher/namespace lifecycle.
  `CLEAN::test_shared_cancel_poll_reaps_real_child_and_preserves_deadline`
  parameters cancel,flag-read-failure,deadline,success uses a real controlled
  child, not actual video decoding in every branch.
- `SEM::test_partial_install_keeps_intent_and_capacity_until_verified_deletion`
  and `test_sql_response_failure_never_releases_uncertain_install`
  (committed false,true) preserve uncertain physical ownership.

### product/OPERATION-03

- `OP::test_workspace_reports_the_committed_display`,
  `test_a_task_without_a_provenance_is_legacy_read_only`,
  `test_a_task_without_a_publication_is_before_publication` and
  `API::test_a_read_never_starts_an_operation` cover distinct production states
  without treating GET as admission. CLOSE local-import case covers unavailable;
  COUNT S1/S2 case covers stale display under a current changed semantic head.
- These exact assertions are not an exhaustive declared workspace state-table
  parametrization. Main must not infer every unavailable/failure reason or
  current-vs-legacy combination from the committed positive alone.

### product/COUNTERS-01

- `COUNT::test_committed_input_bytes_include_actual_cache_verification_and_decoder_io`
  observes actual cache inode reads and actual sandbox reply: committed bytes
  equal verification+raw decoder bytes once; checks durable journal.
  `test_startup_failure_retains_real_borrow_bytes_and_three_reserved_decode_attempts`
  retains actual borrow reads and attempt reservations despite a sandbox startup
  error double; `test_verification_read_stops_at_original_work_deadline_with_measured_bytes`
  retains actual bytes when a controlled clock crosses the original work deadline.
- `OBS::test_actual_chapter_boundary_includes_discarded_seek_overshoot`
  parameters frames_in_retry 4095,4096 and
  `test_actual_global_boundary_counts_all_32768_then_refuses_32769` keep
  overshoot/preroll/discard charges. Frame iteration is controlled, not encoded
  media at the huge frame limits. MOVE real postdecode failures retain actual
  decoder counters; PIX measured-frame case does not clamp work to limit.
- Atomic certainty is private, distinct from the unchanged event journal:
  ATOM declarations at :214/:226/:243 (names in the atomic section below) test
  body+marker across failure/restart. A counter body alone cannot attest it is
  complete; no new public counter/receipt field is asserted.

### product/COUNTERS-02

- `INPUT::test_limits_match_frozen_resource_fields_and_cannot_be_raised` and
  `PIX::test_the_frozen_budget_defaults_are_the_policy_values` anchor policy.
  `INPUT::test_exact_corner_and_one_over_input_guard` covers helper full-corner
  7680x4320 and each axis one-over; `test_real_media_exact_and_one_over_each_input_axis`
  encodes 7680x16/7681x16/16x4320/16x4321, **not** full 8K-corner allocation.
- `PHASE::test_actual_native_block_killed_before_return_and_reaped` exercises
  actual ctypes native sleep, phase/deadline parent kill/reap/pipe closure and
  incomplete measurement marker. Popen is replaced with the controlled child:
  it is not a real blocked libav call. Modes probe/chapter/reopen/invalid use
  reduced limits and additional frozen 10s-probe/30s-chapter configurations;
  `test_real_namespace_media_final_snapshot_matches_reply` supplies real media
  final-checkpoint agreement separately.
- CLOCK exact/one-nanosecond cases exercise 120s total/5s reserve and late work
  boundaries manifest,copy,file_fsync,rename,manifest_fsync,directory_fsync,
  publication_prep with controlled clocks, not real wall stalls at each syscall.
- OBS checks separate mapping observer 2GiB source, 4GiB cumulative repeated
  reads, sample count 65536/65537, metadata 16MiB, clock before nonselected
  packet branches and final hash serialization. Sparse files/control packets
  must not be relabeled huge real decode success. Resource-specific limits,
  including PNG/output aggregate, still require their own literal assertions;
  a defaults test is not every exact/one-over gate.

### product/STORAGE-01

- `LIFE::test_two_processes_race_for_the_last_capacity`,
  `test_two_accountants_share_one_tool_root`, `test_an_over_settlement_is_charged_in_full`,
  `test_a_failed_deletion_keeps_the_capacity` and
  `test_deleted_generation_releases_only_its_charge_and_stays_unreadable`
  target shared charge/settlement/verified deletion, not in-memory quota alone.
  **Capacity-race fixture limitation:** LIFE:714 still seeds raw `b"race-media"`,
  while the current `DisplayComposition.record_receipt` requires actual
  container/selected-source observation. Main reports this declaration failing
  during the ongoing full gate; suspected pre-capacity provenance refusal is
  not a completed capacity contest. Terminal stack/retained evidence must be
  checked by main before repair. No outcome or fixed-fixture claim is made here.
- `MOVE::test_twelve_legal_pngs_never_duplicate_physical_owned_tree_bytes`
  fault none,cleanup,exdev-after-first,cancel-after-first,fsync-after-first;
  `INSTALL::test_installation_keeps_one_reserved_physical_png_copy`
  fault none,exdev-after-first,fsync-after-first sample actual logical/allocated
  tree bytes and inode movement. The large PNGs are real valid encoded payloads
  supplied at a **replaced child-output boundary**, not a large real decode.
- SEM immutable generations/reservations and LIFE retired-reader/delete cases
  cover semantic+display ownership. They do not collectively imply an arbitrary
  repeated replacement/read/delete stress sequence or every 1GiB/256MiB
  exact/one-over admission combination. INTENT protects pre-slot ownership;
  REC migration and torn-journal cases protect durable accounting authority.

### product/SEEK-01

- `SEEKPY::test_the_preimage_carries_the_domain_and_the_exact_fields` and
  `test_the_domain_separator_has_exactly_one_line_feed` test unchanged hash bytes.
  SEEKJS `actual sealed product seek owner matches the literal shared LF
  six-field golden` loads the real owner; its process/pipe faults use boundary
  doubles and cannot prove player presentation.
- CTRL `uses the production workspace reader after portal lookup and again
  after observation` and `fails closed when the authoritative reader refuses`
  guard current authoritative workspace, not the detached original object.
  Production v2 resolves injected reader or `getMediaDisplayWorkspace` lazily;
  v1 does not eagerly acquire this dependency. BRIDGE v2 seek/readPlayback
  `expectedSourceIdentity` checks actual collected portal identity just before
  effect/response, leaving legacy messages unchanged.
- **PLAYER is a separate executable proof surface**, detailed in D0/T24. No
  unit, hash, accepted command or playback-time response is presented pixels.

### product/SECURITY-01

- `API::test_the_display_api_requires_a_companion_session` checks auth refusal;
  `test_the_normal_path_publishes_and_serves_a_generation` uses authenticated
  production routes, checks manifest private/no-store, PNG MIME/nosniff/SHA ETag,
  derivative bytes and SHA ETag; `test_schema_failure_never_echoes_caller_values`
  and `test_public_display_error_copy_never_forwards_internal_exception`
  (DISPLAY_DECODE_FAILED,DISPLAY_SOURCE_DRIFT) assert fixed public copy.
- Do not substitute ISO process isolation for route privacy/auth. The normal
  API declaration does not explicitly check every security header on every
  workspace/status/error/derivative response or every bad-Origin combination.
  These are remaining crosswalk limits, not permission to weaken the rules.

### product/LEGACY-01

- `SRC::test_legacy_six_digit_cache_time_remains_v1_readable_without_backfill`,
  `DEL::test_v1_unleased_delete_does_not_require_linux_borrowing_capability`,
  `PROJ::test_real_seeded_publication_preserves_derivative_ids_and_v1_bytes`,
  `MUX::test_unknown_legacy_transform_executes_unchanged_and_permanently_poisons_prior_proof`
  preserve distinct old behavior without granting new proof.
- `LEG::test_b6ad7_the_initial_route_does_not_regenerate_for_a_frame_citation`,
  `test_b6ad7_the_repair_route_does_not_regenerate_for_a_frame_citation` and
  `test_b6ad2_chapters_beyond_the_frame_count_are_not_rejected` preserve prior
  representation/citation policy. None establishes all original Provider
  request budgets, zero-upload fields, v1 messages, sentinel/denominator and
  quality thresholds. Those still need main's exact legacy regression crosswalk,
  not a version dispatch assertion or progress-derived whole-suite claim.

## D0 Runtime Duties

These are the original D0 IDs, not new gates. Product sections above retain
the exact doubles/limitations whenever the same declaration is reused.

### D0/T01

T01JS template `the original semantic bytes survive the display generation
(${chapterCount} chapters)`, chapterCount [2,8,12], seeds actual task/catalog/
receipt, validates fixture D/citations, uses authenticated loopback Runtime,
production display operation and actual PNGs, then compares original semantic
bytes/catalog/receipt/citations. It is authored semantic/portal data, not
Provider acquisition. `DEC::test_every_chapter_window_gets_its_own_frame`
is complementary real decode, not this composition. Main must bind the Node
receipt separately from pytest JUnit; no inferred Node outcome is recorded here.

### D0/T02

`CLOSE::test_every_illegal_body_is_refused_without_opening_a_source` uses actual
authenticated route, unexpected key/false boolean/wrong type/unknown schema/
empty policy, each missing binding field, raw duplicate policy and negative-zero
epoch; borrow/decoder sentinels must remain untouched, no slot. API raw-byte
parser declarations in JSON-01 extend number/Unicode transport. A forbidden-
entry sentinel is intentional negative proof, not a decoder implementation.

### D0/T03

`OP::test_every_binding_field_is_compared` has the explicit field mutations in
BINDING-01; `LIFE::test_the_operation_is_bound_to_the_cache_generation` and
`test_live_fence_is_checked_inside_commit_not_only_before_it` bind actual lease/
commit authority. SELECT/AL marker CID/part mutations are acquisition checks,
not substitutes for Runtime task/revision/digest/epoch checks.

### D0/T04

`SRC::test_invalid_durable_receipt_with_real_mapping_cannot_reserve_slot_or_decode`,
`test_actual_cache_lifetime_refusal_precedes_slot_quota_borrow_and_decoder`,
`test_real_decode_commit_gap_rechecks_original_created_time_and_calendar`, plus
`OP::test_a_task_without_a_source_receipt_is_refused` and
`test_an_expired_cache_entry_is_refused` distinguish early admission from late
commit refusal. No downloader/Cookie/Provider entry follows simply from a
no-head assertion; explicit zero-entry observations or fixture exclusions must
be crosswalked, not invented from these function names.

### D0/T05

`CLOSE::test_the_cache_lease_copies_nothing_and_rewrites_nothing` inspects copy/
hardlink calls, real file identities and original metadata on success/failure.
`SRC::test_real_cache_writer_uses_milliseconds_and_borrow_does_not_refresh_ttl_or_access`
uses actual cache writer/borrow under a controlled clock; legacy timestamp
case demonstrates unchanged historical bytes, not new admission/backfill.

### D0/T06

`DEL::test_ordered_cross_process_t06_waits_for_reader_release` parameters remove,
clear,expiry,lru,consent prove raw-cache revocation before ACK and actual FD
release before deletion; consent uses clear, not a consent-route transaction.
`test_real_namespace_inherits_lock_after_parent_lease_release` holds actual
kernel SH in a production probe-hold namespace (not decoded video).

`LIFE::test_real_service_revocation_closes_worker_and_source_before_cache_ack`
has mode [cache-clear,consent-revoke] x phase [worker-poll,slot-wait,
frame-collection]. It executes actual service/sandbox and ordered cancelpoll/
fcntl slot/PNG collection boundaries: revoke before ACK, worker and source FD
closed before ACK, `DISPLAY_REVOKED`, no head/publication/reservation leak,
retained counters/journal. Slot/collection inspect SandboxError cause from the
original stale error path. `measurementsComplete` is false for stopped worker/
slot wait and true for actual final PNG reply in collection. Consent authority
is changed directly, not through full authenticated consent API.

Concrete remaining assertion within T06: no service-decode phase parameter
for cache **expiry or LRU eviction** is present in this declaration. Raw-cache
expiry/LRU and service commit expiry fences are useful but not an ordered
service decode/worker-close/deletion-ACK observation for those triggers.

### D0/T07

`CLOSE::test_a_local_import_task_is_unavailable_for_the_new_display` and
`OP::test_a_local_import_task_is_refused_before_any_borrow` refuse new display
without borrowing a portal source. LEG chapter-count/citation cases preserve
legacy semantic acceptance. These do **not** jointly assert the original one
local-import pipeline's eight seed frames, >8 chapters, raw video deletion
before ASR and new-display unavailable in a single owned composition. That
combined assertion was not located in the mapped B6AE declarations; old WP-B
tests must be crosswalked by their actual assertions, not assumed equivalent.

### D0/T08

`LIFE::test_concurrent_identical_admission_replays_one_slot_and_one_reservation`,
`CLOSE::test_the_same_key_with_a_different_body_is_a_conflict`,
`API::test_the_operation_is_replayed_not_repeated`,
`OP::test_the_operation_slot_is_single_and_permanent` cover different replay
facets. RACE crash/fresh-process case and CLOCK duplicate-deadline case cover
durability/no renewed allowance; a 409 alone does not prove crash recovery.

### D0/T09

`RACE::test_the_semantic_head_and_the_commit_never_mix_the_generations` orders
actual republish first, then releases the paused commit in another process;
it checks no mixed generation. `SEM::test_changed_bytes_move_head_but_keep_old_derivative_receipt_catalog`
and `COUNT::test_workspace_does_not_project_s1_display_under_s2` cover changed
same-revision head after old publication and preserve immutable old material.
Limit: this is not a single parametrized both-orders race; main must retain
each participant/order's actual observations rather than rename them both-orders.

### D0/T10

`RACE::test_the_cancel_ordered_before_the_commit_wins` and
`test_the_cancel_after_a_committed_operation_never_rewrites_it` order both
operation-cancel sides. `LIFE::test_cancel_before_execute_releases_capacity_without_restoring_slot`
preserves permanent slot; `API::test_the_operation_can_be_cancelled` exercises
operation cancel route. None of these names establishes the distinct original
terminal-outline task-cancel route; that route requires its own exact crosswalk.

### D0/T11

`RACE::test_a_hard_crash_is_recovered_by_a_fresh_production_process` uses the
literal boundary list under OPERATION-01. `REC::test_recovery_does_not_abort_another_live_runtime`
and `RACE::test_fresh_startup_leaves_a_live_execution_owned_by_another_process`
prevent fresh recovery stealing live ownership. `LIFE::test_the_recovery_cleans_without_decoding`
checks cleanup-only recovery. INTENT's durable pre-reserve cases additionally
address lost reservation/SQL answers; named boundaries must not be expanded
into unasserted arbitrary crash sites or assumed identical syscall coverage.

### D0/T12

`ISO::test_parent_death_stops_the_worker`,
`CLEAN::test_real_multithreaded_launcher_and_owned_namespace_parent_death`,
`DEL::test_real_namespace_inherits_lock_after_parent_lease_release`, and
`LIFE::test_an_unverified_cleanup_dominates_and_keeps_the_capacity` distinguish
actual process closure, inherited source lock and deletion certainty. Controlled
child cancellation/cleanup-fault tests cannot be relabeled real decoder success;
failure to delete must retain charge/history rather than attest cleanup.

### D0/T13

`LIFE::test_a_reader_in_another_process_blocks_the_deletion`,
`test_a_reader_lease_blocks_the_deletion`, `test_a_revoked_lease_stops_the_read`,
`test_manifest_read_cannot_acknowledge_after_its_generation_is_revoked`,
`test_confirmed_dead_reader_is_reclaimed_but_live_expired_reader_is_not`,
`test_deleting_retired_generation_does_not_revoke_current_reader` assert actual
service/generation reader authority and lease/delete ordering.
`API::test_the_normal_path_publishes_and_serves_a_generation` authenticates reads,
but is sequential. Concrete unmapped assertion: concurrent **authenticated PNG
route** read and delete/revoke ACK through the response/lease boundary; direct
lease concurrency plus a separate successful HTTP GET is not that composition.

### D0/T14

TIME encoded fixture [cfr_30000_1001,vfr,b_reorder,negative_origin] drives actual
observer/worker declarations under TIME-01. `TIME::test_a_timestamp_shift_that_keeps_the_movie_timeline_is_proved`
and `test_an_affine_remux_keeps_the_movie_timeline` compare actual transforms;
trim/reencode/non-affine/two-access-unit/discontinuous negatives are under
MAPPING-01. AL actual PCM offsets [0,2] and AUDIO binding tests address AV/WAV
translation. They are separate fixtures; do not claim one combined source has
all temporal properties or that authored ASR proves model behavior.

### D0/T15

`EDGE::test_the_window_boundary_is_exact_at_one_tick`,
`test_a_sub_millisecond_target_is_not_rounded_into_the_window`,
`DEC::test_window_is_half_open`, `test_window_membership_is_exact_rational`
plus actual encoded missing-PTS/window cases and TARGET sent-double check
cover exact boundaries/no rounding. The representative encoded windows do not
enumerate each final/nonfinal +/-tick variation; retain that coverage limitation.

### D0/T16

`TIME::test_encoded_multistream_observer_binds_only_selected_track`,
`test_encoded_multistream_worker_selects_exact_track_pixels` use stream [0,1];
`test_encoded_multistream_missing_track_is_exact_refusal` and encoded missing
PTS refuse inference/fallback. EDGE equal-PTS same/different cases are doubles;
actual encoded equal-PTS and nonzero sectionOffset remain unmapped as explained
under TIME-03. Missing timestamps are no longer solely a synthetic-frame test.

### D0/T17

`EDGE::test_a_png_with_a_broken_payload_is_refused`, CAP `semantic thumbnails
decode approved ancillary PNGs and reject corrupt compressed pixels`, and CAP
`all nine derived predicates refuse underlying corruption after complete DAG
repair` test payload decode independently of outer hashes/CRC. The latter uses
corrupt IDAT with valid CRC and recomputed bundle DAG. These are reader fixtures;
independent decoded-dimension/decompression-bomb/PNG-vs-pixel-hash assertions
must not be inferred from one invalid compressed stream.

### D0/T18

INPUT axis/probe cases, OBS explicit large accounting limits, PHASE native
blocking/counters, CLOCK original admission/queue/SQL deadline, PIX frame
budgets and MOVE/INSTALL physical transfer cases target original bounds.
`OBS::test_mapping_source_actual_2gib_and_one_over` and
`test_mapping_reader_counts_actual_4gib_including_repeated_seek_reads` use actual
sparse files and real reads, separating elapsed allowance explicitly; sample
limits use controlled packet iteration, not huge encoded source decode.
`LIFE::test_two_processes_race_for_the_last_capacity` declares a last-capacity
race, but its raw-byte fixture currently has the provenance limitation recorded
under STORAGE-01; it must not be treated as demonstrated capacity contention.
It also does not enumerate every resource exact/one-over, repeated retired-reader
replacement or failed-delete combination. Defaults, observations and enforcement
must each have their own exact assertions, not a blanket bound-coverage claim.

### D0/T19

`ISO::test_capability_receipt_is_positive` checks actual namespace receipt,
network denial, inaccessible host paths, external-media capability, PID and
limits. `test_worker_inherits_only_the_standard_descriptors`,
`test_memory_limit_is_enforced_by_the_kernel`,
`test_output_file_size_limit_is_enforced_by_the_kernel`, and parent-death test
exercise distinct kernel properties. PHASE native-sleep kill tests add actual
blocked-call parent ownership, not decoder CPU load. A CPU limit receipt alone
is not a burn-to-limit assertion; no dedicated real CPU-exhaustion test was
located in ISO. Capability refusal must remain a refusal, not a skip/result
promotion when isolation is unavailable.

### D0/T20

SLICE `the real route -> capture -> complete re-read -> publisher slice` drives
production route/publication with owned seeded inputs. CAP `all nine derived
predicates refuse underlying corruption after complete DAG repair` has exact
subtest keys identityClosed,catalogClosed,thumbnailsClosed,seekClosed,
semanticBytesClosed,displayManifestClosed,displayPixelsClosed,generationClosed,
cleanupClosed; rehashing repairs commitments before reader refusal.
CAP fixture mutations include actual artifact bytes, catalog text, IDAT,
chapter start, source evidence, replaced PNG with refreshed file hash,
generation identity and elapsed limit. Important limit: these mutation inputs
are authored complete captures, **not every mutation injected into a freshly
published real Runtime bundle**. The real positive slice and fixture negatives
must remain separately identified rather than claimed as one actual pipeline.

### D0/T24

**Script proof, separate from Runtime/utility declarations:** PLAYER's
`window.runProductionSeek` and top-level assertions :430 onward run production
`MediaJumpbackController.seekToDisplayTarget` -> production content handler ->
production Bilibili adapter against an owned actual headless video element.
Chrome tabs transport and authoritative workspace reader are fixture boundaries;
workspace is independently owned, not the detached input snapshot, and no
actual Runtime authority route is claimed by this authored player fixture.

The positive starts at currentTime=0, sends 0.7 seconds through the bridge,
retains exact target hash/rational/binding, requires seeked and fresh
requestVideoFrameCallback mediaTime, reads all canvas pixels **inside that
callback**, checks authored uniform frame pixels/dimensions. It does not set
video.currentTime directly as the decisive positive. Source-bound seek and
readPlayback messages use `expectedSourceIdentity`. No public receipt field
is invented for presented pixels; `proofComplete` is a fixture observation.

Negative source switches use actual DOM CID replacement before the production
handler: `source-changed-before-seek` -> commandAccepted=false,targetBound=false,
time unchanged; `source-changed-before-observation` -> commandAccepted=true,
targetBound=false, observedTimeAvailable=false, proofComplete=false. Workspace
faults `moved-runtime-epoch` (old input remains unchanged), `workspace-refused`,
and alias `moved-epoch` refuse before command. Foreign binding/page,
roundedOutside, `missing-player`, `no-frame-observation` prevent stale/preseek
or command-only presentation claims. Public network requests must stay empty.

Runtime SEEKPY hash vectors, SEEKJS sealed-owner protocol, CTRL transport tests
and actual PLAYER pixels are distinct evidence surfaces. Main must bind the
script's original command/terminal exit/source/owned cleanup and retained
observations separately; pytest JUnit alone cannot close this script duty.

### D0/T27

`GOP::test_the_authored_long_gop_clip_really_has_one_keyframe` validates ffprobe
facts; `test_the_long_gop_clip_decodes_inside_the_budget` requests twelve windows
from that actual encoded clip, no fps inference; `test_a_sparse_twelve_chapter_window_is_refused_boundedly`
uses in-duration windows between actual PTS and requires uncovered/no frames.
`test_the_source_size_boundary_is_exact` uses a real encoded prefix with sparse
padding to 2GiB and one byte over. Exact size permits original bounded-budget
refusal, not mandatory successful huge-source decode; over refuses. Sparse
padding is not two GiB of encoded audiovisual content or acquired private media.

### D0/T28

`LEG::test_b6ad2_chapters_beyond_the_frame_count_are_not_rejected`,
`test_b6ad7_the_initial_route_does_not_regenerate_for_a_frame_citation`,
`test_b6ad7_the_repair_route_does_not_regenerate_for_a_frame_citation`, legacy
cache/unleased-delete tests and PROJ exact v1-byte comparison preserve specific
old paths. They do not demonstrate the complete seed/OCR/vision/ASR suite,
eight-request Provider budget, sentinel/denominator, zero-upload accounting,
thresholds or old message bytes. Full legacy evidence remains main's terminal
gate/JUnit crosswalk responsibility; no whole-suite inference is made here.

## Parameter Navigation Details

These source sets disambiguate the abbreviated mappings above; they are not
collected node IDs or execution totals.

- SRC:20 `INVALID_TIMES` is the literal list used by
  `SRC::test_source_timestamps_are_never_normalized` at :47, crossed only with
  position [created,expires]: fractional six digits, February 30, nonleap
  February 29, hour 24, second 60, +00:00, +08:00, fractional two digits,
  absent fraction, lowercase z, trailing LF, leading space, year 0000. Concrete
  control instants are `2030-01-02T03:04:05.123Z` and
  `2030-01-03T03:04:05.123Z`. Receipt mutation lists are at SRC:77 onward;
  those are independent from the decode-to-commit pairs at SRC:320.
- AUDIO:349 extraction field/value set: source_identity ->
  `portal:bilibili:BV11other:41828944992:p1`, acquisition_record_id ->
  `mar_`+32 `f`, source_media_sha256 -> 64 `0`, cache_entry_generation ->
  `11111111-2222-4333-8444-555555555555`, audio_output_sha256 -> 64 `0`.
  AUDIO:365 consumption set: task_id -> `media_task_`+32 `f`, source_identity ->
  same foreign identity, acquisition_record_id -> `mar_`+32 `f`, source_sha256
  and staged_sha256 -> 64 `0`, byte_length -> 0. AUDIO:441 finalized context
  set: acquisition_record_id -> `mar_`+32 `f`, dependency_generation ->
  `depgen_`+64 `f`, consent_revision -> 2. None is a Cartesian product of
  substitutions. Each maps to its exact declaration in MAPPING-03.
- PHASE:148 tuple fields are mode,probe_ms,chapter_ms,total_ms,reserve_ms:
  (probe,100,30000,10000,100), (chapter,10000,100,10000,100),
  (reopen,10000,100,10000,100), (invalid,10000,30000,10000,100),
  (probe,10000,30000,1000,200), (probe,10000,30000,120000,5000),
  (chapter,10000,30000,120000,5000). These drive
  `PHASE::test_actual_native_block_killed_before_return_and_reaped`, whose child
  blocks in ctypes sleep and whose launch boundary is explicitly replaced.
- CLOCK:80 `test_frozen_exact_boundary_and_one_ns_over` has
  (reserve,offset,allowed) = (CLEANUP,WORK,true),
  (CLEANUP,WORK+1,false), (0,TOTAL,true), (0,TOTAL+1,false), in nanoseconds;
  TOTAL=120s, CLEANUP=5s, WORK=115s. CLOCK:98 stale-clock set is
  (started,deadline,now) = (None,None,100), (100,None,100), (100,100,100),
  (100,100+TOTAL+1,100), (100,100+TOTAL,99). Controlled time is explicit;
  it is not physical sleep/resource enforcement.

## Latest Counter Atomicity Navigation

These are refinements of original COUNTERS/OPERATION durability, not a new
public contract or an additional duty. A17 journal knowledge is distinct from
the private physical-measurement marker.

- `ATOM::test_failed_final_counter_write_cannot_attest_previous_counts_after_restart`
  (:214): actual decode is captured, source is revoked after stage, only final
  counter persist is made to fail before write, abort is allowed to succeed.
  Fresh store/service must retain previous known counter body, private marker
  false, exact attempt journal, no publication, completed cleanup.
- `ATOM::test_staged_body_and_after_stage_failure_count_worker_bytes_once_after_restart`
  (:226): staged body is verification+actual raw decoder read exactly once,
  marker true atomically with that body; later source-fence failure retains
  exact counts without doubling worker input. Fresh reopen validates durable
  binding/body/marker and unchanged attempt journal/no head.
- `ATOM::test_lost_final_counter_persist_response_drops_certainty_but_retains_body_after_restart`
  (:243): interceptor forwards original kwargs, original body+marker transaction
  commits then raises as lost response; abort drops certainty to false while
  preserving actual durable body and journal through fresh reopen.
- `LIFE::test_real_success_reply_with_unknown_measurements_cannot_publish`
  captures actual successful PNG decode then replaces only
  `outcome.counters_complete=False`; it must refuse without head, retain work
  and clean ownership. It is not an invented decoder success or a new receipt
  field. Successful actual publication's private marker is separately checked
  by `LIFE::test_the_commit_publishes_when_the_identity_is_unchanged`.

Production targets are stage transition body+flag in one SQL transaction,
`persist_display_counters(..., measurements_complete=...)` atomic body+flag,
failure merge of actual raw bytes only once, and conservative abort after
uncertain persist. Controlled final-persist failures surround actual measured
decode; they do not prove storage hardware power-loss semantics.

## Remaining Crosswalk Work

This is navigation for original `remainingGaps`, not a new requirement matrix.
Concrete assertions not located in the mapped declarations are: missing-local-
reference failure; service-decode expiry/LRU deletion-ACK variants; combined
original local-import eight-seed/>8-chapter early-delete/new-display-refusal;
terminal-outline task-cancel route; authenticated concurrent PNG response vs
delete/revoke barrier; encoded equal-PTS same/different pixels and nonzero video
sectionOffset; actual transform-library drift mutation; actual CPU exhaustion.
These statements are bounded to inspected files, not claims that no test
anywhere in the repository could supply the assertion.

Other limitations above are **partial scope**, not established production bugs:
representative exact rational/window/manifest/resource mutations, shared-lineage
SDR oracle, fixture-negative vs actual positive capture, direct consent mutation,
and incomplete security-header/state-table enumeration. Main should first
crosswalk existing exact assertions before deciding any original duty needs work.

Main's next action is terminal serial gate/source binding and exact per-case
JUnit crosswalk, plus separately retained Node/script receipts. This document
cannot establish that a running gate finished, change any duty status, certify
the candidate, or serve as fresh independent I1. Stage B/B-6 and downstream
product/human gates remain outside this contributor handoff.

Main's reported nonterminal failure observations do not authorize edits to the
frozen source inventory: the RACE crash boundary `commit` has an old counter
oracle requiring separate retention reconciliation, and LIFE's two-process
capacity fixture above needs actual authored encoded media, not relaxed
provenance. Its intended invariant remains two independent children plus the
barrier, exactly one reservation, one quota 507 and no refused task slot.
Main owns terminal verification and subsequent repair. No result is imported
for any other declaration, including the service-revocation phase cases.

## Correction: T10 Cancellation Route

Appended 2026-11-06 after normative re-reading and main's report of independent
Helm interpretation. This correction controls the earlier D0/T10 and remaining-
crosswalk references to a "terminal-outline task-cancel route": those references
must mean authenticated cancellation of the display operation on an already
terminal task, **not** a requirement to change legacy outline-task POST.

D1 `design/gc-b6ae-d1-contract-freeze/01-security-and-integration.md:80-82`
requires separate display cancellation; D0
`design/gc-b6ae-chapter-representations/01-contracts.md:316` assigns this
operation an independent cancellation owner. The frozen route is
`DELETE /v2/media/tasks/{taskId}/display-operations/{operationId}`. Current UI
`MediaWorkspaceShell.tsx:257` calls `cancelMediaDisplayOperation`;
`runtimeClient.ts:1456` sends that DELETE; `app.py:4275` authenticates and
delegates to existing `DisplayRepresentationService.cancel`. That owner checks
task/operation ownership and handles worker cancellation independently of the
legacy outline terminal-state shortcut.

The contributor's later read-only plan incorrectly called legacy POST's lack
of display cancellation a concrete routing gap. **That conclusion is withdrawn.**
No demonstrated contract defect follows from legacy
`POST /v1/media/outline-tasks/{taskId}/cancel` returning its existing terminal
task result without cancelling display operations. Preserve its bytes and
semantics; do not add display side effects or reinterpret `expectedRevision`.
Do not add a revision field/guard to the dedicated DELETE's frozen API.

The remaining T10 navigation is test-only: an actually `ready` terminal task
with reserved/running display, authenticated dedicated DELETE, ordered cancel-
first/commit-first outcomes, actual worker/FD cleanup, no publication when
cancellation wins, unchanged semantic bytes, permanent spent slot, and committed-
first read-only result. Existing API `test_the_operation_can_be_cancelled`
allows `committed` and does not establish those active-operation conditions.
This is an assertion-scope observation, not a test execution or closure claim.

Main explicitly withdrew the conditional `app.py` edit permission. Until an
explicit freeze release, no test/source edits or execution are authorized.
After release, contributor implementation scope is **new test modules only**
for dedicated terminal-ready display DELETE, authenticated PNG/delete-revoke
barrier, and the combined local-import duty. App/service/store writes require
a new actual counterexample and coordination with main. Original 75 duties,
contracts, permissions and independent-I1 boundary are unchanged.
