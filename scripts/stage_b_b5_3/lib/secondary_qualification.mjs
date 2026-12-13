import { SOURCE_PRODUCER_STAGES, SOURCE_PRODUCER_OUTCOMES, sourceProducerStageRefusalAllowed } from "./source_producer_stages.mjs";
import { assertNoKnownPreviewSourceRefusal } from "./human_preview.mjs";
import { sanitizeProducerObservation } from "./source_observation.mjs";

const taskPattern = /^media_task_[0-9a-f]{32}$/;
const bindingKeys = ["taskIdMatched", "sourceIdentityMatched", "acquisitionMatched"];

export function projectSourceProducerDiagnostic(diagnostic, { historical = false } = {}) {
  let safe = null;
  if (diagnostic?.schemaVersion === "navia-media-source-producer-diagnostic/v6"
      && bindingKeys.every(key => diagnostic.binding?.[key] === true)
      && SOURCE_PRODUCER_STAGES.every(stage => {
        const fact = diagnostic.stages?.[stage];
        return SOURCE_PRODUCER_OUTCOMES.has(fact?.outcome)
          && sourceProducerStageRefusalAllowed(stage, fact.refusal, { current: !historical })
          && (fact.outcome === "refused" ? fact.refusal !== "none" : fact.refusal === "none");
      })) {
    safe = { schemaVersion: diagnostic.schemaVersion,
      binding: Object.fromEntries(bindingKeys.map(key => [key, true])),
      stages: Object.fromEntries(SOURCE_PRODUCER_STAGES.map(stage => [stage,
        { outcome: diagnostic.stages[stage].outcome, refusal: diagnostic.stages[stage].refusal }])) };
  }
  let observationAvailability = "unavailable";
  if (!historical && safe) {
    if (!Object.hasOwn(diagnostic, "observation")) observationAvailability = "missing";
    else {
      const observation = sanitizeProducerObservation(diagnostic.observation, diagnostic.schemaVersion);
      observationAvailability = observation === null ? "invalid" : "valid";
      safe.observation = observation;
    }
  }
  return { diagnostic: safe, observationAvailability };
}

function qualify({ runId, taskId, diagnostic }, historical = false) {
  if (typeof runId !== "string" || !runId || !taskPattern.test(taskId)) throw new Error("secondary binding unavailable");
  const { diagnostic: safe, observationAvailability } = projectSourceProducerDiagnostic(diagnostic, { historical });
  let qualified = false;
  try { assertNoKnownPreviewSourceRefusal(safe, { requireQualified: true }); qualified = true; } catch { /* Refusal is recorded below. */ }
  if (!historical && observationAvailability !== "valid") qualified = false;
  return { schemaVersion: historical ? "navia-secondary-source-qualification/v1" : "navia-secondary-source-qualification/v2",
    runId, order: "6", bvid: "BV1qM9fB8Eb2", taskId,
    availability: safe && (historical || observationAvailability === "valid") ? "valid" : "unavailable", qualified,
    ...(historical ? {} : { observationAvailability }),
    failureCode: qualified ? null : "B6_DISPLAY_SOURCE_UNAVAILABLE", diagnostic: safe };
}

export function secondaryQualification(binding) { return qualify(binding); }

export function isSecondaryProducerRefusal(value) {
  return value && typeof value === "object" && !Array.isArray(value)
    && Object.keys(value).sort().join(",") === "outcome,refusal,stage"
    && SOURCE_PRODUCER_STAGES.includes(value.stage)
    && (value.outcome === "unreached" && value.refusal === null
      || value.outcome === "refused" && typeof value.refusal === "string" && value.refusal !== "none"
        && sourceProducerStageRefusalAllowed(value.stage, value.refusal, { current: true }));
}

// The receipt reader must bind the task to the secondary attempt before this
// projection is published. An observation is not itself a qualification.
export function projectSecondaryProducerRefusal(qualification) {
  if (qualification?.schemaVersion !== "navia-secondary-source-qualification/v2"
      || qualification.qualified !== false || qualification.observationAvailability !== "valid") return null;
  const { diagnostic, observationAvailability } = projectSourceProducerDiagnostic(qualification.diagnostic);
  if (!diagnostic || observationAvailability !== "valid") return null;
  for (const stage of SOURCE_PRODUCER_STAGES) {
    const { outcome, refusal } = diagnostic.stages[stage];
    if (outcome === "reached") continue;
    return { stage, outcome, refusal: outcome === "refused" ? refusal : null };
  }
  return null;
}

export function assertSecondaryQualification({ runId, taskId, diagnostic, persist }) {
  const receipt = secondaryQualification({ runId, taskId, diagnostic });
  persist(receipt);
  if (!receipt.qualified) {
    const error = new Error("The secondary task-bound source qualification is not established.");
    error.code = receipt.failureCode; error.previewClass = "source_unavailable";
    throw error;
  }
  return receipt;
}

export function projectSecondaryQualification(value, { runId }) {
  const historical = value?.schemaVersion === "navia-secondary-source-qualification/v1";
  if ((!historical && value?.schemaVersion !== "navia-secondary-source-qualification/v2") || value.runId !== runId
      || value.order !== "6" || value.bvid !== "BV1qM9fB8Eb2" || !taskPattern.test(value.taskId)) return null;
  if (!historical) {
    const keys = ["schemaVersion", "runId", "order", "bvid", "taskId", "availability", "qualified",
      "observationAvailability", "failureCode", "diagnostic"];
    if (Object.keys(value).length !== keys.length || keys.some(key => !Object.hasOwn(value, key))) return null;
  }
  const projected = qualify({ runId, taskId: value.taskId, diagnostic: value.diagnostic }, historical);
  if (value.availability !== projected.availability || value.qualified !== projected.qualified
      || value.failureCode !== projected.failureCode
      || !historical && value.observationAvailability !== projected.observationAvailability) return null;
  return projected;
}
