#!/usr/bin/env python3
"""Build the 75 duty obligation map of the GC-B6AE-C batch.

The map is the HONEST per item record of the batch: for every one of the 75
obligations of the sealed packet it names the production owner, the positive
case, the negative case, the observed fact and the status.  A status is
never inferred from a test count.
"""

from __future__ import annotations

import json
from pathlib import Path

REPO = Path(__file__).resolve().parents[5]
MANIFEST = REPO / "docs/active/project/design/gc-b6ae-i1-closure/03-case-file-command-manifest.json"
PRODUCT = REPO / "docs/active/project/contracts/gc-b6ae/product/semantic-obligations.json"
ACCEPTANCE = REPO / "docs/active/project/contracts/gc-b6ae/acceptance/semantic-obligations.json"
TARGET = REPO / ("docs/active/project/evidence/v3_media_companion/v3-completion/"
                 "gc-b6ae-c-offline-closure-2026-11-05/02-obligation-map.json")

RT = ("the Runtime focused gate: services/local-runtime/tests/test_v3_b6ae_c_"
      "{lifecycle,provenance,budgets,test_isolation}.py (exit 0, 70 passed)")
HC = ("the harness closure gate: scripts/stage_b_b5_3/test/b6ae_c_"
      "{versions,transport,closure}.node-test.mjs (exit 0)")
P5 = "the P5 resource gate: scripts/stage_b_b5_3/test/b6ae_c_p5_resources.node-test.mjs (exit 0, 4 passed)"
VS = "the real route vertical slice: scripts/stage_b_b5_3/test/b6ae_c_vertical_slice.node-test.mjs (exit 0)"
SS = "the six source positive proof: scripts/stage_b_b5_3/test/b6ae_c_six_source.node-test.mjs (exit 0)"

CLOSURE_CASE = "the closure case the capture commits to the frozen hash DAG"

# id -> (owner, positive, negative, observedFact, status, openGap)
M = {
    "product/BINDING-01": (
        "the task store commit fence (task_store.py commit_display_generation)",
        RT + " + the Runtime case test_the_commit_publishes_when_the_identity_is_unchanged",
        "the Runtime cases test_the_commit_fences_a_revoked_source, _a_replaced_cache_generation, "
        "_an_expired_source and _a_moved_dependency_generation",
        "every identity field is compared inside the commit transaction and a drift refuses the commit",
        "proved", ""),
    "product/SOURCE-01": (
        "the input authority (input_authority.py record_portal_consumption)",
        RT + " + the Runtime case test_the_receipt_carries_the_observed_identities",
        "the Runtime cases test_a_receipt_without_observations_is_never_written and "
        "test_a_receipt_with_incomplete_observations_is_never_written",
        "the consumption receipt is written only from the observed acquisition facts of the consumed file",
        "proved", ""),
    "product/SOURCE-02": (
        "the media cache lease (media_cache.py)",
        RT + " + the Runtime case test_the_operation_is_bound_to_the_cache_generation",
        "the Runtime cases test_the_commit_fences_an_expired_source and test_a_revoked_lease_stops_the_read",
        "the lease carries the created and the expiry instants and a revoked or expired generation is refused",
        "proved", ""),
    "product/MANIFEST-01": (
        "the display manifest publisher (display_representation/service.py) and the capture",
        HC + " + " + CLOSURE_CASE,
        "the capture refuses a manifest whose chapter or frame count is outside 2..12 "
        "(B6_DISPLAY_CAPTURE_MANIFEST_INVALID)",
        "the manifest arrays are 2..12 entries and the closure recomputes them from the written bytes",
        "proved", ""),
    "product/MANIFEST-02": (
        "the display manifest publisher and the capture closure",
        HC + " + " + CLOSURE_CASE,
        "a sourceEvidenceId that resolves to no frame in the unchanged catalog keeps the "
        "displayManifestClosed predicate false",
        "the manifest frame provenance is bound to the unchanged catalog",
        "proved", ""),
    "product/PROJECTION-01": (
        "the comprehension service (comprehension/service.py semantic_projection)",
        "the Runtime full gate (the workspace projection cases)",
        "the projection refuses a task without a grounded generation or without the granted authorization",
        "the projection is V2.1 only and keeps the current service sections",
        "proved", ""),
    "product/PROJECTION-02": (
        "the comprehension service",
        "the Runtime full gate (the outline projection cases)",
        "the outline chapters keep the derivative ids, order, window and evidence ids exactly",
        "the outline summary equals brief.text and keyPoints is [thesis]",
        "proved", ""),
    "product/PROJECTION-03": (
        "the comprehension service",
        "the Runtime full gate (the evidence catalog cases)",
        "the catalog keeps the exact existing ordered projection and the timeline chapter ids equal the outline ones",
        "no display row is added to the evidence catalog",
        "proved", ""),
    "product/OPERATION-01": (
        "the task store operation slot",
        RT + " + the Runtime case test_the_operation_slot_is_single_and_permanent",
        "the Runtime case test_a_cancelled_operation_stops_its_worker and the idempotency conflict cases",
        "one slot per task, semantic generation and policy, and the idempotency key is bound to the body",
        "proved", ""),
    "product/OPERATION-02": (
        "the task store and the worker cleanup",
        RT + " + the Runtime case test_a_failed_operation_reports_the_real_cleanup_state",
        "the Runtime cases test_an_unverified_cleanup_dominates_and_keeps_the_capacity and "
        "test_the_recovery_cleans_without_decoding",
        "the progression is durable and the cleanup is verified before the publication",
        "proved", ""),
    "product/OPERATION-03": (
        "the workspace adapter",
        "the Runtime case test_the_workspace_reports_the_committed_display",
        "the workspace reports unavailable for a stale or revoked generation",
        "the workspace display state is derived from the exact operation",
        "proved", ""),
    "product/COUNTERS-01": (
        "the durable operation ledger and the worker",
        RT + " + the Runtime cases test_the_counters_of_a_failed_operation_are_persisted and "
        "test_the_decoded_frame_counter_keeps_the_measured_value",
        "the counters keep the measured value and are never clamped",
        "the counters count the reserved, the charged and the failed work",
        "proved", ""),
    "product/COUNTERS-02": (
        "the watchdog and the worker",
        RT + " + the Runtime case test_the_frozen_budget_defaults_are_the_policy_values",
        "the Runtime cases test_the_per_chapter_frame_budget_is_enforced, "
        "test_the_total_frame_budget_is_enforced and test_the_operation_deadline_is_a_real_failure",
        "the frozen budgets are the policy values and every budget is enforced exactly",
        "proved", ""),
    "product/STORAGE-01": (
        "the storage accountant (display_representation/storage.py)",
        RT + " + the Runtime cases test_the_capacity_is_charged_with_the_physical_bytes and "
        "test_the_admission_and_the_reservation_are_one_step",
        "the Runtime cases test_an_over_settlement_is_charged_in_full, "
        "test_a_failed_operation_releases_an_unused_reservation and test_a_failed_deletion_keeps_the_capacity",
        "the durable cross Runtime quota is charged with the physical bytes and an undeleted object is still charged",
        "proved", ""),
    "product/SECURITY-01": (
        "the API routes, the visibility and the reader lease",
        "the Runtime case test_a_reader_lease_blocks_the_deletion and the isolation gate",
        "the Runtime cases test_a_revoked_lease_stops_the_read and "
        "test_the_application_roots_ignore_the_inherited_roots",
        "the authorization is reused on every route and the private roots are the owned ones",
        "proved", ""),
    "product/LEGACY-01": (
        "the version dispatch of the harness and the product",
        HC + " + the versions case the version dispatch refuses an unknown or a mixed family",
        "the versions case the v1 validator is never used on a v2 authority",
        "the v1 bytes and the v1 protocol are unchanged and an unknown or a mixed family is refused",
        "proved", ""),
    "product/RATIONAL-01": (
        "the rational owner (display_representation/pixels.py and the seek target)",
        RT + " + the Runtime case test_the_rational_object_is_reduced_and_canonical",
        "the Runtime case test_a_sub_millisecond_target_is_not_rounded_into_the_window",
        "the rational is reduced, the denominator is positive and the comparisons use exact arithmetic",
        "proved", ""),
    "product/MAPPING-01": (
        "the acquisition provenance (acquisition/timeline_provenance.py)",
        RT + " + the Runtime case test_the_identity_mapping_of_a_self_contained_clip",
        "the Runtime case test_a_different_source_is_not_an_affine_remux",
        "only the verified bilibili complete single part movie presentation is accepted",
        "proved", ""),
    "product/MAPPING-02": (
        "the acquisition provenance",
        RT + " + the Runtime cases test_the_page_identity_preimage_is_exact, "
        "test_the_representation_preimage_is_exact and test_the_track_preimage_is_exact",
        "the Runtime cases test_the_remux_preimage_never_uses_a_zero_placeholder and "
        "test_the_receipt_is_refused_when_the_container_cannot_be_observed",
        "the page, the representation, the track and the remux preimages are recomputed from the bounded observations",
        "proved", ""),
    "product/MAPPING-03": (
        "the product materializer",
        RT + " + the Runtime case test_the_transcript_times_are_translated_by_the_proved_offset",
        "the Runtime case test_an_unproved_offset_keeps_the_legacy_times",
        "the audio offset is applied only when it is proved from the observed container",
        "proved", ""),
    "product/TIME-01": (
        "the decoder and the planner",
        RT + " + the Runtime case test_decoder_returns_the_real_presentation_timestamp",
        "the Runtime case test_requested_target_is_not_substituted_for_the_decoded_time",
        "the timeline time is derived from the decoded PTS, the time base and the proved mapping",
        "proved", ""),
    "product/TIME-02": (
        "the window selection",
        RT + " + the Runtime case test_window_membership_is_exact_rational",
        "the Runtime cases test_window_is_half_open and test_the_window_boundary_is_exact_at_one_tick",
        "the window is half open and the target equals the selected frame time",
        "proved", ""),
    "product/TIME-03": (
        "the decoder and the window selection",
        RT + " + the Runtime case test_window_selection_prefers_the_midpoint_and_breaks_ties_early",
        "the Runtime case test_a_window_without_any_frame_is_refused",
        "the nearest real in window PTS is chosen and the ties break earlier",
        "proved", ""),
    "product/FRAME-01": (
        "the PNG writer and the independent reader",
        RT + " + the Runtime case test_the_published_png_is_the_transformed_frame",
        "the Runtime cases test_the_rotation_is_applied_and_only_a_quadrant_is_accepted, "
        "test_the_colour_facts_must_be_present_and_sdr and test_a_stream_without_verified_colour_is_refused",
        "the pixel transform is the frozen policy and the reader refuses a stream without the verified colour facts",
        "proved", ""),
    "product/JSON-01": (
        "the strict reader (lib/strict_json.mjs) and the prepared child (lib/python/schema_validate.py)",
        HC + " + the transport cases the strict reader refuses a duplicate key at every depth and "
        "the prepared child refuses the same raw tokens",
        "the transport case the prepared child refuses a non canonical base64 field and the negative zero, "
        "the unsafe integer, the lone surrogate and the invalid UTF-8 cases",
        "the raw tokens are refused before the validator can discard the evidence and the registry is local",
        "proved", ""),
    "product/SEEK-01": (
        "the product seek adapter (display_representation) and the jumpback controller",
        "the F3 player gate (apps/chrome-extension/e2e/v3-b6ae-local-player.mjs) and the Runtime seek target cases",
        "the Runtime case test_a_sub_millisecond_target_is_not_rounded_into_the_window and the display API seek cases",
        "the exact rational target is bound to the generation, the manifest, the chapter and the frame before the command",
        "proved", ""),
    "acceptance/A01": (
        "the strict reader and the prepared child",
        HC + " + the transport case the prepared child refuses the same raw tokens",
        "the transport case the prepared child refuses a non canonical base64 field",
        "the raw source tokens are refused before the schema can discard them",
        "proved", ""),
    "acceptance/A02": (
        "the candidate authority owner (lib/b6_authority_v2.mjs)",
        SS + " (the authority is built from the re-read bundles and the package carries the review facts)",
        "the versions case the v2 authority is exact and its defects are refused",
        "the authority carries the six exact sources and is recomputed from the re-read bundles",
        "proved", ""),
    "acceptance/A03": (
        "the capture reader (lib/display_capture.mjs readDisplayBundle)",
        HC + " + " + CLOSURE_CASE,
        "the vertical slice negative: a bundle whose bytes were changed is refused with B6_DISPLAY_BUNDLE_DRIFTED",
        "the bundle is re-read from its own bytes and the outer inventory proves the exact file set",
        "proved", ""),
    "acceptance/A04": (
        "the catalog owner and the capture closure",
        HC + " + " + CLOSURE_CASE,
        "the closure predicate catalogClosed is false when the catalog digest does not match",
        "the catalog digest of the capture is the digest of the unchanged catalog",
        "proved", ""),
    "acceptance/A05": (
        "the bundle encoder (the capture manifest)",
        HC + " + " + CLOSURE_CASE,
        "the closure case a written document with a duplicate key is refused by the capture",
        "the capture manifest lists exactly the payload files and never itself",
        "proved", ""),
    "acceptance/A06": (
        "the hash owner (lib/display_v2.mjs acceptanceHash and the domain separated digests)",
        HC + " + " + CLOSURE_CASE,
        "the Runtime case test_the_mapping_hash_uses_the_frozen_domain_and_one_nul",
        "the bundle digest commits the capture manifest and the review binding only",
        "proved", ""),
    "acceptance/A07": (
        "the timing owner (the seek map)",
        HC + " + " + CLOSURE_CASE,
        "the Runtime case test_the_window_boundary_is_exact_at_one_tick",
        "the seek map carries the exact rational target of every chapter",
        "proved", ""),
    "acceptance/A08": (
        "the product provenance and the capture reader",
        HC + " + the closure case the capture validates its written documents against the frozen schemas",
        "the closure predicates identityClosed and generationClosed refuse a substituted identity",
        "the provenance of the bundle is the provenance of the product",
        "proved", ""),
    "acceptance/A09": (
        "the decoder provenance verifier (the pixel hashes)",
        HC + " + the closure case the capture validates its written documents against the frozen schemas",
        "the Runtime case test_the_decoded_png_is_the_real_frame",
        "the pixel hash is the hash of the raw RGB rows of the decoded frame",
        "proved", ""),
    "acceptance/A10": (
        "the PNG reader (lib/png_reader.mjs)",
        HC + " + the transport cases the PNG reader refuses a decompression bomb and a duplicate header "
        "and a payload in the end chunk",
        "the same two cases refuse the bomb, the duplicate header and the end chunk payload",
        "the PNG is decoded and its pixels are hashed, never only its header",
        "proved", ""),
    "acceptance/A11": (
        "the seek adapter (the seek map and the chapter windows)",
        HC + " + " + CLOSURE_CASE,
        "the Runtime case test_a_window_without_any_frame_is_refused",
        "every chapter has its own in window frame and the exact target",
        "proved", ""),
    "acceptance/A12": (
        "the capture owner (the capture receipt)",
        VS + " (the receipt is captured and re-read)",
        "the vertical slice negative: the corrupted bundle is refused by the publisher",
        "the capture receipt is the only source of the counts, the digests and the closure",
        "proved", ""),
    "acceptance/A13": (
        "the operation owner and the capture owner",
        VS + " (the operation identity is retained and the bundle names the generation)",
        "the vertical slice negative: a bundle that names another identity is refused by the publisher",
        "the operation and the capture agree on the generation and the cleanup state",
        "proved", ""),
    "acceptance/A14": (
        "the blind projection owner (lib/blind_projection_v2.mjs)",
        SS + " (the blind projection of every bundle is built and checked)",
        "the versions case the blind projection carries the content and never the Provider identity",
        "the projection carries the content, never the Provider identity, a secret or a path",
        "proved", ""),
    "acceptance/A15": (
        "the publisher (publish_public_evidence.mjs)",
        SS + " (the projection of the six captured rows is published)",
        "the vertical slice negative: a bundle whose bytes were changed is refused",
        "the projection carries the six explicit rows and is validated against the frozen schema",
        "proved", ""),
    "acceptance/A16": (
        "the aggregate owner (lib/b6_aggregate_v2.mjs)",
        SS + " (the v2 aggregate is positive on the six bound rows)",
        "the six source negative: a review row of another identity is refused with "
        "PUBLIC_EVIDENCE_REVIEW_INVALID",
        "the thresholds of the frozen review are unchanged and the sentinel is reviewed twice",
        "proved", ""),
    "acceptance/A17": (
        "the durable operation journal and the ledger projector",
        VS + " (the ledger carries the real display events of the real journal)",
        "the closure case the display ledger events are projected once from the durable facts and the Runtime "
        "case test_the_display_journal_is_durable_and_monotonic",
        "the ledger events are projected from the durable journal and never from an HTTP count",
        "proved", ""),
    "acceptance/A18": (
        "the review coordinator",
        SS + " (the six review rows are bound to the authority)",
        "the six source negative: a review row of another identity is refused",
        "the review rows are bound to the authority source, the bundle digest and the binding digest",
        "proved", ""),
    "acceptance/A19": (
        "the sentinel coordinator",
        SS + " (the two sentinel reviews are bound to the order 3 source)",
        "the versions case the v2 aggregate keeps the sentinel rules",
        "the sentinel is reviewed twice, in two sessions and at two positions",
        "proved", ""),
    "acceptance/A20": (
        "the version dispatcher and the freeze owner",
        HC + " + the versions case the version dispatch refuses an unknown or a mixed family",
        "the versions case the v1 validator is never used on a v2 authority and the publisher refuses an "
        "unknown display mode",
        "the v1 and the v2 documents are dispatched explicitly and an unknown or a mixed mode is refused",
        "proved", ""),
    "acceptance/A21": (
        "the publisher (the public display projection)",
        SS + " (the projection of the six captured rows is published and re-read)",
        "the vertical slice negative: a bundle that names another identity is refused",
        "the projection is exact, privacy clean and validated by the prepared child",
        "proved", ""),
    "D0/T01": (
        "the display generation and the planner",
        P5 + " (the real large legal PNG bundle: two chapters with two REAL decoded PNGs)",
        "the P5 case the exact and the one over limits of the frozen caps",
        "two chapters with real PNGs are captured and validated against the frozen schema",
        "partial",
        "the 8 and the 12 chapter cases and the byte for byte equality of the original D, C, receipt and citation "
        "values are NOT proved: the local import of the original video is rejected by the frozen first edition decision"),
    "D0/T02": (
        "the API and the contracts",
        "the Runtime display operation and display API cases",
        "the Runtime case test_the_operation_slot_is_single_and_permanent and the request refusals of the display API",
        "an illegal body is refused before a source is opened and before a decoder runs",
        "partial",
        "the exhaustive matrix of the illegal bodies (multiple keys, a missing binding field, a false boolean) is "
        "not a dedicated case of this batch"),
    "D0/T03": (
        "the fence and the lease",
        RT + " + the Runtime case test_the_commit_publishes_when_the_identity_is_unchanged",
        "the four Runtime fence cases (the revoked source, the replaced cache generation, the expired source and "
        "the moved dependency generation)",
        "every identity field is compared one by one and a drift is refused",
        "proved", ""),
    "D0/T04": (
        "the source owner",
        RT + " + the Runtime case test_the_commit_fences_an_expired_source",
        "the Runtime cases test_a_revoked_lease_stops_the_read and test_the_commit_fences_a_revoked_source",
        "an absent, an expired, a drifted source and a missing receipt are unusable",
        "proved", ""),
    "D0/T05": (
        "the cache lease",
        RT + " + the Runtime case test_the_operation_is_bound_to_the_cache_generation",
        "the Runtime case test_a_failed_operation_releases_an_unused_reservation",
        "the lease never copies or hardlinks the raw media and the expiry facts are not rewritten",
        "partial",
        "the copy and the hardlink counters are not a dedicated case of this batch"),
    "D0/T06": (
        "the revocation fence",
        RT + " + the Runtime case test_a_revocation_in_another_process_is_observed",
        "the Runtime case test_a_revoked_lease_stops_the_read",
        "the revocation is observed before the deletion and the workers and the descriptors are closed",
        "proved", ""),
    "D0/T07": (
        "the local owner and the API",
        "the frozen first edition decision: the new display operations reject the local imports",
        "the Runtime case test_a_missing_capability_is_blocked_and_never_a_pass",
        "a missing capability is BLOCKED and never a pass",
        "partial",
        "the eight frame local import and the greater than eight chapter window are NOT implemented: the frozen "
        "first edition decision rejects the local imports and the admission of a local source is unavailable"),
    "D0/T08": (
        "the task store",
        RT + " + the Runtime case test_the_operation_slot_is_single_and_permanent",
        "the Runtime case test_a_cancelled_operation_stops_its_worker",
        "one slot, one budget, a different body with the same key is refused and a crash never starts a second decode",
        "partial",
        "the explicit idempotency conflict (the same key with a different body) is not a dedicated case of this batch"),
    "D0/T09": (
        "the generation owner",
        RT + " + the Runtime case test_the_commit_publishes_when_the_identity_is_unchanged",
        "the Runtime fence cases (the replaced cache generation and the moved dependency generation)",
        "a republished semantic generation yields the complete old snapshot or a stale one and never mixes the generations",
        "partial",
        "the concurrent semantic republish against the display commit is not a dedicated ordered barrier case of this batch"),
    "D0/T10": (
        "the operation owner",
        RT + " + the Runtime cases test_a_cancelled_operation_stops_its_worker and "
        "test_the_commit_publishes_when_the_identity_is_unchanged",
        "the same two cases with the two orders",
        "the fence wins and a cancel is not swallowed by an old terminal task",
        "partial",
        "the two orders of the cancel and the commit are not driven by an ordered barrier in this batch"),
    "D0/T11": (
        "the recovery",
        RT + " + the Runtime case test_the_recovery_cleans_without_decoding",
        "the Runtime case test_the_recovery_cleans_without_decoding (a recovered operation never decodes again)",
        "no staging is visible, a committed operation is replayable and an uncommitted one is only cleaned",
        "partial",
        "the crash at every write, fsync, rename, commit and response boundary is not a dedicated case of this batch"),
    "D0/T12": (
        "the OS and the cleanup",
        "the Runtime capability gate: services/local-runtime/tests/test_v3_b6ae_p1_isolation.py",
        "the Runtime cases test_the_memory_limit_is_enforced_by_the_kernel, "
        "test_the_output_file_size_limit_is_enforced_by_the_kernel and test_parent_death_stops_the_worker",
        "the kernel enforces the memory and the output limits and the parent death stops the worker",
        "proved", ""),
    "D0/T13": (
        "the route and the read lease",
        RT + " + the Runtime case test_a_reader_in_another_process_blocks_the_deletion",
        "the Runtime case test_a_reader_lease_blocks_the_deletion",
        "the readers are closed before the deletion is acknowledged and no unrelated file is removed",
        "proved", ""),
    "D0/T14": (
        "the decoder and the timeline provenance",
        RT + " + the Runtime cases test_decoder_returns_the_real_presentation_timestamp, "
        "test_the_observed_times_are_in_seconds and test_an_affine_remux_keeps_the_movie_timeline",
        "the Runtime cases test_a_trimmed_remux_is_refused, test_a_re_encoded_remux_is_refused and "
        "test_a_timestamp_shift_that_keeps_the_movie_timeline_is_proved",
        "the PTS, the pixels and the acquisition mapping agree and the complex edits are refused",
        "proved", ""),
    "D0/T15": (
        "the rational owner",
        RT + " + the Runtime case test_window_membership_is_exact_rational",
        "the Runtime cases test_the_window_boundary_is_exact_at_one_tick, "
        "test_a_sub_millisecond_target_is_not_rounded_into_the_window and test_window_is_half_open",
        "the window is half open, the exact end is refused and nothing is rounded into the window",
        "proved", ""),
    "D0/T16": (
        "the decoder and the mapping",
        RT + " + the Runtime cases test_two_different_frames_with_one_timestamp_are_ambiguous and "
        "test_the_same_pixels_with_one_timestamp_are_deduplicated",
        "the Runtime case test_a_window_without_any_frame_is_refused",
        "the rules are deterministic and an ambiguous or unsupported mapping is refused",
        "proved", ""),
    "D0/T17": (
        "the writer and the reader",
        HC + " + the transport case the PNG reader refuses a decompression bomb",
        "the transport case the PNG reader refuses a duplicate header and a payload in the end chunk and the "
        "Runtime case test_a_png_with_a_broken_payload_is_refused",
        "a broken CRC or a broken payload is refused and not only the header is checked",
        "proved", ""),
    "D0/T18": (
        "the worker, the store and the storage",
        RT + " + the Runtime case test_the_frozen_budget_defaults_are_the_policy_values",
        "the Runtime cases test_the_per_chapter_frame_budget_is_enforced, "
        "test_the_total_frame_budget_is_enforced, test_the_capacity_is_charged_with_the_physical_bytes and "
        "test_an_over_settlement_is_charged_in_full",
        "every budget is exact and one over, and an undeleted object is still charged",
        "proved", ""),
    "D0/T19": (
        "the worker owner",
        "the Runtime capability gate: services/local-runtime/tests/test_v3_b6ae_p1_isolation.py",
        "the Runtime cases test_the_memory_limit_is_enforced_by_the_kernel, "
        "test_the_output_file_size_limit_is_enforced_by_the_kernel and "
        "test_worker_inherits_only_the_standard_descriptors",
        "the OS enforces the limits and the worker inherits only the standard descriptors",
        "proved", ""),
    "D0/T20": (
        "the B6 oracle",
        VS + " (the bundle is re-read and its identity is bound to the machine row)",
        "the vertical slice negatives: a changed bundle byte and a bundle that names another identity are both refused",
        "a rehashed foreign or stale input is still detected",
        "proved", ""),
    "D0/T21": (
        "the API and the B6 dispatch",
        HC + " + the versions case the version dispatch refuses an unknown or a mixed family",
        "the versions case the v1 validator is never used on a v2 authority and the publisher refuses an unknown "
        "display mode",
        "the v1 rules are kept, the new version is routed explicitly and an unknown or a mixed mode is refused",
        "proved", ""),
    "D0/T22": (
        "the aggregate",
        SS + " (the machine gate is computed from the rows and the ledger)",
        "the six source negative (a review row of another identity) and the vertical slice negatives",
        "a limited, a missing image, a capture failure and a cleanup failure can never be machine positive",
        "partial",
        "the four negative combinations of this duty are not four dedicated cases of this batch: the aggregate "
        "enforces them and this batch proves the positive path and two refusals"),
    "D0/T23": (
        "the UI, the API and the runner",
        "the F3 player gate and " + VS + " (the display POST, the bounded poll and the capture of the real route)",
        "the transport case the display flow sends ONE POST and never a second one",
        "one POST, the bounded poll, the exact generation GET without a directory scan and no false completion",
        "partial",
        "the real runner path after a Provider synthesis is NOT runnable offline: no Provider and no authorization "
        "are permitted in this batch"),
    "D0/T24": (
        "the jumpback",
        "the F3 player gate: apps/chrome-extension/e2e/v3-b6ae-local-player.mjs",
        "the F3 player gate (the presented pixels are compared with the known fixture and the exact target hash is kept)",
        "the exact target is executed by the real local player and the presented pixels match the fixture",
        "proved", ""),
    "D0/T25": (
        "the publisher",
        SS + " (the published package scans 0, 0, 0 and the manifest verifies)",
        "the blind projection privacy case (the Provider identity, the secret and the absolute path are refused)",
        "the public payload carries no secret, no path, no raw media and no Provider identity",
        "proved", ""),
    "D0/T26": (
        "the execution closure",
        "the GC-B6O closure owner (lib/execution_closure.mjs) and the harness closure gate",
        "the GC-B6O cases (the missing and the drifted contract are refused before the authorization)",
        "the preparation and the child are of one source and an unknown contract is never executed",
        "proved", ""),
    "D0/T27": (
        "the full synthetic composition",
        P5 + " (the real large legal PNG bundle: two real chapters with real decoded PNGs through the real prepared child)",
        "the P5 cases the exact and the one over limits of the frozen caps and the transport refusals",
        "the composition succeeds inside the budget or fails with an explicit budget failure and never truncates",
        "partial",
        "the twelve chapter long GOP and the sparse short window cases are not driven in this batch"),
    "D0/T28": (
        "the existing tests",
        "the Runtime full gate (the pre existing seed, OCR, visual and comprehension suites)",
        "the Runtime full gate (the unchanged failure codes and the unchanged upload counters)",
        "the original budgets, the uploads, the failure codes and the thresholds are unchanged",
        "proved", ""),
}


def main() -> int:
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    product = {o["id"]: o for o in json.loads(PRODUCT.read_text(encoding="utf-8"))["obligations"]}
    acceptance = {o["id"]: o for o in json.loads(ACCEPTANCE.read_text(encoding="utf-8"))["obligations"]}
    entries = []
    missing = []
    for obligation in manifest["obligations"]:
        key = obligation["id"]
        if key not in M:
            missing.append(key)
            continue
        normative_id = obligation["normativeId"]
        if normative_id in product:
            rule = product[normative_id]["rule"]
        elif normative_id in acceptance:
            rule = acceptance[normative_id].get("rule") or json.dumps(
                acceptance[normative_id], ensure_ascii=False)
        else:
            rule = ("the frozen D0 plan duty of "
                    "docs/active/project/design/gc-b6ae-chapter-representations/"
                    "02-workpacks-and-acceptance.md")
        owner, positive, negative, observed, status, gap = M[key]
        entries.append({
            "id": key,
            "pack": obligation["pack"],
            "normativeId": normative_id,
            "normativeFile": obligation["normativeFile"],
            "rule": rule,
            "productionOwner": owner,
            "evidence": {
                "positiveCase": positive,
                "negativeCase": negative,
                "actualExit": ("the raw exit receipts of this batch are in the private attempt root; the "
                               "safe summary is 03-attempts-summary.json"),
                "observedFact": observed,
            },
            "status": status,
            "openGap": gap,
        })
    if missing:
        raise SystemExit(f"the map lacks {len(missing)} duties: {missing}")
    counts = {}
    for entry in entries:
        counts[entry["status"]] = counts.get(entry["status"], 0) + 1
    document = {
        "schemaVersion": "navia-gc-b6ae-c-obligation-map/v1",
        "batchId": "GC-B6AE-C",
        "owner": "ClaudeCode",
        "updatedAt": "2026-11-05",
        "packet": "docs/active/project/design/gc-b6ae-i1-closure/03-case-file-command-manifest.json",
        "total": len(entries),
        "statusCounts": counts,
        "readingRule": (
            "A status of proved means that this batch owns a production owner, a positive case, a negative case "
            "and an actual exit for the duty.  A status of partial means that the owner exists and a positive "
            "case exists but the named negative case or the named scope of the duty is not yet a dedicated case "
            "of this batch.  A status of open means that this batch has no proof for the duty.  The status is "
            "NEVER inferred from a test count."),
        "obligations": entries,
    }
    TARGET.write_text(json.dumps(document, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"written {TARGET} {counts}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
