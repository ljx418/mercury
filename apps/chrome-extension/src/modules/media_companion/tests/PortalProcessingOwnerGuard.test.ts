import { afterEach, describe, expect, it, vi } from "vitest";
import {
  MEDIA_PROCESSING_OWNER_MESSAGE_TYPE,
  PortalProcessingOwnerGuard,
  dispatchMediaProcessingOwnerMessage,
  isProcessingOwnerTerminalEvidence,
  parseMediaProcessingOwnerMessage,
  revokeMediaProcessingOwners,
  sourceProcessingIdentity
} from "../PortalProcessingOwnerGuard";
import { PORTAL_SESSION_MESSAGE_TYPE } from "../session/PortalSessionMessageClient";

const TASK_ID = `media_task_${"1".repeat(32)}`;
const OTHER_TASK_ID = `media_task_${"2".repeat(32)}`;
const SOURCE_IDENTITY = "portal:bilibili:BV11owned:41828944992:p1";
const TAB_URL = "https://www.bilibili.com/video/BV11owned?p=1";

type Harness = {
  guard: PortalProcessingOwnerGuard;
  cancelled: string[];
  epochs: Map<number, number>;
  terminal: Set<string>;
  runtimeTask: string | null;
};

function harness(overrides: Partial<{
  tabUrl: string | null;
  runtimeTask: string | null;
  terminal: boolean;
}> = {}): Harness {
  const cancelled: string[] = [];
  const epochs = new Map<number, number>();
  const terminal = new Set<string>();
  const state = {
    cancelled,
    epochs,
    terminal,
    runtimeTask: overrides.runtimeTask === undefined ? TASK_ID : overrides.runtimeTask
  };
  const guard = new PortalProcessingOwnerGuard({
    async resolveTab(tabId) {
      if (overrides.tabUrl === null) return null;
      return { id: tabId, url: overrides.tabUrl ?? TAB_URL };
    },
    async verifyRuntimeTask(taskId) {
      return state.runtimeTask === taskId;
    },
    async cancelTask(taskId) {
      cancelled.push(taskId);
      return { ok: true };
    },
    async verifyTerminalEvidence(taskId) {
      return overrides.terminal === true || terminal.has(taskId);
    },
    tabEventEpoch(tabId) {
      return epochs.get(tabId) ?? 0;
    }
  });
  return { guard, cancelled, epochs, terminal, runtimeTask: state.runtimeTask };
}

describe("the processing owner message", () => {
  it("accepts only the exact frozen shapes", () => {
    expect(parseMediaProcessingOwnerMessage({
      type: MEDIA_PROCESSING_OWNER_MESSAGE_TYPE,
      command: "register",
      taskId: TASK_ID,
      sourceIdentity: SOURCE_IDENTITY,
      tabId: 7
    })).not.toBeNull();
    expect(parseMediaProcessingOwnerMessage({
      type: MEDIA_PROCESSING_OWNER_MESSAGE_TYPE,
      command: "complete",
      taskId: TASK_ID
    })).not.toBeNull();
    expect(parseMediaProcessingOwnerMessage({
      type: MEDIA_PROCESSING_OWNER_MESSAGE_TYPE,
      command: "register",
      taskId: TASK_ID,
      sourceIdentity: SOURCE_IDENTITY,
      tabId: 7,
      extra: true
    })).toBeNull();
    expect(parseMediaProcessingOwnerMessage({
      type: MEDIA_PROCESSING_OWNER_MESSAGE_TYPE,
      command: "complete",
      taskId: "media_task_invalid"
    })).toBeNull();
    expect(parseMediaProcessingOwnerMessage({ type: "other", command: "complete", taskId: TASK_ID })).toBeNull();
  });

  it("maps a source identity to its navigation identity", () => {
    expect(sourceProcessingIdentity(SOURCE_IDENTITY)).toBe("BV11owned:p1");
    expect(sourceProcessingIdentity("portal:bilibili:BV11owned:41828944992:part-3")).toBe("BV11owned:p3");
    expect(sourceProcessingIdentity("portal:other:BV11owned:1:p1")).toBeNull();
  });
});

describe("the processing owner guard", () => {
  it("registers a task only when the actual tab and Runtime agree", async () => {
    const { guard } = harness();
    await expect(guard.register({ taskId: TASK_ID, sourceIdentity: SOURCE_IDENTITY, tabId: 7 })).resolves.toBe(true);
  });

  it("refuses a tab whose page is another source", async () => {
    const { guard } = harness({ tabUrl: "https://www.bilibili.com/video/BV11other?p=1" });
    await expect(guard.register({ taskId: TASK_ID, sourceIdentity: SOURCE_IDENTITY, tabId: 7 })).resolves.toBe(false);
  });

  it("refuses a missing tab", async () => {
    const { guard } = harness({ tabUrl: null });
    await expect(guard.register({ taskId: TASK_ID, sourceIdentity: SOURCE_IDENTITY, tabId: 7 })).resolves.toBe(false);
  });

  it("refuses a Runtime task that is another one", async () => {
    const { guard } = harness({ runtimeTask: OTHER_TASK_ID });
    await expect(guard.register({ taskId: TASK_ID, sourceIdentity: SOURCE_IDENTITY, tabId: 7 })).resolves.toBe(false);
  });

  it("refuses a registration whose tab event epoch changed during the validation", async () => {
    const { guard, epochs } = harness();
    epochs.set(7, 3);
    const registering = guard.register({ taskId: TASK_ID, sourceIdentity: SOURCE_IDENTITY, tabId: 7 });
    epochs.set(7, 4);
    await expect(registering).resolves.toBe(false);
  });

  it("cancels the local work when the original tab closes", async () => {
    const { guard, cancelled } = harness();
    await guard.register({ taskId: TASK_ID, sourceIdentity: SOURCE_IDENTITY, tabId: 7 });
    guard.onTabRemoved(7);
    expect(cancelled).toEqual([TASK_ID]);
  });

  it("cancels the local work when the original tab navigates to another part", async () => {
    const { guard, cancelled } = harness();
    await guard.register({ taskId: TASK_ID, sourceIdentity: SOURCE_IDENTITY, tabId: 7 });
    guard.onTabUpdated(7, { url: "https://www.bilibili.com/video/BV11owned?p=2" });
    expect(cancelled).toEqual([TASK_ID]);
  });

  it("survives a harmless URL change and another tab", async () => {
    const { guard, cancelled } = harness();
    await guard.register({ taskId: TASK_ID, sourceIdentity: SOURCE_IDENTITY, tabId: 7 });
    guard.onTabUpdated(7, { url: "https://www.bilibili.com/video/BV11owned?p=1&t=42" });
    guard.onTabRemoved(9);
    expect(cancelled).toEqual([]);
  });

  it("unregisters only with the actual terminal evidence", async () => {
    const { guard } = harness();
    await guard.register({ taskId: TASK_ID, sourceIdentity: SOURCE_IDENTITY, tabId: 7 });
    await expect(guard.complete(TASK_ID)).resolves.toBe(false);
    const withEvidence = harness({ terminal: true });
    await withEvidence.guard.register({ taskId: TASK_ID, sourceIdentity: SOURCE_IDENTITY, tabId: 7 });
    await expect(withEvidence.guard.complete(TASK_ID)).resolves.toBe(true);
  });

  it("never cancels the same task twice", async () => {
    const { guard, cancelled } = harness();
    await guard.register({ taskId: TASK_ID, sourceIdentity: SOURCE_IDENTITY, tabId: 7 });
    guard.onTabRemoved(7);
    guard.onTabRemoved(7);
    expect(cancelled).toEqual([TASK_ID]);
  });

  it("does not treat a cancellation failure as a success", async () => {
    const cancelled: string[] = [];
    const guard = new PortalProcessingOwnerGuard({
      async resolveTab() {
        return { id: 7, url: TAB_URL };
      },
      async verifyRuntimeTask() {
        return true;
      },
      async cancelTask(taskId) {
        cancelled.push(taskId);
        throw new Error("cancel failed");
      },
      async verifyTerminalEvidence() {
        return true;
      },
      tabEventEpoch() {
        return 0;
      }
    });
    await guard.register({ taskId: TASK_ID, sourceIdentity: SOURCE_IDENTITY, tabId: 7 });
    expect(() => guard.onTabRemoved(7)).not.toThrow();
    expect(cancelled).toEqual([TASK_ID]);
  });
});

describe("the Background lifetime decision", () => {
  const RUNTIME = {
    id: "abcdefghijklmnopabcdefghijklmnop",
    baseUrl: "chrome-extension://abcdefghijklmnopabcdefghijklmnop/"
  };

  function registerMessage() {
    return {
      type: MEDIA_PROCESSING_OWNER_MESSAGE_TYPE,
      command: "register",
      taskId: TASK_ID,
      sourceIdentity: SOURCE_IDENTITY,
      tabId: 7
    };
  }

  it("registers the lifetime of a message from THIS extension", async () => {
    const { guard } = harness();
    const dispatch = dispatchMediaProcessingOwnerMessage(
      registerMessage(),
      { id: RUNTIME.id, url: `${RUNTIME.baseUrl}sidepanel.html` },
      RUNTIME,
      guard
    );
    expect(dispatch.kind).toBe("pending");
    if (dispatch.kind !== "pending") throw new Error("the dispatch is not pending");
    await expect(dispatch.promise).resolves.toBe(true);
    expect(guard.bindingTaskIds()).toEqual([TASK_ID]);
  });

  it("refuses a message from another extension", () => {
    const { guard } = harness();
    const dispatch = dispatchMediaProcessingOwnerMessage(
      registerMessage(),
      { id: "ponmlkjihgfedcbaponmlkjihgfedcba", url: `${RUNTIME.baseUrl}sidepanel.html` },
      RUNTIME,
      guard
    );
    expect(dispatch.kind).toBe("refused");
    expect(guard.bindingTaskIds()).toEqual([]);
  });

  it("refuses a message from a page that is not this extension", () => {
    const { guard } = harness();
    const dispatch = dispatchMediaProcessingOwnerMessage(
      registerMessage(),
      { id: RUNTIME.id, url: TAB_URL },
      RUNTIME,
      guard
    );
    expect(dispatch.kind).toBe("refused");
    expect(guard.bindingTaskIds()).toEqual([]);
  });

  it("refuses a malformed message from THIS extension", () => {
    const { guard } = harness();
    const dispatch = dispatchMediaProcessingOwnerMessage(
      { ...registerMessage(), tabId: -1 },
      { id: RUNTIME.id, url: `${RUNTIME.baseUrl}sidepanel.html` },
      RUNTIME,
      guard
    );
    expect(dispatch.kind).toBe("refused");
    expect(guard.bindingTaskIds()).toEqual([]);
  });

  it("stops exactly the REGISTERED tasks when the authority is revoked", async () => {
    const { guard, cancelled } = harness();
    await guard.register({ taskId: TASK_ID, sourceIdentity: SOURCE_IDENTITY, tabId: 7 });
    // The revocation of the Background stops the local work of the tasks
    // THIS guard registered, and of no other task.
    const stopped = guard.cancelAll();
    expect(stopped).toEqual([TASK_ID]);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(cancelled).toEqual([TASK_ID]);
    expect(guard.cancellationFailures()).toEqual([]);
  });
});

describe("the revocation of the registered local work", () => {
  it("AWAITS the revocation and CONSUMES a failed cancellation", async () => {
    const cancelled: string[] = [];
    const guard = new PortalProcessingOwnerGuard({
      async resolveTab() {
        return { id: 7, url: TAB_URL };
      },
      async verifyRuntimeTask() {
        return true;
      },
      async cancelTask(taskId) {
        cancelled.push(taskId);
        throw new Error("cancel failed");
      },
      async verifyTerminalEvidence() {
        return true;
      },
      tabEventEpoch() {
        return 0;
      }
    });
    await guard.register({ taskId: TASK_ID, sourceIdentity: SOURCE_IDENTITY, tabId: 7 });
    // The REAL revocation path: the authority is revoked FIRST and the
    // registered local work is stopped AFTER, and the outcome is AWAITED.
    let revoked = false;
    const outcome = await revokeMediaProcessingOwners(async () => {
      revoked = true;
    }, guard);
    expect(revoked).toBe(true);
    expect(cancelled).toEqual([TASK_ID]);
    // The failed cancellation is OBSERVABLE to the caller.
    expect(outcome.cancelledTaskIds).toEqual([]);
    expect(outcome.failures.map((failure) => failure.taskId)).toEqual([TASK_ID]);
    // The binding of a FAILED cancellation stays.
    expect(guard.bindingTaskIds()).toEqual([TASK_ID]);
  });

  it("stops exactly the REGISTERED tasks when the revocation succeeds", async () => {
    const { guard, cancelled } = harness();
    await guard.register({ taskId: TASK_ID, sourceIdentity: SOURCE_IDENTITY, tabId: 7 });
    const outcome = await revokeMediaProcessingOwners(async () => undefined, guard);
    expect(outcome.cancelledTaskIds).toEqual([TASK_ID]);
    expect(outcome.failures).toEqual([]);
    expect(cancelled).toEqual([TASK_ID]);
    expect(guard.bindingTaskIds()).toEqual([]);
  });
});

describe("the terminal evidence of a local processing lifetime", () => {
  const complete = {
    taskId: TASK_ID,
    transcriptTerminal: true,
    transcriptState: "succeeded",
    cleanupStatus: "complete",
    authorityTaskId: TASK_ID,
    authorityState: "published"
  };

  it("accepts the COMPLETE evidence of THIS task", () => {
    expect(isProcessingOwnerTerminalEvidence(complete)).toBe(true);
  });

  it("refuses the TRANSCRIPT terminal label alone", () => {
    // The cleanup of the local processing is not proved: the label of the
    // transcript is not the evidence of the processing.
    expect(isProcessingOwnerTerminalEvidence({ ...complete, cleanupStatus: "pending" })).toBe(false);
    expect(isProcessingOwnerTerminalEvidence({ ...complete, cleanupStatus: "not_applicable" })).toBe(false);
  });

  it("refuses an active or an uncertain authority", () => {
    expect(isProcessingOwnerTerminalEvidence({ ...complete, authorityState: "active" })).toBe(false);
    expect(isProcessingOwnerTerminalEvidence({ ...complete, authorityState: "cleanup_incomplete" })).toBe(false);
    expect(isProcessingOwnerTerminalEvidence({ ...complete, authorityTaskId: null })).toBe(false);
    expect(isProcessingOwnerTerminalEvidence({ ...complete, authorityTaskId: OTHER_TASK_ID })).toBe(false);
  });

  it("refuses a transcript that is not terminal", () => {
    expect(isProcessingOwnerTerminalEvidence({ ...complete, transcriptTerminal: false })).toBe(false);
    expect(isProcessingOwnerTerminalEvidence({ ...complete, transcriptState: "transcribing" })).toBe(false);
  });
});

describe("the ACTUAL Background listeners", () => {
  const RUNTIME_URL = "http://127.0.0.1:17861";
  const RUNTIME_ID = "abcdefghijklmnopabcdefghijklmnop";
  const EXTENSION_URL = `chrome-extension://${RUNTIME_ID}/`;
  // The EXACT companion session contract of the runtime client.
  const SESSION_TOKEN = "A".repeat(43);
  const SESSION_ID = `comp_session_${"1".repeat(32)}`;
  const RUNTIME_INSTANCE_ID = `runtime_${"2".repeat(32)}`;

  type Listener = (...args: any[]) => any;

  type BackgroundHarness = {
    listeners: Map<string, Listener[]>;
    requests: string[];
    authorityRequests: number;
    cancelGate: { release: () => void; fail: () => void; releaseAuthority: () => void };
    pending: Promise<void>[];
  };

  // The COMPLETE projection of the runtime client.  `ready` is NOT a
  // projection state.
  const projection = (cleanupStatus: "complete" | "pending") => ({
    schemaVersion: "v3-media-transcript-projection/v1",
    taskId: TASK_ID,
    sourceIdentity: SOURCE_IDENTITY,
    adapterId: "bilibili",
    revision: 3,
    updatedAt: "2026-11-08T00:00:01.000Z",
    state: "succeeded",
    route: "credentialed_media_asr",
    progressPercent: 100,
    failureCode: null,
    terminal: true,
    cleanupStatus,
    canCancel: false,
    canRetry: false,
    failures: [],
    segments: []
  });

  // The COMPLETE acquisition task of the runtime client.
  const acquisitionTask = {
    schemaVersion: "media-acquisition-task/v1",
    taskId: TASK_ID,
    sourceIdentity: SOURCE_IDENTITY,
    adapterId: "bilibili",
    mediaId: "BV11owned",
    playbackUnitId: "41828944992",
    partId: "1",
    state: "succeeded",
    consentPolicyId: "bilibili-media-consent/v1",
    consentPolicyRevision: 2,
    failureCode: null
  };

  /**
   * The controlled OS/Chrome boundary and the controlled Runtime boundary.
   *
   * EACH actual Chrome event name is bound to ITS OWN listener collector.
   * The Runtime boundary routes by BOTH the exact method and the exact task
   * or source route, answers with the COMPLETE client DTOs and FAILS CLOSED
   * on an unknown transport.
   */
  function createBackgroundHarness(options: {
    deferAuthority?: boolean;
    terminalEvidence?: "complete" | "insufficient";
  } = {}): BackgroundHarness {
    const listeners = new Map<string, Listener[]>();
    const requests: string[] = [];
    const pending: Promise<void>[] = [];
    const state = { authorityRequests: 0 };
    let releaseCancel: () => void = () => undefined;
    let failCancel: () => void = () => undefined;
    let releaseAuthority: () => void = () => undefined;
    const cancelGate = {
      release: () => releaseCancel(),
      fail: () => failCancel(),
      releaseAuthority: () => releaseAuthority()
    };
    const event = (name: string) => ({
      addListener: (listener: Listener) => {
        const current = listeners.get(name) ?? [];
        current.push(listener);
        listeners.set(name, current);
      },
      removeListener: (listener: Listener) => {
        const current = listeners.get(name) ?? [];
        listeners.set(name, current.filter((item) => item !== listener));
      },
      hasListener: (listener: Listener) => (listeners.get(name) ?? []).includes(listener)
    });
    let permissionGranted = true;
    const chrome: Record<string, any> = {
      runtime: {
        id: RUNTIME_ID,
        getURL: (path: string) => `${EXTENSION_URL}${path}`,
        onInstalled: event("runtime.onInstalled"),
        onStartup: event("runtime.onStartup"),
        onMessage: event("runtime.onMessage"),
        onConnect: event("runtime.onConnect"),
        getContexts: async () => [],
        sendMessage: async () => undefined,
        connect: () => undefined,
        lastError: null
      },
      permissions: {
        onRemoved: event("permissions.onRemoved"),
        onAdded: event("permissions.onAdded"),
        contains: async () => permissionGranted,
        request: async () => {
          permissionGranted = true;
          return true;
        },
        remove: async () => {
          permissionGranted = false;
          return true;
        }
      },
      storage: {
        local: { get: async () => ({}), set: async () => undefined, remove: async () => undefined },
        session: {
          get: async () => ({}),
          set: async () => undefined,
          remove: async () => undefined,
          setAccessLevel: async () => undefined
        }
      },
      tabs: {
        query: async () => [],
        get: async (tabId: number) => ({ id: tabId, url: TAB_URL }),
        create: async () => ({ id: 1 }),
        onRemoved: event("tabs.onRemoved"),
        onUpdated: event("tabs.onUpdated"),
        onActivated: event("tabs.onActivated"),
        sendMessage: async () => undefined
      },
      cookies: { getAll: async () => [], onChanged: event("cookies.onChanged") },
      action: {
        setIcon: async () => undefined,
        setBadgeText: async () => undefined,
        setBadgeBackgroundColor: async () => undefined,
        onClicked: event("action.onClicked")
      },
      sidePanel: { setPanelBehavior: async () => undefined, open: async () => undefined },
      offscreen: {
        hasDocument: async () => false,
        createDocument: async () => undefined,
        closeDocument: async () => undefined,
        Reason: { USER_MEDIA: "USER_MEDIA", AUDIO_PLAYBACK: "AUDIO_PLAYBACK" }
      },
      extension: { inIncognitoContext: false },
      commands: { onCommand: event("commands.onCommand") },
      scripting: { executeScript: async () => [] },
      windows: { create: async () => ({ id: 1 }) }
    };

    stubGlobalProperty("chrome", chrome);
    stubGlobalProperty("location", { protocol: "chrome-extension:", href: `${EXTENSION_URL}sidepanel.html` });
    stubGlobalProperty("fetch", vi.fn(async (input: unknown, init?: { method?: string }) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      requests.push(`${method} ${url}`);
      const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), {
        status,
        headers: { "Content-Type": "application/json" }
      });
      if (url === `${RUNTIME_URL}/v1/companion/sessions` && method === "POST") {
        return json({
          ok: true,
          data: {
            schemaVersion: "navia-companion-session/v1",
            sessionId: SESSION_ID,
            runtimeInstanceId: RUNTIME_INSTANCE_ID,
            extensionOriginSha256: "3".repeat(64),
            issuedAt: "2026-11-08T00:00:00.000Z",
            expiresAt: "2026-11-08T00:15:00.000Z",
            token: SESSION_TOKEN,
            persisted: false
          },
          error: null
        }, 201);
      }
      if (url === `${RUNTIME_URL}/v1/media/source-authority?sourceIdentity=${encodeURIComponent(SOURCE_IDENTITY)}` && method === "GET") {
        // The authority request ENTERS here: the test waits for it before it
        // removes the tab.
        state.authorityRequests += 1;
        if (options.deferAuthority) {
          const gate = new Promise<void>((resolve) => {
            releaseAuthority = resolve;
          });
          pending.push(gate);
          await gate;
        }
        return json({
          ok: true,
          data: {
            authority: {
              taskId: TASK_ID,
              state: "published",
              adapterId: "bilibili",
              consentPolicyId: "bilibili-media-consent/v1",
              consentPolicyRevision: 2,
              policyProvenance: "verified_current"
            }
          },
          error: null
        });
      }
      if (url === `${RUNTIME_URL}/v1/media/task-projections/${TASK_ID}` && method === "GET") {
        // The READ of the projection of THIS task.
        return json({
          ok: true,
          data: {
            projection: projection(options.terminalEvidence === "insufficient" ? "pending" : "complete")
          },
          error: null
        });
      }
      if (url === `${RUNTIME_URL}/v1/media/task-projections/${TASK_ID}` && method === "DELETE") {
        // The cancellation is DEFERRED: the policy response must await it.
        const gate = new Promise<void>((resolve, reject) => {
          releaseCancel = resolve;
          failCancel = () => reject(new Error("the projection cancellation failed"));
        });
        pending.push(gate.catch(() => undefined));
        await gate;
        return json({
          ok: true,
          data: {
            projection: {
              ...projection("complete"),
              state: "cancelled",
              terminal: true,
              canCancel: false
            }
          },
          error: null
        });
      }
      if (url === `${RUNTIME_URL}/v1/media/acquisitions/${TASK_ID}` && method === "GET") {
        // The ACTUAL acquisition of THIS task.
        return json({ ok: true, data: { task: acquisitionTask }, error: null });
      }
      throw new Error(`unexpected runtime request: ${method} ${url}`);
    }));
    const harness: BackgroundHarness = {
      listeners,
      requests,
      // The LIVE counter: the actual increment of the authority request is
      // observable, not a copy of it.
      get authorityRequests() {
        return state.authorityRequests;
      },
      cancelGate,
      pending
    };
    activeHarness = harness;
    return harness;
  }

  /**
   * The ENTRY global property descriptors are snapshotted BEFORE the module
   * import and restored in a finally: the Background assigns some of them
   * DIRECTLY, and a stubbed global alone would not restore them.
   */
  const BACKGROUND_GLOBALS = [
    "__naviaRelayCaptureDiagnostic",
    "__naviaRelayRestartMarker",
    "__naviaRelayRestartDispatch",
    "__naviaRelayMarkerStorageKey",
    "__naviaRelayLastFailure",
    "__naviaMediaCaptureLastDiagnostic",
    "__naviaActionInvocationCount",
    "__naviaE2EExecuteSidePanelCommand",
    "__naviaE2ENativeSidePanelOpen",
    "__naviaE2EDrainR2Observations",
    "__naviaE2EMediaSessionDiagnostics"
  ];

  const globalDescriptors = new Map<string, PropertyDescriptor | undefined>();

  function snapshotBackgroundGlobals() {
    for (const name of BACKGROUND_GLOBALS) {
      globalDescriptors.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    }
  }

  function stubGlobalProperty(name: string, value: unknown) {
    globalDescriptors.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  }

  function restoreGlobals() {
    for (const [name, descriptor] of globalDescriptors) {
      if (descriptor) {
        Object.defineProperty(globalThis, name, descriptor);
      } else {
        delete (globalThis as any)[name];
      }
    }
    globalDescriptors.clear();
  }

  async function importBackground() {
    vi.resetModules();
    let startup: (() => void | Promise<void>) | null = null;
    stubGlobalProperty("defineBackground", (callback: () => void | Promise<void>) => {
      startup = callback;
      return callback;
    });
    // The bridge constant is installed BEFORE the import: the module reads it
    // while it loads.
    stubGlobalProperty("__NAVIA_E2E_BRIDGE__", true);
    // The entry globals are snapshotted BEFORE the module import.
    snapshotBackgroundGlobals();
    await import("../../../../entrypoints/background/index");
    if (!startup) throw new Error("the Background registered no startup callback");
    return startup as () => void | Promise<void>;
  }

  // The EXACT cancellation request of THIS task: the required evidence GET
  // of the projection has the same path and it never satisfies this.
  const cancellationRequests = (harness: BackgroundHarness) =>
    harness.requests.filter(
      (request) => request === `DELETE ${RUNTIME_URL}/v1/media/task-projections/${TASK_ID}`
    );

  function emit(harness: BackgroundHarness, event: string, ...args: unknown[]) {
    const registered = harness.listeners.get(event) ?? [];
    expect(registered.length, `the Background registered no ${event} listener`).toBeGreaterThan(0);
    return registered.map((listener) => listener(...args));
  }

  function registerThroughTheListener(harness: BackgroundHarness): Promise<unknown> {
    return new Promise((resolve) => {
      const results = emit(harness, "runtime.onMessage", {
        type: MEDIA_PROCESSING_OWNER_MESSAGE_TYPE,
        command: "register",
        taskId: TASK_ID,
        sourceIdentity: SOURCE_IDENTITY,
        tabId: 7
      }, { id: RUNTIME_ID, url: `${EXTENSION_URL}sidepanel.html` }, resolve);
      expect(results.some((value) => value === true)).toBe(true);
    });
  }

  let activeHarness: BackgroundHarness | null = null;

  afterEach(async () => {
    try {
      // Every owned deferred cancellation and the final retry are settled and
      // drained: no task gate is left unresolved behind the test.
      if (activeHarness) {
        const harness = activeHarness;
        let drained = false;
        // The real policy response joins the guard's in-flight cancellations;
        // resolved fetch gates alone do not prove Background finished.
        const completion = new Promise<void>((resolve) => {
          if (!harness.listeners.get("runtime.onMessage")?.length) {
            drained = true;
            resolve();
            return;
          }
          emit(harness, "runtime.onMessage", {
            type: PORTAL_SESSION_MESSAGE_TYPE,
            command: "revoke_policy",
            adapterId: "bilibili"
          }, { id: RUNTIME_ID, url: `${EXTENSION_URL}sidepanel.html` }, () => {
            drained = true;
            resolve();
          });
        });
        await vi.waitFor(() => {
          harness.cancelGate.releaseAuthority();
          harness.cancelGate.release();
          expect(drained).toBe(true);
        });
        await completion;
        await Promise.allSettled(harness.pending);
        activeHarness = null;
      }
    } finally {
      // The direct global descriptors and the modules are restored even when
      // the drain or an assertion failed.
      restoreGlobals();
      activeHarness = null;
      vi.resetModules();
    }
  });

  it("registers the ACTUAL listeners and drives the real lifetime decision", async () => {
    const harness = createBackgroundHarness();
    const startup = await importBackground();
    // The ACTUAL startup callback runs and registers ITS listeners.
    await startup();
    expect(harness.listeners.get("runtime.onMessage")?.length ?? 0).toBeGreaterThan(0);
    expect(harness.listeners.get("tabs.onRemoved")?.length ?? 0).toBeGreaterThan(0);
    expect(harness.listeners.get("tabs.onUpdated")?.length ?? 0).toBeGreaterThan(0);
    expect(harness.listeners.get("permissions.onRemoved")?.length ?? 0).toBeGreaterThan(0);

    // The ACTUAL onMessage registration of THIS extension.
    const registered = await registerThroughTheListener(harness);
    expect(registered).toEqual({ ok: true });
    // The ACTUAL Runtime authority answered with the REAL identities.
    expect(harness.requests.some((request) => request.includes("/v1/media/source-authority"))).toBe(true);
  });

  it("keeps a harmless reload and stops a REAL source change", async () => {
    const harness = createBackgroundHarness();
    const startup = await importBackground();
    await startup();
    await registerThroughTheListener(harness);

    // A HARMLESS reload of the SAME source survives.
    emit(harness, "tabs.onUpdated", 7, { status: "loading", url: `${TAB_URL}&t=42` }, { id: 7, status: "loading", url: `${TAB_URL}&t=42` });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(cancellationRequests(harness)).toEqual([]);

    // A REAL source change of the ORIGINAL tab stops the accurate task.
    emit(harness, "tabs.onUpdated", 7, { status: "complete", url: "https://www.bilibili.com/video/BV11other?p=1" }, { id: 7, status: "complete", url: "https://www.bilibili.com/video/BV11other?p=1" });
    await vi.waitFor(() => expect(cancellationRequests(harness).length).toBeGreaterThan(0));
    harness.cancelGate.release();
    await Promise.allSettled(harness.pending);
  });

  it("keeps the sendResponse PENDING until the real cancellation settles", async () => {
    const harness = createBackgroundHarness();
    const startup = await importBackground();
    await startup();
    await registerThroughTheListener(harness);

    // The ACTUAL onMessage revoke_policy of the PRODUCTION message type.
    let responded = false;
    const response = new Promise((resolve) => {
      const results = emit(harness, "runtime.onMessage", {
        type: PORTAL_SESSION_MESSAGE_TYPE,
        command: "revoke_policy",
        adapterId: "bilibili"
      }, { id: RUNTIME_ID, url: `${EXTENSION_URL}sidepanel.html` }, (value: unknown) => {
        responded = true;
        resolve(value);
      });
      expect(results.some((value) => value === true)).toBe(true);
    });
    await vi.waitFor(() => expect(cancellationRequests(harness).length).toBeGreaterThan(0));
    // The cancellation is still DEFERRED: the response is PENDING.
    expect(responded).toBe(false);
    harness.cancelGate.release();
    // The ACTUAL policy response arrives after the cancellation settled.
    expect(await response).toMatchObject({ ok: true });
    await Promise.allSettled(harness.pending);
  });

  it("keeps the binding of a FAILED cancellation and reports the diagnostic", async () => {
    const harness = createBackgroundHarness();
    const startup = await importBackground();
    await startup();
    await registerThroughTheListener(harness);

    // The permission removal REVOKES the registered local work and the
    // policy response AWAITS the deferred cancellation.
    emit(harness, "permissions.onRemoved", { permissions: ["cookies"], origins: [] });
    await vi.waitFor(() => expect(cancellationRequests(harness).length).toBeGreaterThan(0));
    // The cancellation FAILS.
    harness.cancelGate.fail();
    await Promise.allSettled(harness.pending);
    // The EXISTING diagnostic of the Background reports the failed
    // cancellation.
    await vi.waitFor(() => {
      const diagnostics = (globalThis as any).__naviaE2EMediaSessionDiagnostics?.();
      expect(diagnostics?.processingOwnerCancellationFailureCount ?? 0).toBeGreaterThan(0);
    });
    // The FAILED binding REMAINS: the next revocation tries the accurate
    // task again.
    const before = cancellationRequests(harness).length;
    emit(harness, "permissions.onRemoved", { permissions: ["cookies"], origins: [] });
    await vi.waitFor(() => expect(cancellationRequests(harness).length).toBeGreaterThan(before));
    harness.cancelGate.release();
    // Diagnostics describe the latest round, not a cumulative counter.
    await vi.waitFor(() => {
      const diagnostics = (globalThis as any).__naviaE2EMediaSessionDiagnostics?.();
      expect(diagnostics?.processingOwnerCancellationFailureCount).toBe(0);
    });
    await Promise.allSettled(harness.pending);
  });

  it("refuses a registration that spans the actual removal of its tab", async () => {
    const harness = createBackgroundHarness({ deferAuthority: true });
    const startup = await importBackground();
    await startup();
    // The registration is DEFERRED inside the authority answer.
    const registering = registerThroughTheListener(harness);
    // The authority request really ENTERED before the tab is removed.
    await vi.waitFor(() => expect(harness.authorityRequests).toBeGreaterThan(0));
    // The ORIGINAL tab is removed while the registration is in flight.
    emit(harness, "tabs.onRemoved", 7);
    harness.cancelGate.releaseAuthority();
    const registered = await registering;
    // The registration REFUSED: a registration that spans the removal of
    // its tab never binds a closed tab.
    expect(registered).toEqual({ ok: false });
  });

  it("refuses a complete whose WELL-SHAPED evidence is insufficient", async () => {
    const harness = createBackgroundHarness({ terminalEvidence: "insufficient" });
    const startup = await importBackground();
    await startup();
    await registerThroughTheListener(harness);
    // The evidence is COMPLETE and WELL-SHAPED, but its cleanup status is
    // still pending: the completion is refused because the evidence is
    // INSUFFICIENT, not because a request failed.
    const completed = await new Promise<unknown>((resolve) => {
      const results = emit(harness, "runtime.onMessage", {
        type: MEDIA_PROCESSING_OWNER_MESSAGE_TYPE,
        command: "complete",
        taskId: TASK_ID
      }, { id: RUNTIME_ID, url: `${EXTENSION_URL}sidepanel.html` }, resolve);
      expect(results.some((value) => value === true)).toBe(true);
    });
    expect(completed).toEqual({ ok: false });
    // The COMPLETE terminal evidence was really requested: the EXACT method
    // and the EXACT task route, never a substring that accepts other tasks.
    expect(harness.requests).toContain(`GET ${RUNTIME_URL}/v1/media/task-projections/${TASK_ID}`);
    expect(harness.requests).toContain(`GET ${RUNTIME_URL}/v1/media/acquisitions/${TASK_ID}`);
    // The binding REMAINS: the tab close still stops the accurate task.
    emit(harness, "tabs.onRemoved", 7);
    await vi.waitFor(() => expect(cancellationRequests(harness).length).toBeGreaterThan(0));
    harness.cancelGate.release();
    await Promise.allSettled(harness.pending);
  });

  it("unbinds the task with the COMPLETE actual terminal evidence", async () => {
    const harness = createBackgroundHarness({ terminalEvidence: "complete" });
    const startup = await importBackground();
    await startup();
    await registerThroughTheListener(harness);
    const completed = await new Promise<unknown>((resolve) => {
      const results = emit(harness, "runtime.onMessage", {
        type: MEDIA_PROCESSING_OWNER_MESSAGE_TYPE,
        command: "complete",
        taskId: TASK_ID
      }, { id: RUNTIME_ID, url: `${EXTENSION_URL}sidepanel.html` }, resolve);
      expect(results.some((value) => value === true)).toBe(true);
    });
    expect(completed).toEqual({ ok: true });
    // The COMPLETE evidence released the binding: a later removal of the
    // original tab stops NOTHING.
    emit(harness, "tabs.onRemoved", 7);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(cancellationRequests(harness)).toEqual([]);
  });
});
