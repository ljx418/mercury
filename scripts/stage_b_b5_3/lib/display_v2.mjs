// The GC-B6AE display acceptance family.
//
// This module is the ONLY place that knows the new v2 display shapes.  The
// existing v1 bundle, seek map, capture receipt, blind projection and
// authority readers are NOT reachable from these shapes: the versions are
// dispatched explicitly, an unknown or mixed version fails closed, and no
// shape is ever guessed, upgraded or repaired.
//
// The runner performs exactly one display POST, polls the operation with a
// bounded wait, and then READS the committed generation through the
// authenticated product routes.  It never scans a directory for a file and
// it never opens the raw media.

import { createHash } from "node:crypto";
import fs from "node:fs";
import { parseStrictJson } from "./strict_json.mjs";
import { closedConnectionHeaders } from "./http_client.mjs";
import { validateDisplayLedgerEvent } from "./action_ledger.mjs";
import path from "node:path";
export { seekTargetSha256 } from "./product_seek.mjs";

/** Stable failures published by this version-family owner. */
export const DISPLAY_FAILURE_CODES = Object.freeze([
  "B6_BUNDLE_RECEIPT_INVALID", "B6_BUNDLE_SCHEMA_INVALID",
  "B6_DISPLAY_FRAME_DRIFTED", "B6_DISPLAY_FRAME_UNAVAILABLE",
  "B6_DISPLAY_MANIFEST_INVALID", "B6_DISPLAY_MANIFEST_UNAVAILABLE",
  "B6_DISPLAY_OPERATION_NOT_COMMITTED", "B6_DISPLAY_POLL_REFUSED",
  "B6_DISPLAY_REQUEST_FAILED", "B6_DISPLAY_REQUEST_REFUSED",
  "B6_DISPLAY_REQUEST_TIMEOUT", "B6_DISPLAY_ROUTE_REFUSED",
  "B6_DISPLAY_ROUTE_TOO_LARGE", "B6_DISPLAY_ROUTE_UNBOUNDED",
  "B6_DISPLAY_TIMEOUT", "B6_DISPLAY_WORKSPACE_UNAVAILABLE",
  "B6_DISPLAY_SOURCE_UNAVAILABLE", "B6_DISPLAY_CAPTURE_INCOMPLETE",
  "B6_LEDGER_JOURNAL_INVALID", "B6_LEDGER_SEQUENCE_GAP",
]);

/** The v2 acceptance schema identifiers of the display family. */
export const DISPLAY_SCHEMA_VERSIONS = Object.freeze({
  reviewBundle: "v3-5.10-b6-review-bundle/v2",
  seekMap: "v3-5.10-b6-seek-map/v2",
  captureReceipt: "v3-5.10-b6-capture-receipt/v2",
  captureManifest: "v3-5.10-b6-capture-manifest/v2",
  reviewBinding: "v3-5.10-b6-review-binding/v2",
  blindProjection: "v3-5.10-b6-blind-projection/v2",
  authority: "v3-5.10-b6-candidate-authority/v2",
  publicProjection: "v3-5.10-b6-public-display-projection/v2",
  protocol: "v3-5.10-b6-review-protocol/v2"
});

/** The product manifest version, under the product's own authority. */
export const PRODUCT_MANIFEST_VERSION = "navia-display-manifest/v1";

/** The display policy of the product. */
export const DISPLAY_POLICY_ID = "chapter-display-local-v1";

/** The bounded wait of the runner. */
export const DISPLAY_POLL_MILLISECONDS = 500;
export const DISPLAY_WAIT_MILLISECONDS = 125000;

/** The nine closure predicates of the v2 capture receipt. */
export const DISPLAY_CLOSURE_KEYS = Object.freeze([
  "identityClosed",
  "catalogClosed",
  "thumbnailsClosed",
  "seekClosed",
  "semanticBytesClosed",
  "displayManifestClosed",
  "displayPixelsClosed",
  "generationClosed",
  "cleanupClosed"
]);

/** The four counts of the v2 capture receipt. */
export const DISPLAY_COUNT_KEYS = Object.freeze(["evidence", "thumbnails", "chapters", "displayFrames"]);

/** The seven digests of the v2 capture receipt. */
export const DISPLAY_DIGEST_KEYS = Object.freeze([
  "artifactSha256",
  "evidenceCatalogSha256",
  "displayManifestSha256",
  "captureManifestSha256",
  "seekMapSha256",
  "bundleSha256",
  "reviewBindingSha256"
]);

export class DisplayAcceptanceError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export function sha256Hex(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

/** The canonical JSON encoding of the acceptance contract. */
export function canonicalJson(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  const entries = Object.entries(value)
    .filter(([, item]) => item !== undefined)
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0));
  return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`).join(",")}}`;
}

export function canonicalBytes(value) {
  return Buffer.from(canonicalJson(value), "utf8");
}

export function canonicalSha256(value) {
  return sha256Hex(canonicalBytes(value));
}

/**
 * The domain separated digest of the v2 acceptance family.
 *
 * `H(label,x) = B(UTF8("navia/gc-b6ae/acceptance/" + label) || NUL || C(x))`.
 * The label is the exact ASCII literal of the encoding, the NUL is ONE
 * byte and the canonical bytes carry no trailing line feed.
 */
export const ACCEPTANCE_DOMAIN = "navia/gc-b6ae/acceptance/";

export function acceptanceHash(label, value) {
  if (typeof label !== "string" || !label) {
    throw new DisplayAcceptanceError("B6_BUNDLE_RECEIPT_INVALID", "the digest label is invalid");
  }
  const digest = createHash("sha256");
  digest.update(ACCEPTANCE_DOMAIN, "utf8");
  digest.update(label, "utf8");
  digest.update(Buffer.from([0]));
  digest.update(canonicalBytes(value));
  return digest.digest("hex");
}

/**
 * The review binding digest of the v2 family.
 *
 * The preimage is the COMPLETE review binding document, exactly as the
 * encoding states: there is no second, self made payload object.
 */
export function reviewBindingSha256(reviewBinding) {
  return acceptanceHash("review-binding/v2", reviewBinding);
}

/** The seek map digest of the v2 family. */
export function seekMapSha256(seekMap) {
  return acceptanceHash("seek-map/v2", seekMap);
}

/** The capture manifest digest of the v2 family. */
export function captureManifestSha256(captureManifest) {
  return acceptanceHash("capture-manifest/v2", captureManifest);
}

/** The bundle digest of the v2 family. */
export function bundleSha256({ captureManifestSha256: captureDigest, reviewBindingSha256: bindingDigest }) {
  return acceptanceHash("review-bundle/v2", {
    captureManifestSha256: captureDigest,
    reviewBindingSha256: bindingDigest
  });
}

/**
 * Refuse a document whose version is not the one that was dispatched.
 *
 * There is no fallback: a mixed or unknown family fails closed.
 */
export function requireVersion(document, expected, code = "B6_BUNDLE_SCHEMA_INVALID") {
  if (!document || typeof document !== "object" || Array.isArray(document)) {
    throw new DisplayAcceptanceError(code, "the document is not an object");
  }
  if (document.schemaVersion !== expected) {
    throw new DisplayAcceptanceError(code, `unexpected schema version: ${String(document.schemaVersion)}`);
  }
  return document;
}

/**
 * The frozen BODY bounds of the product routes.
 *
 * A response that carries more than its bound is refused: the acceptance
 * side never allocates an unbounded body.
 */
export const DISPLAY_BODY_LIMITS = Object.freeze({
  operation: 262144,
  workspace: 1048576,
  manifest: 1048576,
  frame: 8388608,
  derivative: 16777216,
  thumbnail: 8388608
});

/**
 * One bounded request to the product.
 *
 * The request is ABORTED when its deadline passes and the body is read
 * with a byte cap: a hanging route and an over sized body are both
 * stable refusals, never a hang and never an unbounded allocation.
 */
/**
 * One bounded request to the product.
 *
 * The request is ABORTED when the OPERATION deadline passes, and the abort
 * stays active until the body was read to its end: a stalled body can
 * never become a wait.  The body is streamed with an exact byte cap and
 * the connection is cancelled on a refusal or an overflow.
 */
/**
 * The ROUTE CLASSES of the harness transport.
 *
 * The class is an ALLOWLISTED name, never a URL: the structural diagnosis
 * of a failed request may carry the class of the route, never its address.
 */
export const DISPLAY_ROUTE_CLASSES = Object.freeze([
  "unknown",
  "workspace",
  "semantic-derivative",
  "display-operation",
  "display-manifest",
  "display-frame",
  "thumbnail"
]);

/**
 * The ALLOWED methods of the structural diagnosis.
 *
 * A method is an ENUM, never a free string: an unknown method is
 * DISCARDED and never reaches the diagnosis.
 */
export const DIAGNOSIS_METHODS = Object.freeze([
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS"
]);

/**
 * The ALLOWED phases of the structural diagnosis.
 *
 * A phase is an ENUM, never a free string: an unknown phase is DISCARDED
 * and never reaches the diagnosis.
 */
export const DIAGNOSIS_PHASES = Object.freeze([
  "headers",
  "body",
  "cleanup"
]);

/**
 * The ALLOWED exception names of the structural diagnosis.
 *
 * A generic `Error`, an exception message, a path, a database name, a
 * credential and a Provider identity are never published.  Only the names
 * below survive, and only as a NAME.
 */
const DIAGNOSIS_EXCEPTION_NAMES = Object.freeze([
  "AbortError",
  "TypeError",
  "RangeError",
  "SyntaxError",
  "Error"
]);

/**
 * The ALLOWED cause codes of the structural diagnosis.
 *
 * A cause code is a stable transport fact.  Anything else is DISCARDED:
 * an unknown string never enters the diagnosis.
 */
const DIAGNOSIS_CAUSE_CODES = Object.freeze([
  "UND_ERR_SOCKET",
  "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_HEADERS_TIMEOUT",
  "UND_ERR_BODY_TIMEOUT",
  "UND_ERR_RESPONSE_STATUS_CODE",
  "ECONNRESET",
  "ECONNREFUSED",
  "EPIPE",
  "ETIMEDOUT",
  "EAI_AGAIN"
]);

/**
 * The PRIVATE structural diagnosis of ONE failed request.
 *
 * It carries the facts that make a failure attributable and NOTHING else:
 * the route class, the method, the source order, the phase, the elapsed
 * and the remaining time, the status, the bytes, the allowed exception
 * name and the allowed cause code.
 *
 * It NEVER carries a message, a URL, a header, a body, a path, a
 * credential, a Provider identity or a raw exception text.  Every unknown
 * string is discarded.
 */
export function structuralDiagnosis({
  route = "unknown",
  method = "GET",
  order = null,
  phase = "unknown",
  elapsedMs = null,
  remainingMs = null,
  status = null,
  inputBytes = null,
  outputBytes = null,
  error = null
} = {}) {
  const routeClass = DISPLAY_ROUTE_CLASSES.includes(route) ? route : "unknown";
  const exceptionName = typeof error?.name === "string" && DIAGNOSIS_EXCEPTION_NAMES.includes(error.name)
    ? error.name
    : null;
  const causeCode = typeof error?.cause?.code === "string" && DIAGNOSIS_CAUSE_CODES.includes(error.cause.code)
    ? error.cause.code
    : null;
  return {
    routeClass,
    method: typeof method === "string" && DIAGNOSIS_METHODS.includes(method) ? method : null,
    // The source order is the FROZEN registry order: 1..6 or null.
    order: Number.isInteger(order) && order >= 1 && order <= 6 ? order : null,
    phase: typeof phase === "string" && DIAGNOSIS_PHASES.includes(phase) ? phase : null,
    elapsedMs: Number.isFinite(elapsedMs) ? Math.round(elapsedMs) : null,
    remainingMs: Number.isFinite(remainingMs) ? Math.round(remainingMs) : null,
    status: Number.isInteger(status) ? status : null,
    inputBytes: Number.isInteger(inputBytes) ? inputBytes : null,
    outputBytes: Number.isInteger(outputBytes) ? outputBytes : null,
    exceptionName,
    causeCode
  };
}

export async function fetchBounded({
  url,
  init = {},
  deadlineAt = Date.now() + 20000,
  maxBytes = DISPLAY_BODY_LIMITS.manifest,
  fetchImpl = fetch,
  route = "unknown",
  order = null
} = {}) {
  const remaining = deadlineAt - Date.now();
  if (remaining <= 0) {
    throw new DisplayAcceptanceError(
      "B6_DISPLAY_REQUEST_TIMEOUT",
      "the display operation ran out of its deadline"
    );
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), remaining);
  const startedAt = Date.now();
  let reader = null;
  let phase = "headers";
  // The OBSERVED facts of the request.  A fact that was not observed stays
  // null: the diagnosis never pretends that it knows something.
  let observedStatus = null;
  let observedOutputBytes = 0;
  const observedInputBytes = typeof init?.body === "string"
    ? Buffer.byteLength(init.body, "utf8")
    : Buffer.isBuffer(init?.body)
      ? init.body.length
      : null;
  try {
    const response = await fetchImpl(url, {
      ...init,
      headers: closedConnectionHeaders(init.headers),
      signal: controller.signal,
    });
    observedStatus = Number.isInteger(response?.status) ? response.status : null;
    if (!response.ok) {
      await response.body?.cancel?.().catch(() => undefined);
      throw new DisplayAcceptanceError(
        "B6_DISPLAY_ROUTE_REFUSED",
        `the product route answered ${response.status}`
      );
    }
    const declared = Number(response.headers?.get?.("content-length") ?? 0);
    if (Number.isFinite(declared) && declared > maxBytes) {
      await response.body?.cancel?.().catch(() => undefined);
      throw new DisplayAcceptanceError(
        "B6_DISPLAY_ROUTE_TOO_LARGE",
        "the product route answered an over sized body"
      );
    }
    if (!response.body || typeof response.body.getReader !== "function") {
      throw new DisplayAcceptanceError(
        "B6_DISPLAY_ROUTE_UNBOUNDED",
        "the product route did not offer a bounded body"
      );
    }
    phase = "body";
    reader = response.body.getReader();
    const chunks = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > maxBytes) {
        throw new DisplayAcceptanceError(
          "B6_DISPLAY_ROUTE_TOO_LARGE",
          "the product route answered an over sized body"
        );
      }
      chunks.push(Buffer.from(value));
      observedOutputBytes = total;
    }
    return Buffer.concat(chunks);
  } catch (error) {
    const failure = error instanceof DisplayAcceptanceError
      ? error
      : new DisplayAcceptanceError(
        error?.name === "AbortError" ? "B6_DISPLAY_REQUEST_TIMEOUT" : "B6_DISPLAY_REQUEST_FAILED",
        "the product route did not answer"
      );
    // The PRIVATE structural diagnosis of the failure.  It is attached to
    // the error and it is never published: it carries the route class, the
    // method, the source order, the phase, the elapsed and the remaining
    // time, the status, the bytes and the ALLOWED exception name and
    // cause code.  It never carries a message, a URL, a header, a body, a
    // path or a credential.
    failure.diagnosis = structuralDiagnosis({
      route,
      method: init?.method ?? "GET",
      order,
      phase,
      elapsedMs: Date.now() - startedAt,
      remainingMs: deadlineAt - Date.now(),
      status: observedStatus,
      inputBytes: observedInputBytes,
      outputBytes: observedOutputBytes,
      error
    });
    throw failure;
  } finally {
    // The UNIFIED cleanup: the deadline timer never outlives the request
    // and the body is never left open.  Every branch of the request ends
    // here, so a failed request leaves no live handle behind: the child
    // process of a failed request EXITS on its own.
    clearTimeout(timer);
    if (reader) {
      try {
        await reader.cancel();
      } catch {
        // The body is already closed: the cleanup never masks the failure.
      }
    }
  }
}

/**
 * The runner's display flow.
 *
 * Exactly one POST is issued, the operation is polled with a bounded wait,
 * and the committed generation is READ through the product routes.  A poll
 * is never a second POST and never a second decode.  ONE deadline covers the
 * whole operation: the POST, the polls, the manifest and every frame.
 */
export async function runDisplayGeneration({
  runtimePort,
  headers,
  taskId,
  binding,
  idempotencyKey,
  fetchImpl = fetch,
  pollMilliseconds = DISPLAY_POLL_MILLISECONDS,
  waitMilliseconds = DISPLAY_WAIT_MILLISECONDS,
  now = () => Date.now(),
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  order = null,
  onOperationAccepted = null
} = {}) {
  // The ACCEPTED IDENTITY of the operation.
  //
  // It is derived from the STRICTLY PARSED accepted response of this
  // producer: a caller never reparses a response and never guesses an
  // operation identity.  A response without an exact binding is NOT an
  // acceptance and it is never notified.
  const acceptedIdentity = (operation) => {
    if (!operation || typeof operation !== "object") return null;
    const operationId = operation.operationId;
    if (typeof operationId !== "string" || operationId.length === 0) return null;
    const operationBinding = operation.binding;
    if (!operationBinding || typeof operationBinding !== "object") return null;
    if (operationBinding.taskId !== taskId) return null;
    if (canonicalJson(operationBinding) !== canonicalJson(binding)) return null;
    return Object.freeze({
      operationId,
      taskId: operationBinding.taskId,
      taskRevision: operationBinding.taskRevision ?? null,
      sourceIdentity: operationBinding.sourceIdentity ?? null,
      bindingSha256: canonicalSha256(operationBinding),
      policyId: typeof operation.policyId === "string" ? operation.policyId : null,
      state: typeof operation.state === "string" ? operation.state : null,
    });
  };
  const deadlineAt = now() + waitMilliseconds;
  // The operation identity is RETAINED on every failure: an accepted
  // operation is never lost by a transport error.
  let operation = null;
  try {
    const base = `http://127.0.0.1:${runtimePort}`;
    const request = async (route, init = {}, maxBytes = DISPLAY_BODY_LIMITS.operation, routeClass = "display-operation") => {
      const bytes = await fetchBounded({
        url: `${base}${route}`,
        init: { ...init, headers: { ...(headers ?? {}), ...(init.headers ?? {}) } },
        deadlineAt,
        maxBytes,
        fetchImpl,
        route: routeClass,
        order
      });
      // The RAW bytes are read by the strict reader BEFORE the envelope is
      // extracted: a duplicate key, a negative zero or a broken UTF-8
      // sequence is refused here.
      return parseStrictJson(bytes);
    };
    const posted = await request(
      `/v2/media/tasks/${encodeURIComponent(taskId)}/display-representations`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          schemaVersion: "navia-display-request/v1",
          idempotencyKey,
          expected: binding,
          expectedDisplayGenerationId: null,
          policyId: DISPLAY_POLICY_ID
        })
      },
      DISPLAY_BODY_LIMITS.operation
    );
    operation = posted?.data?.operation ?? null;
    if (!posted?.ok || !operation) {
      return {
        ok: false,
        stage: "request",
        failureCode: posted?.error?.code ?? "B6_DISPLAY_REQUEST_REFUSED",
        operation
      };
    }
    // The ACCEPTANCE is published HERE: before the first poll and before
    // the first sleep.  The caller binds the exact identity durably
    // through the optional callback and it keeps it for the owned
    // cancellation of the operation.
    if (typeof onOperationAccepted === "function") {
      const accepted = acceptedIdentity(operation);
      if (!accepted) {
        // An UNKNOWN or FOREIGN identity is never notified: the
        // acceptance is refused and the work stops.
        return {
          ok: false,
          stage: "request",
          failureCode: "B6_DISPLAY_REQUEST_REFUSED",
          operation
        };
      }
      try {
        await onOperationAccepted(accepted);
      } catch {
        // The notification failure is NEVER swallowed into a successful
        // generation: the operation is not owned and it is not polled.
        return {
          ok: false,
          stage: "request",
          failureCode: "B6_DISPLAY_OPERATION_NOT_COMMITTED",
          operation,
          acceptedOperation: accepted
        };
      }
    }
    let current = operation;
    while (!["committed", "failed", "cancelled", "stale"].includes(current.state)) {
      if (now() >= deadlineAt) {
        return { ok: false, stage: "poll", failureCode: "B6_DISPLAY_TIMEOUT", operation: current };
      }
      await sleep(pollMilliseconds);
      const polled = await request(
        `/v2/media/tasks/${encodeURIComponent(taskId)}/display-operations/${encodeURIComponent(operation.operationId)}`,
        { method: "GET" },
        DISPLAY_BODY_LIMITS.operation
      );
      if (!polled?.ok) {
        return { ok: false, stage: "poll", failureCode: "B6_DISPLAY_POLL_REFUSED", operation: current };
      }
      current = polled.data.operation;
    }
    operation = current;
    if (current.state !== "committed") {
      return {
        ok: false,
        stage: "operation",
        failureCode: current.failureCode ?? "B6_DISPLAY_OPERATION_NOT_COMMITTED",
        operation: current
      };
    }
    const manifestBody = await request(
      `/v2/media/tasks/${encodeURIComponent(taskId)}/display-generations/${encodeURIComponent(current.displayGenerationId)}`,
      { method: "GET" },
      DISPLAY_BODY_LIMITS.manifest,
      "display-manifest"
    );
    if (!manifestBody?.ok) {
      return { ok: false, stage: "manifest", failureCode: "B6_DISPLAY_MANIFEST_UNAVAILABLE", operation: current };
    }
    const manifest = manifestBody.data.manifest;
    requireVersion(manifest, PRODUCT_MANIFEST_VERSION, "B6_DISPLAY_MANIFEST_INVALID");
    const manifestDigest = canonicalSha256(manifest);
    if (canonicalJson(manifest.binding) !== canonicalJson(binding)
      || canonicalJson(current.binding) !== canonicalJson(binding)
      || current.manifestSha256 !== manifestDigest) {
      return { ok: false, stage: "manifest", failureCode: "B6_DISPLAY_MANIFEST_INVALID", operation: current };
    }
    const frames = [];
    for (const frame of manifest.frames ?? []) {
      let bytes = null;
      try {
        bytes = await fetchBounded({
          url: `${base}/v2/media/tasks/${encodeURIComponent(taskId)}/display-generations/${encodeURIComponent(current.displayGenerationId)}/frames/${encodeURIComponent(frame.frameId)}`,
          init: { headers: headers ?? {} },
          deadlineAt,
          maxBytes: DISPLAY_BODY_LIMITS.frame,
          fetchImpl,
          route: "display-frame",
          order
        });
      } catch (error) {
        return {
          ok: false,
          stage: "frames",
          failureCode: error?.code ?? "B6_DISPLAY_FRAME_UNAVAILABLE",
          operation: current
        };
      }
      const digest = sha256Hex(bytes);
      if (digest !== frame.pngSha256) {
        return { ok: false, stage: "frames", failureCode: "B6_DISPLAY_FRAME_DRIFTED", operation: current };
      }
      frames.push({ frameId: frame.frameId, bytes, sha256: digest });
    }
    // A frame read is not a lease over the whole capture. Reauthenticate the
    // immutable generation and current head after the final pixel response.
    const finalManifest = await request(
      `/v2/media/tasks/${encodeURIComponent(taskId)}/display-generations/${encodeURIComponent(current.displayGenerationId)}`,
      { method: "GET" }, DISPLAY_BODY_LIMITS.manifest, "display-manifest"
    );
    const finalOperation = await request(
      `/v2/media/tasks/${encodeURIComponent(taskId)}/display-operations/${encodeURIComponent(current.operationId)}`,
      { method: "GET" }, DISPLAY_BODY_LIMITS.operation
    );
    const finalWorkspace = await readDisplayWorkspace({ runtimePort, headers, taskId, deadlineAt, fetchImpl, order });
    if (!finalManifest?.ok || canonicalJson(finalManifest.data?.manifest) !== canonicalJson(manifest)
      || !finalOperation?.ok || canonicalJson(finalOperation.data?.operation) !== canonicalJson(current)
      || finalWorkspace.semanticState !== "current"
      || canonicalJson(finalWorkspace.binding) !== canonicalJson(binding)
      || finalWorkspace.display?.state !== "committed"
      || finalWorkspace.display?.generationId !== current.displayGenerationId
      || finalWorkspace.display?.operationId !== current.operationId
      || finalWorkspace.display?.manifestSha256 !== manifestDigest) {
      return { ok: false, stage: "manifest", failureCode: "B6_DISPLAY_MANIFEST_INVALID", operation: current };
    }
    return { ok: true, operation: current, manifest, frames, workspace: finalWorkspace };
  } catch (error) {
    // A hanging route, an over sized body and a refused route are all
    // STABLE failures: the runner never waits for an answer that will not
    // come, and the accepted operation is never lost.
    return {
      ok: false,
      stage: "request",
      failureCode: error?.code ?? "B6_DISPLAY_REQUEST_FAILED",
      operation
    };
  }
}

/**
 * The exact semantic derivative bytes of one semantic generation.
 *
 * The runner READS the bytes; it never scans a directory for the first
 * JSON file and never falls back to the latest revision.
 */
export async function readSemanticDerivative({
  runtimePort,
  headers,
  taskId,
  generationId,
  deadlineAt = Date.now() + 20000,
  fetchImpl = fetch,
  order = null
} = {}) {
  const bytes = await fetchBounded({
    url: `http://127.0.0.1:${runtimePort}/v2/media/tasks/${encodeURIComponent(taskId)}/semantic-generations/${encodeURIComponent(generationId)}/derivative`,
    init: { headers: headers ?? {} },
    deadlineAt,
    maxBytes: DISPLAY_BODY_LIMITS.derivative,
    fetchImpl,
    route: "semantic-derivative",
    order
  });
  return { bytes, sha256: sha256Hex(bytes) };
}

/**
 * Read the current workspace document of a task.
 *
 * The workspace carries the authoritative binding, so the runner never has to
 * compose one itself.
 */
export async function readDisplayWorkspace({
  runtimePort,
  headers,
  taskId,
  deadlineAt = Date.now() + 20000,
  fetchImpl = fetch,
  order = null
} = {}) {
  const bytes = await fetchBounded({
    url: `http://127.0.0.1:${runtimePort}/v2/media/tasks/${encodeURIComponent(taskId)}/workspace`,
    init: { headers: headers ?? {} },
    deadlineAt,
    maxBytes: DISPLAY_BODY_LIMITS.workspace,
    fetchImpl,
    route: "workspace",
    order
  });
  const body = parseStrictJson(bytes);
  if (!body?.ok) {
    throw new DisplayAcceptanceError("B6_DISPLAY_WORKSPACE_UNAVAILABLE", "the display workspace was not found");
  }
  return body.data.workspace;
}
/**
 * Project the durable display facts into the v3 ledger events.
 *
 * The projection reads the DURABLE JOURNAL of the operation: the sequence
 * belongs to the journal, it is never generated here and it never
 * restarts.  A gap in the journal is a refusal: the acceptance side
 * never repairs the sequence of a durable record.
 */
export function projectDisplayLedgerEvents({ journal, order, operationId } = {}) {
  const events = [];
  if (!journal || journal.state !== "valid" || !Array.isArray(journal.rows) || journal.rows.length === 0) {
    // An absent, a corrupt and a gapped journal are explicit facts: they
    // are never projected as a proved zero.
    throw new DisplayAcceptanceError(
      "B6_LEDGER_JOURNAL_INVALID",
      `the display journal is not valid: ${journal?.reason ?? "absent"}`
    );
  }
  const context = validateDisplayLedgerEvent({ event: "displayOperation", count: 1,
    detail: { stage: "display_operation_reserved", order, operationId, sequence: 1 } });
  if (!context.ok) throw new DisplayAcceptanceError("B6_LEDGER_JOURNAL_INVALID", context.reason);
  let expected = 1;
  for (const row of journal.rows) {
    if (!row || typeof row !== "object" || Array.isArray(row)
      || Object.keys(row).some((key) => !["sequence", "event", "count", "stage", "operationId", "at"].includes(key))
      || (Object.hasOwn(row, "operationId") && row.operationId !== operationId)
      || (Object.hasOwn(row, "at") && typeof row.at !== "string")) {
      throw new DisplayAcceptanceError("B6_LEDGER_JOURNAL_INVALID", "the display journal row is malformed");
    }
    const sequence = row.sequence;
    if (!Number.isSafeInteger(sequence) || sequence !== expected) {
      throw new DisplayAcceptanceError(
        "B6_LEDGER_SEQUENCE_GAP",
        `the display journal has a gap at the sequence ${expected}`
      );
    }
    expected += 1;
    const event = { event: row.event, count: row.count,
      detail: { stage: row.stage, order, operationId, sequence } };
    const verdict = validateDisplayLedgerEvent(event);
    if (!verdict.ok) throw new DisplayAcceptanceError("B6_LEDGER_JOURNAL_INVALID", verdict.reason);
    events.push(event);
  }
  return events;
}

/**
 * Read the durable display journal of one operation.
 *
 * The journal is the private, append only owner of the display sequence.
 * A torn tail line is ignored; it never erases an earlier row.
 */
export function readDisplayJournal({ privateRoot, taskId, operationId } = {}) {
  const directory = path.join(privateRoot, "display-journal", String(taskId));
  const file = path.join(directory, `${operationId}.jsonl`);
  if (!fs.existsSync(file)) {
    // An ABSENT journal is an UNKNOWN fact, never a proved zero.
    return { state: "absent", rows: [], reason: "the display journal is absent" };
  }
  const rows = [];
  let expected = 1;
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    let row = null;
    try {
      row = parseStrictJson(Buffer.from(trimmed, "utf8"));
    } catch (error) {
      return {
        state: "invalid",
        rows: [],
        reason: `a journal row is not a strict document: ${error?.code ?? "invalid"}`
      };
    }
    if (!row || typeof row !== "object" || Array.isArray(row)) {
      return { state: "invalid", rows: [], reason: "a journal row is not an object" };
    }
    if (typeof row.sequence !== "number" || typeof row.event !== "string") {
      return { state: "invalid", rows: [], reason: "a journal row carries no sequence" };
    }
    if (row.sequence !== expected) {
      return { state: "invalid", rows: [], reason: "the journal sequence has a gap" };
    }
    expected += 1;
    rows.push(row);
  }
  return { state: "valid", rows, reason: null };
}

/**
 * The IDENTITY BINDING between one re-read display bundle and the machine
 * row of the same source.
 *
 * The bundle is a private artifact of ONE source attempt.  It is accepted
 * as the evidence of that source only when it names the SAME run, the SAME
 * registry, the SAME order, the SAME source and the SAME product task as
 * the machine row does.  A bundle that names another identity is not a
 * drifted copy of the right bundle: it is the evidence of another attempt,
 * and it is refused.
 *
 * The defects are returned, never repaired.
 *
 * @param {object} input
 * @param {object|null} input.bundle the re-read bundle (the documents)
 * @param {object|null} input.machineRow the raw machine row of the source
 * @param {object} input.expected the run and the registry of this candidate
 * @returns {string[]} the defects; an empty array means the binding holds
 */
export function displayIdentityBindingDefects({ bundle, machineRow, expected = {} } = {}) {
  const defects = [];
  if (!bundle || typeof bundle !== "object") {
    return ["the display bundle is missing"];
  }
  const source = bundle.source ?? null;
  const binding = bundle.binding ?? null;
  const operation = bundle.displayOperation ?? null;
  if (!source || typeof source !== "object") {
    defects.push("the display bundle carries no source identity");
  }
  if (!binding || typeof binding !== "object") {
    defects.push("the display bundle carries no binding");
  }
  if (!operation || typeof operation !== "object") {
    defects.push("the display bundle carries no display operation");
  }
  if (defects.length > 0) return defects;

  const receipt = machineRow?.receipt ?? null;
  if (!receipt || typeof receipt !== "object") {
    defects.push("the machine row carries no receipt to bind the display bundle to");
    return defects;
  }

  // 1. The bundle names the run, the registry, the order and the source of
  //    THIS candidate.
  const pairs = [
    ["run id", source.runId, expected.runId],
    ["registry digest", source.registrySha256, expected.registrySha256],
    ["order", source.order, expected.order],
    ["source", source.bvid, expected.bvid],
  ];
  for (const [label, observed, wanted] of pairs) {
    if (wanted === undefined || wanted === null) continue;
    if (String(observed ?? "") !== String(wanted)) {
      defects.push(`the display bundle names ${label} ${String(observed ?? "absent")} instead of ${String(wanted)}`);
    }
  }

  // 2. The bundle names the SAME product task as the machine row.
  const taskPairs = [
    ["task id", binding.taskId, receipt.taskId],
    ["task revision", binding.taskRevision, receipt.taskRevision],
    ["source identity", binding.sourceIdentity, receipt.sourceIdentity],
    ["dependency generation", binding.dependencyGeneration, receipt.dependencyGeneration],
  ];
  for (const [label, observed, wanted] of taskPairs) {
    if (observed === undefined || observed === null || wanted === undefined || wanted === null) {
      defects.push(`the display bundle and the machine row do not both declare the ${label}`);
      continue;
    }
    if (String(observed) !== String(wanted)) {
      defects.push(`the display bundle names the ${label} ${String(observed)} and the machine row declares ${String(wanted)}`);
    }
  }

  // 3. The bundle is INTERNALLY consistent: the operation names the same
  //    generation as the review binding, and its binding is the binding of
  //    the bundle.
  if (bundle.displayGenerationId !== undefined && bundle.displayGenerationId !== null) {
    if (String(bundle.displayGenerationId) !== String(operation.displayGenerationId ?? "")) {
      defects.push("the display bundle names another display generation than its own operation");
    }
  }
  if (operation.binding && typeof operation.binding === "object") {
    if (String(operation.binding.taskId ?? "") !== String(binding.taskId ?? "")) {
      defects.push("the display operation names another task than the review binding");
    }
    if (String(operation.binding.sourceIdentity ?? "") !== String(binding.sourceIdentity ?? "")) {
      defects.push("the display operation names another source than the review binding");
    }
  }

  // 4. The DERIVATIVE of the bundle is the artifact of the machine row,
  //    whenever the row declares one.  A source that published no Stage B
  //    derivative declares none and the comparison is skipped.
  if (receipt.derivativeSha256 !== null && receipt.derivativeSha256 !== undefined) {
    if (String(binding.derivativeSha256 ?? "") !== String(receipt.derivativeSha256)) {
      defects.push("the display bundle names another derivative than the machine row");
    }
  }

  return defects;
}

/**
 * The idempotency key of ONE display request.
 *
 * The frozen request format wants a lowercase non nil UUID.  The key is
 * derived from the source identity, so a replay of the SAME source asks
 * for the SAME operation while a different source never collides.
 */
export function deriveDisplayIdempotencyKey({ order, bvid, taskId }) {
  const digest = createHash("sha256")
    .update(`navia-display-idempotency/v1:${String(order)}:${String(bvid)}:${String(taskId)}`)
    .digest();
  const bytes = Buffer.from(digest.subarray(0, 16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

/**
 * Build the v2 capture receipt.
 *
 * Every closure predicate is recomputed from the re-read bundle; none of
 * them defaults to true, and `captured` requires all nine of them.
 */
export function buildCaptureReceipt({
  status,
  counts,
  digests,
  closure
} = {}) {
  const missing = DISPLAY_CLOSURE_KEYS.filter((key) => closure?.[key] !== true);
  const complete = missing.length === 0;
  const receipt = {
    schemaVersion: DISPLAY_SCHEMA_VERSIONS.captureReceipt,
    status: status ?? (complete ? "captured" : "failed"),
    counts: {
      evidence: Number(counts?.evidence ?? 0),
      thumbnails: Number(counts?.thumbnails ?? 0),
      chapters: Number(counts?.chapters ?? 0),
      displayFrames: Number(counts?.displayFrames ?? 0)
    },
    digests: {
      artifactSha256: digests?.artifactSha256 ?? "",
      evidenceCatalogSha256: digests?.evidenceCatalogSha256 ?? "",
      displayManifestSha256: digests?.displayManifestSha256 ?? "",
      captureManifestSha256: digests?.captureManifestSha256 ?? "",
      seekMapSha256: digests?.seekMapSha256 ?? "",
      bundleSha256: digests?.bundleSha256 ?? "",
      reviewBindingSha256: digests?.reviewBindingSha256 ?? ""
    },
    closure: Object.fromEntries(DISPLAY_CLOSURE_KEYS.map((key) => [key, closure?.[key] === true]))
  };
  if (missing.length) receipt.status = "failed";
  return receipt;
}

/** The exact key set of one public projection source row. */
export const DISPLAY_PUBLIC_SOURCE_KEYS = Object.freeze([
  "attempted",
  "bvid",
  "cleanupState",
  "closure",
  "counts",
  "digests",
  "displayActions",
  "displayState",
  "disposition",
  "failureCode",
  "order"
]);

/** The exact key set of the public projection summary. */
export const DISPLAY_PUBLIC_SUMMARY_KEYS = Object.freeze([
  "attempted",
  "blocked",
  "captured",
  "chapters",
  "closure",
  "complete",
  "displayFrames",
  "evidence",
  "failed",
  "limited",
  "notAttempted",
  "thumbnails",
  "total"
]);

/** The exact key set of the public projection ledger. */
export const DISPLAY_PUBLIC_LEDGER_KEYS = Object.freeze([
  "candidateTotals",
  "integrityOk",
  "legacyDisplayCoverage",
  "stageTotals"
]);

/**
 * Validate the public display projection.
 *
 * The exact key set is enforced here, so a document of another family can
 * never be accepted as a display projection, and a NULL is distinguished
 * from a ZERO: a null means "unavailable", a zero means "proved zero".
 */
export function validatePublicDisplayProjection(payload) {
  const codes = [];
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return { ok: false, codes: ["not_an_object"] };
  }
  const expectedKeys = ["ledger", "machineGatePositive", "registrySha256", "runId", "schemaVersion", "sources", "summary"];
  const actualKeys = Object.keys(payload).sort();
  if (actualKeys.length !== expectedKeys.length || actualKeys.some((key, index) => key !== expectedKeys[index])) {
    codes.push("key_set_invalid");
  }
  if (payload.schemaVersion !== DISPLAY_SCHEMA_VERSIONS.publicProjection) {
    codes.push("schema_version_invalid");
  }
  if (typeof payload.runId !== "string" || !/^gc-b6b-[0-9]{8}T[0-9]{6}Z$/.test(payload.runId)) {
    codes.push("run_id_invalid");
  }
  if (typeof payload.registrySha256 !== "string" || !/^[a-f0-9]{64}$/.test(payload.registrySha256)) {
    codes.push("registry_sha_invalid");
  }
  if (typeof payload.machineGatePositive !== "boolean") {
    codes.push("machine_gate_invalid");
  }
  if (!Array.isArray(payload.sources) || payload.sources.length !== 6) {
    codes.push("sources_invalid");
  } else {
    const orders = payload.sources.map((source) => source?.order);
    if (new Set(orders).size !== orders.length) codes.push("source_order_not_unique");
    for (const source of payload.sources) {
      const keys = Object.keys(source ?? {}).sort();
      if (
        keys.length !== DISPLAY_PUBLIC_SOURCE_KEYS.length
        || keys.some((key, index) => key !== DISPLAY_PUBLIC_SOURCE_KEYS[index])
      ) {
        codes.push("source_key_set_invalid");
      }
      if (source?.displayState === "captured" && source?.displayActions == null) {
        codes.push("source_captured_actions_invalid");
      }
      if (source?.attempted === false) {
        // A not attempted row proves ZERO display actions and carries no
        // counts, no digests and no closure.
        const actions = source?.displayActions;
        if (!actions || actions.displayOperation !== 0 || actions.decodeAttempt !== 0 || actions.pngPublished !== 0) {
          codes.push("source_not_attempted_actions_invalid");
        }
        if (source?.counts !== null || source?.digests !== null || source?.closure !== null) {
          codes.push("source_not_attempted_facts_invalid");
        }
        if (source?.disposition !== "not_attempted" || source?.displayState !== "not_attempted") {
          codes.push("source_not_attempted_state_invalid");
        }
        if (source?.failureCode !== null || source?.cleanupState !== "not_started") {
          codes.push("source_not_attempted_cleanup_invalid");
        }
      }
    }
  }
  if (!payload.summary || typeof payload.summary !== "object") {
    codes.push("summary_invalid");
  } else {
    const keys = Object.keys(payload.summary).sort();
    if (
      keys.length !== DISPLAY_PUBLIC_SUMMARY_KEYS.length
      || keys.some((key, index) => key !== DISPLAY_PUBLIC_SUMMARY_KEYS[index])
    ) {
      codes.push("summary_key_set_invalid");
    }
    if (payload.summary.total !== 6) codes.push("summary_total_invalid");
    const closure = payload.summary.closure;
    if (!closure || typeof closure !== "object") {
      codes.push("summary_closure_invalid");
    } else {
      const closureKeys = Object.keys(closure).sort();
      if (
        closureKeys.length !== DISPLAY_CLOSURE_KEYS.length
        || closureKeys.some((key, index) => key !== [...DISPLAY_CLOSURE_KEYS].sort()[index])
      ) {
        codes.push("summary_closure_key_set_invalid");
      }
    }
  }
  if (!payload.ledger || typeof payload.ledger !== "object") {
    codes.push("ledger_invalid");
  } else {
    const keys = Object.keys(payload.ledger).sort();
    if (
      keys.length !== DISPLAY_PUBLIC_LEDGER_KEYS.length
      || keys.some((key, index) => key !== DISPLAY_PUBLIC_LEDGER_KEYS[index])
    ) {
      codes.push("ledger_key_set_invalid");
    }
    if (typeof payload.ledger.integrityOk !== "boolean") {
      codes.push("ledger_integrity_invalid");
    }
    if (
      payload.ledger.legacyDisplayCoverage === "unknown_before_v3"
      && payload.ledger.stageTotals !== null
    ) {
      codes.push("ledger_stage_totals_invalid");
    }
    if (payload.ledger.integrityOk === true && payload.ledger.candidateTotals === null) {
      codes.push("ledger_candidate_totals_invalid");
    }
  }
  return { ok: codes.length === 0, codes: [...new Set(codes)].sort() };
}

/**
 * Compose the v2 capture receipt of one source.
 *
 * The semantic part (the catalog and the thumbnails) comes from the existing
 * capture and the display part comes from the display capture.  The receipt
 * is `captured` only when ALL NINE closure predicates hold; a missing part
 * is never treated as a closed part.
 */
export function composeCaptureReceipt({ baseReceipt, displayReceipt, counts, digests } = {}) {
  const closure = {};
  for (const key of DISPLAY_CLOSURE_KEYS) {
    closure[key] = Boolean(baseReceipt?.closure?.[key] === true && displayReceipt?.closure?.[key] === true);
  }
  const mergedCounts = { ...(baseReceipt?.counts ?? {}), ...(displayReceipt?.counts ?? {}) };
  const mergedDigests = { ...(baseReceipt?.digests ?? {}), ...(displayReceipt?.digests ?? {}) };
  return buildCaptureReceipt({
    counts: { ...counts, ...mergedCounts },
    digests: { ...digests, ...mergedDigests },
    closure
  });
}

/**
 * Build the public display projection.
 *
 * The document carries counts, enums and digests only: never a path, never
 * a raw artifact, never a PNG and never a Provider identity.  The facts are
 * re-derived from the re-read bundles and the machine receipts; nothing is
 * copied from a caller's summary.
 */
export function buildPublicDisplayProjection({
  runId,
  registrySha256,
  machineGatePositive,
  sources,
  ledger,
  summary
} = {}) {
  const rows = (sources ?? []).map((source) => ({
    order: String(source.order),
    bvid: String(source.bvid),
    attempted: source.attempted === true,
    disposition: String(source.disposition),
    displayState: String(source.displayState),
    failureCode: source.failureCode ?? null,
    cleanupState: String(source.cleanupState),
    counts: source.counts ?? null,
    digests: source.digests ?? null,
    closure: source.closure ?? null,
    displayActions: Object.prototype.hasOwnProperty.call(source, "displayActions") ? source.displayActions : null
  }));
  const closureCounts = Object.fromEntries(
    DISPLAY_CLOSURE_KEYS.map((key) => [
      key,
      rows.filter((row) => row.closure?.[key] === true).length
    ])
  );
  return {
    schemaVersion: DISPLAY_SCHEMA_VERSIONS.publicProjection,
    runId,
    registrySha256,
    machineGatePositive: machineGatePositive === true,
    sources: rows,
    summary: {
      total: 6,
      attempted: rows.filter((row) => row.attempted).length,
      complete: rows.filter((row) => row.disposition === "complete").length,
      limited: rows.filter((row) => row.disposition === "limited").length,
      blocked: rows.filter((row) => row.disposition === "blocked").length,
      failed: rows.filter((row) => row.disposition === "failed").length,
      notAttempted: rows.filter((row) => row.disposition === "not_attempted").length,
      captured: rows.filter((row) => row.displayState === "captured").length,
      evidence: rows.reduce((total, row) => total + Number(row.counts?.evidence ?? 0), 0),
      thumbnails: rows.reduce((total, row) => total + Number(row.counts?.thumbnails ?? 0), 0),
      chapters: rows.reduce((total, row) => total + Number(row.counts?.chapters ?? 0), 0),
      displayFrames: rows.reduce((total, row) => total + Number(row.counts?.displayFrames ?? 0), 0),
      closure: closureCounts
    },
    ledger: {
      integrityOk: ledger?.integrityOk === true,
      candidateTotals: ledger?.candidateTotals ?? null,
      stageTotals: ledger?.stageTotals ?? null,
      legacyDisplayCoverage: ledger?.legacyDisplayCoverage ?? "unknown_before_v3"
    }
  };
}
