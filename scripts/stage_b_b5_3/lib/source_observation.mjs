import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { canonicalJson } from "./v21_artifact.mjs";
import { exactKeySet } from "./browser_scratch.mjs";

export const SOURCE_PRODUCER_DIAGNOSTIC_SCHEMA = "navia-media-source-producer-diagnostic/v6";
export const SOURCE_PRODUCER_PREVIOUS_SCHEMA = "navia-media-source-producer-diagnostic/v5";
export const SOURCE_PRODUCER_HISTORICAL_SCHEMA = "navia-media-source-producer-diagnostic/v4";
export const SOURCE_PRODUCER_OLDEST_SCHEMA = "navia-media-source-producer-diagnostic/v3";

const sha256 = value => createHash("sha256").update(value).digest("hex");

// One lazy catalog cache per execution root, never shared across snapshots.
export function createSourceObservationSanitizer(productRoot) {
  const SOURCE_PRODUCER_OBSERVATION_KEYS = [
    "descriptorState", "lastObservationPhase", "exceptionFamily",
    "causeClass", "enteredCount", "completedCount",
  ];
  const SOURCE_PRODUCER_DESCRIPTOR_STATES = new Set([
    "not_checked", "owner_unavailable", "recorder_unconfigured",
    "create_failed", "permission_failed", "ready",
  ]);
  const SOURCE_PRODUCER_OBSERVATION_PHASES = new Set([
    "not_entered", "selection", "postprocessor", "transport_read",
    "budget_import", "video_observation", "audio_observation",
    "serialization", "complete",
  ]);
  const SOURCE_PRODUCER_EXCEPTION_FAMILIES = new Set([
    "none", "attribute", "os", "timeline", "value", "other",
  ]);
  const SOURCE_PRODUCER_CAUSE_CLASSES = new Set([
    "none", "time_exhausted", "size_exhausted", "invalid", "untagged",
  ]);
  const SOURCE_PRODUCER_TRANSPORT_KEYS = ["readState", "byteCount", "payloadClass", "wrapperFailure"];
  // The EXACT key set of the CURRENT wrapper failure facts: the seven
  // capsule fields without the schema and without the invocation identity.
  const SOURCE_PRODUCER_WRAPPER_KEYS = [
    "operation", "exceptionFamily", "causeClass", "ownerCode", "predicateCode",
    "wrappedExceptionFamily", "catalogSha256",
  ];
  // The EXACT key set of the HISTORICAL v1 wrapper failure facts.
  const SOURCE_PRODUCER_WRAPPER_V1_KEYS = ["operation", "exceptionFamily", "causeClass"];
  const SOURCE_PRODUCER_WRAPPER_OPERATIONS = new Set([
    "occupied_descriptor", "budget_initialization", "merge_observation", "encoding",
    "owner_revalidation", "transport_write", "final_budget_check",
    "video_observation", "video_serialization", "audio_observation",
    "audio_serialization", "merge_document_encoding",
  ]);
  const SOURCE_PRODUCER_WRAPPER_V1_OPERATIONS = new Set([
    "occupied_descriptor", "budget_initialization", "merge_observation", "encoding",
    "owner_revalidation", "transport_write", "final_budget_check",
  ]);
  const SOURCE_PRODUCER_OWNER_CODES = new Set([
    "DISPLAY_TIME_MAPPING_UNSUPPORTED", "DISPLAY_SOURCE_UNAVAILABLE",
  ]);
  // The SHARED runtime refusal catalog: it is the ONE finite map of the
  // refusing conditions.  The Python codec and this runner read the SAME
  // file, there is no duplicated tag range and there is no accept-any-tag
  // rule.  The load is LAZY and BEST EFFORT: a missing, a malformed or a
  // drifted catalog makes the CURRENT diagnostic facts unavailable and it
  // never changes the legacy behaviour or the native dispatch.
  const REFUSAL_CATALOG_RELATIVE = "services/local-runtime/navia_runtime/modules/media_companion/acquisition/timeline_refusal_predicates.json";
  const REFUSAL_CATALOG_SCHEMA = "navia-timeline-refusal-predicates/internal-v1";
  // The INDEPENDENTLY FROZEN canonical digest of the shared catalog and the
  // INDEPENDENTLY FROZEN digest of the BEFORE source of the owner that owns
  // the refusing conditions.  They are the AUTHORITY of the catalog: a
  // digest that is recomputed from the rows that were read is self-signing
  // and it is never an authority.
  const REFUSAL_CATALOG_CANONICAL_SHA256 =
    "73f2c68c93dfbb0efbbcebe3baf54e5ea94202e753becf0bc4821f78c9006f95";
  const REFUSAL_CATALOG_SOURCE_BEFORE_SHA256 =
    "c082625ef14c3244f040c46c177315b82514d34b1d82feba4c0aa431f77ae8ef";
  const REFUSAL_CATALOG_KEYS = ["predicates", "schemaVersion", "sourceBeforeSha256"];
  const REFUSAL_CATALOG_ROW_KEYS = [
    "id", "function", "line", "column", "callFamily", "callAstSha256",
    "expectedOwnerCode",
  ];
  let refusalCatalogState;

  /** The SHARED refusal catalog, loaded lazily at the diagnostic boundary. */
  function loadRefusalCatalog() {
    if (refusalCatalogState !== undefined) return refusalCatalogState;
    refusalCatalogState = null;
    try {
      const raw = fs.readFileSync(path.join(productRoot, ...REFUSAL_CATALOG_RELATIVE.split("/")), "utf8");
      const document = JSON.parse(raw);
      if (!document || typeof document !== "object" || Array.isArray(document)) return null;
      if (!exactKeySet(document, REFUSAL_CATALOG_KEYS)) return null;
      if (document.schemaVersion !== REFUSAL_CATALOG_SCHEMA) return null;
      if (typeof document.sourceBeforeSha256 !== "string"
        || !/^[0-9a-f]{64}$/.test(document.sourceBeforeSha256)) return null;
      if (document.sourceBeforeSha256 !== REFUSAL_CATALOG_SOURCE_BEFORE_SHA256) return null;
      if (!Array.isArray(document.predicates) || document.predicates.length === 0) return null;
      const rows = new Map();
      for (const row of document.predicates) {
        if (!row || typeof row !== "object" || Array.isArray(row)) return null;
        if (!exactKeySet(row, REFUSAL_CATALOG_ROW_KEYS)) return null;
        if (typeof row.id !== "string" || rows.has(row.id)) return null;
        rows.set(row.id, row);
      }
      const digest = sha256(Buffer.from(canonicalJson(document), "utf8"));
      if (digest !== REFUSAL_CATALOG_CANONICAL_SHA256) {
        // The catalog is MUTATED or it is re-signed by its own rows: the
        // frozen digest is the authority and a recomputed one never is.
        refusalCatalogState = null;
        return refusalCatalogState;
      }
      refusalCatalogState = { rows, sha256: digest };
    } catch {
      refusalCatalogState = null;
    }
    return refusalCatalogState;
  }
  const SOURCE_PRODUCER_PAYLOAD_CLASSES = new Set([
    "empty", "legacy_invalid", "invalid_json", "invalid_envelope", "success_envelope", "failure_envelope",
  ]);

  function sanitizeProducerTransport(value, version, catalog) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    if (!exactKeySet(value, SOURCE_PRODUCER_TRANSPORT_KEYS)) return null;
    if (value.readState === "not_read" || value.readState === "read_failed") {
      if (value.byteCount !== null || value.payloadClass !== "not_checked" || value.wrapperFailure !== null) return null;
      return { readState: value.readState, byteCount: null, payloadClass: "not_checked", wrapperFailure: null };
    }
    if (value.readState !== "read" || !Number.isInteger(value.byteCount)
      || value.byteCount < 0 || value.byteCount > 16 * 1024 ** 2
      || !SOURCE_PRODUCER_PAYLOAD_CLASSES.has(value.payloadClass)) return null;
    if ((value.byteCount === 0) !== (value.payloadClass === "empty")) return null;
    if (value.payloadClass === "legacy_invalid" && value.byteCount !== 7) return null;
    let wrapper = null;
    if (value.payloadClass === "failure_envelope") {
      if (value.byteCount > 512) return null;
      const fact = value.wrapperFailure;
      if (!fact || typeof fact !== "object" || Array.isArray(fact)) return null;
      if (version === SOURCE_PRODUCER_DIAGNOSTIC_SCHEMA) {
        // The CURRENT wrapper facts are the exact seven capsule fields and
        // every relation of the shared catalog is exact.
        if (!exactKeySet(fact, SOURCE_PRODUCER_WRAPPER_KEYS)) return null;
        if (!SOURCE_PRODUCER_WRAPPER_OPERATIONS.has(fact.operation)) return null;
        if (!SOURCE_PRODUCER_EXCEPTION_FAMILIES.has(fact.exceptionFamily) || fact.exceptionFamily === "none") return null;
        if (!SOURCE_PRODUCER_CAUSE_CLASSES.has(fact.causeClass) || fact.causeClass === "none") return null;
        if (fact.exceptionFamily !== "timeline" && fact.causeClass !== "untagged") return null;
        if (fact.ownerCode !== null && !SOURCE_PRODUCER_OWNER_CODES.has(fact.ownerCode)) return null;
        if (fact.exceptionFamily !== "timeline" && fact.ownerCode !== null) return null;
        if (fact.predicateCode !== null && typeof fact.predicateCode !== "string") return null;
        if ((fact.exceptionFamily !== "timeline" || fact.ownerCode === null) && fact.predicateCode !== null) return null;
        if (fact.wrappedExceptionFamily !== null
          && (!SOURCE_PRODUCER_EXCEPTION_FAMILIES.has(fact.wrappedExceptionFamily)
            || fact.wrappedExceptionFamily === "none")) return null;
        if (fact.exceptionFamily !== "timeline" && fact.wrappedExceptionFamily !== null) return null;
        if (typeof fact.catalogSha256 !== "string" || !/^[0-9a-f]{64}$/.test(fact.catalogSha256)) return null;
        // The digest is the digest of the catalog that was really read and a
        // merely well-formed caller hash is refused.
        if (!catalog || fact.catalogSha256 !== catalog.sha256) return null;
        // A predicate is admitted only with the owner code that its own
        // catalog row declares.
        if (fact.predicateCode !== null) {
          const row = catalog.rows.get(fact.predicateCode);
          if (!row || row.expectedOwnerCode !== fact.ownerCode) return null;
        }
        wrapper = {
          operation: fact.operation,
          exceptionFamily: fact.exceptionFamily,
          causeClass: fact.causeClass,
          ownerCode: fact.ownerCode,
          predicateCode: fact.predicateCode,
          wrappedExceptionFamily: fact.wrappedExceptionFamily,
          catalogSha256: fact.catalogSha256,
        };
      } else {
        // The HISTORICAL v1 wrapper facts keep their own exact shape and
        // they are never upgraded.
        if (!exactKeySet(fact, SOURCE_PRODUCER_WRAPPER_V1_KEYS)) return null;
        if (!SOURCE_PRODUCER_WRAPPER_V1_OPERATIONS.has(fact.operation)) return null;
        if (!SOURCE_PRODUCER_EXCEPTION_FAMILIES.has(fact.exceptionFamily) || fact.exceptionFamily === "none") return null;
        if (!SOURCE_PRODUCER_CAUSE_CLASSES.has(fact.causeClass) || fact.causeClass === "none") return null;
        if (fact.exceptionFamily !== "timeline" && fact.causeClass !== "untagged") return null;
        wrapper = { operation: fact.operation, exceptionFamily: fact.exceptionFamily, causeClass: fact.causeClass };
      }
    } else if (value.wrapperFailure !== null) return null;
    return { readState: value.readState, byteCount: value.byteCount,
      payloadClass: value.payloadClass, wrapperFailure: wrapper };
  }


  return function sanitizeProducerObservation(observation, version) {
    const current = version === SOURCE_PRODUCER_DIAGNOSTIC_SCHEMA;
    const previous = version === SOURCE_PRODUCER_PREVIOUS_SCHEMA;
    const historical = version === SOURCE_PRODUCER_HISTORICAL_SCHEMA;
    if (!current && !previous && !historical) return null;
    if (!observation || typeof observation !== "object" || Array.isArray(observation)) return null;
    if (!exactKeySet(observation, current || previous
      ? [...SOURCE_PRODUCER_OBSERVATION_KEYS, "transport"] : SOURCE_PRODUCER_OBSERVATION_KEYS)) return null;
    if (!SOURCE_PRODUCER_DESCRIPTOR_STATES.has(observation.descriptorState)) return null;
    if (!SOURCE_PRODUCER_OBSERVATION_PHASES.has(observation.lastObservationPhase)) return null;
    if (!SOURCE_PRODUCER_EXCEPTION_FAMILIES.has(observation.exceptionFamily)) return null;
    if (!SOURCE_PRODUCER_CAUSE_CLASSES.has(observation.causeClass)) return null;
    const entered = observation.enteredCount;
    const completed = observation.completedCount;
    if (!Number.isInteger(entered) || entered < 0) return null;
    if (!Number.isInteger(completed) || completed < 0 || completed > entered) return null;
    const projected = {
      descriptorState: observation.descriptorState,
      lastObservationPhase: observation.lastObservationPhase,
      exceptionFamily: observation.exceptionFamily,
      causeClass: observation.causeClass,
      enteredCount: entered,
      completedCount: completed,
    };
    if (current || previous) {
      const transport = sanitizeProducerTransport(
        observation.transport, version, loadRefusalCatalog(),
      );
      if (transport === null) return null;
      projected.transport = transport;
    }
    return projected;
  };
}

export const sanitizeProducerObservation = createSourceObservationSanitizer(
  path.resolve(fileURLToPath(new URL("../../../", import.meta.url))),
);
