# Existing Duty To Actual Owner And Evidence

The nine rows below navigate existing05/06/07 obligations, not a new matrix.
Case names refer to the current snapshot03 test files, not a copied test engine.
F1/F2/F3 and full-gate scope are in01-command-results.json; source identities
and the explicit unchanged-product baseline plus test-delta decision are in02.

| Existing duty | Actual production boundary | Decisive existing cases |
| --- | --- | --- |
| R1-STABLE-OWNER | Actual coordinator acquisition, authenticated existing acquisition GET, ProducerTrace.bind_owner_tuple, runner consumer | test_spc_the_real_owner_route_binds_the_tuple_and_the_real_auth_refuses; test_spc_the_chain_reader_compares_the_actual_tuple_with_the_real_owner; Node valid producer and unavailable/foreign-owner cases |
| R1-REAL-AUTH | Actual Runtime bootstrap/session and origin validation on existing acquisition GET | test_spc_the_real_owner_route_binds_the_tuple_and_the_real_auth_refuses (actual401/403, not consumer proxy authentication) |
| R1-REVISION-DOMAIN | Stable producer tuple and unchanged outer revision checks | test_spc_the_revision_advance_does_not_invalidate_the_stable_binding |
| R1-CONSUMER-REFUSALS | Python record_is_admissible/read_producer_diagnostic and runner sanitizeSourceProducerDiagnostic | test_spc_the_python_admission_refuses_cross_stage_and_contradictory_facts; test_spc_a_malformed_or_foreign_producer_record_is_refused; Node valid producer and other-shape refusal case |
| R1-INVOCATION-CACHE | ProducerTrace one-time owner binding and actual cache acquisition owner | test_spc_the_actual_unresolved_owner_path_writes_no_record; test_spc_an_unresolved_owner_never_replaces_a_valid_record; test_spc_the_same_acquisition_cache_reuse_reaches_no_callback; test_spc_the_real_cache_owner_refuses_a_foreign_task_and_generation |
| R2-NONINTERFERENCE | Actual downloader malformed-context boundary; separately, MediaInputAuthority.record_source_consumption source-document recording failure | test_spc_a_malformed_context_never_changes_the_legacy_outcome; test_spc_the_atomic_write_failure_and_the_never_reached_writer_are_distinguishable (direct source writer, not ProducerTrace.persist) |
| R3-PARTIAL-WRITES | MediaInputAuthority.record_source_consumption source-document first write and mapping second write; these fault cases call that production owner directly, not a full downloader fault execution | test_spc_the_mapping_write_failure_is_observed_and_the_document_survives; test_spc_the_atomic_write_failure_and_the_never_reached_writer_are_distinguishable; full downloader composition is separate cold-chain evidence |
| R4-OWNED-WRITER | ProducerTrace.persist path/ancestor admission and atomic persistence | test_spc_the_cold_creation_of_a_fresh_task_directory_still_works; corrected test_spc_a_linked_ancestor_refuses_the_write_and_changes_nothing (admissible same trace, actual link refusal, owned link removal, actual persist/reread positive) |
| R5-CAUSAL-PROGRESSIVE | Actual progressive acquisition, source-publication proof and independent workspace consumer | test_spc_the_single_container_positive_is_open_and_its_actual_negative_is_recorded (actual first refusal only; T2 positive remains OPEN); cold separate audio/video route is a separate capability |

The R4 correction intentionally distinguishes malformed-task admission refusal
from a real filesystem-boundary refusal. Neither constructor rejection nor a
seeded head/proof substitutes for the claimed actual chain. No historical
candidate cause is inferred from these synthetic observations.
