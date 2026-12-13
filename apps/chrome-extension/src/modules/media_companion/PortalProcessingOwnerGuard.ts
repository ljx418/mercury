import { mediaNavigationIdentity } from "./localImportEntry";

export const MEDIA_PROCESSING_OWNER_MESSAGE_TYPE = "navia.mediaProcessingOwner/v1" as const;

export type MediaProcessingCancellationInitiator =
  | "tab-removed" | "source-changed" | "permission-revoked" | "policy-revoked" | "cookie-changed" | "unknown";
export type MediaSourceChangeKind = "non-media" | "ambiguous-part" | "different-video" | "different-part" | "invalid-part";

const TASK_ID = /^media_task_[0-9a-f]{32}$/;
const SOURCE_IDENTITY = /^portal:bilibili:([^:]+):([^:]+):([^:]+)$/;

export type MediaProcessingOwnerMessage =
  | {
      type: typeof MEDIA_PROCESSING_OWNER_MESSAGE_TYPE;
      command: "register";
      taskId: string;
      sourceIdentity: string;
      tabId: number;
    }
  | {
      type: typeof MEDIA_PROCESSING_OWNER_MESSAGE_TYPE;
      command: "complete";
      taskId: string;
    };

export function parseMediaProcessingOwnerMessage(value: unknown): MediaProcessingOwnerMessage | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (record.type !== MEDIA_PROCESSING_OWNER_MESSAGE_TYPE) return null;
  if (record.command === "complete" && Object.keys(record).length === 3) {
    return TASK_ID.test(String(record.taskId ?? ""))
      ? (record as MediaProcessingOwnerMessage)
      : null;
  }
  if (
    record.command === "register" &&
    Object.keys(record).length === 5 &&
    TASK_ID.test(String(record.taskId ?? "")) &&
    SOURCE_IDENTITY.test(String(record.sourceIdentity ?? "")) &&
    typeof record.tabId === "number" &&
    Number.isInteger(record.tabId) &&
    record.tabId >= 0
  ) {
    return record as MediaProcessingOwnerMessage;
  }
  return null;
}

export function sourceProcessingIdentity(sourceIdentity: string): string | null {
  const match = SOURCE_IDENTITY.exec(sourceIdentity);
  if (!match) return null;
  const part = /^(?:p|part-)?([1-9][0-9]*)$/.exec(match[3]);
  return part ? `${match[1]}:p${part[1]}` : null;
}

function boundNavigationIdentity(url: string, identity: string | null): string | null {
  if (!identity) return null;
  const parsed = new URL(url);
  if (parsed.searchParams.getAll("p").length > 1) return null;
  if (!/:p0+[1-9][0-9]*$/.test(identity)) return identity;
  if (parsed.origin !== "https://www.bilibili.com" || parsed.username || parsed.password
      || !/^\/video\/[^/]+\/?$/.test(parsed.pathname)) {
    return identity;
  }
  return identity.replace(/:p0+([1-9][0-9]*)$/, ":p$1");
}

function sourceChangeKind(url: string, next: string | null, bound: string): MediaSourceChangeKind {
  if (!next) return "non-media";
  const parsed = new URL(url);
  const parts = parsed.searchParams.getAll("p");
  if (parts.length > 1) return "ambiguous-part";
  const video = /^\/video\/([^/?#]+)/.exec(parsed.pathname)?.[1];
  if (video !== bound.slice(0, bound.lastIndexOf(":p"))) return "different-video";
  return /^0*[1-9][0-9]*$/.test(parts[0] ?? "1") ? "different-part" : "invalid-part";
}

export type MediaProcessingOwnerGuardPort = {
  register(binding: { taskId: string; sourceIdentity: string; tabId: number }): Promise<boolean>;
  complete(taskId: string): Promise<boolean>;
};

export type MediaProcessingOwnerCancellationOutcome = {
  /** The tasks whose local work was stopped. */
  cancelledTaskIds: string[];
  /** The cancellations that FAILED. Their binding stays. */
  failures: Array<{ taskId: string; reason: string }>;
};

export type MediaProcessingOwnerTerminalEvidence = {
  /** The task the evidence belongs to. */
  taskId: string;
  /** The terminal label of the transcript projection. */
  transcriptTerminal: boolean;
  /** The state of the transcript projection. */
  transcriptState: string;
  /** The cleanup status of the local processing. */
  cleanupStatus: string;
  /** The CURRENT source authority of the task, when it exists. */
  authorityTaskId: string | null;
  /** The state of the CURRENT source authority. */
  authorityState: string | null;
};

/**
 * The ACTUAL terminal evidence of a local processing lifetime.
 *
 * The TRANSCRIPT terminal label alone is not the evidence of the local
 * processing: the cleanup of the processing and the CURRENT source
 * authority of THIS task are checked as well.  Insufficient evidence keeps
 * the binding and refuses the completion.
 */
export function isProcessingOwnerTerminalEvidence(
  evidence: MediaProcessingOwnerTerminalEvidence
): boolean {
  if (evidence.transcriptTerminal !== true) return false;
  if (!["succeeded", "failed", "cancelled", "blocked", "degraded"].includes(evidence.transcriptState)) {
    return false;
  }
  if (evidence.cleanupStatus !== "complete") return false;
  if (evidence.authorityTaskId !== evidence.taskId) return false;
  return evidence.authorityState === "published" || evidence.authorityState === "cancelled";
}

export type MediaProcessingOwnerDispatch =
  | { kind: "refused" }
  | { kind: "pending"; promise: Promise<boolean> };

/**
 * The ACTUAL Background decision of a processing-owner message.
 *
 * The message is accepted only from THIS extension and only with an exact
 * frozen shape.  The decision lives here so that the Background handler and
 * its cases drive ONE owner instead of two copies of the same rule.
 */
export function dispatchMediaProcessingOwnerMessage(
  message: unknown,
  sender: { id?: string; url?: string } | null | undefined,
  runtime: { id: string; baseUrl: string },
  guard: MediaProcessingOwnerGuardPort
): MediaProcessingOwnerDispatch {
  const parsed = parseMediaProcessingOwnerMessage(message);
  const trusted =
    !!sender &&
    sender.id === runtime.id &&
    typeof sender.url === "string" &&
    sender.url.startsWith(runtime.baseUrl);
  if (!parsed || !trusted) return { kind: "refused" };
  if (parsed.command === "complete") {
    return { kind: "pending", promise: guard.complete(parsed.taskId) };
  }
  return {
    kind: "pending",
    promise: guard.register({
      taskId: parsed.taskId,
      sourceIdentity: parsed.sourceIdentity,
      tabId: parsed.tabId
    })
  };
}

export type PortalProcessingOwnerDependencies = {
  /** The ACTUAL tab of the binding, with its ACTUAL URL. */
  resolveTab: (tabId: number) => Promise<{ id?: number; url?: string } | null>;
  /** The ACTUAL Runtime acquisition source and current task of the binding. */
  verifyRuntimeTask: (taskId: string, sourceIdentity: string) => Promise<boolean>;
  /** The authenticated task-projection cancellation owner. */
  cancelTask: (taskId: string) => Promise<unknown>;
  onCancellationStart?: (taskId: string, initiator: MediaProcessingCancellationInitiator, sourceChange?: MediaSourceChangeKind) => void;
  /** The ACTUAL terminal/cleanup evidence of a task. */
  verifyTerminalEvidence: (taskId: string) => Promise<boolean>;
  /** The current tab event epoch of a tab. */
  tabEventEpoch: (tabId: number) => number;
};

type Binding = {
  taskId: string;
  sourceIdentity: string;
  tabId: number;
  navigationIdentity: string;
  tabEventEpoch: number;
};

export class PortalProcessingOwnerGuard {
  readonly #dependencies: PortalProcessingOwnerDependencies;
  readonly #bindings = new Map<string, Binding>();
  /**
   * The canonical media identity each tab was LAST OBSERVED at.
   *
   * ONLY the actual tab events feed this ledger: an entry exists because a
   * real tab event of that tab was observed, and a removal erases it.  A
   * missing entry is a MISSING state, never a safe one.
   */
  readonly #observedTabIdentities = new Map<number, string>();
  // The IN-FLIGHT cancellations. A task is cancelled at most once and the
  // caller can await its outcome.
  readonly #cancellations = new Map<string, Promise<boolean>>();
  readonly #failures: Array<{ taskId: string; reason: string }> = [];

  constructor(dependencies: PortalProcessingOwnerDependencies) {
    this.#dependencies = dependencies;
  }

  /**
   * Register the lifetime of ONE newly created acquisition task.
   *
   * The registration resolves the ACTUAL tab, compares its full page
   * source identity with the registered one, verifies the ACTUAL Runtime
   * acquisition source and current task, and binds the tab event epoch
   * across the whole asynchronous validation.  A wrong, missing or changed
   * binding refuses BEFORE the acquisition executes.
   */
  async register(input: {
    taskId: string;
    sourceIdentity: string;
    tabId: number;
  }): Promise<boolean> {
    if (!TASK_ID.test(input.taskId) || !Number.isInteger(input.tabId) || input.tabId < 0) return false;
    const sourceIdentity = sourceProcessingIdentity(input.sourceIdentity);
    if (!sourceIdentity) return false;
    const existing = this.#bindings.get(input.taskId);
    if (existing) {
      // The registration of the SAME binding is idempotent.  A CONFLICTING
      // binding is refused: a task never moves to another tab or another
      // source.
      return existing.sourceIdentity === input.sourceIdentity && existing.tabId === input.tabId;
    }
    const epoch = this.#dependencies.tabEventEpoch(input.tabId);
    const tab = await this.#dependencies.resolveTab(input.tabId);
    if (!tab || typeof tab.url !== "string") return false;
    const tabIdentity = mediaNavigationIdentity(tab.url);
    if (!tabIdentity || tabIdentity !== sourceIdentity) return false;
    // The ACTUAL Runtime acquisition source and current task are verified
    // with the FULL source identity, including its playback unit.
    const verified = await this.#dependencies.verifyRuntimeTask(input.taskId, input.sourceIdentity);
    if (!verified) return false;
    if (this.#dependencies.tabEventEpoch(input.tabId) !== epoch) return false;
    this.#bindings.set(input.taskId, {
      taskId: input.taskId,
      sourceIdentity: input.sourceIdentity,
      tabId: input.tabId,
      navigationIdentity: sourceIdentity,
      tabEventEpoch: epoch
    });
    return true;
  }

  /**
   * Unregister a task.  A caller's `complete` LABEL is never enough: the
   * ACTUAL authoritative terminal or cleanup evidence is required.
   */
  async complete(taskId: string): Promise<boolean> {
    const binding = this.#bindings.get(taskId);
    if (!binding) return false;
    const terminal = await this.#dependencies.verifyTerminalEvidence(taskId);
    if (!terminal) return false;
    this.#bindings.delete(taskId);
    return true;
  }

  onTabRemoved(tabId: number): void {
    // The observation of a removed tab is ERASED: a later event of that tab
    // can never be inferred safe.
    this.#observedTabIdentities.delete(tabId);
    for (const binding of this.#bindings.values()) {
      if (binding.tabId === tabId) void this.#cancelOnce(binding, "tab-removed");
    }
  }

  /**
   * The ACTUAL tab update of a tab, and the INVALIDATION decision of the
   * IN-FLIGHT registrations of that tab.
   *
   * The caller advances the tab event epoch exactly when this returns true,
   * so the rule has ONE owner.  A LOADING event always invalidates: a reload
   * of the same source is a new document.  A URL-only event invalidates
   * unless it is PROVABLY the same canonical media of the SAME already
   * observed tab: the previous state must exist and the identity must be
   * equal, so an unknown or noncanonical URL, a different BVID or part, an
   * event that carries a status, and a tab that was never observed all
   * invalidate.
   */
  onTabUpdated(tabId: number, change: { status?: string; url?: string }): boolean {
    const hasUrl = typeof change.url === "string";
    const nextIdentity = hasUrl ? mediaNavigationIdentity(change.url as string) : null;
    const observed = this.#observedTabIdentities.get(tabId);
    const sameCanonicalMedia =
      hasUrl &&
      change.status === undefined &&
      nextIdentity !== null &&
      observed !== undefined &&
      nextIdentity === observed;
    const invalidates = change.status === "loading" || (hasUrl && !sameCanonicalMedia);
    // The tab is observed at the identity of THIS event; an unknown URL
    // erases the observation.
    if (hasUrl) {
      if (nextIdentity === null) this.#observedTabIdentities.delete(tabId);
      else this.#observedTabIdentities.set(tabId, nextIdentity);
    }
    // This equivalence only preserves existing bindings, not new registrations.
    const boundIdentity = hasUrl ? boundNavigationIdentity(change.url as string, nextIdentity) : null;
    for (const binding of this.#bindings.values()) {
      if (binding.tabId !== tabId) continue;
      const navigated = hasUrl && boundIdentity !== binding.navigationIdentity;
      if (navigated) void this.#cancelOnce(binding, "source-changed",
        sourceChangeKind(change.url as string, nextIdentity, binding.navigationIdentity));
    }
    return invalidates;
  }

  /** The ACTUAL tab of a registered task, for a trusted caller. */
  bindingTaskIds(): string[] {
    return [...this.#bindings.keys()];
  }

  /**
   * Stop the local work of EVERY REGISTERED task.
   *
   * Only the tasks this guard actually registered are affected: an unused
   * lease or an unrelated task is never touched.
   */
  cancelAll(): string[] {
    const taskIds = [...this.#bindings.keys()];
    for (const binding of [...this.#bindings.values()]) {
      void this.#cancelOnce(binding, "unknown");
    }
    return taskIds;
  }

  /**
   * Stop the local work of EVERY REGISTERED task and WAIT for the outcome.
   *
   * The caller receives the OBSERVABLE result of the round: the tasks whose
   * local work was stopped and the cancellations that FAILED.  A failed
   * cancellation keeps its binding.
   */
  async cancelAllAndWait(initiator: MediaProcessingCancellationInitiator = "unknown"): Promise<MediaProcessingOwnerCancellationOutcome> {
    const bindings = [...this.#bindings.values()];
    const failureOffset = this.#failures.length;
    const outcomes = await Promise.all(bindings.map((binding) => this.#cancelOnce(binding, initiator)));
    return {
      cancelledTaskIds: bindings
        .filter((_, index) => outcomes[index] === true)
        .map((binding) => binding.taskId),
      failures: this.#failures.slice(failureOffset)
    };
  }

  /**
   * The OBSERVABLE result of the cancellations of this guard.
   *
   * A cancellation that FAILED is reported, never swallowed: the binding
   * stays and the failure is visible to the caller.
   */
  cancellationFailures(): Array<{ taskId: string; reason: string }> {
    return [...this.#failures];
  }

  /**
   * Stop the local work of ONE binding.
   *
   * The binding is removed ONLY when the cancellation SUCCEEDED: a failed
   * cancellation keeps the binding observable and is never swallowed.
   */
  #cancelOnce(binding: Binding, initiator: MediaProcessingCancellationInitiator, sourceChange?: MediaSourceChangeKind): Promise<boolean> {
    const existing = this.#cancellations.get(binding.taskId);
    if (existing) return existing;
    this.#dependencies.onCancellationStart?.(binding.taskId, initiator, sourceChange);
    const pending = this.#dependencies
      .cancelTask(binding.taskId)
      .then(() => {
        this.#bindings.delete(binding.taskId);
        return true;
      })
      .catch((error) => {
        // The cancellation failed: the binding stays and the failure is
        // OBSERVABLE to the caller.
        this.#failures.push({
          taskId: binding.taskId,
          reason: String((error as Error)?.message ?? error)
        });
        return false;
      })
      .finally(() => {
        this.#cancellations.delete(binding.taskId);
      });
    this.#cancellations.set(binding.taskId, pending);
    return pending;
  }
}

/**
 * The ACTUAL revocation path of the registered local processing owners.
 *
 * The credential authority is revoked FIRST and the registered local work is
 * stopped AFTER.  The outcome of EVERY cancellation is WAITED FOR and
 * consumed by the caller: a failed cancellation is observable and its
 * binding stays, so the caller never reports a revocation that did not
 * happen.
 */
export async function revokeMediaProcessingOwners(
  revokeAuthority: () => Promise<unknown>,
  guard: PortalProcessingOwnerGuard,
  initiator: MediaProcessingCancellationInitiator = "unknown",
): Promise<MediaProcessingOwnerCancellationOutcome> {
  await revokeAuthority();
  return guard.cancelAllAndWait(initiator);
}
