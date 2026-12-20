/**
 * Companion on-demand launch — the ONE contract between the Navia extension
 * and the local native messaging host `com.navia.companion`.
 *
 * Rules this module owns (and nothing else may re-decide):
 *
 * 1. The extension sends EXACTLY `{ action: "ensureRunning" }` or
 *    `{ action: "getStatus" }` — no other key, no other action.
 * 2. The host answers `{ state, runtimeInstanceId }`. Only `ready` and
 *    `busy` may carry a `runtime_<32 lower hex>` instance id; every other
 *    state must carry `null`.
 * 3. Only the fixed managed extension id forces the native path. Every other
 *    extension id keeps the existing manual Runtime behaviour and never
 *    touches the native host.
 * 4. A native call is only ever reachable from a TRUSTED extension surface
 *    (sidepanel.html / workspace.html). An ordinary web page, a content
 *    script and an embedded hidden page are refused before any native call.
 * 5. At most one ensure per surface launch; status polling never launches.
 * 6. Nothing here authorizes media, a Provider, a paid call or a capture.
 *    Launching the companion starts a local process; it grants nothing.
 *
 * This module has NO chrome/runtime dependency: every effect is injected, so
 * the contract is unit-testable without a browser, a host or a Runtime.
 */

export const COMPANION_NATIVE_HOST_NAME = "com.navia.companion";

/** The fixed managed id. Only this id forces the native on-demand launch. */
export const MANAGED_COMPANION_EXTENSION_ID = "jmjganemebepphmnhidpgfkflgbpeapf";

/** The single Background message type of the launch path. */
export const COMPANION_LAUNCH_MESSAGE_TYPE = "navia.companion.launch";
export const OPEN_NAVIA_PANEL = "navia.openFloatingPanel";
export const CLAIM_FLOATING_PANEL = "navia.claimFloatingPanel";
export const FLOATING_PANEL_PATH = "sidepanel.html?naviaInPage=1";

function isBilibiliVideoPage(value?: string): boolean {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.origin === "https://www.bilibili.com" && !url.username && !url.password
      && url.pathname.startsWith("/video/") && url.pathname.length > "/video/".length;
  } catch {
    return false;
  }
}

// A content script can request the panel, never a native operation or a target tab.
export function canOpenPortalPanel(message: unknown, sender: chrome.runtime.MessageSender, id: string): boolean {
  return isManagedCompanionExtensionId(id) && sender.id === id && sender.frameId === 0
    && sender.tab?.active === true && typeof sender.tab.id === "number"
    // Chrome can retain the document URL after replaceState changes the tab URL.
    // This authorizes opening UI only, not a media identity or acquisition.
    && (sender.documentLifecycle === undefined || sender.documentLifecycle === "active")
    && isBilibiliVideoPage(sender.url) && isBilibiliVideoPage(sender.tab.url)
    && typeof message === "object" && message !== null && Object.keys(message).length === 1
    && (message as {type?: unknown}).type === OPEN_NAVIA_PANEL;
}

// The page can embed a web-accessible resource itself. Only the clicked
// launcher receives a short-lived ticket, passed directly to its own frame.
export function createFloatingPanelTickets(id: string) {
  const pending = new Map<number, { ticket: string; expires: number }>();
  return {
    issue(message: unknown, sender: chrome.runtime.MessageSender) {
      if (!canOpenPortalPanel(message, sender, id)) return null;
      const ticket = crypto.randomUUID();
      pending.set(sender.tab!.id!, { ticket, expires: Date.now() + 30000 });
      return ticket;
    },
    claim(ticket: unknown, sender: chrome.runtime.MessageSender) {
      const tabId = sender.tab?.id;
      if (typeof tabId !== "number" || !sender.tab?.active || !isBilibiliVideoPage(sender.tab.url)
        || sender.id !== id || !sender.frameId || sender.frameId < 0
        || (sender.documentLifecycle !== undefined && sender.documentLifecycle !== "active")
        || sender.url !== `chrome-extension://${id}/${FLOATING_PANEL_PATH}`) return false;
      const record = pending.get(tabId);
      if (!record || record.ticket !== ticket) return false;
      pending.delete(tabId);
      return Date.now() < record.expires;
    },
    forget(tabId: number) { pending.delete(tabId); }
  };
}

/** The only extension documents allowed to ask for a launch. */
export const COMPANION_TRUSTED_SURFACES: readonly string[] = Object.freeze(["sidepanel.html", "workspace.html"]);

export const COMPANION_NATIVE_ACTIONS = Object.freeze(["ensureRunning", "getStatus"] as const);
export type CompanionNativeAction = (typeof COMPANION_NATIVE_ACTIONS)[number];

export const COMPANION_NATIVE_STATES = Object.freeze([
  "starting",
  "ready",
  "offline",
  "wsl_missing",
  "pairing_required",
  "port_conflict",
  "failed",
  "busy"
] as const);
export type CompanionNativeState = (typeof COMPANION_NATIVE_STATES)[number];

export type CompanionNativeResponse = Readonly<{
  state: CompanionNativeState;
  runtimeInstanceId: string | null;
}>;

export type CompanionNativeRequest = Readonly<{ action: CompanionNativeAction }>;

/** `runtime_` + exactly 32 lower-case hex characters. */
export const COMPANION_RUNTIME_INSTANCE_ID_PATTERN = /^runtime_[a-f0-9]{32}$/;

/** Bounded getStatus wait after the single ensureRunning. */
export const COMPANION_STATUS_POLL = Object.freeze({
  intervalMs: 1_000,
  maxAttempts: 10,
  deadlineMs: 12_000
});

/** A single native message must never hang the Background. */
export const COMPANION_NATIVE_TIMEOUT_MS = 8_000;

export function isCompanionRuntimeInstanceId(value: unknown): value is string {
  return typeof value === "string" && COMPANION_RUNTIME_INSTANCE_ID_PATTERN.test(value);
}

export function isCompanionNativeAction(value: unknown): value is CompanionNativeAction {
  return value === "ensureRunning" || value === "getStatus";
}

export function isCompanionNativeState(value: unknown): value is CompanionNativeState {
  return typeof value === "string" && (COMPANION_NATIVE_STATES as readonly string[]).includes(value);
}

/** Only `ready` and `busy` prove a live instance and may carry its id. */
export function companionStateCarriesInstanceId(state: CompanionNativeState): boolean {
  return state === "ready" || state === "busy";
}

export function isManagedCompanionExtensionId(extensionId: string | null | undefined): boolean {
  return extensionId === MANAGED_COMPANION_EXTENSION_ID;
}

/** The exact request object. Nothing else is ever put on the native channel. */
export function buildCompanionNativeRequest(action: CompanionNativeAction): CompanionNativeRequest {
  if (!isCompanionNativeAction(action)) throw new Error("companion_native_action_invalid");
  return Object.freeze({ action });
}

/**
 * Strict reader of a host answer. An unknown state, a missing instance id on
 * ready/busy, an instance id on any other state and a malformed id are ALL
 * refused — the caller then reports an upgrade instead of guessing.
 */
export function parseCompanionNativeResponse(value: unknown): CompanionNativeResponse | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const state = record.state;
  if (!isCompanionNativeState(state)) return null;
  const rawInstanceId = record.runtimeInstanceId;
  if (companionStateCarriesInstanceId(state)) {
    if (!isCompanionRuntimeInstanceId(rawInstanceId)) return null;
    return Object.freeze({ state, runtimeInstanceId: rawInstanceId });
  }
  if (rawInstanceId !== null && rawInstanceId !== undefined) return null;
  return Object.freeze({ state, runtimeInstanceId: null });
}

export type CompanionLaunchCommand = "auto" | "recheck" | "retry";

export function parseCompanionLaunchMessage(message: unknown): CompanionLaunchCommand | null {
  if (!message || typeof message !== "object" || Array.isArray(message)) return null;
  const record = message as Record<string, unknown>;
  if (record.type !== COMPANION_LAUNCH_MESSAGE_TYPE) return null;
  const command = record.command === undefined ? "auto" : record.command;
  if (command === "auto" || command === "recheck" || command === "retry") return command;
  return null;
}

export type CompanionSenderFacts = {
  senderId: string | undefined;
  senderUrl: string | undefined;
  hasTab: boolean;
  tabUrl: string | undefined;
};

export type CompanionTrust = {
  extensionId: string;
  extensionBaseUrl: string;
};

/**
 * The sender gate. A launch is allowed only from THIS extension, from one of
 * the trusted extension documents, and never from an embedded/hidden page:
 * an in-page panel flag or a host tab that is not itself an extension page
 * is refused.
 */
export function isTrustedCompanionSurfaceSender(facts: CompanionSenderFacts, trust: CompanionTrust): boolean {
  if (!trust.extensionId || !trust.extensionBaseUrl) return false;
  if (facts.senderId !== trust.extensionId) return false;
  const url = facts.senderUrl;
  if (typeof url !== "string" || !url.startsWith(trust.extensionBaseUrl)) return false;
  const relative = url.slice(trust.extensionBaseUrl.length).split("#", 1)[0];
  const separator = relative.indexOf("?");
  const path = (separator === -1 ? relative : relative.slice(0, separator)).replace(/^\/+/, "");
  const query = separator === -1 ? "" : relative.slice(separator + 1);
  if (!COMPANION_TRUSTED_SURFACES.includes(path)) return false;
  if (isEmbeddedCompanionSurfaceQuery(query)) return false;
  if (facts.hasTab && (typeof facts.tabUrl !== "string" || !facts.tabUrl.startsWith(trust.extensionBaseUrl))) return false;
  return true;
}

/** The in-page (embedded, hidden) panel marker — never an auto-launch source. */
export function isEmbeddedCompanionSurfaceQuery(query: string): boolean {
  if (!query) return false;
  const params = new URLSearchParams(query);
  return params.has("naviaInPage") || params.has("naviaEmbedded");
}

/** The document-side mirror of the gate, so an embedded panel never even asks. */
export function isCompanionSurfaceDocument(location: { href?: string; search?: string; protocol?: string }): boolean {
  const protocol = location.protocol ?? "";
  if (protocol !== "chrome-extension:") return false;
  const search = location.search ?? (location.href ? location.href.slice(location.href.indexOf("?")) : "");
  const query = search.startsWith("?") ? search.slice(1) : search;
  return !isEmbeddedCompanionSurfaceQuery(query);
}

class CompanionNativeUnavailableError extends Error {}
class CompanionNativeTimeoutError extends Error {}
class CompanionNativeInvalidResponseError extends Error {}

export const COMPANION_NATIVE_OUTCOMES = Object.freeze([
  "manual",
  "native_state",
  "timeout",
  "host_unavailable",
  "upgrade_required"
] as const);
export type CompanionNativeOutcomeKind = (typeof COMPANION_NATIVE_OUTCOMES)[number];

export type CompanionNativeReport = Readonly<{
  managed: boolean;
  outcome: CompanionNativeOutcomeKind;
  state: CompanionNativeState | null;
  runtimeInstanceId: string | null;
  detail: string | null;
  action: CompanionNativeAction | null;
  ensureAttempts: number;
  statusPolls: number;
}>;

export type CompanionCoordinatorDeps = {
  extensionId: string | null | undefined;
  sendNativeMessage: (request: CompanionNativeRequest) => Promise<unknown>;
  now: () => number;
  delay: (ms: number) => Promise<void>;
  nativeTimeoutMs?: number;
  poll?: { intervalMs: number; maxAttempts: number; deadlineMs: number };
};

function classifyNativeFailure(failure: unknown): CompanionNativeOutcomeKind {
  if (failure instanceof CompanionNativeInvalidResponseError) return "upgrade_required";
  if (failure instanceof CompanionNativeTimeoutError) return "host_unavailable";
  if (failure instanceof CompanionNativeUnavailableError) return "host_unavailable";
  return "host_unavailable";
}

/** States for which an explicit user retry may ask the host to launch again. */
const RELAUNCHABLE_STATES: readonly CompanionNativeState[] = Object.freeze([
  "pairing_required",
  "starting",
  "offline",
  "failed",
  "wsl_missing",
  "port_conflict"
]);

/**
 * The Background owner of the native channel.
 *
 * - Unmanaged extension id: nothing is ever sent.
 * - Concurrent requests share ONE in-flight run (de-duplication).
 * - New surfaces check first after the initial ensure and restart only if offline.
 * - Every run is bounded: one native timeout, a bounded status poll.
 */
export function createCompanionNativeCoordinator(deps: CompanionCoordinatorDeps) {
  const poll = deps.poll ?? COMPANION_STATUS_POLL;
  const nativeTimeoutMs = deps.nativeTimeoutMs ?? COMPANION_NATIVE_TIMEOUT_MS;
  let inFlight: Promise<CompanionNativeReport> | null = null;
  let ensureAttempts = 0;
  let lastReport: CompanionNativeReport | null = null;

  function build(
    outcome: CompanionNativeOutcomeKind,
    state: CompanionNativeState | null,
    runtimeInstanceId: string | null,
    detail: string | null,
    action: CompanionNativeAction | null,
    statusPolls: number
  ): CompanionNativeReport {
    return Object.freeze({
      managed: true,
      outcome,
      state,
      runtimeInstanceId,
      detail,
      action,
      ensureAttempts,
      statusPolls
    });
  }

  async function nativeCall(action: CompanionNativeAction): Promise<CompanionNativeResponse> {
    const request = buildCompanionNativeRequest(action);
    const call = Promise.resolve()
      .then(() => deps.sendNativeMessage(request))
      .then((value) => ({ ok: true as const, value }), (error: unknown) => ({ ok: false as const, error }));
    const timeout = deps.delay(nativeTimeoutMs).then(() => ({
      ok: false as const,
      error: new CompanionNativeTimeoutError("companion_native_timeout")
    }));
    const result = await Promise.race([call, timeout]);
    if (!result.ok) {
      throw result.error instanceof Error ? result.error : new CompanionNativeUnavailableError("companion_native_failed");
    }
    const parsed = parseCompanionNativeResponse(result.value);
    if (!parsed) throw new CompanionNativeInvalidResponseError("companion_native_invalid_response");
    return parsed;
  }

  function nextAction(command: CompanionLaunchCommand): CompanionNativeAction {
    if (command === "recheck") return "getStatus";
    if (command === "auto") return ensureAttempts === 0 ? "ensureRunning" : "getStatus";
    // A deliberate retry after a repair must work regardless of worker age.
    const lastProvedLive = lastReport?.outcome === "native_state"
      && lastReport.state !== null
      && companionStateCarriesInstanceId(lastReport.state);
    const relaunchable = !lastReport
      || lastReport.outcome !== "native_state"
      || (lastReport.state !== null && RELAUNCHABLE_STATES.includes(lastReport.state));
    return !lastProvedLive && relaunchable ? "ensureRunning" : "getStatus";
  }

  async function run(command: CompanionLaunchCommand): Promise<CompanionNativeReport> {
    if (!isManagedCompanionExtensionId(deps.extensionId)) {
      return Object.freeze({
        managed: false,
        outcome: "manual" as const,
        state: null,
        runtimeInstanceId: null,
        detail: "unmanaged_extension_id",
        action: null,
        ensureAttempts: 0,
        statusPolls: 0
      });
    }

    const firstAction = nextAction(command);
    if (firstAction === "ensureRunning") ensureAttempts += 1;

    let current: CompanionNativeResponse;
    try {
      current = await nativeCall(firstAction);
    } catch (failure) {
      return build(classifyNativeFailure(failure), null, null, "native_call_failed", firstAction, 0);
    }

    let statusPolls = 0;
    let lastAction: CompanionNativeAction = firstAction;
    // A newly opened surface may outlive a manually stopped tray. Reuse a
    // healthy instance, but ensure once on confirmed absence, never on timeout.
    if (command === "auto" && firstAction === "getStatus" && current.state === "offline") {
      lastAction = "ensureRunning";
      ensureAttempts += 1;
      try {
        current = await nativeCall(lastAction);
      } catch (failure) {
        return build(classifyNativeFailure(failure), null, null, "native_call_failed", lastAction, 0);
      }
    }
    if (current.state === "starting") {
      const startedAt = deps.now();
      for (;;) {
        if (statusPolls >= poll.maxAttempts || deps.now() - startedAt >= poll.deadlineMs) {
          return build("timeout", "starting", null, "status_poll_timeout", lastAction, statusPolls);
        }
        await deps.delay(poll.intervalMs);
        statusPolls += 1;
        lastAction = "getStatus";
        try {
          current = await nativeCall("getStatus");
        } catch (failure) {
          return build(classifyNativeFailure(failure), null, null, "native_status_failed", lastAction, statusPolls);
        }
        if (current.state !== "starting") break;
      }
    }

    return build("native_state", current.state, current.runtimeInstanceId, null, lastAction, statusPolls);
  }

  return {
    request(command: CompanionLaunchCommand): Promise<CompanionNativeReport> {
      if (inFlight) return inFlight;
      const promise = run(command);
      inFlight = promise;
      void promise.then(
        (report) => {
          lastReport = report;
          if (inFlight === promise) inFlight = null;
        },
        () => {
          if (inFlight === promise) inFlight = null;
        }
      );
      return promise;
    },
    snapshot(): { ensureAttempts: number; lastReport: CompanionNativeReport | null; busy: boolean } {
      return { ensureAttempts, lastReport, busy: inFlight !== null };
    }
  };
}

export type CompanionLaunchStatus =
  | "manual"
  | "starting"
  | "online"
  | "busy"
  | "offline"
  | "wsl_missing"
  | "pairing_required"
  | "port_conflict"
  | "failed"
  | "host_unavailable"
  | "upgrade_required"
  | "timeout"
  | "status_mismatch"
  | "session_mismatch"
  | "session_unavailable"
  | "verification_unavailable"
  | "refused"
  | "request_failed";

export type CompanionLaunchOutcome = Readonly<{
  status: CompanionLaunchStatus;
  nativeState: CompanionNativeState | null;
  runtimeInstanceId: string | null;
  /** True only when native answer, /v1/companion/status and session identity agree. */
  verified: boolean;
  online: boolean;
  detail: string | null;
  ensureAttempts: number;
}>;

export type CompanionInstanceVerification =
  | { ok: true; runtimeInstanceId: string; source: string }
  | { ok: false; reason: string };

export type CompanionLaunchSessionDeps = {
  requestNative: (command: CompanionLaunchCommand) => Promise<unknown>;
  verifyInstance: (runtimeInstanceId: string) => Promise<CompanionInstanceVerification>;
};

export function parseCompanionNativeReport(value: unknown): CompanionNativeReport | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (typeof record.managed !== "boolean") return null;
  const rawOutcome = record.outcome;
  if (typeof rawOutcome !== "string"
    || !(COMPANION_NATIVE_OUTCOMES as readonly string[]).includes(rawOutcome)) return null;
  const outcome = rawOutcome as CompanionNativeOutcomeKind;
  const state = record.state === null || record.state === undefined ? null : record.state;
  if (state !== null && !isCompanionNativeState(state)) return null;
  const instanceId = record.runtimeInstanceId === undefined ? null : record.runtimeInstanceId;
  if (instanceId !== null && !isCompanionRuntimeInstanceId(instanceId)) return null;
  if (state !== null && companionStateCarriesInstanceId(state) && instanceId === null) return null;
  if (state !== null && !companionStateCarriesInstanceId(state) && instanceId !== null) return null;
  return Object.freeze({
    managed: record.managed,
    outcome,
    state,
    runtimeInstanceId: instanceId,
    detail: typeof record.detail === "string" ? record.detail : null,
    action: isCompanionNativeAction(record.action) ? record.action : null,
    ensureAttempts: typeof record.ensureAttempts === "number" ? record.ensureAttempts : 0,
    statusPolls: typeof record.statusPolls === "number" ? record.statusPolls : 0
  });
}

export function parseCompanionLaunchResponse(value: unknown): { ok: true; report: CompanionNativeReport } | { ok: false } | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (record.ok !== true) return { ok: false };
  const report = parseCompanionNativeReport(record.report);
  if (!report) return null;
  return { ok: true, report };
}

const VERIFICATION_FAILURE_STATUS: Readonly<Record<string, CompanionLaunchStatus>> = Object.freeze({
  status_unavailable: "verification_unavailable",
  status_instance_mismatch: "status_mismatch",
  session_instance_mismatch: "session_mismatch",
  session_conflict: "session_mismatch",
  pairing_required: "pairing_required",
  session_bootstrap_failed: "session_unavailable"
});

function outcome(
  status: CompanionLaunchStatus,
  nativeState: CompanionNativeState | null,
  runtimeInstanceId: string | null,
  verified: boolean,
  detail: string | null,
  ensureAttempts: number
): CompanionLaunchOutcome {
  return Object.freeze({
    status,
    nativeState,
    runtimeInstanceId,
    verified,
    online: verified && (status === "online" || status === "busy"),
    detail,
    ensureAttempts
  });
}

/**
 * The trusted-surface side of the launch: it asks the Background (the only
 * native owner) and then, and ONLY then, verifies the instance.
 *
 * No HTTP request of any kind is made unless the native answer already
 * proved a live instance on the host. A port_conflict / offline / failed
 * answer never causes a request to the local port.
 */
export function createCompanionLaunchSession(deps: CompanionLaunchSessionDeps) {
  let inFlight: Promise<CompanionLaunchOutcome> | null = null;
  let autoRequested = false;

  async function run(command: CompanionLaunchCommand): Promise<CompanionLaunchOutcome> {
    let raw: unknown;
    try {
      raw = await deps.requestNative(command);
    } catch {
      return outcome("request_failed", null, null, false, "background_unreachable", 0);
    }
    const parsed = parseCompanionLaunchResponse(raw);
    if (!parsed) return outcome("request_failed", null, null, false, "background_response_invalid", 0);
    if (!parsed.ok) return outcome("refused", null, null, false, "untrusted_sender", 0);

    const report = parsed.report;
    if (!report.managed || report.outcome === "manual") {
      return outcome("manual", null, null, false, report.detail, report.ensureAttempts);
    }
    if (report.outcome === "host_unavailable") {
      return outcome("host_unavailable", report.state, null, false, report.detail, report.ensureAttempts);
    }
    if (report.outcome === "upgrade_required") {
      return outcome("upgrade_required", report.state, null, false, report.detail, report.ensureAttempts);
    }
    if (report.outcome === "timeout") {
      return outcome("timeout", report.state, null, false, report.detail, report.ensureAttempts);
    }

    const state = report.state;
    if (state === null) {
      return outcome("request_failed", null, null, false, "native_state_missing", report.ensureAttempts);
    }
    if (!companionStateCarriesInstanceId(state) || report.runtimeInstanceId === null) {
      // No instance was proved, so nothing is sent to the local port at all.
      const status: CompanionLaunchStatus = state === "ready" || state === "busy"
        ? "verification_unavailable"
        : state;
      return outcome(status, state, null, false, null, report.ensureAttempts);
    }

    const instanceId = report.runtimeInstanceId;
    let verification: CompanionInstanceVerification;
    try {
      verification = await deps.verifyInstance(instanceId);
    } catch {
      return outcome("verification_unavailable", state, instanceId, false, "verification_threw", report.ensureAttempts);
    }
    if (verification.ok) {
      if (verification.runtimeInstanceId === instanceId) {
        return outcome(state === "busy" ? "busy" : "online", state, instanceId, true, null, report.ensureAttempts);
      }
      return outcome("status_mismatch", state, instanceId, false, "status_instance_mismatch", report.ensureAttempts);
    }
    const status = VERIFICATION_FAILURE_STATUS[verification.reason] ?? "verification_unavailable";
    return outcome(status, state, instanceId, false, verification.reason, report.ensureAttempts);
  }

  return {
    start(command: CompanionLaunchCommand): Promise<CompanionLaunchOutcome> {
      // The automatic path asks once per document lifetime; a later visible
      // event is a plain status re-check, never a second ensure.
      const effective: CompanionLaunchCommand = command === "auto"
        ? (autoRequested ? "recheck" : (autoRequested = true, "auto"))
        : command;
      if (inFlight) return inFlight;
      const promise = run(effective);
      inFlight = promise;
      void promise.then(
        () => { if (inFlight === promise) inFlight = null; },
        () => { if (inFlight === promise) inFlight = null; }
      );
      return promise;
    },
    get busy(): boolean {
      return inFlight !== null;
    }
  };
}

export type CompanionStatusCopy = Readonly<{
  title: string;
  detail: string;
  showInstall: boolean;
  showUpgrade: boolean;
  showRecheck: boolean;
  showRetry: boolean;
}>;

const RETRYABLE_STATUSES: readonly CompanionLaunchStatus[] = Object.freeze([
  "pairing_required",
  "offline",
  "failed",
  "timeout",
  "wsl_missing",
  "port_conflict",
  "host_unavailable",
  "upgrade_required",
  "session_unavailable",
  "verification_unavailable"
]);

const STATUS_COPY: Readonly<Record<CompanionLaunchStatus, { title: string; detail: string }>> = Object.freeze({
  manual: { title: "手动 Runtime 模式", detail: "当前扩展保持手动连接本地 Runtime，不会自动唤起本机伴侣。" },
  starting: { title: "正在启动本机伴侣…", detail: "已发出一次唤起，正在等待本机伴侣就绪。" },
  online: { title: "本机伴侣已就绪", detail: "实例身份与本机状态、当前会话一致，可以正常使用。" },
  busy: { title: "本机伴侣正忙", detail: "实例身份已校验通过，但本机伴侣正在处理其他任务，请稍后重新检查。" },
  offline: { title: "本机伴侣未启动", detail: "已唤起但仍未启动，请确认桌面端已安装并允许被唤起。" },
  wsl_missing: { title: "未检测到 WSL 运行环境", detail: "本机伴侣需要 WSL，请先安装或启用后重试。" },
  pairing_required: { title: "本机伴侣尚未配对", detail: "打开 Navia.exe，选择「安装 / 修复关联」，完成后重新连接。" },
  port_conflict: { title: "无法连接新的伴侣", detail: "请确认旧版伴侣已正常退出，再重新连接。不要关闭不认识的程序。" },
  failed: { title: "本机伴侣启动失败", detail: "右键点击托盘里的 Navia，选择「诊断」查看状态，再重新连接。" },
  host_unavailable: { title: "无法联系本机伴侣", detail: "组件可能尚未安装或关联已失效。打开 Navia.exe，选择「安装 / 修复关联」，完成后重新连接。" },
  upgrade_required: { title: "本机伴侣与扩展版本不匹配", detail: "请使用同一安装包中的 Navia.exe 修复关联，并在 Chrome 扩展管理页重新加载 Navia。" },
  timeout: { title: "本机伴侣启动时间较长", detail: "请稍候，在托盘中查看伴侣状态，再重新连接。" },
  status_mismatch: { title: "实例身份不一致", detail: "本机状态与唤起返回的实例不一致，已停止连接，请重新检查。" },
  session_mismatch: { title: "会话与当前实例不一致", detail: "已有会话绑定到另一个实例，请先断开会话再重新连接。" },
  session_unavailable: { title: "无法建立安全会话", detail: "实例已就绪，但会话建立失败，请重新检查或手动连接。" },
  verification_unavailable: { title: "无法校验本机状态", detail: "实例已就绪，但状态接口不可达，已停止连接，请重新检查。" },
  refused: { title: "已拒绝该请求", detail: "只有可信的 Navia 扩展页面可以唤起本机伴侣。" },
  request_failed: { title: "唤起请求失败", detail: "无法与扩展后台通信，请重新打开侧栏后重试。" }
});

/** The immediate Chinese status plus install / upgrade / recheck / retry guidance. */
export function companionStatusCopy(status: CompanionLaunchStatus): CompanionStatusCopy {
  const copy = STATUS_COPY[status] ?? STATUS_COPY.request_failed;
  return Object.freeze({
    title: copy.title,
    detail: copy.detail,
    showInstall: status === "host_unavailable",
    showUpgrade: status === "upgrade_required",
    showRecheck: status !== "manual" && status !== "online",
    showRetry: RETRYABLE_STATUSES.includes(status)
  });
}
