export const SOURCE_PRODUCER_STAGES = [
  "pending_proof", "mapping_finalization", "callback_dispatch",
  "qualification", "write_completion",
];
export const SOURCE_PRODUCER_OUTCOMES = new Set(["reached", "refused", "unreached"]);
// The refusal vocabulary of EVERY stage: a stage may only carry a refusal of
// its own vocabulary.
export const SOURCE_PRODUCER_STAGE_REFUSALS = {
  pending_proof: new Set([
    "none", "pending_proof_missing", "pending_proof_context_mismatch",
    "pending_proof_cache_entry_mismatch", "pending_proof_selected_representations_missing",
    "pending_proof_unexpected_error",
    "pending_proof_context_unavailable", "pending_proof_lineage_absent",
    "pending_proof_identity_unavailable",
    "pending_proof_cache_entry_absent", "pending_proof_observation_absent",
    "pending_proof_observation_source_mismatch",
    "pending_proof_observation_postprocessor_absent",
    "pending_proof_observation_invalid",
    "pending_proof_observation_transform_unproved",
    "pending_proof_observation_budget_exhausted",
  ]),
  mapping_finalization: new Set(["none", "mapping_proof_failed", "mapping_receipt_not_bound"]),
  callback_dispatch: new Set([
    "none", "callback_not_configured", "callback_no_acquisition_context",
    "callback_no_cache_entry", "callback_no_cache_provenance", "callback_unexpected_error",
  ]),
  qualification: new Set([
    "none", "qualification_observations_mismatch", "qualification_mapping_receipt_rejected",
    "qualification_source_authority_mismatch", "qualification_acquisition_context_mismatch",
    "qualification_authority_route", "qualification_authority_identity",
    "qualification_authority_adapter", "qualification_authority_missing",
    "qualification_authority_task", "qualification_authority_source",
    "qualification_authority_consent", "qualification_authority_state",
    "qualification_dependency_generation_mismatch", "qualification_cache_entry_mismatch",
    "qualification_provenance_mismatch", "qualification_audio_extraction_mismatch",
    "qualification_unexpected_error",
  ]),
  write_completion: new Set([
    "none", "write_local_route_refused", "write_contract_rejected",
    "write_lifetime_rejected", "write_failed", "write_mapping_failed",
  ]),
};

const CURRENT_MAPPING_REFUSALS = new Set([
  "mapping_artifact_unavailable", "mapping_cache_binding_failed",
  "mapping_proof_time_exhausted", "mapping_proof_size_exhausted", "mapping_proof_invalid_state",
]);

export function sourceProducerStageRefusalAllowed(stage, refusal, { current = false } = {}) {
  if (!Object.hasOwn(SOURCE_PRODUCER_STAGE_REFUSALS, stage)) return false;
  return SOURCE_PRODUCER_STAGE_REFUSALS[stage].has(refusal)
    || (current && stage === "mapping_finalization" && CURRENT_MAPPING_REFUSALS.has(refusal));
}
