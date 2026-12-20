import { isOpenWorkspaceAction, openOrFocusWorkspace } from "./workspaceOpen";
import {
  BilibiliCredentialEnvelopeBroker,
  MediaConsentPolicyStore,
  PORTAL_CREDENTIAL_MESSAGE_TYPE,
  PORTAL_SESSION_MESSAGE_TYPE,
  PortalPermissionClient,
  PortalCredentialMessageRouter,
  PortalSessionBroker,
  PortalSessionMessageRouter,
  isCredentialTransportPath,
  createBrowserSessionBinding,
  createBilibiliBrowserSessionRegistry
} from "../../src/modules/media_companion/session";
import {
  MEDIA_CAPTURE_OFFSCREEN_MESSAGE_TYPE,
  MEDIA_CAPTURE_MESSAGE_TYPE,
  MediaCaptureController,
  MediaCaptureMessageRouter
} from "../../src/modules/media_companion/capture";
import { RuntimeCaptureTransport, type RuntimeSocketLike } from "../../src/modules/media_companion/capture/RuntimeCaptureTransport";
import { OffscreenAudioPort, type OffscreenPortLike } from "../../src/modules/media_companion/capture/OffscreenAudioPort";
import { MEDIA_CAPTURE_AUDIO_PORT_NAME } from "../../src/modules/media_companion/capture/relayContracts";
import {
  RelayRestartReconciler,
  type RelayRecoveryAdapter,
  type RelaySessionStore
} from "../../src/modules/media_companion/capture/RelayRestartReconciler";
import {
  RuntimeRelayRecoveryAdapter,
  type RelayRuntimeClient
} from "../../src/modules/media_companion/capture/RuntimeRelayRecoveryAdapter";
import {
  bootstrapLocalRuntimeSession,
  cancelLocalMediaImport,
  cancelMediaAcquisition,
  cancelMediaTranscriptProjection,
  getMediaAcquisition,
  getMediaSourceAuthority,
  getMediaTranscriptProjection
} from "../../src/runtimeClient";
import type { RelayTransportPort } from "../../src/modules/media_companion/capture/MediaCaptureController";
import { resolveMediaPortalAdapter } from "../../src/modules/media_companion/MediaPortalRegistry";
import {
  LOCAL_IMPORT_NAVIGATION_MESSAGE_TYPE,
  LocalImportNavigationGuard,
  parseLocalImportNavigationMessage
} from "../../src/modules/media_companion/LocalImportNavigationGuard";
import {
  MEDIA_PROCESSING_OWNER_MESSAGE_TYPE,
  PortalProcessingOwnerGuard,
  dispatchMediaProcessingOwnerMessage,
  isProcessingOwnerTerminalEvidence,
  revokeMediaProcessingOwners,
  type MediaProcessingCancellationInitiator, type MediaSourceChangeKind
} from "../../src/modules/media_companion/PortalProcessingOwnerGuard";

import {
  SOURCE_RETURN_MESSAGE_TYPE,
  isVerifiedSourceReturn
} from "../../src/pageSourceReturn";
import {
  performSourceReturn,
  type SourceReturnDeps
} from "./sourceReturn";
import {
  COMPANION_LAUNCH_MESSAGE_TYPE,
  COMPANION_NATIVE_HOST_NAME,
  OPEN_NAVIA_PANEL,
  CLAIM_FLOATING_PANEL,
  createFloatingPanelTickets,
  createCompanionNativeCoordinator,
  isTrustedCompanionSurfaceSender,
  parseCompanionLaunchMessage
} from "../../src/companionLaunch";

const RUNTIME_URL = "http://127.0.0.1:17861";
const CONTENT_SCRIPT_FILE = "content-scripts/content.js";
const INJECTABLE_PROTOCOLS = new Set(["http:", "https:"]);
const sidePanelPreparations = new Map<number, Promise<void>>();

declare const __NAVIA_E2E_BRIDGE__: boolean;

let e2eSidePanelPort: chrome.runtime.Port | null = null;
let e2eNativeSidePanelPort: chrome.runtime.Port | null = null;
const e2eR2ObservationQueue: Array<Record<string, unknown>> = [];
const e2eR2RuntimeObservationKeys = new Set<string>();
let e2eR2PendingWorkspaceAction: Record<string, unknown> | null = null;
let e2eMediaSessionCookieReadCount = 0;
let e2eMediaCredentialCookieReadCount = 0;
let e2eRuntimeMessageReceivedCount = 0;
let mediaCookieChangeListenerRegistered = false;
type E2EMediaCancellation = { initiator: MediaProcessingCancellationInitiator; sourceChange?: MediaSourceChangeKind };
const e2eMediaCancellationStarts = new Map<string, E2EMediaCancellation | null>();
let e2eMediaCredentialLastFailure: { stage: string; errorName: string; elapsedMs?: number; channelRemainingMs?: number } | null = null;

const mediaSessionRegistry = createBilibiliBrowserSessionRegistry(
  __NAVIA_E2E_BRIDGE__ ? () => { e2eMediaSessionCookieReadCount += 1; } : undefined
);
const mediaPermissionClient = new PortalPermissionClient({
  registry: mediaSessionRegistry,
  permissionsApi: chrome.permissions
});
const mediaConsentPolicyStore = new MediaConsentPolicyStore({
  registry: mediaSessionRegistry,
  storage: {
    get: (key) => chrome.storage.local.get(key),
    set: (items) => chrome.storage.local.set(items)
  }
});
const mediaSessionBroker = new PortalSessionBroker({
  registry: mediaSessionRegistry,
  policyReader: mediaConsentPolicyStore,
  permissionReader: mediaPermissionClient
});
const mediaSessionMessageRouter = new PortalSessionMessageRouter({
  runtimeId: chrome.runtime.id,
  extensionBaseUrl: chrome.runtime.getURL(""),
  policyStore: mediaConsentPolicyStore,
  permissionClient: mediaPermissionClient,
  broker: mediaSessionBroker
});
const getMediaBrowserSessionBindingSha256 = createBrowserSessionBinding();
const bilibiliCredentialEnvelopeBroker = new BilibiliCredentialEnvelopeBroker({
  policyReader: mediaConsentPolicyStore,
  permissionReader: mediaPermissionClient,
  cookieApi: {
    getAll: (details) => {
      if (__NAVIA_E2E_BRIDGE__) e2eMediaCredentialCookieReadCount += 1;
      return chrome.cookies.getAll(details);
    }
  },
  onUnexpectedFailure: __NAVIA_E2E_BRIDGE__
    ? (diagnostic) => { e2eMediaCredentialLastFailure = diagnostic; }
    : undefined
});
const mediaCredentialMessageRouter = new PortalCredentialMessageRouter({
  runtimeId: chrome.runtime.id,
  extensionBaseUrl: chrome.runtime.getURL(""),
  isTrustedEmbeddedTabUrl: (url) => resolveMediaPortalAdapter(url) !== null,
  getBrowserSessionBindingSha256: getMediaBrowserSessionBindingSha256,
  exchange: (message) => bilibiliCredentialEnvelopeBroker.exchange(message),
  revokeLease: (leaseId) => bilibiliCredentialEnvelopeBroker.revokeLease(leaseId)
});
// WP0 R1 — the Background service worker is the single owner of the Runtime
// capture WebSocket. The Offscreen document is a pure PCM producer reachable
// only through the fixed long-lived Port.
// WP0 R1-F4: the restart marker is persisted in chrome.storage.session at
// TRUSTED_CONTEXTS. It carries identity/time/phase only — never ticket,
// grantId, streamId, PCM, sourceIdentity, absolute path, cookie or API key.
const RELAY_MARKER_KEY = "navia.relay.restartMarker.v10";
// Forward reference: the Port owner is created after the transport, but the
// transport's Runtime-ACK hook needs it. A holder object is used so TypeScript
// does not narrow the reference to `never` inside the earlier closure.
const relayPortRef: { current: OffscreenAudioPort | null } = { current: null };
globalThis.__naviaRelayMarkerStorageKey = RELAY_MARKER_KEY;
const runtimeCaptureTransport = new RuntimeCaptureTransport({
  createSocket: (url) => new WebSocket(url) as unknown as RuntimeSocketLike,
  runtimeWsUrl: "ws://127.0.0.1:17861/v1/media/capture-stream",
  onMarker: (marker) => {
    globalThis.__naviaRelayRestartMarker = marker;
    void chrome.storage.session.set({ [RELAY_MARKER_KEY]: marker });
  },
  clearMarker: (captureSessionId) => {
    // Cleared only after the owner receipt and the cleanup grace completed.
    void chrome.storage.session.get(RELAY_MARKER_KEY).then((stored) => {
      const current = stored[RELAY_MARKER_KEY] as { captureSessionId?: string } | undefined;
      if (current?.captureSessionId === captureSessionId) {
        void chrome.storage.session.remove(RELAY_MARKER_KEY);
      }
    });
  },
  reportFailure: (failureCode) => {
    globalThis.__naviaRelayLastFailure = failureCode;
  },
  onRuntimeAck: (acknowledgedSequence) => {
    // A Runtime ACK is the only event that returns producer credit.
    relayPortRef.current?.noteRuntimeAck(acknowledgedSequence);
  },
  onCaptureAbort: (failureCode) => {
    // C1: the Port owns the producer abort. Routing the Transport's
    // fail-closed through `notifyProducerAbortOnce` (not raw `sendAbort`)
    // guarantees the frozen `abort` message is emitted AT MOST ONCE per
    // capture, whether the failure was Transport-owned or Port-owned.
    // This is the same frozen Port path — not a second control plane.
    relayPortRef.current?.notifyProducerAbortOnce(failureCode);
  }
});
const offscreenAudioPort = new OffscreenAudioPort({
  getContexts: (filter) => chrome.runtime.getContexts(filter),
  // EXACT expected Offscreen document URL, not a prefix.
  expectedSenderUrl: chrome.runtime.getURL("media-capture-offscreen.html"),
  extensionIncognito: chrome.extension.inIncognitoContext,
  onFailure: (failureCode) => {
    globalThis.__naviaRelayLastFailure = failureCode;
    runtimeCaptureTransport.abort(failureCode);
  },
  onDisconnect: (reason) => {
    // An EXPECTED producer disconnect keeps draining; an ABNORMAL one fails
    // closed. The transport classifies.
    runtimeCaptureTransport.handleProducerDisconnect(reason);
  }
}, runtimeCaptureTransport);
// Wire the transport's Runtime-ACK hook to the Port owner so a Runtime
// chunkAccepted is what returns producer credit.
relayPortRef.current = offscreenAudioPort;

// R1-C2-3: on every service worker start, read the frozen restart marker
// and dispatch by phase. The new worker NEVER restores old PCM, ticket or
// sequence; it only drives the existing authenticated DELETE / GET.
const relaySessionStore: RelaySessionStore = {
  get: (key) => chrome.storage.session.get(key),
  set: (items) => chrome.storage.session.set(items),
  remove: (key) => chrome.storage.session.remove(key),
  setAccessLevel: (options) => chrome.storage.session.setAccessLevel(options)
};
// R1-C3-01: the production recovery adapter drives the EXISTING
// authenticated Runtime client. The previous wiring sent
// `navia.mediaCapture` messages to this same service worker, which the
// router does not accept for `delete` / `recover` and which is not a
// trusted surface at all — so recovery never reached the Runtime.
//
// Each reconcile establishes a NEW process-local session because a
// service worker restart loses the in-memory bearer token. The token is
// never persisted, never stored in the marker and never restored.
const relayRuntimeClient: RelayRuntimeClient = {
  bootstrapSession: () => bootstrapLocalRuntimeSession(),
  cancelAcquisition: (taskId) => cancelMediaAcquisition(taskId),
  getAcquisition: (taskId) => getMediaAcquisition(taskId)
};
const relayRuntimeRecoveryAdapter = new RuntimeRelayRecoveryAdapter(relayRuntimeClient);
const relayRecoveryAdapter: RelayRecoveryAdapter = relayRuntimeRecoveryAdapter;
const relayRestartReconciler = new RelayRestartReconciler({
  store: relaySessionStore,
  runtime: relayRecoveryAdapter,
  onFailure: (failureCode) => { globalThis.__naviaRelayLastFailure = failureCode; },
  onDispatch: (phase, action) => { globalThis.__naviaRelayRestartDispatch = `${phase}:${action}`; }
});
void relayRestartReconciler.reconcile();

const relayFacade: RelayTransportPort = {
  start: (binding) => runtimeCaptureTransport.start(binding),
  sendStart: (streamId) => offscreenAudioPort.sendStart(streamId),
  sendQuiesce: () => offscreenAudioPort.sendQuiesce(),
  beginStop: (reason) => {
    runtimeCaptureTransport.beginStop(reason);
  },
  abort: (failureCode) => {
    // R3: the Port owner's once-guard owns the producer abort. A raw
    // `sendAbort` here would emit a SECOND frozen `abort`, because
    // `runtimeCaptureTransport.abort()` routes through `#failClosed()` ->
    // `onCaptureAbort` -> `notifyProducerAbortOnce()`. Going through the
    // once-guard keeps the frozen `abort` at most once per capture on this
    // path too.
    offscreenAudioPort.notifyProducerAbortOnce(failureCode);
    runtimeCaptureTransport.abort(failureCode);
  },
  stop: (reason) => runtimeCaptureTransport.stop(reason),
  disconnect: () => offscreenAudioPort.disconnect()
};
const mediaCaptureController = new MediaCaptureController({
  queryTargetTab: async (surface) => {
    if (surface === "side_panel") {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      return tab ?? null;
    }
    const candidates = (await chrome.tabs.query({ currentWindow: true }))
      .filter((tab) => tab.url?.startsWith("https://www.bilibili.com/video/"));
    return candidates.length === 1 ? candidates[0] : null;
  },
  hasPermission: () => chrome.permissions.contains({ permissions: ["tabCapture", "offscreen"] }),
  getMediaStreamId: (targetTabId) => chrome.tabCapture.getMediaStreamId({ targetTabId }),
  ensureOffscreenDocument: async () => {
    for (let attempt = 0; attempt < 30; attempt += 1) {
      if (!await chrome.offscreen.hasDocument()) {
        await chrome.offscreen.createDocument({
          url: "media-capture-offscreen.html",
          reasons: [chrome.offscreen.Reason.USER_MEDIA, chrome.offscreen.Reason.AUDIO_PLAYBACK],
          justification: "Capture the user-selected current tab audio for local-only transcription while preserving playback."
        }).catch(() => undefined);
      }
      try {
        const response = await chrome.runtime.sendMessage({
          type: MEDIA_CAPTURE_OFFSCREEN_MESSAGE_TYPE,
          command: "ping"
        });
        // The Offscreen document can answer `ping` before the asynchronous
        // sender-context validation in OffscreenAudioPort.accept() finishes.
        // Do not expose a false-ready document to the Controller: producer
        // readiness requires both the live document and the validated,
        // Background-owned Port binding.
        if (response?.ok === true && response?.state === "ready" && offscreenAudioPort.connected) return;
      } catch {
        // The prior document can still report as present while Chrome closes it.
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error(`offscreen document did not become ready:${offscreenAudioPort.lastAcceptDiagnostic}`);
  },
  sendOffscreenMessage: (message) => chrome.runtime.sendMessage(message),
  closeOffscreenDocument: async () => {
    if (await chrome.offscreen.hasDocument()) await chrome.offscreen.closeDocument();
  },
  digest: async (value) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))))
    .map((byte) => byte.toString(16).padStart(2, "0")).join(""),
  relay: relayFacade,
  reportDiagnostic: (diagnostic) => { globalThis.__naviaMediaCaptureLastDiagnostic = diagnostic; }
});
const mediaCaptureMessageRouter = new MediaCaptureMessageRouter(
  chrome.runtime.id,
  chrome.runtime.getURL(""),
  mediaCaptureController,
  (url) => resolveMediaPortalAdapter(url) !== null
);
const localImportNavigationGuard = new LocalImportNavigationGuard(async (importId) => {
  await bootstrapLocalRuntimeSession();
  const response = await cancelLocalMediaImport(importId);
  if (response.status < 200 || response.status >= 300) {
    throw new Error(`Local import cancellation failed with HTTP ${response.status}.`);
  }
});

// F4: the lifetime owner of a NEWLY created acquisition task.  It binds the
// task to its ORIGINAL tab, verifies the ACTUAL Runtime acquisition source
// and current task, and cancels the local work when that tab closes or
// navigates to another part.
const mediaProcessingTabEpochs = new Map<number, number>();
function mediaProcessingTabEpoch(tabId: number): number {
  const epoch = mediaProcessingTabEpochs.get(tabId) ?? 0;
  mediaProcessingTabEpochs.set(tabId, epoch);
  return epoch;
}
function bumpMediaProcessingTabEpoch(tabId: number): void {
  mediaProcessingTabEpochs.set(tabId, (mediaProcessingTabEpochs.get(tabId) ?? 0) + 1);
}
// The OBSERVABLE outcome of the revocations of the registered local
// processing owners.  A cancellation that FAILED keeps its binding and is
// counted here.
const mediaProcessingCancellationFailures: Array<{ taskId: string; reason: string }> = [];
const mediaProcessingOwnerGuard = new PortalProcessingOwnerGuard({
  resolveTab: async (tabId) => {
    try {
      return await chrome.tabs.get(tabId);
    } catch {
      return null;
    }
  },
  verifyRuntimeTask: async (taskId, sourceIdentity) => {
    try {
      await bootstrapLocalRuntimeSession();
      const response = await getMediaSourceAuthority(sourceIdentity);
      return response.authority?.taskId === taskId;
    } catch {
      return false;
    }
  },
  onCancellationStart: __NAVIA_E2E_BRIDGE__ ? (taskId, initiator, sourceChange) => {
    // A failed attempt can precede the observed DELETE. Without a dispatch
    // identifier it is not safe to attribute any request after a second start.
    if (e2eMediaCancellationStarts.has(taskId)) {
      e2eMediaCancellationStarts.set(taskId, null);
      return;
    }
    if (e2eMediaCancellationStarts.size >= 64) return;
    e2eMediaCancellationStarts.set(taskId, { initiator, ...(sourceChange ? { sourceChange } : {}) });
  } : undefined,
  cancelTask: async (taskId) => {
    await bootstrapLocalRuntimeSession();
    // The authenticated TASK-PROJECTION cancellation owner: it cancels the
    // transcript, the materializer or the acquisition of THIS task, as the
    // Runtime's own owner decides.
    await cancelMediaTranscriptProjection(taskId);
  },
  verifyTerminalEvidence: async (taskId) => {
    // Only the AUTHORITATIVE terminal evidence of the task unregisters its
    // lifetime binding.  The end of an acquisition is not the end of the
    // local processing and not a cleanup receipt, and the TRANSCRIPT
    // terminal label alone is not the evidence of the processing cleanup.
    try {
      await bootstrapLocalRuntimeSession();
      const projection = await getMediaTranscriptProjection(taskId);
      let authorityTaskId: string | null = null;
      let authorityState: string | null = null;
      const acquisition = await getMediaAcquisition(taskId);
      const sourceIdentity = acquisition?.task?.sourceIdentity;
      if (typeof sourceIdentity === "string" && sourceIdentity) {
        const authority = await getMediaSourceAuthority(sourceIdentity);
        authorityTaskId = authority?.authority?.taskId ?? null;
        authorityState = authority?.authority?.state ?? null;
      }
      return isProcessingOwnerTerminalEvidence({
        taskId,
        transcriptTerminal: projection.terminal === true,
        transcriptState: projection.state,
        cleanupStatus: projection.cleanupStatus,
        authorityTaskId,
        authorityState
      });
    } catch {
      return false;
    }
  },
  tabEventEpoch: mediaProcessingTabEpoch
});

declare global {
  var __naviaRelayRestartMarker: unknown;
  var __naviaRelayRestartDispatch: string | undefined;
  var __naviaRelayMarkerStorageKey: string | undefined;
  var __naviaRelayLastFailure: string | undefined;
  var __naviaRelayCaptureDiagnostic:
    | (() => Record<string, number | string | boolean | null>)
    | undefined;
  var __naviaMediaCaptureLastDiagnostic: { stage: string; errorName: string; message: string } | undefined;
  var __naviaActionInvocationCount: number | undefined;
  var __naviaE2EExecuteSidePanelCommand:
    | ((command: unknown) => Promise<unknown>)
    | undefined;
  var __naviaE2ENativeSidePanelOpen:
    | { ok: boolean; tabId: number; windowId: number; observedAt: string; error?: string }
    | undefined;
  var __naviaE2EDrainR2Observations:
    | (() => Array<Record<string, unknown>>)
    | undefined;
  var __naviaE2EMediaCancellationInitiator:
    | ((taskId: string) => MediaProcessingCancellationInitiator | null)
    | undefined;
  var __naviaE2EMediaCancellationDetail:
    | ((taskId: string) => E2EMediaCancellation | null)
    | undefined;
  var __naviaE2EMediaSessionDiagnostics:
    | (() => {
      cookieReadCount: number;
      credentialCookieReadCount: number;
      credentialRevocationHandleCount: number;
      credentialRevocationAttemptCount: number;
      credentialRevocationSucceededCount: number;
      credentialRevocationFailedCount: number;
      runtimeMessageReceivedCount: number;
      credentialLastFailure: { stage: string; errorName: string; elapsedMs?: number; channelRemainingMs?: number } | null;
    })
    | undefined;
}

export default defineBackground(() => {
  globalThis.__naviaRelayCaptureDiagnostic = () => runtimeCaptureTransport.diagnostic;
  void configureSidePanel().catch(() => {});
  chrome.tabs.query({}, (tabs) => {
    for (const tab of tabs) {
      if (tab.id !== undefined) void prepareSidePanelForTab(tab.id).catch(() => {});
    }
  });
  chrome.tabs.onCreated?.addListener((tab) => {
    if (tab.id !== undefined) void prepareSidePanelForTab(tab.id).catch(() => {});
  });
  ensureMediaCookieChangeListener();
  if (__NAVIA_E2E_BRIDGE__) {
    globalThis.__naviaE2EExecuteSidePanelCommand = executeSidePanelE2ECommand;
    globalThis.__naviaE2EDrainR2Observations = () => e2eR2ObservationQueue.splice(0);
    globalThis.__naviaE2EMediaCancellationInitiator = (taskId) => e2eMediaCancellationStarts.get(taskId)?.initiator ?? null;
    globalThis.__naviaE2EMediaCancellationDetail = (taskId) => e2eMediaCancellationStarts.get(taskId) ?? null;
    globalThis.__naviaE2EMediaSessionDiagnostics = () => {
      const revocation = bilibiliCredentialEnvelopeBroker.revocationDiagnostics();
      return {
        cookieReadCount: e2eMediaSessionCookieReadCount,
        credentialCookieReadCount: e2eMediaCredentialCookieReadCount,
        credentialRevocationHandleCount: revocation.handleCount,
        credentialRevocationAttemptCount: revocation.attemptCount,
        credentialRevocationSucceededCount: revocation.succeededCount,
        credentialRevocationFailedCount: revocation.failedCount,
        processingOwnerCancellationFailureCount: mediaProcessingCancellationFailures.length,
        runtimeMessageReceivedCount: e2eRuntimeMessageReceivedCount,
        credentialLastFailure: e2eMediaCredentialLastFailure
      };
    };
  }

  chrome.runtime.onInstalled.addListener(() => {
    void configureSidePanel();
  });

  chrome.runtime.onStartup?.addListener(() => {
    void configureSidePanel();
  });

  chrome.permissions.onRemoved.addListener((permissions) => {
    if (bilibiliCredentialEnvelopeBroker.isRelevantPermissionRemoval(permissions)) {
      void revokeMediaCredentialsAndRegisteredTasks("permission-revoked");
    }
  });

  chrome.permissions.onAdded.addListener(() => ensureMediaCookieChangeListener());

  // The Background is the ONE owner of the native messaging channel.
  // Only the fixed managed extension id ever reaches the host; every other id
  // returns `manual` without sending anything. Nothing here starts a Provider,
  // a paid call or a media authorization — the host only launches a process.
  const companionNativeCoordinator = createCompanionNativeCoordinator({
    extensionId: chrome.runtime.id,
    sendNativeMessage: (request) => new Promise((resolve, reject) => {
      if (!chrome.runtime?.sendNativeMessage) {
        reject(new Error("native_messaging_unavailable"));
        return;
      }
      // EXACT payload: { action: "ensureRunning" } or { action: "getStatus" }.
      const started = performance.now();
      chrome.runtime.sendNativeMessage(COMPANION_NATIVE_HOST_NAME, request, (response) => {
        const lastError = chrome.runtime.lastError;
        if (lastError) {
          reject(new Error(lastError.message ?? "native_host_unavailable"));
          return;
        }
        const name = "navia.native." + request.action;
        performance.clearMeasures(name);
        performance.measure(name, { start: started });
        resolve(response);
      });
    }),
    now: () => Date.now(),
    delay: (ms) => new Promise((resolve) => setTimeout(resolve, ms))
  });

  const floatingPanels = createFloatingPanelTickets(chrome.runtime.id);
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    ensureMediaCookieChangeListener();
    if (__NAVIA_E2E_BRIDGE__) e2eRuntimeMessageReceivedCount += 1;
    if (__NAVIA_E2E_BRIDGE__ && message?.type === "navia.e2e.ping") {
      sendResponse({ ok: true, received: true });
      return false;
    }
    if (message?.type === LOCAL_IMPORT_NAVIGATION_MESSAGE_TYPE) {
      const parsed = parseLocalImportNavigationMessage(message);
      const trusted = sender.id === chrome.runtime.id
        && typeof sender.url === "string"
        && sender.url.startsWith(chrome.runtime.getURL(""));
      if (!parsed || !trusted) {
        sendResponse({ ok: false });
        return false;
      }
      if (parsed.command === "complete") {
        localImportNavigationGuard.complete(parsed.importId);
        sendResponse({ ok: true });
        return false;
      }
      void chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
        const registered = typeof tab?.id === "number" && typeof tab.url === "string"
          ? localImportNavigationGuard.register({
            importId: parsed.importId,
            sourceIdentity: parsed.sourceIdentity,
            tabId: tab.id,
            tabUrl: tab.url
          })
          : false;
        sendResponse({ ok: registered });
      }).catch(() => sendResponse({ ok: false }));
      return true;
    }
    if (message?.type === MEDIA_PROCESSING_OWNER_MESSAGE_TYPE) {
      // The ACTUAL Background decision of the lifetime message: the exact
      // frozen shape, THIS extension as the sender and the ONE owner of the
      // processing lifetime.
      const dispatch = dispatchMediaProcessingOwnerMessage(
        message,
        sender,
        { id: chrome.runtime.id, baseUrl: chrome.runtime.getURL("") },
        mediaProcessingOwnerGuard
      );
      if (dispatch.kind === "refused") {
        sendResponse({ ok: false });
        return false;
      }
      void dispatch.promise.then((ok) => sendResponse({ ok }));
      return true;
    }
    if (message?.type === MEDIA_CAPTURE_MESSAGE_TYPE) {
      void mediaCaptureMessageRouter.handle(message, {
        id: sender.id,
        url: sender.url,
        hasTab: sender.tab !== undefined,
        tabUrl: sender.tab?.url
      }).then(sendResponse);
      return true;
    }
    if (message?.type === PORTAL_CREDENTIAL_MESSAGE_TYPE) {
      void mediaCredentialMessageRouter.handle(message, {
        id: sender.id,
        url: sender.url,
        hasTab: sender.tab !== undefined,
        tabUrl: sender.tab?.url
      }).then(sendResponse);
      return true;
    }
    if (message?.type === PORTAL_SESSION_MESSAGE_TYPE) {
      void mediaSessionMessageRouter.handle(message, {
        id: sender.id,
        url: sender.url,
        hasTab: sender.tab !== undefined
      }).then(async (response) => {
        if (message.command === "revoke_policy" && response.ok) {
          await revokeMediaCredentialsAndRegisteredTasks("policy-revoked");
        }
        sendResponse(response);
      });
      return true;
    }
    if (__NAVIA_E2E_BRIDGE__ && message?.type === "navia.e2e.sidepanel.exec") {
      void executeSidePanelE2ECommand(message.command)
        .then((response) => sendResponse(response))
        .catch((error) =>
          sendResponse({
            ok: false,
            error: error instanceof Error ? error.message : "E2E side panel bridge failed"
          })
        );
      return true;
    }
    if (__NAVIA_E2E_BRIDGE__ && message?.type === "navia.e2e.r2.runtime_observation") {
      const observation = message.observation as Record<string, unknown> | undefined;
      const observationKey = `${String(observation?.phase ?? "unknown")}:${String(observation?.requestId ?? "missing")}`;
      if (!e2eR2RuntimeObservationKeys.has(observationKey)) {
        e2eR2RuntimeObservationKeys.add(observationKey);
        recordR2Observation({
          kind: "runtime_transport",
          senderUrl: sender.url ?? sender.tab?.url ?? null,
          observation
        });
      }
      sendResponse({ ok: true, observationKey });
      return false;
    }
    if (message?.type === SOURCE_RETURN_MESSAGE_TYPE) {
      // The Background is the ONE owner of the whole-page source return.
      // The owner itself refuses an unapproved sender, a missing session, an
      // unknown session, an illegal source and a source that the session
      // owner does not confirm, BEFORE any tab is touched.
      const raw = (message as { request?: unknown }).request;
      const request = raw && typeof raw === "object" && !Array.isArray(raw)
        ? (raw as { sessionId?: unknown; url?: unknown })
        : null;
      void performSourceReturn(sourceReturnDeps(), sender, request)
        .then((outcome) => sendResponse({ ok: isVerifiedSourceReturn(outcome.status), ...outcome }))
        .catch(() => sendResponse({
          ok: false,
          status: "failed_source_tab_unavailable",
          tabId: null,
          windowId: null,
          url: null
        }));
      return true;
    }
    if (isOpenWorkspaceAction(message)) {
      const actionObservation = consumeR2WorkspaceAction(message.origin);
      recordR2Observation({
        kind: "background_request",
        actionId: actionObservation?.actionId ?? null,
        requestId: message.requestId,
        senderUrl: sender.url ?? sender.tab?.url ?? null,
        message
      });
      void openOrFocusWorkspace(message, { senderWindowId: sender.tab?.windowId })
        .then((response) => {
          recordR2Observation({
            kind: "background_response",
            actionId: actionObservation?.actionId ?? null,
            requestId: message.requestId,
            response
          });
          sendResponse(response);
        })
        .catch(() => {
          const response = {
            requestId: message.requestId,
            hostStrategy: "extension_workspace_page",
            outcome: "recoverable_error",
            errorCode: "OPEN_WORKSPACE_FAILED"
          };
          recordR2Observation({
            kind: "background_response",
            actionId: actionObservation?.actionId ?? null,
            requestId: message.requestId,
            response
          });
          sendResponse(response);
        });
      return true;
    }
    if (message?.type === OPEN_NAVIA_PANEL) {
      sendResponse({ ticket: floatingPanels.issue(message, sender) });
      return false;
    }
    if (message?.type === CLAIM_FLOATING_PANEL) {
      if (!floatingPanels.claim(message.ticket, sender)) {
        sendResponse({ ok: false });
        return false;
      }
      void companionNativeCoordinator.request("auto")
        .then(report => sendResponse({ ok: true, report }))
        .catch(() => sendResponse({ ok: false }));
      return true;
    }
    if (message?.type === COMPANION_LAUNCH_MESSAGE_TYPE) {
      // The ONLY entry point of the native host. An ordinary web page, a
      // content script and an embedded hidden page are refused here, BEFORE
      // any native message exists. The toolbar action, the shortcut command
      // and the armed capture path never call this — they stay user-gesture
      // first and untouched.
      const command = parseCompanionLaunchMessage(message);
      const trusted = isTrustedCompanionSurfaceSender(
        {
          senderId: sender.id,
          senderUrl: sender.url,
          hasTab: sender.tab !== undefined,
          tabUrl: sender.tab?.url
        },
        { extensionId: chrome.runtime.id, extensionBaseUrl: chrome.runtime.getURL("") }
      );
      if (!command || !trusted) {
        sendResponse({ ok: false, report: null });
        return false;
      }
      void companionNativeCoordinator.request(command)
        .then((report) => sendResponse({ ok: true, report }))
        .catch(() => sendResponse({ ok: false, report: null }));
      return true;
    }
    if (message?.type !== "navia.runtimeFetch") return false;
    void proxyRuntimeFetch(message.request)
      .then((response) => sendResponse({ ok: true, response }))
      .catch((error) =>
        sendResponse({
          ok: false,
          error: error instanceof Error ? error.message : "Runtime proxy failed"
        })
      );
    return true;
  });

  chrome.runtime.onConnect.addListener((port) => {
    // WP0 R1: the Offscreen PCM producer connects on the frozen Port name.
    if (port.name === MEDIA_CAPTURE_AUDIO_PORT_NAME) {
      void offscreenAudioPort.accept(port as unknown as OffscreenPortLike);
      return;
    }
    if (__NAVIA_E2E_BRIDGE__ && port.name === "navia.e2e.sidepanel") {
      e2eSidePanelPort = port;
      if (!port.sender?.url?.includes("naviaInPage=1")) e2eNativeSidePanelPort = port;
      port.onDisconnect.addListener(() => {
        if (e2eSidePanelPort === port) e2eSidePanelPort = null;
        if (e2eNativeSidePanelPort === port) e2eNativeSidePanelPort = null;
      });
      port.onMessage.addListener((message) => {
        if (!isR2DomActionObservation(message)) return;
        e2eR2PendingWorkspaceAction = message;
        recordR2Observation({ kind: "dom_action", ...message });
      });
      return;
    }
    if (port.name !== "navia.runtimeStream") return;
    port.onMessage.addListener((message) => {
      if (message?.type !== "navia.runtimeStream") return;
      void proxyRuntimeStream(message.request, port);
    });
  });

  chrome.action.onClicked.addListener(async (tab) => {
    globalThis.__naviaActionInvocationCount = (globalThis.__naviaActionInvocationCount ?? 0) + 1;
    if (mediaCaptureController.hasArmedCapture()) await mediaCaptureController.startArmed(tab);
    await openSidePanelForTab(tab);
  });

  chrome.tabs.onRemoved.addListener((tabId) => {
    floatingPanels.forget(tabId);
    sidePanelPreparations.delete(tabId);
    localImportNavigationGuard.onTabRemoved(tabId);
    // The tab event epoch advances on the removal too: a registration that
    // spans the removal can never bind a closed tab.
    bumpMediaProcessingTabEpoch(tabId);
    mediaProcessingOwnerGuard.onTabRemoved(tabId);
    if (mediaCaptureController.activeGrantId()) {
      void mediaCaptureController.stop({ type: MEDIA_CAPTURE_MESSAGE_TYPE, command: "stop", reason: "tab_closed" });
    }
  });

  chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
    localImportNavigationGuard.onTabUpdated(tabId, changeInfo);
    // The tab event epoch advances on every INVALIDATING navigation event, so
    // an asynchronous registration that spans one is refused.  The ONE owner
    // of that decision is the guard itself: only a URL-only event that is
    // provably the same canonical media of the SAME already observed tab may
    // leave an in-flight registration alive.
    const invalidatesInFlightRegistration = mediaProcessingOwnerGuard.onTabUpdated(tabId, changeInfo);
    if (invalidatesInFlightRegistration) bumpMediaProcessingTabEpoch(tabId);
    if (changeInfo.status === "loading" || typeof changeInfo.url === "string") {
      void prepareSidePanelForTab(tabId).catch(() => {});
    }
    if (mediaCaptureController.activeGrantId() && (changeInfo.status === "loading" || typeof changeInfo.url === "string")) {
      void mediaCaptureController.stop({ type: MEDIA_CAPTURE_MESSAGE_TYPE, command: "stop", reason: "navigation" });
    }
  });

  chrome.tabs.onActivated.addListener(({ tabId }) => {
    void prepareSidePanelForTab(tabId).catch(() => {});
    localImportNavigationGuard.onTabActivated(tabId);
  });

  chrome.commands?.onCommand.addListener((command) => {
    if (command !== "open-navia-sidepanel") return;
    globalThis.__naviaActionInvocationCount = (globalThis.__naviaActionInvocationCount ?? 0) + 1;
    chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
      const tab = tabs[0];
      if (!tab) return;
      if (mediaCaptureController.hasArmedCapture()) await mediaCaptureController.startArmed(tab);
      await openSidePanelForTab(tab);
    });
  });
});

/**
 * Revoke the credential material AND stop the REGISTERED local work.
 *
 * The revocation affects exactly the tasks this Background owner
 * registered: an unused lease or an unrelated task is never cancelled.
 */
async function revokeMediaCredentialsAndRegisteredTasks(
  initiator: "permission-revoked" | "policy-revoked" | "cookie-changed",
): Promise<void> {
  // The revocation path WAITS for every registered cancellation and
  // CONSUMES its outcome: a cancellation that FAILED keeps its binding and
  // is counted here, so the Background never reports a revocation that did
  // not happen.
  const outcome = await revokeMediaProcessingOwners(
    () => bilibiliCredentialEnvelopeBroker.revokeAll(),
    mediaProcessingOwnerGuard,
    initiator,
  );
  mediaProcessingCancellationFailures.length = 0;
  mediaProcessingCancellationFailures.push(...outcome.failures);
}

function ensureMediaCookieChangeListener() {
  if (mediaCookieChangeListenerRegistered || !chrome.cookies?.onChanged) return;
  chrome.cookies.onChanged.addListener((change) => {
    if (bilibiliCredentialEnvelopeBroker.isRelevantCookieChange(change.cookie)) {
      void revokeMediaCredentialsAndRegisteredTasks("cookie-changed");
    }
  });
  mediaCookieChangeListenerRegistered = true;
}

function recordR2Observation(observation: Record<string, unknown>) {
  if (!__NAVIA_E2E_BRIDGE__) return;
  e2eR2ObservationQueue.push({
    ...observation,
    backgroundObservedAt: new Date().toISOString(),
    backgroundMonotonicMs: performance.now()
  });
}

function isR2DomActionObservation(value: unknown): value is Record<string, unknown> & { actionId: string; origin: string } {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return record.type === "navia.e2e.r2.dom_action"
    && record.isTrusted === true
    && typeof record.actionId === "string"
    && typeof record.origin === "string";
}

function consumeR2WorkspaceAction(origin: string): (Record<string, unknown> & { actionId: string }) | null {
  const pending = e2eR2PendingWorkspaceAction;
  e2eR2PendingWorkspaceAction = null;
  if (!pending || pending.origin !== origin || typeof pending.actionId !== "string") return null;
  return pending as Record<string, unknown> & { actionId: string };
}

async function configureSidePanel(tabId?: number) {
  if (!chrome.sidePanel) return;
  // Keep action clicks observable so an armed tab-capture request can consume
  // Chrome's user activation before the side panel is opened.
  if (tabId === undefined) {
    await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false });
  } else {
    await chrome.sidePanel.setOptions({
      tabId,
      path: __NAVIA_E2E_BRIDGE__ ? `sidepanel.html?naviaE2ETabId=${tabId}` : "sidepanel.html",
      enabled: true
    });
  }
}

function prepareSidePanelForTab(tabId: number): Promise<void> {
  const existing = sidePanelPreparations.get(tabId);
  if (existing) return existing;
  const preparing = configureSidePanel(tabId);
  sidePanelPreparations.set(tabId, preparing);
  void preparing.catch(() => {
    if (sidePanelPreparations.get(tabId) === preparing) sidePanelPreparations.delete(tabId);
  });
  return preparing;
}

async function openSidePanelForTab(tab: chrome.tabs.Tab) {
  if (tab.windowId === undefined || tab.id === undefined || !chrome.sidePanel?.open) return;
  try {
    // Invoke the gesture-gated API before any asynchronous preparation.
    const requested = performance.now();
    await chrome.sidePanel.open({ tabId: tab.id, windowId: tab.windowId });
    performance.clearMeasures("navia.panel.openApi");
    performance.measure("navia.panel.openApi", { start: requested });
    if (__NAVIA_E2E_BRIDGE__) {
      globalThis.__naviaE2ENativeSidePanelOpen = {
        ok: true,
        tabId: tab.id,
        windowId: tab.windowId,
        observedAt: new Date().toISOString()
      };
    }
  } catch (error) {
    if (__NAVIA_E2E_BRIDGE__) {
      globalThis.__naviaE2ENativeSidePanelOpen = {
        ok: false,
        tabId: tab.id,
        windowId: tab.windowId,
        observedAt: new Date().toISOString(),
        error: error instanceof Error ? error.message : String(error)
      };
    }
    throw error;
  }
  await ensureContentBridgeForTab(tab.id, tab.url);
}

async function ensureContentBridgeForTab(tabId: number, url?: string) {
  if (!chrome.scripting?.executeScript || !isInjectableUrl(url)) return;
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: [CONTENT_SCRIPT_FILE]
    });
  } catch {
    // Some browser-owned, restricted, discarded, or transient tabs reject script injection.
    // Route A only injects ordinary pages after an action/command user gesture.
  }
}

function isInjectableUrl(url?: string) {
  if (!url) return false;
  try {
    return INJECTABLE_PROTOCOLS.has(new URL(url).protocol);
  } catch {
    return false;
  }
}

/**
 * The dependencies of the whole-page source return owner.
 *
 * The session binding comes from the EXISTING read-only Runtime session
 * route through the EXISTING Runtime proxy. It adds no endpoint, no
 * permission, no credential meaning and no credential propagation.
 */
function sourceReturnDeps(): SourceReturnDeps {
  return {
    extensionId: chrome.runtime.id,
    extensionBaseUrl: chrome.runtime.getURL(""),
    readSessionBinding: readRuntimeSessionBinding,
    listTabs: async () => (await chrome.tabs.query({})).flatMap((tab) => (typeof tab.id === "number"
      ? [{ id: tab.id, url: tab.url, windowId: tab.windowId, active: tab.active }]
      : [])),
    activateTab: async (tabId) => {
      await chrome.tabs.update(tabId, { active: true });
    },
    readTab: async (tabId) => {
      try {
        const tab = await chrome.tabs.get(tabId);
        return typeof tab.id === "number"
          ? { id: tab.id, url: tab.url, windowId: tab.windowId, active: tab.active }
          : null;
      } catch {
        return null;
      }
    },
    createTab: async (url) => {
      const created = await chrome.tabs.create({ url, active: true });
      return { id: created.id };
    },
    focusWindow: async (windowId) => {
      await chrome.windows.update(windowId, { focused: true });
    },
    delay: (ms) => new Promise((resolve) => setTimeout(resolve, ms))
  };
}

/**
 * The read-only Runtime session owner.
 *
 * A missing session and a session without a bound page are different
 * facts, and both are decided by the Runtime session owner alone.
 */
async function readRuntimeSessionBinding(sessionId: string): Promise<{ found: boolean; boundUrl: string | null }> {
  const proxied = await proxyRuntimeFetch({ path: `/v1/sessions/${encodeURIComponent(sessionId)}`, method: "GET" });
  if (proxied.status === 404) {
    return { found: false, boundUrl: null };
  }
  if (!proxied.ok) {
    throw new Error("runtime_session_unavailable");
  }
  const data = (proxied.body as { data?: { activePage?: { url?: unknown } | null } } | undefined)?.data;
  const url = data?.activePage?.url;
  return { found: true, boundUrl: typeof url === "string" ? url : null };
}


function executeSidePanelE2ECommand(command: unknown): Promise<unknown> {
  const port = e2eNativeSidePanelPort ?? e2eSidePanelPort;
  if (!port) {
    return Promise.resolve({ ok: false, error: "E2E Side Panel bridge is not connected." });
  }
  const commandId = crypto.randomUUID();
  return new Promise((resolve) => {
    const timeout = setTimeout(() => {
      cleanup();
      resolve({ ok: false, commandId, error: "E2E Side Panel bridge timed out." });
    }, 60_000);
    const cleanup = () => {
      clearTimeout(timeout);
      port.onMessage.removeListener(onMessage);
    };
    const onMessage = (message: unknown) => {
      if (!isE2EResponse(message) || message.commandId !== commandId) return;
      cleanup();
      resolve(message);
    };
    port.onMessage.addListener(onMessage);
    port.postMessage({
      type: "navia.e2e.command",
      commandId,
      command
    });
  });
}

function isE2EResponse(value: unknown): value is { type: string; commandId: string } {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return record.type === "navia.e2e.response" && typeof record.commandId === "string";
}

type RuntimeProxyRequest = {
  path: string;
  method?: string;
  headers?: Record<string, string>;
  body?: unknown;
};

async function proxyRuntimeFetch(request: RuntimeProxyRequest) {
  if (isCredentialTransportPath(request.path) || request.path.startsWith("/v1/media/capture-")) {
    throw new Error("V3_MEDIA_CREDENTIAL_TRANSPORT_FAILED");
  }
  const response = await fetch(`${RUNTIME_URL}${request.path}`, {
    method: request.method ?? "GET",
    headers: request.headers,
    body: request.body === undefined ? undefined : JSON.stringify(request.body)
  });
  return {
    status: response.status,
    ok: response.ok,
    body: await response.json()
  };
}

async function proxyRuntimeStream(request: RuntimeProxyRequest, port: chrome.runtime.Port) {
  try {
    if (isCredentialTransportPath(request.path) || request.path.startsWith("/v1/media/capture-")) {
      throw new Error("V3_MEDIA_CREDENTIAL_TRANSPORT_FAILED");
    }
    const response = await fetch(`${RUNTIME_URL}${request.path}`, {
      method: request.method ?? "POST",
      headers: request.headers,
      body: request.body === undefined ? undefined : JSON.stringify(request.body)
    });
    if (!response.body) throw new Error("SSE response body is empty.");
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      port.postMessage({ type: "chunk", text: decoder.decode(value, { stream: true }) });
    }
    port.postMessage({ type: "done" });
  } catch (error) {
    port.postMessage({
      type: "error",
      message: error instanceof Error ? error.message : "Runtime stream proxy failed"
    });
  }
}
