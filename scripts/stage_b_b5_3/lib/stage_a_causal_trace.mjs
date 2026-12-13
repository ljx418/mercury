const STATES = new Set([
  "created", "acquiring", "awaiting_trusted_capture", "capturing", "queued",
  "loading_model", "transcribing", "validating", "cleaning", "succeeded",
  "degraded", "blocked", "failed", "cancelled",
]);
const CLEANUP = new Set(["pending", "complete", "not_applicable"]);
const ROUTES = ["projection", "outline-cancel", "acquisition-cancel"];
const ACTORS = ["page", "worker", "unknown"];
const maskLimit = (1 << (ROUTES.length * ACTORS.length)) - 1;
const workerProjectionBit = 1 << ACTORS.indexOf("worker");
const INITIATORS = new Set(["tab-removed", "source-changed", "permission-revoked", "policy-revoked", "cookie-changed"]);
const SOURCE_CHANGES = new Set(["non-media", "ambiguous-part", "different-video", "different-part", "invalid-part"]);
const UNKNOWN_NAVIGATION = Object.freeze({
  runnerMainFrame: "unknown", guardFrameBinding: "unknown",
  relationAtWorkerRequest: "unknown", returnedBeforeWorkerRequest: null,
});

export function validateStageANavObservation(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)
      || Object.keys(value).sort().join(",") !== "guardFrameBinding,relationAtWorkerRequest,returnedBeforeWorkerRequest,runnerMainFrame"
      || value.guardFrameBinding !== "unknown") {
    return { ok: false };
  }
  const { runnerMainFrame, relationAtWorkerRequest: relation, returnedBeforeWorkerRequest: returned } = value;
  return { ok: (runnerMainFrame === "unknown" && relation === "unknown" && returned === null)
    || (runnerMainFrame === "observed" && (relation === "unknown" ? returned === null
      : relation === "same" ? returned === null || returned === true
      : relation === "different" && (returned === null || typeof returned === "boolean"))) };
}

export function validateStageACancelObservation(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return { ok: false };
  const hasNavigation = Object.hasOwn(value, "navObservation");
  const keys = Object.keys(value).filter(key => key !== "navObservation").sort().join(",");
  const ok = Boolean(
    (keys === "http2xxMask,requestMask" || keys === "http2xxMask,initiator,requestMask"
      || (keys === "http2xxMask,initiator,requestMask,sourceChange" && value.initiator === "source-changed"
        && SOURCE_CHANGES.has(value.sourceChange)))
    && [value.requestMask, value.http2xxMask].every(mask =>
      Number.isSafeInteger(mask) && mask >= 0 && mask <= maskLimit)
    && (keys === "http2xxMask,requestMask"
      || (INITIATORS.has(value.initiator) && (value.requestMask & workerProjectionBit) !== 0))
    && (!hasNavigation || (validateStageANavObservation(value.navObservation).ok
      && (value.navObservation.runnerMainFrame !== "observed" || (value.requestMask & workerProjectionBit) !== 0)))
    && (value.http2xxMask & value.requestMask) === value.http2xxMask);
  return { ok };
}

export function withStageACancelInitiator(observation, initiator) {
  const candidate = { ...observation, initiator };
  return validateStageACancelObservation(candidate).ok ? candidate : observation;
}

export function withStageACancelDetail(observation, detail) {
  if (!detail || typeof detail !== "object" || Array.isArray(detail)
      || Object.keys(detail).sort().join(",") !== "initiator,sourceChange")
    return withStageACancelInitiator(observation, typeof detail === "string" ? detail : detail?.initiator);
  const candidate = { ...observation, initiator: detail.initiator, sourceChange: detail.sourceChange };
  return validateStageACancelObservation(candidate).ok ? candidate : withStageACancelInitiator(observation, detail.initiator);
}

export async function readStageACancelInitiator(observation, { worker, taskId, timeoutMs, signal }) {
  if (!validateStageACancelObservation(observation).ok
    || (observation.requestMask & workerProjectionBit) === 0 || !worker || signal?.aborted
    || !Number.isFinite(timeoutMs) || timeoutMs <= 0) return observation;
  let timeout;
  let abort;
  try {
    const detail = await Promise.race([
      new Promise(resolve => {
        abort = () => resolve(null);
        signal?.addEventListener("abort", abort, { once: true });
        timeout = setTimeout(abort, Math.min(500, timeoutMs));
      }),
      worker.evaluate(id => globalThis.__naviaE2EMediaCancellationDetail?.(id)
        ?? globalThis.__naviaE2EMediaCancellationInitiator?.(id) ?? null, taskId),
    ]);
    return withStageACancelDetail(observation, detail);
  } catch {
    return observation;
  } finally {
    clearTimeout(timeout);
    if (abort) signal?.removeEventListener("abort", abort);
  }
}

export async function readRefreshedStageACancelObservation(trace, options) {
  const { taskId, sourceIdentity } = options;
  const scope = { taskId, sourceIdentity };
  const initial = trace?.cancelObservation(scope);
  if (!validateStageACancelObservation(initial).ok) return null;
  const enriched = await readStageACancelInitiator(initial, options);
  // The worker query can outlive the runner frame. Retain only its closed
  // detail; the trace remains authoritative for scope, navigation and masks.
  const refreshed = trace.cancelObservation(scope);
  if (!validateStageACancelObservation(refreshed).ok) return null;
  if (!validateStageACancelObservation(enriched).ok || !Object.hasOwn(enriched, "initiator")) return refreshed;
  const detail = Object.hasOwn(enriched, "sourceChange")
    ? { initiator: enriched.initiator, sourceChange: enriched.sourceChange } : enriched.initiator;
  return withStageACancelDetail(refreshed, detail);
}

export function projectStageACancelObservation(value) {
  if (!validateStageACancelObservation(value).ok) return null;
  return ROUTES.flatMap((route, routeIndex) => ACTORS.flatMap((actor, actorIndex) => {
    const bit = 1 << (routeIndex * ACTORS.length + actorIndex);
    return value.requestMask & bit ? [{ route, actor, http2xxObserved: Boolean(value.http2xxMask & bit) }] : [];
  }));
}

export function validatePrivateStageACancelObservation(value) {
  const ok = Boolean(value && typeof value === "object" && !Array.isArray(value)
    && Object.keys(value).sort().join(",") === "observed,sourceIdentity,taskId"
    && typeof value.taskId === "string" && /^media_task_[0-9a-f]{32}$/.test(value.taskId)
    && typeof value.sourceIdentity === "string" && value.sourceIdentity.length > 0
    && validateStageACancelObservation(value.observed).ok);
  return { ok };
}

export function projectBoundStageACancelObservation(value, { taskId, sourceIdentity }) {
  return validatePrivateStageACancelObservation(value).ok
    && value.taskId === taskId && value.sourceIdentity === sourceIdentity ? value.observed : null;
}

function failureClass(code) {
  if (code == null) return "absent";
  if (code === "V3_MEDIA_TASK_CANCELLED") return "cancelled";
  if (code === "V3_MEDIA_CLEANUP_INCOMPLETE") return "cleanup-incomplete";
  if (typeof code === "string" && code.startsWith("V3_ASR_")) return "asr";
  if (typeof code === "string" && code.startsWith("V3_MEDIA_CREDENTIAL_")) return "credential";
  return "other";
}

// Compare only a canonical video route and a normalized part, not tracking
// parameters, hashes, playback metadata, or browser navigation generations.
function navigationRelation(url, boundVideo, boundPart) {
  if (typeof url !== "string") return "unknown";
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password) return "unknown";
    if (parsed.hostname !== "www.bilibili.com") return "different";
    if (parsed.origin !== "https://www.bilibili.com") return "unknown";
    const path = /^\/video\/(BV[0-9A-Za-z]{10})\/?$/.exec(parsed.pathname);
    if (!path) return parsed.pathname.startsWith("/video/") ? "unknown" : "different";
    const parts = parsed.searchParams.getAll("p");
    const part = /^0*([1-9][0-9]*)$/.exec(parts[0] ?? "1")?.[1];
    if (parts.length > 1 || !part) return "unknown";
    return path[1] === boundVideo && part === boundPart ? "same" : "different";
  } catch { return "unknown"; }
}

/** Passive, bounded facts only. No request is sent and no input text survives. */
export function createStageACausalTrace({ origin, identity, limit = 64 }) {
  const base = new URL(origin);
  if (base.hostname !== "127.0.0.1" || base.protocol !== "http:"
    || base.href !== `${base.origin}/` || !Number.isInteger(limit) || limit < 1 || limit > 256) {
    throw new Error("Invalid Stage A trace binding");
  }
  const events = [];
  let sequence = 0;
  let dropped = 0;
  let cancellationStarts = 0;
  let requestMask = 0;
  let http2xxMask = 0;
  let scope = null;
  let navigationAttempted = false;
  let navigation = null;
  let navigationAtRequest = null;
  const pending = new WeakMap();
  const sameScope = (left, right) => left?.taskId === right?.taskId && left?.sourceIdentity === right?.sourceIdentity;
  function currentNavigation() {
    if (navigation && !sameScope(navigation, identity())) {
      navigation = null;
      navigationAtRequest = UNKNOWN_NAVIGATION;
    }
    return navigation;
  }
  function route(url) {
    try {
      const parsed = new URL(url);
      const expected = identity();
      if (parsed.origin !== base.origin || parsed.username || parsed.password
        || !/^media_task_[0-9a-f]{32}$/.test(expected?.taskId ?? "")
        || typeof expected?.sourceIdentity !== "string" || !expected.sourceIdentity) return null;
      const root = `/v1/media/task-projections/${expected.taskId}`;
      if (parsed.pathname === root) return { kind: "projection", expected };
      if (parsed.pathname === `/v1/media/outline-tasks/${expected.taskId}/cancel`) {
        return { kind: "outline-cancel", expected };
      }
      if (parsed.pathname === `/v1/media/acquisitions/${expected.taskId}`) {
        return { kind: "acquisition-cancel", expected };
      }
      return null;
    } catch { return null; }
  }
  function append(event) {
    events.push({ sequence: ++sequence, ...event });
    if (events.length > limit) { events.shift(); dropped += 1; }
  }
  return {
    armNavigation({ taskId, sourceIdentity, frame, url }) {
      if (navigationAttempted || navigationAtRequest) return false;
      navigationAttempted = true;
      if (!frame || typeof frame !== "object" || !/^media_task_[0-9a-f]{32}$/.test(taskId ?? "")
          || typeof sourceIdentity !== "string" || !sameScope({ taskId, sourceIdentity }, identity())) return false;
      const bound = /^portal:bilibili:(BV[0-9A-Za-z]{10}):[^:]+:(?:p|part-)?([1-9][0-9]*)$/.exec(sourceIdentity);
      if (!bound || navigationRelation(url, bound[1], bound[2]) !== "same") return false;
      navigation = { taskId, sourceIdentity, frame, video: bound[1], part: bound[2],
        observed: false, relation: "same", gap: false, returned: false };
      return true;
    },
    observeNavigation({ frame, url }) {
      const binding = currentNavigation();
      if (!binding || navigationAtRequest || binding.frame !== frame) return;
      const relation = navigationRelation(url, binding.video, binding.part);
      if (relation === "unknown") binding.gap = true;
      if (relation === "same" && binding.relation === "different") binding.returned = true;
      binding.observed = true;
      binding.relation = relation;
    },
    invalidateNavigation() {
      navigationAttempted = true;
      navigation = null;
      navigationAtRequest = UNKNOWN_NAVIGATION;
    },
    request({ url, method, actor, requestKey, ownedWorker = false }) {
      const binding = currentNavigation();
      const matched = route(url);
      if (!matched || method !== (matched.kind === "outline-cancel" ? "POST" : "DELETE")) return;
      scope ??= { taskId: matched.expected.taskId, sourceIdentity: matched.expected.sourceIdentity };
      if (matched.expected.taskId !== scope.taskId || matched.expected.sourceIdentity !== scope.sourceIdentity) return;
      const actorIndex = ACTORS.indexOf(actor);
      const safeActorIndex = actorIndex < 0 ? ACTORS.indexOf("unknown") : actorIndex;
      const bit = 1 << (ROUTES.indexOf(matched.kind) * ACTORS.length + safeActorIndex);
      requestMask |= bit;
      if (bit === workerProjectionBit && ownedWorker === true && navigationAtRequest === null) {
        // A request callback freezes the prefix. Later navigations cannot
        // change what was seen before it, and this is not causal proof.
        navigationAtRequest = binding?.observed ? {
          runnerMainFrame: "observed", guardFrameBinding: "unknown", relationAtWorkerRequest: binding.relation,
          returnedBeforeWorkerRequest: binding.relation === "unknown" ? null : binding.returned ? true
            : binding.relation === "different" && !binding.gap ? false : null,
        } : UNKNOWN_NAVIGATION;
      }
      if (requestKey && typeof requestKey === "object") pending.set(requestKey, {
        bit, taskId: matched.expected.taskId, sourceIdentity: matched.expected.sourceIdentity, kind: matched.kind,
      });
      cancellationStarts += 1;
      append({ kind: "cancel-request-start", route: matched.kind, actor: ACTORS[safeActorIndex] });
      return bit === workerProjectionBit;
    },
    response({ url, status, requestKey }) {
      const started = pending.get(requestKey);
      if (!started) return;
      pending.delete(requestKey);
      const matched = route(url);
      if (!matched || matched.kind !== started.kind || matched.expected.taskId !== started.taskId
          || matched.expected.sourceIdentity !== started.sourceIdentity) return;
      if (Number.isInteger(status) && status >= 200 && status < 300) http2xxMask |= started.bit;
    },
    cancelObservation(expectedScope) {
      currentNavigation();
      const expected = identity();
      if (!/^media_task_[0-9a-f]{32}$/.test(expected?.taskId ?? "")
        || typeof expected.sourceIdentity !== "string" || !expected.sourceIdentity
        || (expectedScope && !sameScope(expected, expectedScope)) || (scope && !sameScope(expected, scope))) return null;
      return { requestMask, http2xxMask, ...(navigationAttempted || navigationAtRequest
        ? { navObservation: { ...(navigationAtRequest ?? UNKNOWN_NAVIGATION) } } : {}) };
    },
    canReadProjection({ url, method, status }) {
      return method === "GET" && status === 200 && route(url)?.kind === "projection";
    },
    projection({ url, method, status, body }) {
      const matched = route(url);
      if (matched?.kind !== "projection" || method !== "GET" || status !== 200) return;
      const value = body?.data?.projection;
      if (!value || value.schemaVersion !== "v3-media-transcript-projection/v1"
        || value.taskId !== matched.expected.taskId
        || value.sourceIdentity !== matched.expected.sourceIdentity
        || !STATES.has(value.state) || typeof value.terminal !== "boolean"
        || !CLEANUP.has(value.cleanupStatus)) return;
      append({ kind: "projection", state: value.state, terminal: value.terminal,
        cleanup: value.cleanupStatus, failureClass: failureClass(value.failureCode) });
    },
    snapshot() {
      return { schemaVersion: "navia-stage-a-causal-trace/v1", cancellationStarts,
        totalEvents: sequence, dropped, events: events.map(event => ({ ...event })) };
    },
  };
}
