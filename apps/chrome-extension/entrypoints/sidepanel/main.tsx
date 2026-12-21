import React, { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "../../src/styles/tokens.css";
import "./style.css";
import "./mist.css";
import { QuotedVideo, useVideoReply, VideoTurns } from "../../src/modules/media_companion/product/VideoReply";
import { ReadingBrief } from "../../src/modules/media_companion/product/ReadingBrief";
import { ThemeToggle, applyThemeToDocument, readStoredThemePreference } from "../../src/styles/theme";

applyThemeToDocument(readStoredThemePreference());
import type { ExtractedPageContext } from "../../src/pageContext";
import type { AgentEvent } from "../../src/sse";
import { AssistantMessage } from "../../src/modules/chat_renderer/AssistantMessage";
import { DeferredCapabilityNotice } from "../../src/modules/chat_renderer/DeferredCapabilityNotice";
import { InlineStatusRow } from "../../src/modules/chat_renderer/InlineStatusRow";
import { UserMessage } from "../../src/modules/chat_renderer/UserMessage";
import { chatViewReducer, createChatViewState } from "../../src/modules/chat_renderer/chatViewReducer";
import type { ChatMessageView } from "../../src/modules/chat_renderer/chatViewTypes";
import { canSubmitChatInput, shouldSubmitOnKeyDown } from "../../src/chatInputShortcuts";
import { createChatProviderTestCollector, type ChatProviderTestStatus } from "../../src/settingsDiagnostics";
import { chatStreamOptions, resolveChatProviderDraft } from "../../src/chatProviderSelection";
import { TurnNavigatorView } from "../../src/TurnNavigatorView";
import type { QuickWorkspaceRequest } from "../../src/modules/knowledge_workspace/KnowledgeQuickSurface";
import { LocalRuntimeAccess, type LocalRuntimeAccessChange } from "../../src/modules/knowledge_workspace/LocalRuntimeAccess";
import { KnowledgeDraftCard } from "../../src/modules/knowledge_workspace/KnowledgeDraftCard";
import { KnowledgeItemsPanel } from "../../src/modules/knowledge_workspace/KnowledgeItemsPanel";
import { MediaCompanionLaunchCard } from "../../src/modules/media_companion/MediaCompanionLaunchCard";
import type { MediaPageContext } from "../../src/modules/media_companion/contracts";
import { resolveMediaActivity, type MediaActivity } from "../../src/modules/media_companion/acquisition/mediaActivity";
import type { MediaCredentialLeaseUiState } from "../../src/modules/media_companion/MediaCredentialLeaseCard";
import { MediaSetupGuide } from "../../src/modules/media_companion/settings/MediaSetupGuide";
import { MediaDependencySettingsPanel } from "../../src/modules/media_companion/settings/MediaDependencySettingsPanel";
import { mediaDependencyTransport } from "../../src/runtimeClient";
import { AsrModelSettingsPanel } from "../../src/modules/media_companion/settings/AsrModelSettingsPanel";
import { ReadingRoutes } from "../../src/modules/media_companion/product/ReadingRoutes";
import { VisionProviderSettingsPanel } from "../../src/modules/media_companion/settings/VisionProviderSettingsPanel";
import { MediaPortalSettingsPanel } from "../../src/modules/media_companion/settings/MediaPortalSettingsPanel";
import { LocalMediaImportCard } from "../../src/modules/media_companion/settings/LocalMediaImportCard";
import {
  createLocalImportRuntimeClient,
  localImportSessionGeneration
} from "../../src/modules/media_companion/createLocalImportRuntimeClient";
import { hasPublishedMediaProjection, localImportEntryEligible } from "../../src/modules/media_companion/localImportEntry";
import { resolveMediaPortalAdapter } from "../../src/modules/media_companion/MediaPortalRegistry";
import { MediaCaptureMessageClient, TrustedTabCaptureCard, resolveCaptureGrantBinding } from "../../src/modules/media_companion/capture";
import {
  MediaAcquisitionClient,
  MediaAcquisitionStatusCard,
  MediaTranscriptQuickCard,
  mediaSourceIdentity,
  useMediaAcquisitionTask,
  waitForMediaTranscript,
  createChromeMediaPageCollector,
  type MediaAcquisitionUiState
} from "../../src/modules/media_companion/acquisition";
import { createPortalProcessingOwnerClient } from "../../src/modules/media_companion/createPortalProcessingOwnerClient";
import {
  BILIBILI_CONSENT_SCOPE_ITEMS,
  BILIBILI_SESSION_POLICY_DEFINITION,
  PortalCredentialChannelClient,
  PortalCredentialMessageClient,
  PortalPermissionClient,
  PortalSessionMessageClient,
  createBilibiliBrowserSessionRegistry,
  isPortalCredentialLease,
  type MediaConsentPolicyRecord,
  type PortalCredentialLease,
  type PortalSessionCapability
} from "../../src/modules/media_companion/session";
import {
  StageAOrchestrator,
  idleStageAObservation,
  type StageAObservation,
  type StageAResult
} from "../../src/modules/media_companion/session/StageAOrchestrator";
import {
  createSidepanelStageAComposition
} from "../../src/modules/media_companion/session/sidepanelStageAComposition";
import {
  getHistorySessions,
  getSessionDisplayTitle,
  shouldReuseActiveSessionForNewChat
} from "../../src/sessionHistory";
import {
  SOURCE_RETURN_MESSAGE_TYPE,
  parseSourceReturnOutcome,
  type SourceReturnOutcome,
  type SourceReturnStatus
} from "../../src/pageSourceReturn";
import {
  createSourceReturnRequestState,
  executeSourceReturnRequest,
  resolveVisibleSessionBinding,
  syncSourceReturnBinding,
  type SourceReturnBinding,
  type SourceReturnRequestIdentity,
  type SourceReturnRequestState
} from "../../src/pageSourceReturnRequestState";
import { SessionHistoryOverlay } from "../../src/sessionHistoryOverlay";
import { deriveConversationTurns, groupMessagesByTurn, shouldShowTurnNavigator } from "../../src/turnNavigator";
import {
  checkRuntimeHealth,
  checkPiSidecarHealth,
  archiveChatSession,
  createKnowledgeStatusPoller,
  askKnowledgeSources,
  bootstrapMediaCredentialChannel,
  bootstrapMediaCaptureGrant,
  resolveMediaAcquisition,
  replaceMediaAcquisitionPolicy,
  recoverInterruptedMediaAcquisition,
  cancelMediaTranscriptProjection,
  executeMediaAcquisition,
  getMediaAcquisition,
  getMediaSourceAuthority,
  createChatSession,
  deleteProvider,
  forgetKnowledgeSource,
  getKnowledgeServiceStatus,
  getMediaCaptureEligibility,
  getMediaOutlineTask,
  getMediaPortalSettings,
  materializeMediaOutlineTask,
  materializeVisualMediaOutlineTask,
  recordMediaCaptureRouteFailure,
  getKnowledgeGraph,
  getKnowledgeSource,
  getChatSessionMessages,
  getLastSessionId,
  getSettings,
  grantKnowledgePermission,
  importProvider,
  isForgetSourceVerified,
  isRuntimeRequestError,
  isStaleRuntimeRequestError,
  listChatSessions,
  listKnowledgeSources,
  listKnowledgeWorkspaces,
  patchSettings,
  revokeKnowledgePermission,
  restoreChatSessionMessages,
  saveCurrentPageToKnowledge,
  createV3KnowledgeDraft,
  updateV3KnowledgeDraft,
  cancelV3KnowledgeDraft,
  saveV3KnowledgeDraft,
  listV3KnowledgeItems,
  updateV3KnowledgeItem,
  deleteV3KnowledgeItem,
  streamRuntimeChat,
  submitRuntimePageContext,
  testProvider,
  type ChatSession,
  type ChatProviderConfig,
  type CoreProviderId,
  type KnowledgeOperation,
  type KnowledgeGraph,
  type KnowledgeQueryResult,
  type KnowledgeWorkspace,
  type KnowledgeServiceStatus,
  type KnowledgeSource,
  type PermissionRoot,
  type ForgetSourceResult,
  type LLMProviderConfig,
  type MercurySettings,
  type MediaAcquisitionInput,
  type MediaOutlineTask,
  type MediaPortalSettings,
  type PiSidecarHealth,
  type ProviderTestResult,
  type RuntimeStatus,
  type V3KnowledgeDraft,
  type V3KnowledgeItem
} from "../../src/runtimeClient";
import { LaunchGate } from "../../src/LaunchGate";
import { detectChatIntent, intentRequiresPageContext, isDeferredIntent } from "../../src/chatIntent";
import { createTaskSingleFlight } from "../../src/modules/media_companion/session/taskSingleFlight";

declare const __NAVIA_E2E_BRIDGE__: boolean;
import { installLocalImportDiagnostics } from "../../src/modules/media_companion/localImportDiagnostics";
const showDevelopmentNavigation = import.meta.env.DEV;


const mediaSessionRegistry = createBilibiliBrowserSessionRegistry();
const mediaPermissionClient = new PortalPermissionClient({
  registry: mediaSessionRegistry,
  permissionsApi: chrome.permissions
});
const mediaSessionMessageClient = new PortalSessionMessageClient({
  sendMessage: (message) => chrome.runtime.sendMessage(message)
});
const mediaCredentialMessageClient = new PortalCredentialMessageClient({
  sendMessage: (message) => chrome.runtime.sendMessage(message)
});
const mediaCredentialChannelClient = new PortalCredentialChannelClient({
  runtime: { createChannel: bootstrapMediaCredentialChannel },
  messages: mediaCredentialMessageClient
});
const mediaCaptureMessageClient = new MediaCaptureMessageClient((message) => chrome.runtime.sendMessage(message));
const mediaPageCollector = createChromeMediaPageCollector();
const collectCurrentMediaContext = mediaPageCollector.collect;
const mediaProcessingOwnerClient = createPortalProcessingOwnerClient(
  (message) => chrome.runtime.sendMessage(message)
);
const mediaAcquisitionClient = new MediaAcquisitionClient({
  collectCurrentContext: collectCurrentMediaContext,
  resolve: resolveMediaAcquisition,
  execute: executeMediaAcquisition,
  recordPublicSubtitleFailure: recordMediaCaptureRouteFailure,
  // F4: a NEWLY created acquisition task is registered with its original
  // tab BEFORE it executes.
  registerProcessingOwner: (input) => mediaProcessingOwnerClient.register(input),
  // The SAME selection that produced the page context: the tab is never
  // selected a second time.
  currentTabId: () => mediaPageCollector.currentTab()?.id ?? null,
  // The existing task-projection cancellation owner and the release of the
  // UNUSED lease of a task THIS attempt created.
  cancelCreatedTask: (taskId) => cancelMediaTranscriptProjection(taskId),
  releaseUnusedLease: (leaseId) => mediaCredentialMessageClient.revokeLease(leaseId).then((value) => value.ok)
});

type SideView = "chat" | "knowledge" | "agent" | "debug" | "settings";
type ModeState = "chat" | "agent_checking" | "agent_ready" | "agent_unavailable";
type PageContextState = "unknown" | "capture_ready" | "capturing" | "captured" | "stale" | "unsupported" | "failed";
type ChatTurnState =
  | "idle"
  | "user_submitted"
  | "intent_detecting"
  | "context_strategy_deciding"
  | "context_resolving"
  | "capability_boundary"
  | "executing_chat"
  | "streaming_response"
  | "artifact_rendering"
  | "done"
  | "error";
type SessionState = {
  currentSessionId?: string;
  sessions: ChatSession[];
  loadingSessions: boolean;
  creatingSession: boolean;
  switchingSession: boolean;
};
import { ModelPicker } from "../../src/ModelPicker";
const DEFAULT_DEEPSEEK_MODELS = ["deepseek-v4-flash"];
const DEFAULT_MINIMAX_MODELS = ["MiniMax-M3"];
const LLM_PROVIDER_PRESETS = {
  minimax: { displayName: "MiniMax", baseUrl: "https://api.minimax.io/v1", models: DEFAULT_MINIMAX_MODELS },
  deepseek: { displayName: "DeepSeek", baseUrl: "https://api.deepseek.com", models: DEFAULT_DEEPSEEK_MODELS }
} as const;
const CORE_PROVIDERS: CoreProviderId[] = ["piagent", "llm_direct", "mock"];
const CHAT_PROVIDER_TEST_PROMPT = "请只用普通文本回复 pong，不调用任何工具。";
const CHAT_PROVIDER_TEST_TIMEOUT_MS = 20_000;

function chatActivityLabel(runtime: RuntimeStatus, turn: ChatTurnState, media: MediaActivity): string {
  if (runtime !== "online") return runtime === "checking" ? "正在连接本机伴侣" : "本机伴侣未连接";
  if (turn === "intent_detecting") return "正在理解问题";
  if (turn === "context_strategy_deciding" || turn === "context_resolving") return "正在准备页面上下文";
  if (turn === "executing_chat") return "等待模型响应";
  if (turn === "streaming_response") return "正在回答";
  if (turn === "error") return "回答遇到问题";
  return media.label;
}

function chatActivityTone(runtime: RuntimeStatus, turn: ChatTurnState, media: MediaActivity): "ready" | "busy" | "error" {
  if (runtime !== "online" || turn === "error") return "error";
  if (["intent_detecting", "context_strategy_deciding", "context_resolving", "executing_chat", "streaming_response"].includes(turn)) return "busy";
  return media.tone;
}

function useMediaWaitClock(taskId: string | null, running: boolean, startedAt: string | null): { seconds: number; nowMs: number; authoritative: boolean } {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const localStartedAtRef = useRef(Date.now());
  useEffect(() => {
    localStartedAtRef.current = Date.now();
    setNowMs(Date.now());
  }, [taskId]);
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, [running]);
  const authoritativeStart = startedAt ? Date.parse(startedAt) : NaN;
  const authoritative = Number.isFinite(authoritativeStart) && authoritativeStart <= nowMs;
  return {
    seconds: running ? Math.max(0, Math.floor((nowMs - (authoritative ? authoritativeStart : localStartedAtRef.current)) / 1_000)) : 0,
    nowMs,
    authoritative,
  };
}

function formatMediaWait(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function App() {
  const [runtimeStatus, setRuntimeStatus] = useState<RuntimeStatus>("checking");
  const [sessionState, setSessionState] = useState<SessionState>({
    sessions: [],
    loadingSessions: false,
    creatingSession: false,
    switchingSession: false
  });
  const [sessionMenuOpen, setSessionMenuOpen] = useState(false);
  const [sessionSwitchError, setSessionSwitchError] = useState<string | null>(null);
  const [deletingSessionId, setDeletingSessionId] = useState<string | undefined>();
  const [clearingSessions, setClearingSessions] = useState(false);
  const [pageContext, setPageContext] = useState<ExtractedPageContext | null>(null);
  const [pageContextState, setPageContextState] = useState<PageContextState>("unknown");
  const [mediaSessionAdapterId, setMediaSessionAdapterId] = useState<string | null>(null);
  const [mediaConsentPolicy, setMediaConsentPolicy] = useState<MediaConsentPolicyRecord | null>(null);
  // GC-B6T: the EXACT, privacy-safe product observation of the Stage A
  // chain. It is published by the ONE production owner and it carries an
  // operation enum, allowlisted enums, booleans, a stable code and a
  // counter. It never carries a title, a URL, a BVID, a task id, a Cookie,
  // a token, a key, a Provider identity, a response body, a free-form
  // error, a command or a path.
  const [stageAObservation, setStageAObservation] = useState<StageAObservation>(idleStageAObservation());
  const [mediaSessionCapability, setMediaSessionCapability] = useState<PortalSessionCapability | null>(null);
  const [mediaSessionBusy, setMediaSessionBusy] = useState(false);
  const [mediaSessionError, setMediaSessionError] = useState<string | null>(null);
  const [mediaRuntimeConnected, setMediaRuntimeConnected] = useState(false);
  const [mediaRuntimeStatus, setMediaRuntimeStatus] = useState<LocalRuntimeAccessChange["status"]>("connecting");
  const [mediaRuntimeError, setMediaRuntimeError] = useState<string | null>(null);
  const [mediaRuntimeRetrySignal, setMediaRuntimeRetrySignal] = useState(0);
  const [mediaPortalSettings, setMediaPortalSettings] = useState<MediaPortalSettings | null>(null);
  const [mediaCredentialState, setMediaCredentialState] = useState<MediaCredentialLeaseUiState>("idle");
  const [mediaCredentialLease, setMediaCredentialLease] = useState<PortalCredentialLease | null>(null);
  const [mediaCredentialError, setMediaCredentialError] = useState<string | null>(null);
  const [mediaCaptureEligibility, setMediaCaptureEligibility] = useState<Awaited<ReturnType<typeof getMediaCaptureEligibility>> | null>(null);
  const [mediaCaptureState, setMediaCaptureState] = useState<"awaiting_user" | "starting" | "capturing" | "stopping" | "transcribing" | "succeeded" | "failed">("awaiting_user");
  const [mediaCaptureError, setMediaCaptureError] = useState<string | null>(null);
  const [mediaAcquisitionState, setMediaAcquisitionState] = useState<MediaAcquisitionUiState>("idle");
  const [mediaAcquisitionInput, setMediaAcquisitionInput] = useState<MediaAcquisitionInput | null>(null);
  const [mediaAcquisitionFailure, setMediaAcquisitionFailure] = useState<string | null>(null);
  const [mediaAcquisitionSourceIdentity, setMediaAcquisitionSourceIdentity] = useState<string | null>(null);
  const [mediaPolicyProvenance, setMediaPolicyProvenance] = useState<"verified_current" | "unverified_legacy" | null>(null);
  const [mediaPolicySwitchAuthority, setMediaPolicySwitchAuthority] = useState<Awaited<ReturnType<typeof getMediaSourceAuthority>>["authority"]>(null);
  const [mediaPolicySwitchBusy, setMediaPolicySwitchBusy] = useState(false);
  const [restoredMediaTaskId, setRestoredMediaTaskId] = useState<string | null>(null);
  const [mediaResumeChecked, setMediaResumeChecked] = useState(false);
  const [mediaTaskActionState, setMediaTaskActionState] = useState<"cancelling" | "retrying" | null>(null);
  const [mediaOutlineTask, setMediaOutlineTask] = useState<MediaOutlineTask | null>(null);
  const [mediaOutlineState, setMediaOutlineState] = useState<"idle" | "materializing" | "ready" | "failed">("idle");
  const [mediaAcquisitionStartedAt, setMediaAcquisitionStartedAt] = useState<string | null>(null);
  const [mediaTabRevision, setMediaTabRevision] = useState(0);
  const localImportClient = useMemo(() => createLocalImportRuntimeClient(), []);
  const mediaTabEpochRef = useRef(0);
  // GC-B6T: the Runtime-connected FACT, read by the owner at the moment it
  // needs it. A stale React closure may never report the Runtime as
  // connected.
  const mediaRuntimeConnectedRef = useRef(false);
  const mediaPortalSettingsEnabledRef = useRef(false);
  // GC-B6T: the ONE production Stage A orchestration owner. The sidepanel
  // imports and uses it; the process-level composition test drives the SAME
  // owner. The chain exists in exactly one place.
  const stageAOrchestratorRef = useRef<StageAOrchestrator | null>(null);
  if (stageAOrchestratorRef.current === null) {
    stageAOrchestratorRef.current = new StageAOrchestrator({
      adapterId: BILIBILI_SESSION_POLICY_DEFINITION.adapterId,
      policyId: BILIBILI_SESSION_POLICY_DEFINITION.policyId,
      policyRevision: BILIBILI_SESSION_POLICY_DEFINITION.policyRevision,
      credentialNameSetSha256: BILIBILI_SESSION_POLICY_DEFINITION.credentialNameSetSha256,
      permissionClient: mediaPermissionClient,
      sessionMessageClient: mediaSessionMessageClient,
      credentialChannelClient: mediaCredentialChannelClient,
      credentialMessageClient: mediaCredentialMessageClient,
      acquisitionClient: mediaAcquisitionClient,
      runtimeConnected: () => mediaRuntimeConnectedRef.current,
      tabEpoch: () => mediaTabEpochRef.current,
      createTaskId: () => `media_task_${crypto.randomUUID().replace(/-/g, "")}`,
      publish: (observation) => setStageAObservation(observation)
    });
  }
  const stageAOrchestrator = stageAOrchestratorRef.current;
  // GC-B6T: the SIDEPANEL composition seam. The sidepanel uses it and the
  // process-level composition test drives the SAME seam.
  const stageACompositionRef = useRef<ReturnType<typeof createSidepanelStageAComposition> | null>(null);
  if (stageACompositionRef.current === null) {
    stageACompositionRef.current = createSidepanelStageAComposition({
      orchestrator: stageAOrchestrator,
      credentialMode: () => (mediaPortalSettingsEnabledRef.current ? "configured" : "leased"),
      onResult: (result) => applyStageAResult(result),
      // GC-B6T: the records are applied as soon as the product knows them.
      // The Runtime access surface is rendered from the GRANTED policy, so a
      // chain that waits for the Runtime can only be resumed when the
      // records are already applied.
      onRecords: ({ policy, capability }) => {
        if (policy) setMediaConsentPolicy(policy);
        if (capability) setMediaSessionCapability(capability);
      },
      onError: (message) => setMediaSessionError(message),
    });
  }
  const stageAComposition = stageACompositionRef.current;
  const [mediaOutlineError, setMediaOutlineError] = useState<string | null>(null);
  const cancelledMediaTaskIdsRef = useRef(new Set<string>());
  const mediaTaskAuthority = useMediaAcquisitionTask({
    taskId: mediaCredentialLease?.taskId ?? restoredMediaTaskId,
    sourceIdentity: mediaAcquisitionSourceIdentity
  });
  const activeMediaTaskId = mediaTaskAuthority.projection?.taskId ?? mediaCredentialLease?.taskId ?? restoredMediaTaskId;
  useEffect(() => {
    let active = true;
    setMediaAcquisitionStartedAt(null);
    if (!activeMediaTaskId || !mediaRuntimeConnected) return () => { active = false; };
    void (async () => {
      for (let attempt = 0; attempt < 4 && active; attempt += 1) {
        try {
          const { task } = await getMediaAcquisition(activeMediaTaskId);
          if (active && task.taskId === activeMediaTaskId && task.startedAt) setMediaAcquisitionStartedAt(task.startedAt);
          return;
        } catch {
          if (attempt < 3) await new Promise((resolve) => window.setTimeout(resolve, 500));
        }
      }
    })();
    return () => { active = false; };
  }, [activeMediaTaskId, mediaRuntimeConnected]);

  const mediaMaterializationSingleFlightRef = useRef(createTaskSingleFlight());
  const failedOutlineTasksRef = useRef(new Map<string, string>());
  const materializeCurrentMediaTask = useCallback((taskId: string) => mediaMaterializationSingleFlightRef.current(taskId, async () => {
    failedOutlineTasksRef.current.delete(taskId);
    setMediaOutlineState("materializing");
    setMediaOutlineError(null);
    let visualLease: PortalCredentialLease | null = null;
    try {
      if (!mediaPortalSettings?.enabled) {
        const result = await mediaCredentialChannelClient.establish({
          taskId,
          adapterId: BILIBILI_SESSION_POLICY_DEFINITION.adapterId,
          policyId: BILIBILI_SESSION_POLICY_DEFINITION.policyId,
          policyRevision: BILIBILI_SESSION_POLICY_DEFINITION.policyRevision,
          credentialNameSetSha256: BILIBILI_SESSION_POLICY_DEFINITION.credentialNameSetSha256
        });
        if (!result.ok || !isPortalCredentialLease(result.value)) {
          throw new Error(result.ok ? "V3_MEDIA_CREDENTIAL_TRANSPORT_FAILED" : result.failureCode);
        }
        visualLease = result.value;
      }
      const task = await materializeVisualMediaOutlineTask(taskId, visualLease?.leaseId);
      if (cancelledMediaTaskIdsRef.current.has(taskId)) return;
      setMediaOutlineTask(task);
      setRestoredMediaTaskId(task.taskId);
      setMediaOutlineState("ready");
    } catch (error) {
      if (cancelledMediaTaskIdsRef.current.has(taskId)) return;
      const visualFailure = error instanceof Error ? error.message : "V3_MEDIA_VISUAL_MATERIALIZE_FAILED";
      try {
        const degraded = await materializeMediaOutlineTask(taskId);
        if (cancelledMediaTaskIdsRef.current.has(taskId)) return;
        setMediaOutlineTask(degraded);
        setMediaOutlineState("ready");
        setMediaOutlineError(visualFailure);
      } catch (fallbackError) {
        if (cancelledMediaTaskIdsRef.current.has(taskId)) return;
        const message = fallbackError instanceof Error ? fallbackError.message : visualFailure;
        failedOutlineTasksRef.current.set(taskId, message);
        setMediaOutlineTask(null);
        setMediaOutlineState("failed");
        setMediaOutlineError(message);
      }
    } finally {
      if (visualLease) await mediaCredentialMessageClient.revokeLease(visualLease.leaseId);
    }
  }), [mediaPortalSettings?.enabled]);

  useEffect(() => {
    const projection = mediaTaskAuthority.projection;
    if (projection?.state !== "succeeded" || mediaOutlineTask?.taskId === projection.taskId || mediaOutlineState === "materializing") return;
    // A successful transcript survives an outline failure. Only the retry button
    // may resubmit that task; a new transcript must still start automatically.
    if (cancelledMediaTaskIdsRef.current.has(projection.taskId)) return;
    const failure = failedOutlineTasksRef.current.get(projection.taskId);
    if (failure !== undefined) {
      setMediaOutlineState("failed");
      setMediaOutlineError(failure);
      return;
    }
    void materializeCurrentMediaTask(projection.taskId);
  }, [mediaTaskAuthority.projection?.taskId, mediaTaskAuthority.projection?.state, mediaOutlineState, mediaOutlineTask?.taskId, materializeCurrentMediaTask]);
  const [knowledgeStatus, setKnowledgeStatus] = useState<KnowledgeServiceStatus | null>(null);
  const [knowledgeStatusLoading, setKnowledgeStatusLoading] = useState(false);
  const [knowledgeStatusError, setKnowledgeStatusError] = useState<string | null>(null);
  const [knowledgeSource, setKnowledgeSource] = useState<KnowledgeSource | null>(null);
  const [knowledgeOperation, setKnowledgeOperation] = useState<KnowledgeOperation | null>(null);
  const [knowledgeSaving, setKnowledgeSaving] = useState(false);
  const [knowledgeSaveError, setKnowledgeSaveError] = useState<string | null>(null);
  const [knowledgeWorkspaces, setKnowledgeWorkspaces] = useState<KnowledgeWorkspace[]>([]);
  const [knowledgeSources, setKnowledgeSources] = useState<KnowledgeSource[]>([]);
  const [selectedKnowledgeWorkspaceId, setSelectedKnowledgeWorkspaceId] = useState("ws_default");
  const [selectedKnowledgeSource, setSelectedKnowledgeSource] = useState<KnowledgeSource | null>(null);
  const [knowledgeWorkspaceLoading, setKnowledgeWorkspaceLoading] = useState(false);
  const [knowledgeWorkspaceError, setKnowledgeWorkspaceError] = useState<string | null>(null);
  const [knowledgeAskQuestion, setKnowledgeAskQuestion] = useState("");
  const [knowledgeAskLoading, setKnowledgeAskLoading] = useState(false);
  const [knowledgeAskError, setKnowledgeAskError] = useState<string | null>(null);
  const [knowledgeQueryResult, setKnowledgeQueryResult] = useState<KnowledgeQueryResult | null>(null);
  const [knowledgeGraph, setKnowledgeGraph] = useState<KnowledgeGraph | null>(null);
  const [knowledgePermissions, setKnowledgePermissions] = useState<PermissionRoot[]>([]);
  const [permissionName, setPermissionName] = useState("");
  const [permissionPath, setPermissionPath] = useState("");
  const [governanceLoading, setGovernanceLoading] = useState(false);
  const [governanceError, setGovernanceError] = useState<string | null>(null);
  const [forgetResult, setForgetResult] = useState<ForgetSourceResult | null>(null);
  const [v3KnowledgeDraft, setV3KnowledgeDraft] = useState<V3KnowledgeDraft | null>(null);
  const [v3KnowledgeItems, setV3KnowledgeItems] = useState<V3KnowledgeItem[]>([]);
  const [selectedV3KnowledgeItem, setSelectedV3KnowledgeItem] = useState<V3KnowledgeItem | null>(null);
  const [v3KnowledgeSort, setV3KnowledgeSort] = useState("updated_desc");
  const [v3KnowledgeBusy, setV3KnowledgeBusy] = useState(false);
  const [v3KnowledgeError, setV3KnowledgeError] = useState<string | null>(null);
  const [chatTurnState, setChatTurnState] = useState<ChatTurnState>("idle");
  const [pageSubmitted, setPageSubmitted] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<string>("未提交页面上下文");
  const [sourceReturnState, setSourceReturnState] = useState<SourceReturnRequestState>(createSourceReturnRequestState());
  const [modeState, setModeState] = useState<ModeState>("chat");
  const [input, setInput] = useState("");
  const [settings, setSettings] = useState<MercurySettings | null>(null);
  const [settingsStatus, setSettingsStatus] = useState<"idle" | "loading" | "saving" | "testing" | "error">("idle");
  const [settingsMessage, setSettingsMessage] = useState("尚未加载设置。");
  const [settingsDiagnosticEvent, setSettingsDiagnosticEvent] = useState<AgentEvent | null>(null);
  const [settingsSection, setSettingsSection] = useState<"chat" | "media">("chat");
  const [sidecarHealth, setSidecarHealth] = useState<PiSidecarHealth | null>(null);
  const [providerTestResult, setProviderTestResult] = useState<ProviderTestResult | null>(null);
  const [managedProviderId, setManagedProviderId] = useState<string | null>(null);
  const [providerDraft, setProviderDraft] = useState({
    providerType: "" as "" | keyof typeof LLM_PROVIDER_PRESETS,
    displayName: "",
    baseUrl: "",
    apiKey: "",
    defaultModel: ""
  });
  const [chatProviderDraft, setChatProviderDraft] = useState<ChatProviderConfig>({
    coreProvider: "piagent",
    llmProviderId: undefined,
    model: undefined
  });
  const [chatView, dispatchChatView] = useReducer(chatViewReducer, undefined, () => createChatViewState("chat"));
  const [streamStatus, setStreamStatus] = useState("idle");
  const [activeView, setActiveView] = useState<SideView>("chat");
  const [turnNavigatorOpen, setTurnNavigatorOpen] = useState(false);
  const [turnNavigatorVisible, setTurnNavigatorVisible] = useState(false);
  const [activeHighlightedTurnId, setActiveHighlightedTurnId] = useState<string | null>(null);
  const [isComposing, setIsComposing] = useState(false);
  const [isSubmittingChat, setIsSubmittingChat] = useState(false);
  const isSubmittingChatRef = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const messagesRef = useRef<HTMLDivElement | null>(null);
  const sessionPickerRef = useRef<HTMLButtonElement | null>(null);
  const overflowRafRef = useRef<number | null>(null);
  const overflowDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const followConversationRef = useRef(true);
  const mediaAutoStartSourceRef = useRef<string | null>(null);
  const e2eStateRef = useRef<Record<string, unknown>>({});
  const e2eHandlersRef = useRef<E2EHandlers>({});
  const canChat = runtimeStatus === "online" && streamStatus !== "streaming";
  const isStreamingOrExecuting = streamStatus === "streaming" || chatTurnState === "executing_chat" || chatTurnState === "streaming_response";
  const canStartChatAction = canChat && !isSubmittingChat && !isStreamingOrExecuting;
  const sessionId = sessionState.currentSessionId ?? null;
  const chatAccount = getProviderById(settings, chatProviderDraft.llmProviderId);
  const restoredOutlineTaskId = mediaOutlineTask?.sourceIdentity === mediaAcquisitionSourceIdentity ? mediaOutlineTask.taskId : null;
  const briefTask = mediaSessionAdapterId && restoredOutlineTaskId && mediaOutlineTask
    && (!mediaTaskAuthority.projection || mediaTaskAuthority.projection.taskId === restoredOutlineTaskId)
    && (mediaOutlineTask.state === "ready" || mediaOutlineTask.state === "degraded")
    ? mediaOutlineTask : null;
  const briefKey = briefTask && JSON.stringify([briefTask.taskId, briefTask.revision, briefTask.sourceIdentity, briefTask.currentOutlineId]);
  const videoReply = useVideoReply(briefTask, sessionId);
  const composerText = videoReply.quote ? videoReply.draft : input;
  const canSubmitCurrentInput = canSubmitChatInput({ value: composerText, canChat, isSubmitting: isSubmittingChat, isStreamingOrExecuting });
  const currentSession = sessionState.sessions.find((session) => session.id === sessionState.currentSessionId) ?? null;
  const sourceReturnStateRef = useRef<SourceReturnRequestState>(createSourceReturnRequestState());
  // The ACTUAL binding the visible session owns: the session id and the
  // page the Runtime bound to it. It has exactly ONE owner, the visible
  // session commit below, so a late refresh of an OLD session can never
  // write the binding of the session that is on screen.
  const sourceReturnBindingRef = useRef<SourceReturnBinding | null>(null);
  const sourceReturnOutcome = sourceReturnState.outcome;
  const sourceReturnBusy = sourceReturnState.busy;
  const applySourceReturnState = (next: SourceReturnRequestState) => {
    sourceReturnStateRef.current = next;
    setSourceReturnState(next);
  };
  // The bound source of the CURRENT session. It is the page the Runtime
  // bound to THIS session. It is never a link taken from a model answer.
  const sessionSource = useMemo(() => {
    const pageRef = currentSession?.pageRef;
    if (!pageRef || typeof pageRef.url !== "string" || !pageRef.url) return null;
    return { url: pageRef.url, title: pageRef.title ?? "", domain: pageRef.domain ?? "" };
  }, [currentSession]);
  // The ONE binding owner. The binding is derived from the session the user
  // actually selected, so every other callback only updates the session
  // state and never writes a binding of its own.
  useLayoutEffect(() => {
    const binding = resolveVisibleSessionBinding(currentSession);
    sourceReturnBindingRef.current = binding;
    const next = syncSourceReturnBinding(sourceReturnStateRef.current, binding);
    if (next !== sourceReturnStateRef.current) applySourceReturnState(next);
  }, [currentSession?.id, currentSession?.pageRef?.url]);

  const visibleSessionMenuSessions = getHistorySessions(sessionState.sessions);
  const turnAnchors = useMemo(() => deriveConversationTurns(chatView.messages), [chatView.messages]);
  const messageGroups = useMemo(() => groupMessagesByTurn(chatView.messages), [chatView.messages]);

  function normalizeView(value: string | null | undefined): SideView {
    if ((value === "agent" || value === "debug") && !showDevelopmentNavigation) return "chat";
    if (value === "agent" || value === "debug" || value === "settings" || value === "chat" || value === "knowledge") return value;
    return "chat";
  }

  function syncView(nextView: SideView) {
    setActiveView(nextView);
    setModeState(nextView === "agent" ? (runtimeStatus === "online" ? "agent_ready" : "agent_unavailable") : "chat");
    const nextHash = `#${nextView}`;
    if (window.location.hash !== nextHash) {
      window.history.replaceState(null, "", nextHash);
    }
  }

  function clearKnowledgeSensitiveState() {
    setKnowledgeStatus(null);
    setKnowledgeStatusError(null);
    setKnowledgeSource(null);
    setKnowledgeOperation(null);
    setKnowledgeSources([]);
    setSelectedKnowledgeSource(null);
    setKnowledgeWorkspaceError(null);
    setKnowledgeAskQuestion("");
    setKnowledgeAskError(null);
    setKnowledgeQueryResult(null);
    setKnowledgeGraph(null);
    setKnowledgePermissions([]);
    setGovernanceError(null);
    setForgetResult(null);
  }

  function handleKnowledgeRuntimeAccessChange(change: LocalRuntimeAccessChange) {
    clearKnowledgeSensitiveState();
    if (change.status === "connected") {
      setRuntimeStatus("online");
      void refreshKnowledgeStatus();
      void refreshKnowledgeWorkspace();
    }
  }

  function handleMediaRuntimeAccessChange(change: LocalRuntimeAccessChange) {
    mediaRuntimeConnectedRef.current = change.status === "connected";
    setMediaRuntimeConnected(change.status === "connected");
    setMediaRuntimeStatus(change.status);
    setMediaRuntimeError(change.error ?? null);
    if (change.status === "connected") {
      void getMediaPortalSettings().then((settings) => {
        mediaPortalSettingsEnabledRef.current = settings?.enabled === true;
        setMediaPortalSettings(settings);
      }).catch(() => {
        mediaPortalSettingsEnabledRef.current = false;
        setMediaPortalSettings(null);
      });
    }
    if (change.status !== "connected") {
      mediaPortalSettingsEnabledRef.current = false;
      setMediaPortalSettings(null);
      setMediaCredentialState("idle");
      setMediaCredentialLease(null);
      setMediaCredentialError(null);
      setMediaAcquisitionState("idle");
      setMediaAcquisitionInput(null);
      setMediaAcquisitionFailure(null);
      setMediaCaptureEligibility(null);
    }
  }

  async function refreshMediaSession(adapterId = mediaSessionAdapterId) {
    if (!adapterId) return;
    setMediaSessionBusy(true);
    setMediaSessionError(null);
    try {
      const policyResponse = await mediaSessionMessageClient.getPolicy(adapterId);
      if (!policyResponse.ok) throw new Error(policyResponse.failureCode);
      setMediaConsentPolicy(policyResponse.value);
      if (policyResponse.value.status !== "granted") {
        setMediaSessionCapability(null);
        setMediaCredentialState("idle");
        setMediaCredentialLease(null);
        setMediaCredentialError(null);
        setMediaAcquisitionState("idle");
        setMediaAcquisitionInput(null);
        setMediaAcquisitionFailure(null);
        setMediaCaptureEligibility(null);
        return;
      }
      const capabilityResponse = await mediaSessionMessageClient.inspectCapability(
        adapterId,
        policyResponse.value.policyRevision
      );
      if (!capabilityResponse.ok) throw new Error(capabilityResponse.failureCode);
      if (!capabilityResponse.value.ok) throw new Error(capabilityResponse.value.failureCode);
      setMediaSessionCapability(capabilityResponse.value.capability);
    } catch (error) {
      setMediaSessionCapability(null);
      setMediaSessionError(error instanceof Error ? error.message : "会话候选检查失败");
    } finally {
      setMediaSessionBusy(false);
    }
  }

  const [historyNote, setHistoryNote] = useState("");
  useEffect(() => {
    setHistoryNote("");
    if (!mediaRuntimeConnected || mediaSessionAdapterId !== "bilibili" ||
        !mediaConsentPolicy || mediaConsentPolicy.status === "granted") return;
    let active = true;
    void readPublishedVideo(true, () => active);
    return () => { active = false; };
  }, [mediaTabRevision, mediaRuntimeConnected, mediaSessionAdapterId, mediaConsentPolicy?.status]);

  async function readPublishedVideo(restore = false, live = () => true) {
    const epoch = mediaTabEpochRef.current;
    const current = () => live() && epoch === mediaTabEpochRef.current;
    if (!restore) setHistoryNote("正在查找本机结果…");
    try {
      const [tab] = await chrome.tabs.query({active: true, currentWindow: true});
      if (!tab?.id || !current()) return;
      const key = "navia.read-only.tab." + tab.id;
      const expected = restore ? (await chrome.storage.session.get(key))[key] : null;
      if (!current() || (restore && !expected)) return;
      const started = performance.now();
      const source = mediaSourceIdentity(await collectCurrentMediaContext());
      performance.measure("navia:identity", {start: started});
      if (!current() || (restore && expected !== source)) return;
      const { authority } = await getMediaSourceAuthority(source);
      if (!current()) return;
      if (!authority || authority.state !== "published" ||
          authority.adapterId !== BILIBILI_SESSION_POLICY_DEFINITION.adapterId ||
          authority.consentPolicyId !== BILIBILI_SESSION_POLICY_DEFINITION.policyId ||
          authority.consentPolicyRevision !== BILIBILI_SESSION_POLICY_DEFINITION.policyRevision) {
        setHistoryNote("未找到本视频可读取的已发布结果。");
        return;
      }
      const detail = await getMediaOutlineTask(authority.taskId);
      performance.measure("navia:read-existing", {start: started});
      if (!current()) return;
      if (detail.taskId !== authority.taskId || detail.sourceIdentity !== source || !detail.projections?.outline) {
        setHistoryNote("结果与当前视频不匹配。");
        return;
      }
      if (!restore) void chrome.storage.session.set({[key]: source}).catch(() => {});
      mediaAutoStartSourceRef.current = source;
      setMediaAcquisitionSourceIdentity(source);
      setMediaOutlineTask(detail);
      setMediaOutlineState("ready");
      setHistoryNote("");
    } catch {
      if (!restore && current()) setHistoryNote("无法核对当前视频，请确认页面已加载。");
    }
  }

  function authorizeMediaSession() {
    if (!mediaSessionAdapterId || mediaSessionBusy) return;
    mediaAutoStartSourceRef.current = null;
    setMediaSessionBusy(true);
    setMediaSessionError(null);
    // GC-B6T: the composition seam issues the browser permission request
    // from THIS click callback, so the trusted user gesture is preserved.
    stageAComposition.authorize();
    void Promise.resolve().finally(() => setMediaSessionBusy(false));
  }

  /**
   * Apply the RESULT of the Stage A owner to the visible surface.
   *
   * The records (the policy, the capability, the lease and the acquisition)
   * drive the UI; the OBSERVATION is the machine-readable fact and it never
   * carries content.
   */
  function applyStageAResult(result: StageAResult) {
    // A STALE result is SUPPRESSED: a tab switch must not backfill the new
    // UI with the previous page's task, lease or policy.  A result whose
    // epoch is NOT provably current is suppressed as well: the epoch is
    // carried across the settle of the chain, so a missing epoch is never
    // a current page.  The PROCESSING of the bound task continues under its
    // own owner.
    if (result.tabEpoch === null || result.tabEpoch !== mediaTabEpochRef.current) return;
    if (result.policy) setMediaConsentPolicy(result.policy);
    if (result.capability) setMediaSessionCapability(result.capability);
    const observation = result.observation;
    if (observation.failureCode) {
      setMediaSessionError(observation.failureCode);
      setMediaCredentialState(observation.credential === "ready" ? "ready" : "failed");
      setMediaAcquisitionState(observation.acquisition === "idle" ? "idle" : "failed");
      setMediaAcquisitionFailure(observation.failureCode);
      return;
    }
    setMediaSessionError(null);
    // The result owns the attempt-scoped lease state. Writing null is
    // intentional: an attached/published task has already released its
    // temporary lease and must not retain a prior task's credential in UI.
    setMediaCredentialLease(result.lease);
    if (!result.acquisition) {
      setMediaCredentialState(observation.credential === "ready" ? "ready" : "idle");
      setMediaAcquisitionState(observation.acquisition === "idle" ? "idle" : "starting");
      return;
    }
    const acquisition = result.acquisition;
    setMediaPolicyProvenance(acquisition.policyProvenance ?? null);
    setMediaCredentialState("ready");
    setRestoredMediaTaskId(acquisition.taskId);
    if (acquisition.disposition !== "created") {
      void getMediaOutlineTask(acquisition.taskId).then((published) => {
        if (published.projections) {
          setMediaOutlineTask(published);
          setMediaOutlineState("ready");
        }
      }).catch(() => undefined);
    }
    setMediaAcquisitionInput(acquisition.execution?.input ?? null);
    setMediaAcquisitionSourceIdentity(mediaSourceIdentity(acquisition.context));
    setMediaAcquisitionFailure(acquisition.failureCode);
    setMediaAcquisitionState(acquisition.status);
    setMediaCaptureEligibility(acquisition.eligibility);
    if (acquisition.execution?.transcript) void monitorMediaTranscript(acquisition.execution.transcript.taskId);
  }

  async function denyMediaSession() {
    if (!mediaSessionAdapterId || mediaSessionBusy) return;
    setMediaSessionBusy(true);
    setMediaSessionError(null);
    try {
      const response = await mediaSessionMessageClient.recordDenial(mediaSessionAdapterId);
      if (!response.ok) throw new Error(response.failureCode);
      setMediaConsentPolicy(response.value);
      setMediaSessionCapability(null);
      setMediaCredentialState("idle");
      setMediaCredentialLease(null);
      setMediaCredentialError(null);
      setMediaAcquisitionState("idle");
      setMediaAcquisitionInput(null);
      setMediaAcquisitionFailure(null);
      setMediaCaptureEligibility(null);
    } catch (error) {
      setMediaSessionError(error instanceof Error ? error.message : "无法保存授权决定");
    } finally {
      setMediaSessionBusy(false);
    }
  }

  async function revokeMediaSession() {
    if (!mediaSessionAdapterId || mediaSessionBusy) return;
    setMediaSessionBusy(true);
    setMediaSessionError(null);
    try {
      const response = await mediaSessionMessageClient.revokePolicy(mediaSessionAdapterId);
      if (!response.ok) throw new Error(response.failureCode);
      setMediaConsentPolicy(response.value);
      setMediaSessionCapability(null);
      setMediaCredentialState("idle");
      setMediaCredentialLease(null);
      setMediaCredentialError(null);
      setMediaAcquisitionState("idle");
      setMediaAcquisitionInput(null);
      setMediaAcquisitionFailure(null);
      setMediaCaptureEligibility(null);
      mediaAutoStartSourceRef.current = null;
    } catch (error) {
      setMediaSessionError(error instanceof Error ? error.message : "撤销授权失败");
    } finally {
      setMediaSessionBusy(false);
    }
  }

  async function establishMediaCredentialLease(switchedTaskId?: string) {
    if (
      mediaSessionAdapterId !== BILIBILI_SESSION_POLICY_DEFINITION.adapterId
      || mediaConsentPolicy?.status !== "granted"
      || mediaSessionCapability?.status !== "available"
      || !mediaRuntimeConnected
      || mediaCredentialState === "establishing"
    ) return;
    setMediaCredentialState("establishing");
    setMediaCredentialLease(null);
    setMediaCredentialError(null);
    // GC-B6T: the ONE production Stage A owner runs the chain: the policy
    // refresh, the capability inspection, the leased credential and the
    // acquisition are one transition.
    await stageAComposition.resumeLeased(switchedTaskId);
  }

  async function startConfiguredMediaSession(switchedTaskId?: string) {
    if (
      mediaSessionAdapterId !== BILIBILI_SESSION_POLICY_DEFINITION.adapterId
      || mediaConsentPolicy?.status !== "granted"
      || !mediaRuntimeConnected
      || !mediaPortalSettings?.enabled
      || mediaCredentialState === "establishing"
    ) return;
    setMediaCredentialState("establishing");
    setMediaCredentialLease(null);
    setMediaCredentialError(null);
    setMediaOutlineTask(null);
    setMediaOutlineState("idle");
    setMediaOutlineError(null);
    setMediaCaptureEligibility(null);
    setMediaAcquisitionState("starting");
    // GC-B6T: the ONE production Stage A owner runs the chain. The resume
    // path never re-requests the browser permission: the gesture belongs to
    // the click.
    await stageAComposition.resume(switchedTaskId);
  }

  async function confirmMediaPolicySwitch() {
    const expected = mediaPolicySwitchAuthority;
    const sourceIdentity = mediaAcquisitionSourceIdentity;
    if (!expected || !sourceIdentity || mediaPolicySwitchBusy || !mediaRuntimeConnected) return;
    if (!window.confirm(expected.state === "active"
      ? `取消旧版授权 ${expected.consentPolicyRevision} 下正在运行的任务，清理完成后按当前授权重新分析？`
      : `按当前授权重新分析此视频？\n旧版授权 ${expected.consentPolicyRevision} 的结果会保留为隔离历史，不会用于本次分析。`)) return;
    const tabEpoch = mediaTabEpochRef.current;
    setMediaPolicySwitchBusy(true);
    try {
      const context = await collectCurrentMediaContext();
      if (tabEpoch !== mediaTabEpochRef.current || mediaSourceIdentity(context) !== sourceIdentity) {
        throw new Error("V3_MEDIA_PAGE_IDENTITY_INCOMPLETE");
      }
      const fresh = (await getMediaSourceAuthority(sourceIdentity)).authority;
      if (!fresh || fresh.taskId !== expected.taskId || fresh.consentPolicyId !== expected.consentPolicyId
        || fresh.consentPolicyRevision !== expected.consentPolicyRevision || fresh.state !== expected.state) {
        throw new Error("V3_MEDIA_SOURCE_POLICY_CONFLICT");
      }
      const taskId = `media_task_${crypto.randomUUID().replace(/-/g, "")}`;
      let nextTaskId = taskId;
      if (fresh.state === "active") {
        await cancelMediaTranscriptProjection(fresh.taskId);
        const cleaned = (await getMediaSourceAuthority(sourceIdentity)).authority;
        if (!cleaned || cleaned.taskId !== fresh.taskId || cleaned.state !== "cancelled") {
          throw new Error("V3_MEDIA_CLEANUP_INCOMPLETE");
        }
      } else if (fresh.state === "published") {
        const switched = await replaceMediaAcquisitionPolicy({
          taskId, sourceIdentity, adapterId: context.adapterId, mediaId: context.mediaId,
          playbackUnitId: context.playbackUnitId, partId: context.part.id,
          consentPolicyId: BILIBILI_SESSION_POLICY_DEFINITION.policyId,
          consentPolicyRevision: BILIBILI_SESSION_POLICY_DEFINITION.policyRevision,
          expectedPreviousTaskId: expected.taskId,
          expectedPreviousConsentPolicyId: expected.consentPolicyId,
          expectedPreviousConsentPolicyRevision: expected.consentPolicyRevision,
          confirmation: "reanalyze_under_current_policy"
        });
        nextTaskId = switched.authoritativeTaskId;
      } else {
        throw new Error("V3_MEDIA_SOURCE_POLICY_CONFLICT");
      }
      if (tabEpoch !== mediaTabEpochRef.current) return;
      setMediaPolicySwitchAuthority(null);
      setMediaAcquisitionFailure(null);
      if (mediaPortalSettings?.enabled) await startConfiguredMediaSession(nextTaskId);
      else await establishMediaCredentialLease(nextTaskId);
    } catch (error) {
      if (tabEpoch === mediaTabEpochRef.current) {
        try {
          if (await resumeCurrentCreatedMediaTask(sourceIdentity, expected.taskId)) {
            setMediaPolicySwitchAuthority(null);
            return;
          }
        } catch { /* Preserve the original switch error if reconciliation fails. */ }
        setMediaAcquisitionFailure(isRuntimeRequestError(error) ? error.code ?? error.message
          : error instanceof Error ? error.message : "V3_MEDIA_SOURCE_POLICY_CONFLICT");
      }
    } finally {
      setMediaPolicySwitchBusy(false);
    }
  }

  async function resumeCurrentCreatedMediaTask(sourceIdentity: string, previousTaskId?: string): Promise<boolean> {
    const tabEpoch = mediaTabEpochRef.current;
    const { authority } = await getMediaSourceAuthority(sourceIdentity);
    if (tabEpoch !== mediaTabEpochRef.current || !authority || authority.state !== "active"
      || authority.consentPolicyId !== BILIBILI_SESSION_POLICY_DEFINITION.policyId
      || authority.consentPolicyRevision !== BILIBILI_SESSION_POLICY_DEFINITION.policyRevision
      || authority.taskId === previousTaskId) return false;
    const { task } = await getMediaAcquisition(authority.taskId);
    if (tabEpoch !== mediaTabEpochRef.current || task.state !== "created"
      || task.sourceIdentity !== sourceIdentity) return false;
    setMediaAcquisitionFailure(null);
    if (mediaPortalSettings?.enabled) await startConfiguredMediaSession(authority.taskId);
    else await establishMediaCredentialLease(authority.taskId);
    return true;
  }

  async function retryAutomaticMediaFlow() {
    if (mediaAcquisitionSourceIdentity) {
      try {
        if (await resumeCurrentCreatedMediaTask(mediaAcquisitionSourceIdentity)) return;
      } catch { /* Existing retry path reports the authoritative Runtime state. */ }
    }
    if (["V3_MEDIA_AUTHORITY_RESTART_UNCERTAIN", "V3_MEDIA_CLEANUP_INCOMPLETE"].includes(mediaAcquisitionFailure ?? "") && mediaAcquisitionSourceIdentity) {
      try {
        await recoverInterruptedMediaAcquisition(mediaAcquisitionSourceIdentity);
      } catch (error) {
        setMediaAcquisitionFailure(isRuntimeRequestError(error) ? error.code ?? error.message : "V3_MEDIA_CLEANUP_INCOMPLETE");
        return;
      }
    }
    mediaAutoStartSourceRef.current = null;
    setMediaSessionError(null);
    setMediaAcquisitionSourceIdentity(null);
    setMediaResumeChecked(false);
    setMediaCredentialState("idle");
    setMediaCredentialLease(null);
    setMediaCredentialError(null);
    setMediaAcquisitionState("idle");
    setMediaAcquisitionInput(null);
    setMediaAcquisitionFailure(null);
    setMediaRuntimeRetrySignal((value) => value + 1);
    void refreshMediaSession();
  }

  async function monitorMediaTranscript(taskId: string) {
    const tabEpoch = mediaTabEpochRef.current;
    setMediaAcquisitionState("transcribing");
    try {
      const task = await waitForMediaTranscript(taskId);
      if (mediaTabEpochRef.current !== tabEpoch) return;
      if (task.state !== "succeeded") throw new Error(task.result?.failureCode ?? "V3_MEDIA_TRANSCRIPT_PROCESS_FAILED");
      setMediaAcquisitionState("succeeded");
      setMediaCaptureState("succeeded");
    } catch (error) {
      if (mediaTabEpochRef.current !== tabEpoch) return;
      setMediaAcquisitionState("failed");
      setMediaCaptureState("failed");
      setMediaAcquisitionFailure(error instanceof Error ? error.message : "V3_MEDIA_TRANSCRIPT_PROCESS_FAILED");
    }
  }

  async function refreshMediaCaptureEligibility(taskId = mediaCredentialLease?.taskId) {
    if (!taskId || !mediaRuntimeConnected) return;
    try {
      setMediaCaptureEligibility(await getMediaCaptureEligibility(taskId));
    } catch {
      setMediaCaptureEligibility(null);
    }
  }

  async function startTrustedTabCapture(event: React.MouseEvent<HTMLButtonElement>) {
    const trustedClick = event.nativeEvent.isTrusted;
    const userActivation = navigator.userActivation?.isActive === true;
    const captureBinding = resolveCaptureGrantBinding(mediaCredentialLease, activeMediaTaskId, mediaSessionAdapterId);
    if (!trustedClick || !userActivation || !mediaCaptureEligibility?.captureFallbackEligible || !captureBinding) {
      setMediaCaptureState("failed");
      setMediaCaptureError("V3_MEDIA_CAPTURE_BACKGROUND_FORBIDDEN");
      return;
    }
    setMediaCaptureState("starting");
    setMediaCaptureError(null);
    let capturePrepared = false;
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (typeof tab?.id !== "number" || !tab.url?.startsWith("https://www.bilibili.com/video/")) throw new Error("V3_MEDIA_CAPTURE_TAB_INVALID");
      const prepared = await mediaCaptureMessageClient.prepare();
      if (!prepared.ok || prepared.state !== "prepared") {
        throw new Error(prepared.ok ? "V3_MEDIA_CAPTURE_PREPARE_FAILED" : prepared.failureCode);
      }
      capturePrepared = true;
      const hash = async (value: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))))
        .map((byte) => byte.toString(16).padStart(2, "0")).join("");
      const grant = await bootstrapMediaCaptureGrant({
        taskId: captureBinding.taskId,
        adapterId: captureBinding.adapterId,
        pageIdentitySha256: await hash(tab.url),
        tabId: tab.id,
        tabIdSha256: await hash(String(tab.id)),
        surface: "side_panel"
      });
      const response = await mediaCaptureMessageClient.start({
        trustedClick,
        userActivation,
        grant: grant.grant,
        ticket: grant.ticket,
        sourceIdentity: mediaAcquisitionSourceIdentity ?? `portal:${captureBinding.adapterId}:current:current:current`,
        acquisitionRecordId: `mar_${crypto.randomUUID().replace(/-/g, "")}`
      });
      if (!response.ok) throw new Error(response.failureCode);
      setMediaCaptureState("capturing");
    } catch (error) {
      if (capturePrepared) await mediaCaptureMessageClient.stop("failed").catch(() => undefined);
      setMediaCaptureState("failed");
      setMediaCaptureError(error instanceof Error ? error.message : "V3_MEDIA_CAPTURE_START_FAILED");
    }
  }

  async function stopTrustedTabCapture(reason: "completed" | "cancelled") {
    setMediaCaptureState("stopping");
    const response = await mediaCaptureMessageClient.stop(reason);
    if (!response.ok) {
      setMediaCaptureState("failed");
      setMediaCaptureError(response.failureCode);
      return false;
    }
    if (response.state === "transcribing") {
      setMediaCaptureState("transcribing");
      void monitorMediaTranscript(response.transcript.taskId);
    } else {
      setMediaCaptureState("awaiting_user");
    }
    return true;
  }

  async function cancelCurrentMediaTask() {
    const projection = mediaTaskAuthority.projection;
    if (!projection || mediaTaskActionState) return;
    const startedAt = Date.now();
    setMediaTaskActionState("cancelling");
    setMediaCaptureError(null);
    cancelledMediaTaskIdsRef.current.add(projection.taskId);
    try {
      if (projection.state === "capturing" && !(await stopTrustedTabCapture("cancelled"))) {
        cancelledMediaTaskIdsRef.current.delete(projection.taskId);
        return;
      }
      const cancelled = await cancelMediaTranscriptProjection(projection.taskId);
      mediaTaskAuthority.acceptProjection(cancelled);
      setMediaOutlineTask(null);
      setMediaOutlineState("idle");
      setMediaOutlineError(null);
      setMediaCaptureState("awaiting_user");
    } catch (error) {
      cancelledMediaTaskIdsRef.current.delete(projection.taskId);
      setMediaCaptureError(error instanceof Error ? error.message : "V3_MEDIA_TASK_CANCEL_FAILED");
    } finally {
      const remaining = 600 - (Date.now() - startedAt);
      if (remaining > 0) await new Promise((resolve) => setTimeout(resolve, remaining));
      setMediaTaskActionState(null);
    }
  }

  async function retryCurrentMediaTask() {
    if (mediaTaskActionState) return;
    const requiresInterruptedRecovery = ["V3_MEDIA_AUTHORITY_RESTART_UNCERTAIN", "V3_MEDIA_CLEANUP_INCOMPLETE"].includes(mediaAcquisitionFailure ?? "");
    setMediaTaskActionState("retrying");
    setMediaCaptureError(null);
    setMediaAcquisitionFailure(null);
    setMediaCaptureEligibility(null);
    setMediaCaptureState("awaiting_user");
    try {
      if (requiresInterruptedRecovery && mediaAcquisitionSourceIdentity) {
        await recoverInterruptedMediaAcquisition(mediaAcquisitionSourceIdentity);
      }
      if (mediaPortalSettings?.enabled) await startConfiguredMediaSession();
      else await establishMediaCredentialLease();
    } catch (error) {
      setMediaAcquisitionFailure(isRuntimeRequestError(error) ? error.code ?? error.message : "V3_MEDIA_CLEANUP_INCOMPLETE");
    } finally {
      setMediaTaskActionState(null);
    }
  }

  async function checkRuntime() {
    setRuntimeStatus("checking");
    try {
      const online = await checkRuntimeHealth();
      setRuntimeStatus(online ? "online" : "offline");
      if (online) await restoreLastSession();
      return online;
    } catch {
      setRuntimeStatus("offline");
      return false;
    }
  }

  async function refreshKnowledgeStatus() {
    if (runtimeStatus === "offline") {
      setKnowledgeStatus(null);
      setKnowledgeStatusError("Runtime offline，无法读取 V2 knowledge status。");
      return;
    }
    setKnowledgeStatusLoading(true);
    setKnowledgeStatusError(null);
    try {
      const status = await getKnowledgeServiceStatus();
      setKnowledgeStatus(status);
    } catch (error) {
      if (isStaleRuntimeRequestError(error)) return;
      setKnowledgeStatus(null);
      setKnowledgeStatusError(error instanceof Error ? error.message : "V2 knowledge status 读取失败。");
    } finally {
      setKnowledgeStatusLoading(false);
    }
  }

  async function saveCurrentPageToKnowledgeBase() {
    if (!pageContext) {
      setKnowledgeSaveError("请先读取当前页面。");
      return;
    }
    if (runtimeStatus !== "online") {
      setKnowledgeSaveError("Runtime offline，无法保存到知识库。");
      return;
    }
    setKnowledgeSaving(true);
    setKnowledgeSaveError(null);
    try {
      const result = await saveCurrentPageToKnowledge(pageContext);
      setKnowledgeSource(result.source);
      setKnowledgeOperation(result.operation);
      setSelectedKnowledgeSource(result.source);
      setSelectedKnowledgeWorkspaceId(result.source.workspaceId);
      setKnowledgeStatus((current) => current ? { ...current, sourceBuildStatus: result.source.status } : current);
      void refreshKnowledgeWorkspace(result.source.workspaceId, result.source.sourceId);
    } catch (error) {
      if (isStaleRuntimeRequestError(error)) return;
      setKnowledgeSaveError(error instanceof Error ? error.message : "保存到知识库失败。");
    } finally {
      setKnowledgeSaving(false);
    }
  }

  async function createKnowledgeDraftFromPage() {
    if (!pageContext || runtimeStatus !== "online") {
      setV3KnowledgeError(pageContext ? "请先启动本机 Runtime。" : "请先读取当前页面。");
      return;
    }
    setV3KnowledgeBusy(true);
    setV3KnowledgeError(null);
    try {
      setV3KnowledgeDraft(await createV3KnowledgeDraft(pageContext));
    } catch (error) {
      setV3KnowledgeError(error instanceof Error ? error.message : "知识草稿创建失败。");
    } finally {
      setV3KnowledgeBusy(false);
    }
  }

  async function persistKnowledgeDraft() {
    if (!v3KnowledgeDraft) return;
    setV3KnowledgeBusy(true);
    setV3KnowledgeError(null);
    try {
      setV3KnowledgeDraft(await updateV3KnowledgeDraft(v3KnowledgeDraft));
    } catch (error) {
      setV3KnowledgeError(error instanceof Error ? error.message : "知识草稿更新失败。");
    } finally {
      setV3KnowledgeBusy(false);
    }
  }

  async function cancelKnowledgeDraft() {
    if (!v3KnowledgeDraft) return;
    setV3KnowledgeBusy(true);
    try {
      setV3KnowledgeDraft(await cancelV3KnowledgeDraft(v3KnowledgeDraft.draftId));
    } catch (error) {
      setV3KnowledgeError(error instanceof Error ? error.message : "知识草稿取消失败。");
    } finally {
      setV3KnowledgeBusy(false);
    }
  }

  async function confirmKnowledgeDraft() {
    if (!v3KnowledgeDraft) return;
    setV3KnowledgeBusy(true);
    setV3KnowledgeError(null);
    try {
      const updated = await updateV3KnowledgeDraft(v3KnowledgeDraft);
      const result = await saveV3KnowledgeDraft(updated.draftId);
      setV3KnowledgeDraft(result.draft);
      await refreshV3KnowledgeItems(v3KnowledgeSort, result.item.itemId);
    } catch (error) {
      setV3KnowledgeError(error instanceof Error ? error.message : "保存到 Know 失败。");
    } finally {
      setV3KnowledgeBusy(false);
    }
  }

  async function refreshV3KnowledgeItems(sort = v3KnowledgeSort, preferredItemId?: string) {
    if (runtimeStatus !== "online") {
      setV3KnowledgeItems([]);
      setSelectedV3KnowledgeItem(null);
      setV3KnowledgeError("请先启动本机 Runtime。");
      return;
    }
    setV3KnowledgeBusy(true);
    setV3KnowledgeError(null);
    try {
      const items = await listV3KnowledgeItems(sort);
      setV3KnowledgeItems(items);
      setV3KnowledgeSort(sort);
      setSelectedV3KnowledgeItem(items.find((item) => item.itemId === (preferredItemId ?? selectedV3KnowledgeItem?.itemId)) ?? items[0] ?? null);
    } catch (error) {
      setV3KnowledgeError(error instanceof Error ? error.message : "Know 加载失败。");
    } finally {
      setV3KnowledgeBusy(false);
    }
  }

  async function persistV3KnowledgeItem() {
    if (!selectedV3KnowledgeItem) return;
    setV3KnowledgeBusy(true);
    try {
      const item = await updateV3KnowledgeItem(selectedV3KnowledgeItem);
      setSelectedV3KnowledgeItem(item);
      await refreshV3KnowledgeItems(v3KnowledgeSort, item.itemId);
    } catch (error) {
      setV3KnowledgeError(error instanceof Error ? error.message : "知识条目保存失败。");
    } finally {
      setV3KnowledgeBusy(false);
    }
  }

  async function removeV3KnowledgeItem() {
    if (!selectedV3KnowledgeItem || !window.confirm("仅删除本机 Know 中的这个条目？此操作不是 Durable Forget。")) return;
    setV3KnowledgeBusy(true);
    try {
      await deleteV3KnowledgeItem(selectedV3KnowledgeItem.itemId);
      await refreshV3KnowledgeItems(v3KnowledgeSort);
    } catch (error) {
      setV3KnowledgeError(error instanceof Error ? error.message : "知识条目删除失败。");
    } finally {
      setV3KnowledgeBusy(false);
    }
  }

  async function refreshKnowledgeWorkspace(workspaceId = selectedKnowledgeWorkspaceId, preferredSourceId?: string) {
    if (runtimeStatus !== "online") {
      setKnowledgeWorkspaceError("Runtime offline，无法加载 Knowledge Workspace。");
      return;
    }
    setKnowledgeWorkspaceLoading(true);
    setKnowledgeWorkspaceError(null);
    try {
      const [workspaces, sources] = await Promise.all([
        listKnowledgeWorkspaces(),
        listKnowledgeSources(workspaceId)
      ]);
      setKnowledgeWorkspaces(workspaces);
      setKnowledgeSources(sources);
      const nextSelected = preferredSourceId
        ? sources.find((source) => source.sourceId === preferredSourceId)
        : sources.find((source) => source.sourceId === selectedKnowledgeSource?.sourceId) ?? sources[0] ?? null;
      setSelectedKnowledgeSource(nextSelected ?? null);
      setSelectedKnowledgeWorkspaceId(workspaceId);
      setKnowledgeGraph(await getKnowledgeGraph(workspaceId));
    } catch (error) {
      if (isStaleRuntimeRequestError(error)) return;
      setKnowledgeWorkspaceError(error instanceof Error ? error.message : "Knowledge Workspace 加载失败。");
    } finally {
      setKnowledgeWorkspaceLoading(false);
    }
  }

  async function openKnowledgeWorkspace(request: QuickWorkspaceRequest = {
    origin: "open_workspace",
    routeIntent: "source_library",
    workspaceId: selectedKnowledgeWorkspaceId
  }) {
    setKnowledgeWorkspaceError(null);
    try {
      const response = await chrome.runtime.sendMessage({
        type: "OPEN_NAVIA_KNOWLEDGE_WORKSPACE",
        requestId: crypto.randomUUID(),
        hostStrategy: "extension_workspace_page",
        origin: request.origin,
        routeIntent: request.routeIntent,
        workspaceId: request.workspaceId,
        ...(request.sourceId ? { sourceId: request.sourceId } : {}),
        reusePolicy: "focus_existing_or_create"
      }) as { outcome?: string; errorCode?: string } | undefined;
      if (!response || !["created_new", "focused_existing"].includes(String(response.outcome))) {
        setKnowledgeWorkspaceError(`Workspace 打开失败：${response?.errorCode ?? "OPEN_WORKSPACE_FAILED"}`);
      }
    } catch (error) {
      setKnowledgeWorkspaceError(
        `Workspace 打开失败：${error instanceof Error ? error.message : "OPEN_WORKSPACE_FAILED"}`
      );
    }
  }

  async function selectKnowledgeWorkspace(workspaceId: string) {
    setSelectedKnowledgeWorkspaceId(workspaceId);
    setSelectedKnowledgeSource(null);
    await refreshKnowledgeWorkspace(workspaceId);
  }

  async function selectKnowledgeSource(sourceId: string) {
    const cached = knowledgeSources.find((source) => source.sourceId === sourceId);
    if (cached) setSelectedKnowledgeSource(cached);
    try {
      setSelectedKnowledgeSource(await getKnowledgeSource(sourceId));
    } catch (error) {
      if (isStaleRuntimeRequestError(error)) return;
      setKnowledgeWorkspaceError(error instanceof Error ? error.message : "Source detail 加载失败。");
    }
  }

  async function askKnowledgeWorkspace() {
    const question = knowledgeAskQuestion.trim();
    if (!question) {
      setKnowledgeAskError("请输入问题。");
      return;
    }
    if (runtimeStatus !== "online") {
      setKnowledgeAskError("Runtime offline，无法执行 Ask with Sources。");
      return;
    }
    setKnowledgeAskLoading(true);
    setKnowledgeAskError(null);
    try {
      const result = await askKnowledgeSources({
        workspaceId: selectedKnowledgeWorkspaceId,
        question,
        sourceIds: selectedKnowledgeSource ? [selectedKnowledgeSource.sourceId] : undefined
      });
      setKnowledgeQueryResult(result);
    } catch (error) {
      if (isStaleRuntimeRequestError(error)) return;
      setKnowledgeAskError(error instanceof Error ? error.message : "Ask with Sources 失败。");
    } finally {
      setKnowledgeAskLoading(false);
    }
  }

  async function refreshKnowledgeGraph() {
    if (runtimeStatus !== "online") return;
    try {
      setKnowledgeGraph(await getKnowledgeGraph(selectedKnowledgeWorkspaceId));
    } catch (error) {
      if (isStaleRuntimeRequestError(error)) return;
      setKnowledgeWorkspaceError(error instanceof Error ? error.message : "Knowledge Graph 加载失败。");
    }
  }

  async function grantPermissionRoot() {
    if (runtimeStatus !== "online") {
      setGovernanceError("Runtime offline，无法授权。");
      return;
    }
    if (!permissionPath.trim().startsWith("/")) {
      setGovernanceError("请输入 Runtime POSIX 绝对路径");
      return;
    }
    setGovernanceLoading(true);
    setGovernanceError(null);
    try {
      const result = await grantKnowledgePermission({
        displayName: permissionName.trim() || "User selected source",
        workspaceId: selectedKnowledgeWorkspaceId,
        path: permissionPath.trim(),
        scope: "single_file"
      });
      setKnowledgePermissions((current) => [result.permissionRoot, ...current.filter((item) => item.permissionRootId !== result.permissionRoot.permissionRootId)]);
      setPermissionName("");
      setPermissionPath("");
    } catch (error) {
      if (isStaleRuntimeRequestError(error)) return;
      setGovernanceError(error instanceof Error ? error.message : "PermissionRoot 授权失败。");
    } finally {
      setGovernanceLoading(false);
    }
  }

  async function revokePermissionRoot(permissionRootId: string) {
    setGovernanceLoading(true);
    setGovernanceError(null);
    try {
      const result = await revokeKnowledgePermission(permissionRootId);
      setKnowledgePermissions((current) => current.map((item) => item.permissionRootId === permissionRootId ? result.permissionRoot : item));
    } catch (error) {
      if (isStaleRuntimeRequestError(error)) return;
      setGovernanceError(error instanceof Error ? error.message : "PermissionRoot 撤销失败。");
    } finally {
      setGovernanceLoading(false);
    }
  }

  async function forgetSelectedKnowledgeSource() {
    if (!selectedKnowledgeSource) return;
    setGovernanceLoading(true);
    setGovernanceError(null);
    try {
      const result = await forgetKnowledgeSource(selectedKnowledgeSource.sourceId, "forget");
      setForgetResult(result);
      if (!isForgetSourceVerified(result)) {
        setGovernanceError("遗忘未完成");
        return;
      }
      await refreshKnowledgeWorkspace(selectedKnowledgeSource.workspaceId);
    } catch (error) {
      if (isStaleRuntimeRequestError(error)) return;
      setGovernanceError(isRuntimeRequestError(error) && error.code === "INVALID_RUNTIME_RESPONSE" ? "遗忘未完成" : error instanceof Error ? error.message : "Forget Source 失败。");
    } finally {
      setGovernanceLoading(false);
    }
  }

  async function ensureSession() {
    if (sessionState.currentSessionId) return sessionState.currentSessionId;
    const session = await createNewSession({ resetView: false });
    return session.id;
  }

  async function loadSettings() {
    setSettingsStatus("loading");
    setSettingsMessage("正在加载 LLM 设置...");
    try {
      let next = await getSettings();
      let provider = getDefaultProvider(next);
      let chatProvider = resolveChatProviderDraft(next);
      if (chatProvider.coreProvider === "piagent" && provider) {
        const health = await refreshSidecarHealth({ force: true });
        if (health?.status !== "ok") {
          const fallback = { ...chatProvider, coreProvider: "llm_direct" as const };
          next = await patchSettings({ coreProvider: fallback.coreProvider, chatProvider: fallback });
          provider = getDefaultProvider(next);
          chatProvider = resolveChatProviderDraft(next);
        }
      }
      setSettings(next);
      setProviderDraft({
        providerType: (provider?.type === "minimax" || provider?.type === "deepseek" ? provider.type : ""),
        displayName: provider?.name ?? "",
        baseUrl: provider?.baseUrl ?? "",
        apiKey: "",
        defaultModel: provider?.defaultModel ?? next.defaultModel ?? ""
      });
      setManagedProviderId(provider?.id ?? null);
      setChatProviderDraft(chatProvider);
      setSettingsStatus("idle");
      setSettingsMessage(provider
        ? `Chat 凭据已保存在本机（${provider.apiKeyMasked}）。${chatProvider.coreProvider === "llm_direct" ? "当前直接连接模型服务。" : "当前通过 Pi Sidecar 连接。"}`
        : "尚未配置默认 Provider，请先填写 API Key 并保存。");
      if (chatProvider.coreProvider === "piagent") void refreshSidecarHealth();
    } catch (error) {
      setSettingsStatus("error");
      setSettingsMessage(error instanceof Error ? error.message : "设置加载失败。");
    }
  }

  async function refreshSidecarHealth(options: { force?: boolean } = {}): Promise<PiSidecarHealth | null> {
    if (runtimeStatus === "offline") return sidecarHealth;
    try {
      const health = await checkPiSidecarHealth(options);
      setSidecarHealth(health);
      return health;
    } catch {
      const fallback: PiSidecarHealth = {
        status: "unavailable",
        provider: "piagent",
        sidecar: "unreachable",
        recoverable: true,
        code: "piagent_sidecar_unavailable",
        message: "Pi Sidecar 未启动或暂不可用。",
        nextSteps: ["启动 Pi Sidecar", "检查模型服务与 model", "或在 Settings 中手动切换到 LLM Direct"],
        checkedAt: new Date().toISOString()
      };
      setSidecarHealth(fallback);
      return fallback;
    }
  }

  async function restoreLastSession() {
    setSessionState((current) => ({ ...current, loadingSessions: true }));
    try {
      const sessions = await listChatSessions();
      const lastSessionId = await getLastSessionId();
      const selected = sessions.find((session) => session.id === lastSessionId) ?? sessions[0] ?? null;
      if (!selected) {
        await createNewSession({ resetView: true, sessions });
        return;
      }
      setSessionState((current) => ({ ...current, sessions, currentSessionId: selected.id, loadingSessions: false }));
      await hydrateSession(selected.id);
    } catch (error) {
      setSessionState((current) => ({ ...current, loadingSessions: false }));
      dispatchChatView({
        type: "system_message",
        kind: "error",
        text: error instanceof Error ? `会话加载失败：${error.message}` : "会话加载失败。"
      });
    }
  }

  async function createNewSession(options: { resetView: boolean; sessions?: ChatSession[] } = { resetView: true }): Promise<ChatSession> {
    setSessionState((current) => ({ ...current, creatingSession: true }));
    setSessionMenuOpen(false);
    setSessionSwitchError(null);
    try {
      const session = await createChatSession({ profile: "chat", source: "sidepanel" });
      setSessionState((current) => ({
        ...current,
        currentSessionId: session.id,
        sessions: [session, ...(options.sessions ?? current.sessions).filter((item) => item.id !== session.id)],
        loadingSessions: false,
        creatingSession: false
      }));

      setInput("");

      setPageSubmitted(false);
      setSubmitStatus(pageContext ? "新会话尚未提交页面上下文" : "未提交页面上下文");
      setPageContextState(pageContext ? "capture_ready" : "unknown");
      if (options.resetView) dispatchChatView({ type: "reset" });
      window.setTimeout(() => textareaRef.current?.focus(), 0);
      return session;
    } catch (error) {
      setSessionState((current) => ({ ...current, loadingSessions: false, creatingSession: false }));
      throw error;
    }
  }

  async function startNewSession(): Promise<ChatSession | null> {
    videoReply.reset();
    if (shouldReuseActiveSessionForNewChat(currentSession, chatView.messages.length, pageSubmitted)) {
      setSessionMenuOpen(false);
      setSessionSwitchError(null);
      setInput("");
      setPageSubmitted(false);
      setSubmitStatus(pageContext ? "新会话尚未提交页面上下文" : "未提交页面上下文");
      setPageContextState(pageContext ? "capture_ready" : "unknown");
      dispatchChatView({ type: "reset" });
      window.setTimeout(() => textareaRef.current?.focus(), 0);
      return currentSession;
    }
    return createNewSession({ resetView: true });
  }

  async function switchSession(nextSessionId: string) {
    if (nextSessionId === sessionState.currentSessionId || sessionState.switchingSession) return;
    setSessionSwitchError(null);
    setSessionState((current) => ({ ...current, switchingSession: true }));
    setInput("");
    try {
      await hydrateSession(nextSessionId);
      setSessionMenuOpen(false);
      window.setTimeout(() => textareaRef.current?.focus(), 0);
    } catch {
      setSessionSwitchError("会话加载失败，请重试。");
    } finally {
      setSessionState((current) => ({ ...current, switchingSession: false }));
    }
  }

  async function deleteChatHistorySession(sessionId: string) {
    if (deletingSessionId || clearingSessions || sessionState.switchingSession) return;
    setDeletingSessionId(sessionId);
    setSessionSwitchError(null);
    try {
      await archiveChatSession(sessionId);
      const remaining = sessionState.sessions.filter((session) => session.id !== sessionId);
      setSessionState((current) => ({ ...current, sessions: current.sessions.filter((session) => session.id !== sessionId) }));
      if (sessionId === sessionState.currentSessionId) {
        const next = getHistorySessions(remaining)[0];
        if (next) await hydrateSession(next.id);
        else await createNewSession({ resetView: true, sessions: remaining });
      }
    } catch {
      setSessionSwitchError("删除会话失败，请重试。");
    } finally {
      setDeletingSessionId(undefined);
    }
  }

  async function clearChatHistory() {
    videoReply.reset();
    if (clearingSessions || deletingSessionId || sessionState.switchingSession) return;
    setClearingSessions(true);
    setSessionSwitchError(null);
    try {
      const visibleIds = getHistorySessions(sessionState.sessions).map((session) => session.id);
      await Promise.all(visibleIds.map((sessionId) => archiveChatSession(sessionId)));
      const remaining = sessionState.sessions.filter((session) => !visibleIds.includes(session.id));
      await createNewSession({ resetView: true, sessions: remaining });
    } catch {
      setSessionSwitchError("清空聊天历史失败，请重试。");
    } finally {
      setClearingSessions(false);
    }
  }

  function closeSessionMenu(options: { restoreFocus?: boolean } = { restoreFocus: true }) {
    setSessionMenuOpen(false);
    setSessionSwitchError(null);
    if (options.restoreFocus) {
      window.setTimeout(() => sessionPickerRef.current?.focus(), 0);
    }
  }

  const clearHighlightTimer = useCallback(() => {
    if (highlightTimerRef.current) {
      clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = null;
    }
  }, []);

  function selectTurnFromNavigator(turnId: string) {
    setTurnNavigatorOpen(false);
    const target = document.getElementById(turnDomId(turnId));
    if (!target) return;
    target.scrollIntoView({ block: "start", behavior: "smooth" });
    clearHighlightTimer();
    setActiveHighlightedTurnId(turnId);
    highlightTimerRef.current = setTimeout(() => {
      setActiveHighlightedTurnId(null);
      highlightTimerRef.current = null;
    }, 1500);
    window.setTimeout(() => textareaRef.current?.focus(), 0);
  }

  async function hydrateSession(nextSessionId: string) {
    const restored = await getChatSessionMessages(nextSessionId);
    const messages = restoreChatSessionMessages(restored);
    dispatchChatView(messages.length > 0 ? { type: "restore_messages", messages } : { type: "reset" });
    setSessionState((current) => ({
      ...current,
      currentSessionId: restored.session.id,
      sessions: [restored.session, ...current.sessions.filter((session) => session.id !== restored.session.id)]
    }));
    applySessionPageRef(restored.session);
  }

  function applySessionPageRef(session: ChatSession) {
    if (!session.pageRef) {
      setPageSubmitted(false);
      setSubmitStatus("此会话暂无页面上下文");
      return;
    }
    setPageContext({
      url: session.pageRef.url,
      title: session.pageRef.title,
      domain: session.pageRef.domain,
      captured_at: session.pageRef.capturedAt,
      headings: [],
      visible_text: "",
      cleaned_text: ""
    });
    setPageSubmitted(true);
    setPageContextState("captured");
    setSubmitStatus(`已恢复：${session.pageRef.title}`);
  }

  /**
   * Refresh the session list.
   *
   * It updates the session state ONLY. It never writes a source return
   * binding, so a refresh of an OLD session that returns late can never
   * change the binding of the session that is on screen.
   */
  async function refreshChatSessions(): Promise<ChatSession[] | null> {
    try {
      const sessions = await listChatSessions();
      setSessionState((current) => ({ ...current, sessions }));
      return sessions;
    } catch {
      // Session refresh is non-critical after a completed stream.
      return null;
    }
  }

  async function captureCurrentPage() {
    setSubmitStatus("正在读取当前页面...");
    setPageContextState("capturing");
    try {
      const context = await readCurrentPageContext();
      setPageContext(context);
      setPageSubmitted(false);
      setPageContextState("capture_ready");
      setSubmitStatus(`已读取页面：${context.title}`);
    } catch (error) {
      setPageContextState(error instanceof PageUnsupportedError ? "unsupported" : "failed");
      setSubmitStatus(`读取失败：${error instanceof Error ? error.message : "未知错误"}`);
    }
  }

  async function submitPageContext() {
    if (!pageContext) {
      setSubmitStatus("请先读取当前页面");
      return;
    }
    try {
      const id = await ensureSession();
      const result = await submitRuntimePageContext(pageContext, id);
      setPageSubmitted(result.ok);
      setPageContextState(result.ok ? "captured" : "failed");
      setSubmitStatus(result.ok ? `已提交：${result.pageId}` : result.message ?? "提交失败");
      // A newly submitted page is a NEW bound source for this session.
      if (result.ok) await refreshChatSessions();
    } catch {
      setPageSubmitted(false);
      setPageContextState("failed");
      setSubmitStatus("Runtime 不可用，无法提交页面上下文");
    }
  }
  /**
   * The explicit user action that returns the browser to the page this
   * session was bound to.
   *
   * It is a WHOLE-PAGE return: the Background activates the tab that already
   * shows that page, or opens a new tab at that page. It never reuses the
   * current tab, never jumps to a different page and never modifies the
   * third-party page. The Mindmap source-card jumpback keeps its own
   * evidence-paragraph behaviour and its own frozen messages.
   */
  async function performSourceReturn(): Promise<SourceReturnOutcome> {
    // The request belongs to the ACTUAL binding of the visible session, not
    // to a value that a render captured earlier.
    const binding = sourceReturnBindingRef.current;
    const identity: SourceReturnRequestIdentity = {
      requestId: crypto.randomUUID(),
      sessionId: binding?.sessionId ?? "",
      sourceUrl: binding?.sourceUrl ?? ""
    };
    return executeSourceReturnRequest({
      identity,
      readState: () => sourceReturnStateRef.current,
      writeState: applySourceReturnState,
      readBinding: () => sourceReturnBindingRef.current,
      perform: async () => {
        if (!binding || !binding.sessionId || !binding.sourceUrl) {
          return { status: "refused_source_not_bound", tabId: null, windowId: null, url: null };
        }
        const response = await chrome.runtime.sendMessage({
          type: SOURCE_RETURN_MESSAGE_TYPE,
          request: { sessionId: binding.sessionId, url: binding.sourceUrl }
        });
        return parseSourceReturnOutcome(response);
      }
    });
  }

  async function saveProvider() {
    if (runtimeStatus !== "online") {
      setSettingsStatus("error");
      setSettingsMessage("Runtime offline，无法保存 Provider。");
      return;
    }
    if (!providerDraft.apiKey.trim()) {
      setSettingsStatus("error");
      setSettingsMessage("请输入 API Key。");
      return;
    }
    if (!providerDraft.providerType) {
      setSettingsStatus("error");
      setSettingsMessage("请先选择服务商。");
      return;
    }
    setSettingsStatus("saving");
    setSettingsMessage("正在保存 Provider...");
    try {
      const preset = LLM_PROVIDER_PRESETS[providerDraft.providerType];
      const defaultModel = providerDraft.defaultModel.trim();
      if (!/^[A-Za-z0-9][A-Za-z0-9._:@+-]{0,127}$/.test(defaultModel) || defaultModel.includes("..")) {
        throw new Error("请输入有效的模型 ID。");
      }
      const saved = getProviderById(settings, managedProviderId ?? undefined);
      const providerModels = Array.from(new Set([defaultModel, ...(saved?.models ?? preset.models)]));
      const result = await importProvider({
        providerType: providerDraft.providerType,
        displayName: providerDraft.displayName.trim() || preset.displayName,
        baseUrl: providerDraft.baseUrl.trim() || preset.baseUrl,
        apiKey: providerDraft.apiKey.trim(),
        defaultModel,
        models: providerModels
      });
      setSettings(result.settings);
      setManagedProviderId(result.provider.id);
      setProviderTestResult(null);
      setProviderDraft((current) => ({ ...current, apiKey: "" }));
      setSettingsStatus("idle");
      setSettingsMessage(`Provider 已保存但未切换。需要使用时，请在下方 Chat Provider 中明确选择并保存。${result.provider.name ? `（${result.provider.name} · ${result.provider.apiKeyMasked}）` : ""}`);
    } catch (error) {
      setSettingsStatus("error");
      setSettingsMessage(error instanceof Error ? error.message : "Provider 保存失败。");
    }
  }

  async function runProviderTest(strict = false) {
    const provider = getProviderById(settings, managedProviderId ?? chatProviderDraft.llmProviderId) ?? getDefaultProvider(settings);
    if (!provider) {
      setSettingsStatus("error");
      setSettingsMessage("请先保存 Provider。");
      return;
    }
    setSettingsStatus("testing");
    setSettingsMessage("正在测试连接...");
    try {
      const result = await testProvider(provider.id, strict);
      setProviderTestResult(result);
      setSettingsStatus(result.status === "ok" ? "idle" : "error");
      setSettingsMessage(
        result.status === "ok"
          ? `API Key 校验成功，连接正常。${result.latencyMs ? `（${result.latencyMs}ms）` : ""}`
          : result.error?.message ?? result.message
      );
      await loadSettings();
    } catch (error) {
      setSettingsStatus("error");
      setSettingsMessage(error instanceof Error ? error.message : "连接测试失败。");
    }
  }

  async function removeProvider() {
    const provider = getProviderById(settings, managedProviderId ?? chatProviderDraft.llmProviderId) ?? getDefaultProvider(settings);
    if (!provider) return;
    setSettingsStatus("saving");
    setSettingsMessage("正在删除 Provider...");
    try {
      const result = await deleteProvider(provider.id);
      setSettings(result.settings);
      setManagedProviderId(null);
      setProviderTestResult(null);
      setSettingsStatus("idle");
      setSettingsMessage("Provider 已删除。");
    } catch (error) {
      setSettingsStatus("error");
      setSettingsMessage(error instanceof Error ? error.message : "Provider 删除失败。");
    }
  }

  async function saveChatProvider() {
    if (runtimeStatus !== "online") {
      setSettingsStatus("error");
      setSettingsMessage("Runtime offline，无法保存 Chat Provider。");
      return;
    }
    setSettingsStatus("saving");
    setSettingsMessage("正在保存 Chat Provider...");
    try {
      await patchSettings({
        coreProvider: chatProviderDraft.coreProvider,
        chatProvider: chatProviderDraft
      });
      const next = await getSettings();
      setSettings(next);
      setChatProviderDraft(resolveChatProviderDraft(next));
      setSettingsStatus("idle");
      setSettingsMessage("Chat Provider 组合已保存。");
    } catch (error) {
      setSettingsStatus("error");
      setSettingsMessage(error instanceof Error ? error.message : "Chat Provider 保存失败。");
    }
  }

  async function testChatProvider() {
    if (runtimeStatus !== "online") {
      setSettingsStatus("error");
      setSettingsMessage("Runtime offline，无法测试 Chat Provider。");
      return;
    }
    setSettingsStatus("testing");
    setSettingsMessage("正在测试 Chat Provider...");
    const collector = createChatProviderTestCollector();
    try {
      const id = await ensureSession();
      await withTimeout(
        streamRuntimeChat(id, CHAT_PROVIDER_TEST_PROMPT, (event) => {
          const status = collector.accept(event);
          if (isTerminalChatProviderTestStatus(status)) {
            throw new ChatProviderTestTerminalError();
          }
        }, { ...chatProviderDraft, intentHint: "general_chat", autoContext: false, profile: "chat" }),
        CHAT_PROVIDER_TEST_TIMEOUT_MS
      );
      const result = collector.finalize("complete");
      setSettingsDiagnosticEvent(result.rawEvent ?? null);
      setSettingsStatus(result.status === "ok" ? "idle" : "error");
      setSettingsMessage(result.message);
    } catch (error) {
      if (error instanceof ChatProviderTestTerminalError) {
        const result = collector.finalize("complete");
        setSettingsDiagnosticEvent(result.rawEvent ?? null);
        setSettingsStatus("error");
        setSettingsMessage(result.message);
        return;
      }
      const result = error instanceof ChatProviderTestTimeoutError ? collector.finalize("timeout") : null;
      setSettingsStatus("error");
      setSettingsDiagnosticEvent(result?.rawEvent ?? null);
      setSettingsMessage(result?.message ?? (error instanceof Error ? error.message : "Chat Provider 测试失败。"));
    }
  }

  async function submitMessage() {
    if (
      !canSubmitChatInput({
        value: composerText,
        canChat,
        isSubmitting: isSubmittingChatRef.current || isSubmittingChat,
        isStreamingOrExecuting
      })
    ) {
      return;
    }
    isSubmittingChatRef.current = true;
    setIsSubmittingChat(true);
    try {
      if (videoReply.quote) {
        followConversationRef.current = true;
        await videoReply.send();
      } else await sendChat(input);
    } finally {
      isSubmittingChatRef.current = false;
      setIsSubmittingChat(false);
      textareaRef.current?.focus();
    }
  }

  function handleInputKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    const shouldSubmit = shouldSubmitOnKeyDown({
      key: event.key,
      shiftKey: event.shiftKey,
      metaKey: event.metaKey,
      ctrlKey: event.ctrlKey,
      eventIsComposing: (event as React.KeyboardEvent<HTMLTextAreaElement> & { isComposing?: boolean }).isComposing,
      nativeIsComposing: event.nativeEvent?.isComposing,
      composingState: isComposing
    });
    if (!shouldSubmit) return;
    event.preventDefault();
    void submitMessage();
  }

  async function sendChat(message: string, retriedAfterCapture = false) {
    const trimmed = message.trim();
    if (!trimmed) return;
    if (runtimeStatus !== "online") {
      dispatchChatView({ type: "system_message", kind: "error", text: "Runtime offline，请启动 Local Runtime 后重试。" });
      return;
    }
    setChatTurnState("intent_detecting");
    // ONE classifier for every entry: the ordinary input, the quick actions
    // and the e2e bridges. A caller cannot force an intent any more.
    const intent = detectChatIntent(trimmed);
    const turnId = createClientTurnId();
    followConversationRef.current = true;
    dispatchChatView({ type: "start_turn", turnId, text: trimmed, intentHint: intent });
    dispatchChatView({ type: "agent_event", event: syntheticEvent("state.transition", turnId, { to: "intent_detecting" }) });
    setInput("");
    if (isDeferredIntent(intent)) {
      setChatTurnState("capability_boundary");
    } else {
      setChatTurnState("context_strategy_deciding");
      dispatchChatView({ type: "agent_event", event: syntheticEvent("state.transition", turnId, { to: "context_strategy_deciding" }) });
    }
    let pageContextSessionId: string | undefined;
    if (intentRequiresPageContext(intent, trimmed)) {
      setChatTurnState("context_resolving");
      dispatchChatView({ type: "agent_event", event: syntheticEvent("state.transition", turnId, { from: "context_strategy_deciding", to: "context_resolving" }) });
      const contextResult = await ensurePageContext();
      if (!contextResult.ok) {
        dispatchChatView({ type: "agent_event", event: syntheticEvent("error", turnId, { message: contextResult.message, recoverable: true }) });
        setChatTurnState("error");
        return;
      }
      pageContextSessionId = contextResult.sessionId;
    }
    const id = pageContextSessionId ?? await ensureSession();
    setChatTurnState("executing_chat");
    dispatchChatView({ type: "agent_event", event: syntheticEvent("state.transition", turnId, { to: "executing_chat" }) });
    setStreamStatus("streaming");
    try {
      let effectiveChatProvider = chatProviderDraft;
      if (effectiveChatProvider.coreProvider === "piagent") {
        const health = await refreshSidecarHealth({ force: true });
        if (health?.status !== "ok" && effectiveChatProvider.llmProviderId) {
          effectiveChatProvider = { ...effectiveChatProvider, coreProvider: "llm_direct" };
          const next = await patchSettings({ coreProvider: "llm_direct", chatProvider: effectiveChatProvider });
          setSettings(next);
          setChatProviderDraft(effectiveChatProvider);
          setSettingsMessage("Pi Sidecar 不可用，已自动切换到本机保存的 LLM Direct 配置。");
        }
      }
      await streamRuntimeChat(
        id,
        trimmed,
        async (event) => {
          if (event.type === "response.delta") setChatTurnState("streaming_response");
          if (
            event.type === "error" &&
            event.data.code === "page_context_auto_capture_required" &&
            event.data.action === "capture_page_and_retry" &&
            !retriedAfterCapture
          ) {
            const contextResult = await ensurePageContext({ forceRefresh: true, sessionId: id });
            if (contextResult.ok) {
              await streamRuntimeChat(
                id,
                trimmed,
                (nextEvent) => {
                  if (nextEvent.type === "response.delta") setChatTurnState("streaming_response");
                  dispatchChatView({ type: "agent_event", event: nextEvent });
                },
                chatStreamOptions(intent, false, effectiveChatProvider)
              );
            } else {
              dispatchChatView({ type: "agent_event", event: syntheticEvent("error", turnId, { message: contextResult.message, recoverable: true }) });
            }
            return;
          }
          dispatchChatView({ type: "agent_event", event });
        },
        chatStreamOptions(intent, intentRequiresPageContext(intent, trimmed), effectiveChatProvider)
      );
      await refreshChatSessions();
      setStreamStatus("done");
      setChatTurnState("done");
    } catch (error) {
      setRuntimeStatus("offline");
      setStreamStatus("error");
      setChatTurnState("error");
      dispatchChatView({
        type: "agent_event",
        event: syntheticEvent("error", turnId, { message: `连接 Runtime 失败：${error instanceof Error ? error.message : "unknown error"}`, recoverable: true })
      });
    }
  }

  async function ensurePageContext(options: { forceRefresh?: boolean; sessionId?: string } = {}): Promise<{ ok: true; sessionId: string } | { ok: false; message: string }> {
    try {
      const currentUrl = await getActiveTabUrl();
      const reusable = pageSubmitted && pageContext && currentUrl && isSamePageUrl(pageContext.url, currentUrl);
      if (reusable && !options.forceRefresh) return { ok: true, sessionId: options.sessionId ?? await ensureSession() };
      setPageContextState(options.forceRefresh || pageContext ? "stale" : "capture_ready");
      setPageContextState("capturing");
      const context = await readCurrentPageContext();
      setPageContext(context);
      const id = options.sessionId ?? await ensureSession();
      setSubmitStatus("正在提交页面上下文...");
      const result = await submitRuntimePageContext(context, id);
      setPageSubmitted(result.ok);
      setPageContextState(result.ok ? "captured" : "failed");
      setSubmitStatus(result.ok ? `已提交：${result.pageId}` : result.message ?? "提交失败");
      if (result.ok) await refreshChatSessions();
      return result.ok ? { ok: true, sessionId: id } : { ok: false, message: result.message ?? "页面读取失败，可重试或继续普通聊天。" };
    } catch (error) {
      const unsupported = error instanceof PageUnsupportedError;
      setPageContextState(unsupported ? "unsupported" : "failed");
      const message = unsupported
        ? "当前页面无法读取，但你仍可以普通聊天。如果你希望我基于页面内容回答，可以复制正文给我，或换一个普通网页。"
        : `页面读取失败：${error instanceof Error ? error.message : "未知错误"}。你仍可以继续普通聊天。`;
      setSubmitStatus(message);
      return { ok: false, message };
    }
  }

  e2eStateRef.current = {
    runtimeStatus,
    sessionId,
    pageContextState,
    chatTurnState,
    streamStatus,
    activeView,
    pageSubmitted,
    submitStatus,
    pageTitle: pageContext?.title ?? null,
    domSignalBlockCount: pageContext?.dom_signals?.blocks?.length ?? 0,
    domSignalLinkCount: pageContext?.dom_signals?.links?.length ?? 0,
    pageStateHints: pageContext?.dom_signals?.pageStateHints ?? [],
    messageCount: chatView.messages.length,
    debugEventCount: chatView.debugEvents.length,
    deferredNotice: Boolean(chatView.deferredNotice),
    activeStatus: chatView.activeStatus?.text ?? null
  };

  e2eHandlersRef.current = {
    checkRuntime,
    newSession: startNewSession,
    captureCurrentPage,
    submitPageContext,
    sendChat,
    syncView
  };

  useEffect(() => {
    if (!__NAVIA_E2E_BRIDGE__) return;
    // The PASSIVE local-import diagnostics. It only exposes a read-only
    // snapshot of facts the normal product path already produced. It cannot
    // create, upload, cancel, poll, bind, materialize or clean anything.
    installLocalImportDiagnostics(globalThis as unknown as Record<string, unknown>);
    const port = chrome.runtime.connect({ name: "navia.e2e.sidepanel" });
    const observedEntryTargets: Record<string, QuickWorkspaceRequest["origin"]> = {
      "view-source": "view_source",
      "open-workspace": "open_workspace",
      "open-in-workspace": "open_in_workspace",
      "ask-current-workspace": "open_in_workspace"
    };
    const observeTrustedEntry = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-testid]") : null;
      const testId = target?.dataset.testid;
      const origin = testId ? observedEntryTargets[testId] : undefined;
      if (!event.isTrusted || !target || !testId || !origin) return;
      port.postMessage({
        type: "navia.e2e.r2.dom_action",
        actionId: `act_${crypto.randomUUID().replace(/-/g, "")}`,
        eventType: event.type,
        isTrusted: event.isTrusted,
        origin,
        target: `[data-testid='${testId}']`,
        priorPath: location.href,
        sourceObservedAt: new Date(event.timeStamp > Date.now() ? Date.now() : performance.timeOrigin + event.timeStamp).toISOString(),
        sourceMonotonicMs: event.timeStamp
      });
    };
    document.addEventListener("click", observeTrustedEntry, true);
    const onMessage = (message: unknown) => {
      if (!isE2ECommandMessage(message)) return;
      void executeE2ECommand(message.command)
        .then((result) => {
          port.postMessage({
            type: "navia.e2e.response",
            commandId: message.commandId,
            ok: true,
            result,
            snapshot: e2eStateRef.current
          });
        })
        .catch((error) => {
          port.postMessage({
            type: "navia.e2e.response",
            commandId: message.commandId,
            ok: false,
            error: error instanceof Error ? error.message : "E2E command failed",
            snapshot: e2eStateRef.current
          });
        });
    };
    port.onMessage.addListener(onMessage);
    return () => {
      document.removeEventListener("click", observeTrustedEntry, true);
      port.onMessage.removeListener(onMessage);
      port.disconnect();
    };
  }, []);

  useEffect(() => {
    let active = true;
    let createdWatchdog: number | null = null;
    setMediaResumeChecked(false);
    if (mediaRuntimeConnected && mediaSessionAdapterId && mediaConsentPolicy?.status === "granted") {
      void (async () => {
        let context: MediaPageContext | null = null;
        for (let attempt = 0; attempt < 8 && active; attempt += 1) {
          try {
            context = await collectCurrentMediaContext();
            break;
          } catch {
            if (attempt < 7) await new Promise((resolve) => window.setTimeout(resolve, 750));
          }
        }
        if (!context || !active) throw new Error("V3_MEDIA_PAGE_CONTEXT_UNAVAILABLE");
        const sourceIdentity = mediaSourceIdentity(context);
        if (!active) return;
        setMediaAcquisitionSourceIdentity(sourceIdentity);
        const { authority } = await getMediaSourceAuthority(sourceIdentity);
        if (!active) return;
        setMediaPolicyProvenance(authority?.policyProvenance ?? null);
        if (authority && authority.policyProvenance !== "unverified_legacy" && (
          authority.adapterId !== BILIBILI_SESSION_POLICY_DEFINITION.adapterId
          || authority.consentPolicyId !== BILIBILI_SESSION_POLICY_DEFINITION.policyId
          || authority.consentPolicyRevision !== BILIBILI_SESSION_POLICY_DEFINITION.policyRevision
        )) {
          setMediaPolicySwitchAuthority(authority);
          setRestoredMediaTaskId(null);
          setMediaAcquisitionState("failed");
          setMediaAcquisitionFailure("V3_MEDIA_SOURCE_POLICY_CONFLICT");
          mediaAutoStartSourceRef.current = sourceIdentity;
          setMediaResumeChecked(true);
          return;
        }
        if (authority && ["interrupted", "cleanup_incomplete", "active_elsewhere", "ownership_uncertain", "cancelling"].includes(authority.state)) {
          setRestoredMediaTaskId(null);
          setMediaAcquisitionState("failed");
          setMediaAcquisitionFailure(
            authority.state === "interrupted" ? "V3_MEDIA_AUTHORITY_RESTART_UNCERTAIN"
              : authority.state === "active_elsewhere" ? "V3_MEDIA_SOURCE_TASK_ACTIVE"
                : authority.state === "ownership_uncertain" ? "V3_MEDIA_AUTHORITY_OWNERSHIP_UNCERTAIN"
                  : authority.state === "cancelling" ? "V3_MEDIA_CANCELLATION_IN_PROGRESS"
                  : "V3_MEDIA_CLEANUP_INCOMPLETE"
          );
          mediaAutoStartSourceRef.current = sourceIdentity;
          setMediaResumeChecked(true);
          return;
        }
        if (authority?.state === "active") {
          setRestoredMediaTaskId(authority.taskId);
          let created = false;
          try {
            const { task } = await getMediaAcquisition(authority.taskId);
            created = task.state === "created" && task.sourceIdentity === sourceIdentity;
          } catch { /* The authoritative task may be running in another process. */ }
          try {
            const eligibility = await getMediaCaptureEligibility(authority.taskId);
            if (active) setMediaCaptureEligibility(eligibility);
          } catch {
            if (active) setMediaCaptureEligibility(null);
          }
          if (!active) return;
          setMediaAcquisitionState("attached");
          setMediaAcquisitionFailure(null);
          if (created) createdWatchdog = window.setTimeout(() => {
            void (async () => {
              try {
                const { authority: latestAuthority } = await getMediaSourceAuthority(sourceIdentity);
                if (!active || latestAuthority?.state !== "active" || latestAuthority.taskId !== authority.taskId) return;
                const { task } = await getMediaAcquisition(authority.taskId);
                if (!active || task.sourceIdentity !== sourceIdentity || task.state !== "created") return;
                setMediaAcquisitionState("failed");
                setMediaAcquisitionFailure("V3_MEDIA_TASK_AWAITING_START");
              } catch { /* Transport and authentication errors have their own visible paths. */ }
            })();
          }, 45_000);
          mediaAutoStartSourceRef.current = sourceIdentity;
          setMediaResumeChecked(true);
          return;
        }
        if (authority?.state === "published") {
          const detail = await getMediaOutlineTask(authority.taskId);
          if (!active) return;
          if (detail.taskId === authority.taskId && detail.sourceIdentity === sourceIdentity && detail.projections?.outline) {
            setRestoredMediaTaskId(detail.taskId);
            setMediaOutlineTask(detail);
            setMediaOutlineState("ready");
            mediaAutoStartSourceRef.current = sourceIdentity;
          } else {
            setRestoredMediaTaskId(null);
          }
        } else {
          setRestoredMediaTaskId(null);
        }
        setMediaResumeChecked(true);
      })().catch((error) => {
        if (active) {
          setMediaAcquisitionSourceIdentity(null);
          if (error instanceof Error && error.message === "V3_MEDIA_PAGE_CONTEXT_UNAVAILABLE") {
            setMediaSessionError(error.message);
          }
          setMediaResumeChecked(true);
        }
      });
    } else {
      setMediaResumeChecked(true);
    }
    return () => { active = false; if (createdWatchdog !== null) window.clearTimeout(createdWatchdog); };
  }, [mediaRuntimeConnected, mediaSessionAdapterId, mediaConsentPolicy?.status, mediaRuntimeRetrySignal, mediaTabRevision]);

  async function executeE2ECommand(command: unknown): Promise<Record<string, unknown>> {
    if (!isE2ECommand(command)) throw new Error("Invalid E2E command.");
    const handlers = e2eHandlersRef.current;
    if (command.action === "snapshot") return { snapshot: e2eStateRef.current };
    if (command.action === "panel_identity") return panelIdentitySnapshot();
    if (command.action === "check_runtime") {
      await handlers.checkRuntime?.();
      return { action: command.action };
    }
    if (command.action === "new_session") {
      const session = await handlers.newSession?.();
      return { action: command.action, sessionId: session?.id ?? null };
    }
    if (command.action === "view") {
      handlers.syncView?.(command.view);
      return { action: command.action, view: command.view };
    }
    if (command.action === "capture") {
      await handlers.captureCurrentPage?.();
      return { action: command.action };
    }
    if (command.action === "submit") {
      await handlers.submitPageContext?.();
      return { action: command.action };
    }
    if (command.action === "summarize") {
      await handlers.sendChat?.("总结当前页面");
      return { action: command.action };
    }
    if (command.action === "question") {
      await handlers.sendChat?.(command.message ?? "这个页面的核心目标是什么？");
      return { action: command.action };
    }
    if (command.action === "mindmap") {
      await handlers.sendChat?.("生成当前页面的思维导图");
      return { action: command.action };
    }
    if (command.action === "source_cards_snapshot") {
      const scope = latestEvidenceCardScope();
      const evidenceCardCount = scope.querySelectorAll("[data-testid^='evidence-card-node-']").length;
      const evidenceCardLabels = evidenceCardLabelsSnapshot(scope);
      const readingMap = readingMapSnapshot();
      const sourceEvidence = sourceEvidenceSnapshot();
      return {
        action: command.action,
        sourceCards: sourceCardsSnapshot(),
        evidenceCardCount,
        evidenceCardLabels,
        containsEvidenceCardMindmap: evidenceCardCount > 0,
        containsReadingMap: readingMap.visible,
        readingMapNavCount: readingMap.navCount,
        readingMapDetailText: readingMap.detailText,
        containsSourcePanel: Boolean(document.querySelector("[data-testid='mindmap-source-panel']")),
        sourceEvidenceVisible: sourceEvidence.visible,
        sourceEvidenceText: sourceEvidence.text
      };
    }
    if (command.action === "jumpback_source_card") {
      return await jumpbackSourceCard(command.index ?? 0);
    }
    if (command.action === "return_to_source") {
      // The bridge drives the SAME explicit user action as the visible
      // button and reports only a verifiable status. The operator confirms
      // the real browser tab and URL identity on its own.
      const button = document.querySelector<HTMLButtonElement>("[data-testid='return-to-source']");
      if (!button) {
        return {
          action: command.action,
          status: "refused_source_not_bound",
          tabId: null,
          windowId: null,
          url: null,
          boundSourcePresent: false
        };
      }
      if (button.disabled) {
        return {
          action: command.action,
          status: "failed_source_tab_unavailable",
          tabId: null,
          windowId: null,
          url: null,
          boundSourcePresent: true
        };
      }
      const before = sourceReturnStateRef.current.identity;
      button.click();
      const deadline = Date.now() + 20_000;
      while (Date.now() < deadline) {
        const current = sourceReturnStateRef.current;
        if (current.identity !== before && !current.busy) {
          const outcome = current.outcome;
          return {
            action: command.action,
            status: outcome?.status ?? "failed_source_tab_unavailable",
            tabId: outcome?.tabId ?? null,
            windowId: outcome?.windowId ?? null,
            url: outcome?.url ?? null,
            boundSourcePresent: true
          };
        }
        await new Promise((resolve) => window.setTimeout(resolve, 50));
      }
      return {
        action: command.action,
        status: "failed_source_tab_unavailable",
        tabId: null,
        windowId: null,
        url: null,
        boundSourcePresent: true
      };
    }
    if (command.action === "t01_dom") {
      return executeT01DomCommand(command);
    }
    if (command.action === "t01_secret_scan") {
      return await inspectT01SecretExposure(command.secret);
    }
    throw new Error(`Unsupported E2E command: ${command.action}`);
  }

  useEffect(() => {
    checkRuntime();
    void loadSettings();
  }, []);

  useEffect(() => {
    let active = true;
    let syncRevision = 0;
    const syncActiveMediaAdapter = async () => {
      const revision = ++syncRevision;
      const url = await getActiveTabUrl();
      if (!active || revision !== syncRevision) return;
      if (!url) {
        setMediaSessionAdapterId(null);
        setMediaAcquisitionSourceIdentity(null);
        setMediaResumeChecked(true);
        return;
      }
      const pageAdapter = resolveMediaPortalAdapter(url);
      const sessionAdapter = pageAdapter ? mediaSessionRegistry.resolve(pageAdapter.adapterId) : null;
      if (!sessionAdapter) {
        setMediaSessionAdapterId(null);
        setMediaAcquisitionSourceIdentity(null);
        setMediaResumeChecked(true);
        return;
      }
      setMediaSessionAdapterId(sessionAdapter.definition.adapterId);
      await refreshMediaSession(sessionAdapter.definition.adapterId);
    };
    const invalidateMediaTab = () => {
      setHistoryNote("");
      mediaTabEpochRef.current += 1;
      setMediaResumeChecked(false);
      setMediaAcquisitionSourceIdentity(null);
      setMediaPolicyProvenance(null);
      setMediaPolicySwitchAuthority(null);
      setMediaCredentialLease(null);
      setRestoredMediaTaskId(null);
      setMediaCredentialState("idle");
      setMediaAcquisitionState("idle");
      setMediaAcquisitionFailure(null);
      setMediaOutlineTask(null);
      setMediaOutlineState("idle");
      setMediaTabRevision((value) => value + 1);
      void syncActiveMediaAdapter();
    };
    const onTabUpdated: Parameters<typeof chrome.tabs.onUpdated.addListener>[0] = (_tabId, change, tab) => {
      if (tab.active && (change.url || change.status === "complete")) invalidateMediaTab();
    };
    const onTabActivated = () => invalidateMediaTab();
    chrome.tabs.onUpdated.addListener(onTabUpdated);
    chrome.tabs.onActivated.addListener(onTabActivated);
    void syncActiveMediaAdapter();
    return () => {
      active = false;
      chrome.tabs.onUpdated.removeListener(onTabUpdated);
      chrome.tabs.onActivated.removeListener(onTabActivated);
    };
  }, []);

  useEffect(() => {
    const persistentReady = mediaPortalSettings?.enabled === true;
    const ready = mediaSessionAdapterId === BILIBILI_SESSION_POLICY_DEFINITION.adapterId
      && mediaConsentPolicy?.status === "granted"
      && (persistentReady || mediaSessionCapability?.status === "available")
      && mediaRuntimeConnected
      && mediaResumeChecked
      && mediaCredentialState === "idle"
      && mediaAcquisitionState === "idle";
    if (!ready || !mediaAcquisitionSourceIdentity || mediaAutoStartSourceRef.current === mediaAcquisitionSourceIdentity) return;
    mediaAutoStartSourceRef.current = mediaAcquisitionSourceIdentity;
    if (persistentReady) void startConfiguredMediaSession();
    else void establishMediaCredentialLease();
  }, [
    mediaSessionAdapterId,
    mediaConsentPolicy?.status,
    mediaSessionCapability?.status,
    mediaPortalSettings?.enabled,
    mediaRuntimeConnected,
    mediaResumeChecked,
    mediaAcquisitionSourceIdentity,
    mediaCredentialState,
    mediaAcquisitionState
  ]);

  // GC-B6T: the RESUME of a paused attempt. The owner pauses in the
  // non-terminal `waiting_runtime` state when the Runtime is not connected;
  // the same logical attempt resumes here, without re-requesting the
  // browser permission and without duplicating the acquisition.
  useEffect(() => {
    if (!mediaRuntimeConnected) return;
    if (stageAObservation.phase !== "waiting_runtime") return;
    void stageAComposition.resume();
  }, [mediaRuntimeConnected, stageAObservation.phase]);

  useEffect(() => {
    const poller = createKnowledgeStatusPoller({
      onStatus(status) {
        setRuntimeStatus("online");
        setKnowledgeStatus(status);
        setKnowledgeStatusError(null);
      },
      onOffline(error) {
        if (isStaleRuntimeRequestError(error)) return;
        setRuntimeStatus(isRuntimeRequestError(error) && error.kind !== "transport" ? "online" : "offline");
        setKnowledgeStatus(null);
        setKnowledgeStatusError(isRuntimeRequestError(error) && error.kind === "authentication"
          ? "会话认证失效，请重新输入 Runtime 令牌"
          : "Runtime offline，V2 knowledge status 由前端本地推断。");
        setKnowledgeSource(null);
        setKnowledgeOperation(null);
      }
    });
    poller.start();
    return () => poller.stop();
  }, []);

  const measureTurnNavigator = useCallback(() => {
    const container = messagesRef.current;
    const nextVisible = container
      ? shouldShowTurnNavigator({
          turnCount: turnAnchors.length,
          clientHeight: container.clientHeight,
          scrollHeight: container.scrollHeight
        })
      : false;
    setTurnNavigatorVisible((current) => (current === nextVisible ? current : nextVisible));
    if (!nextVisible) setTurnNavigatorOpen(false);
  }, [turnAnchors.length]);

  const scheduleTurnNavigatorMeasure = useCallback(() => {
    if (overflowDebounceRef.current) clearTimeout(overflowDebounceRef.current);
    overflowDebounceRef.current = setTimeout(() => {
      if (overflowRafRef.current !== null) cancelAnimationFrame(overflowRafRef.current);
      overflowRafRef.current = requestAnimationFrame(() => {
        overflowRafRef.current = null;
        measureTurnNavigator();
      });
    }, 80);
  }, [measureTurnNavigator]);

  useEffect(() => {
    scheduleTurnNavigatorMeasure();
  }, [chatView.messages, chatView.activeStatus, scheduleTurnNavigatorMeasure]);

  useEffect(() => {
    const container = messagesRef.current;
    if (!container || !followConversationRef.current) return;
    const frame = requestAnimationFrame(() => {
      container.scrollTop = container.scrollHeight;
    });
    return () => cancelAnimationFrame(frame);
  }, [chatView.messages, chatView.activeStatus, videoReply.turns]);

  useEffect(() => {
    const container = messagesRef.current;
    if (!container) return;
    const resizeObserver = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => scheduleTurnNavigatorMeasure()) : null;
    resizeObserver?.observe(container);
    window.addEventListener("resize", scheduleTurnNavigatorMeasure);
    scheduleTurnNavigatorMeasure();
    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener("resize", scheduleTurnNavigatorMeasure);
    };
  }, [scheduleTurnNavigatorMeasure]);

  useEffect(() => {
    setTurnNavigatorOpen(false);
    setActiveHighlightedTurnId(null);
    clearHighlightTimer();
  }, [clearHighlightTimer, sessionId]);

  useEffect(() => {
    return () => {
      clearHighlightTimer();
      if (overflowDebounceRef.current) clearTimeout(overflowDebounceRef.current);
      if (overflowRafRef.current !== null) cancelAnimationFrame(overflowRafRef.current);
    };
  }, [clearHighlightTimer]);

  useEffect(() => {
    const applyHash = () => {
      const nextView = normalizeView(window.location.hash.replace(/^#/, ""));
      setActiveView(nextView);
      setModeState(nextView === "agent" ? (runtimeStatus === "online" ? "agent_ready" : "agent_unavailable") : "chat");
    };
    applyHash();
    window.addEventListener("hashchange", applyHash);
    return () => window.removeEventListener("hashchange", applyHash);
  }, [runtimeStatus]);

  useEffect(() => {
    if (runtimeStatus !== "online") return;
    if (activeView === "settings" || activeView === "debug") {
      void refreshSidecarHealth();
    }
  }, [activeView, runtimeStatus]);

  useEffect(() => {
    if (runtimeStatus !== "online") {
      setKnowledgeStatus(null);
      setKnowledgeStatusError(runtimeStatus === "offline" ? "Runtime offline，V2 knowledge status 由前端本地推断。" : null);
      setKnowledgeWorkspaces([]);
      setKnowledgeSources([]);
      setSelectedKnowledgeSource(null);
      return;
    }
    void refreshKnowledgeStatus();
  }, [runtimeStatus]);

  useEffect(() => {
    if (runtimeStatus !== "online" || activeView !== "knowledge") return;
    void refreshV3KnowledgeItems();
  }, [activeView, runtimeStatus]);

  const [expandedBrief, setExpandedBrief] = useState<string | null>(null);
  const mediaActivity = resolveMediaActivity(mediaTaskAuthority.projection, mediaOutlineState, restoredOutlineTaskId, mediaAcquisitionState, mediaAcquisitionFailure);
  const visibleMediaFailure = mediaAcquisitionFailure === "V3_MEDIA_TASK_AWAITING_START" && mediaTaskAuthority.projection?.state !== "created"
    ? null : mediaAcquisitionFailure;
  const mediaWaitClock = useMediaWaitClock(activeMediaTaskId, mediaActivity.running, mediaAcquisitionStartedAt);
  const compactReady = briefKey && !mediaActivity.running && !mediaSessionBusy
    && !visibleMediaFailure && !mediaSessionError && !mediaRuntimeError && !mediaCredentialError
    && !mediaOutlineError && !mediaTaskActionState && !mediaTaskAuthority.error
    && !mediaTaskAuthority.projection?.canCancel && !mediaTaskAuthority.projection?.canRetry
    && (!mediaTaskAuthority.projection || mediaTaskAuthority.projection.state === "succeeded");
  const folded = compactReady && expandedBrief !== briefKey;
  const lastProgressSeconds = mediaTaskAuthority.projection?.updatedAt
    ? Math.max(0, Math.floor((mediaWaitClock.nowMs - new Date(mediaTaskAuthority.projection.updatedAt).getTime()) / 1_000))
    : null;
  return (
    <main className="shell shell-layout" data-testid="navia-sidepanel-root">
      <section className="main-pane">
        <header className={`topbar unified-topbar ${activeView === "chat" ? "chat-topbar" : "view-topbar"}`}>
          {activeView === "chat" ? (
            <>
              <p className="topbar-status topbar-status-sr" data-testid="runtime-status">
                Runtime {runtimeStatus} · Page {pageContextState} · {chatTurnState}
              </p>
              <div className="topbar-brand-lockup">
                <div className="brand-row">
                  <span className="brand-title">Navia</span>
                  <span className="brand-badge">伴读</span>
                  {document.documentElement.dataset.naviaMist && <label className="mist-choice">
                    <input type="checkbox" defaultChecked={document.documentElement.dataset.naviaMist === "glass"
                      || (document.documentElement.dataset.naviaMist !== "solid" && !window.matchMedia("(prefers-reduced-transparency: reduce), (update: slow)").matches)}
                      onChange={event => {
                        const mode = event.currentTarget.checked ? "glass" : "solid";
                        document.documentElement.dataset.naviaMist = mode;
                        try { localStorage.setItem("navia.mist", mode); } catch { /* session only */ }
                      }} />云雾
                  </label>}
                </div>
                <span className={`runtime-status-pill runtime-status-${runtimeStatus}`}>
                  本机伴侣{runtimeStatus === "online" ? "已连接" : runtimeStatus === "checking" ? "检查中" : "离线"}
                </span>
              </div>
              <div className="session-picker-wrap topbar-session-picker">
                <button
                  ref={sessionPickerRef}
                  className="session-picker-trigger"
                  type="button"
                  data-testid="session-picker"
                  disabled={runtimeStatus !== "online" || sessionState.loadingSessions}
                  aria-expanded={sessionMenuOpen}
                  aria-label="切换会话"
                  title="切换会话"
                  onClick={() => {
                    setSessionSwitchError(null);
                    setSessionMenuOpen(!sessionMenuOpen);
                  }}
                >
                  <span className="session-title-text">{getSessionDisplayTitle(currentSession)}</span>
                  <span className="session-caret">⌄</span>
                </button>
                <ThemeToggle compact />
              </div>
            </>
          ) : (
            <div className="topbar-view-copy">
              <span className="topbar-view-title">{activeView === "agent" ? "Agent" : activeView === "knowledge" ? "Knowledge" : activeView === "debug" ? "Debug" : "设置"}</span>
              <p className="topbar-status" data-testid="runtime-status">
                Runtime {runtimeStatus} · Page {pageContextState} · {chatTurnState}
              </p>
            </div>
          )}
        </header>


        {activeView === "chat" && sessionMenuOpen ? (
          <SessionHistoryOverlay
            sessions={visibleSessionMenuSessions}
            currentSessionId={sessionState.currentSessionId}
            switchingSession={sessionState.switchingSession}
            creatingSession={sessionState.creatingSession}
            deletingSessionId={deletingSessionId}
            clearingSessions={clearingSessions}
            canCreateSession={runtimeStatus === "online" && !isStreamingOrExecuting}
            error={sessionSwitchError}
            onClose={() => closeSessionMenu()}
            onSelect={switchSession}
            onCreate={() => void startNewSession()}
            onDelete={(sessionId) => void deleteChatHistorySession(sessionId)}
            onClear={() => void clearChatHistory()}
          />
        ) : null}

        {activeView === "chat" ? (
          <>
          <section className={folded ? "chat-stage brief-ready" : "chat-stage"} data-testid="chat-scroll-panel" tabIndex={0}>
            {compactReady && (
              <button type="button" className="brief-controls" aria-expanded={!folded}
                onClick={() => setExpandedBrief(folded ? briefKey : null)}>
                <span>{briefTask?.state === "degraded" ? "部分内容可用" : "视频证据已就绪"}</span>
                {folded ? "任务与设置 ▾" : "收起 ▴"}
              </button>
            )}
            {mediaSessionAdapterId ? (
              <div className="media-companion-dock" data-testid="media-companion-dock" hidden={!!folded}>
                {mediaRuntimeConnected && mediaConsentPolicy?.status !== "granted" && !briefTask && <>
                  <button type="button" className="ghost-button" onClick={() => void readPublishedVideo()}>只读已有结果</button>
                  {historyNote && <small role="status">{historyNote}</small>}
                </>}
                <MediaCompanionLaunchCard
                  portalLabel={mediaSessionAdapterId === "bilibili" ? "B站" : mediaSessionAdapterId}
                  policy={mediaConsentPolicy}
                  capability={mediaSessionCapability}
                  scopes={mediaSessionAdapterId === "bilibili" ? BILIBILI_CONSENT_SCOPE_ITEMS : []}
                  sessionBusy={mediaSessionBusy}
                  sessionError={mediaSessionError}
                  runtimeStatus={mediaRuntimeStatus}
                  runtimeError={mediaRuntimeError}
                  credentialState={mediaCredentialState}
                  credentialError={mediaCredentialError}
                  acquisitionState={mediaActivity.state}
                  acquisitionError={visibleMediaFailure ?? (restoredOutlineTaskId ? null : mediaTaskAuthority.error)}
                  persistentSessionEnabled={mediaPortalSettings?.enabled === true}
                  stageAObservation={stageAObservation}
                  onEnable={authorizeMediaSession}
                  onRetry={retryAutomaticMediaFlow}
                  onRevoke={() => void revokeMediaSession()}
                  onOpenWorkspace={(() => {
                    const workspaceTaskId = mediaTaskAuthority.projection?.taskId ?? restoredOutlineTaskId;
                    if (!workspaceTaskId) return undefined;
                    return () => void chrome.tabs.create({
                      url: chrome.runtime.getURL(`workspace.html#/media/tasks/${workspaceTaskId}`)
                    });
                  })()}
                />
                <MediaSetupGuide connected={runtimeStatus === "online"} onSettings={(section) => {
                  setSettingsSection(section === "provider" ? "chat" : "media");
                  syncView(section === "runtime" ? "debug" : "settings");
                  requestAnimationFrame(() => document.getElementById("setup-" + section)?.scrollIntoView({ block: "start" }));
                }} />
              </div>
            ) : null}
            {!briefTask && mediaOutlineState === "materializing" &&
              mediaTaskAuthority.projection?.state === "succeeded" &&
              mediaTaskAuthority.projection.taskId === activeMediaTaskId &&
              mediaTaskAuthority.projection.sourceIdentity === mediaAcquisitionSourceIdentity &&
              mediaTaskAuthority.projection.segments.length > 0 && (
                <section className="reading-brief" key={activeMediaTaskId}>
                  <strong role="status">转写已就绪，正在整理图文证据</strong>
                  <details className="reading-brief-local">
                    <summary>先读转写 · 尚未生成核心观点</summary>
                    <div style={{maxHeight: "32vh", overflowY: "auto"}}>
                      {mediaTaskAuthority.projection.segments.map(s => <p key={s.segmentId}>{s.text}</p>)}
                    </div>
                  </details>
                </section>
              )}
            {briefTask
              ? <ReadingBrief key={briefKey} task={briefTask}
                  onOpen={() => void chrome.tabs.create({ url: chrome.runtime.getURL(`workspace.html#/media/tasks/${briefTask.taskId}`) })}
                  onAsk={text => {
                    videoReply.begin(text);
                    requestAnimationFrame(() => {
                      textareaRef.current?.focus();
                      textareaRef.current?.scrollIntoView({block:"nearest"});
                    });
                  }}
                />
              : null}
            <details hidden={!!folded} className="chat-context-dock" data-testid="chat-context-dock">
              <summary>
                <span className={`chat-context-pulse is-${chatActivityTone(runtimeStatus, chatTurnState, mediaActivity)}`} aria-hidden="true" />
                <span className="chat-context-summary-copy">
                  <strong>{chatActivityLabel(runtimeStatus, chatTurnState, mediaActivity)}</strong>
                  <small>{mediaActivity.running
                    ? `${mediaWaitClock.authoritative ? "任务已用时" : "本页等待"} ${formatMediaWait(mediaWaitClock.seconds)}${lastProgressSeconds !== null && Number.isFinite(lastProgressSeconds) ? ` · 最近进展 ${lastProgressSeconds} 秒前` : ""}`
                    : pageContext?.title ?? (mediaSessionAdapterId ? "当前视频与连接详情" : "页面与连接详情")}</small>
                </span>
                <span className="chat-context-summary-action">详情</span>
              </summary>
              <div className="chat-context-dock-body">
            <section className="current-page-card" data-testid="current-page-context-card" aria-label="Current page context">
              <div className="current-page-copy">
                <span className="current-page-kicker">当前上下文</span>
                <strong title={pageContext?.title ?? undefined}>{pageContext?.title ?? "等待读取当前网页"}</strong>
                <span>{pageSubmitted ? submitStatus : pageContext ? "页面已读取；提问时会自动更新并提交上下文。" : "总结或提问时会自动读取当前页面。"}</span>
                {sessionSource ? (
                  <div className="current-page-source-return">
                    <button
                      className="ghost-button"
                      data-testid="return-to-source"
                      disabled={sourceReturnBusy}
                      onClick={() => void performSourceReturn()}
                      title="回到本会话绑定的来源页面（整页返回，不定位到具体段落）"
                      type="button"
                    >
                      {sourceReturnBusy ? "正在返回…" : "返回来源页"}
                    </button>
                    <small data-testid="return-to-source-status">
                      {sourceReturnOutcome ? sourceReturnStatusLabel(sourceReturnOutcome.status) : `来源：${sessionSource.domain || sessionSource.url}`}
                    </small>
                  </div>
                ) : null}
              </div>
              <div className="current-page-status">
                <span className={`context-state context-state-${pageContextState}`}>{pageStateLabel(pageContextState)}</span>
                <span>{pageContext?.domain ?? "host page"}</span>
              </div>
              <details className="current-page-advanced-actions">
                <summary>上下文诊断</summary>
                <div>
                  <button data-testid="read-current-page" disabled={runtimeStatus !== "online"} onClick={captureCurrentPage} type="button">重新读取</button>
                  <button data-testid="submit-page-context" disabled={runtimeStatus !== "online" || !pageContext} onClick={submitPageContext} type="button">重新提交</button>
                </div>
              </details>
            </section>
            {mediaSessionAdapterId ? (
              <>
                {mediaPolicyProvenance === "unverified_legacy" ? <p role="status">这是历史视频结果，生成时的授权版本无法核验；本次仅供查看，未重新采集或分析。</p> : null}
                {mediaAcquisitionFailure === "V3_MEDIA_SOURCE_POLICY_CONFLICT" && mediaPolicySwitchAuthority ? <section className="media-policy-switch" role="alert" data-testid="media-policy-switch">
                  <strong>此视频的旧结果使用不同的授权版本</strong>
                  <p>旧结果保留为历史，不会作为当前授权下的证据。确认后将重新分析当前视频。</p>
                  <button type="button" data-testid="media-policy-switch-confirm" disabled={mediaPolicySwitchBusy || !["active", "published"].includes(mediaPolicySwitchAuthority.state)} onClick={() => void confirmMediaPolicySwitch()}>{mediaPolicySwitchBusy ? "正在切换…" : mediaPolicySwitchAuthority.state === "active" ? "取消旧任务并重新分析" : "按当前授权重新分析"}</button>
                  {!["active", "published"].includes(mediaPolicySwitchAuthority.state) ? <small>旧任务尚未安全结束；请先处理本机服务或清理故障。</small> : null}
                </section> : null}
                <LocalRuntimeAccess
                  title="本机 Runtime 安全会话"
                  mode="automatic"
                  retrySignal={mediaRuntimeRetrySignal}
                  onChange={handleMediaRuntimeAccessChange}
                />
                {folded ? null : mediaTaskAuthority.projection ? <MediaTranscriptQuickCard
                  projection={mediaTaskAuthority.projection}
                  outlineTask={mediaOutlineTask}
                  outlineState={mediaOutlineState}
                  outlineError={mediaOutlineError}
                  actionState={mediaTaskActionState}
                  credentialBinding={mediaCredentialLease ? `${mediaCredentialLease.leaseId}:${mediaCredentialLease.envelopeId}` : undefined}
                  onOpenWorkspace={() => void chrome.tabs.create({
                    url: chrome.runtime.getURL(`workspace.html#/media/tasks/${mediaTaskAuthority.projection!.taskId}`)
                  })}
                  onRetryOutline={() => void materializeCurrentMediaTask(mediaTaskAuthority.projection!.taskId)}
                  onCancel={() => void cancelCurrentMediaTask()}
                  onRetry={() => void retryCurrentMediaTask()}
                /> : restoredOutlineTaskId && mediaOutlineTask?.projections?.outline ? <section className="media-transcript-quick-card" data-testid="media-restored-outline-card" data-task-id={restoredOutlineTaskId} aria-label="已恢复的视频大纲">
                  <div className="media-transcript-quick-heading"><div><span>当前视频任务</span><h3>视频内容已就绪</h3></div><button type="button" onClick={() => void chrome.tabs.create({ url: chrome.runtime.getURL(`workspace.html#/media/tasks/${restoredOutlineTaskId}`) })}>查看完整大纲</button></div>
                  <p>{mediaOutlineTask.projections.outline.title}</p><small>已恢复本机保存的媒体产物；历史转写临时任务已清理。</small>
                </section> : <MediaAcquisitionStatusCard
                  state={mediaActivity.state}
                  input={mediaAcquisitionInput}
                  failureCode={visibleMediaFailure ?? (restoredOutlineTaskId ? null : mediaTaskAuthority.error)}
                />}
              </>
            ) : null}
            <KnowledgeDraftCard
              draft={v3KnowledgeDraft}
              busy={v3KnowledgeBusy}
              error={v3KnowledgeError}
              canCreate={runtimeStatus === "online" && Boolean(pageContext)}
              onCreate={() => void createKnowledgeDraftFromPage()}
              onChange={setV3KnowledgeDraft}
              onSaveEdits={() => void persistKnowledgeDraft()}
              onCancel={() => void cancelKnowledgeDraft()}
              onConfirm={() => void confirmKnowledgeDraft()}
            />
              </div>
            </details>
            {mediaCaptureEligibility?.captureFallbackEligible ? <TrustedTabCaptureCard
              failures={mediaCaptureEligibility.failures}
              state={mediaCaptureState}
              error={mediaCaptureError}
              onStart={(event) => void startTrustedTabCapture(event)}
              onFinish={() => void stopTrustedTabCapture("completed")}
              onCancel={() => void cancelCurrentMediaTask()}
            /> : null}
            {localImportEntryEligible({
              captureFallbackEligible: mediaCaptureEligibility?.captureFallbackEligible === true,
              captureState: mediaCaptureState,
              acquisitionState: mediaActivity.state,
              hasProjection: hasPublishedMediaProjection(mediaTaskAuthority.projection),
              taskId: activeMediaTaskId,
              sourceIdentity: mediaAcquisitionSourceIdentity
            }) ? <LocalMediaImportCard
              eligible
              blockedReason="自动字幕与媒体获取均不可用，可以选择本地视频继续解析。"
              taskId={activeMediaTaskId ?? ""}
              sourceIdentity={mediaAcquisitionSourceIdentity ?? ""}
              client={localImportClient}
              generation={localImportSessionGeneration}
            /> : null}
            <div className="messages-frame">
              <div
                className="messages"
                aria-live="polite"
                ref={messagesRef}
                onScroll={(event) => {
                  const element = event.currentTarget;
                  followConversationRef.current = element.scrollHeight - element.scrollTop - element.clientHeight < 72;
                }}
              >
                {messageGroups.map((group) => {
                  if (group.kind === "single") return renderChatMessage(group.message);
                  return (
                    <div
                      className={`conversation-turn ${activeHighlightedTurnId === group.turnId ? "highlight" : ""}`}
                      data-turn-id={group.turnId}
                      id={turnDomId(group.turnId)}
                      key={group.turnId}
                    >
                      {group.messages.map((message) => renderChatMessage(message))}
                    </div>
                  );
                })}
                <VideoTurns turns={videoReply.turns} />
                {chatView.activeStatus ? <InlineStatusRow status={chatView.activeStatus} /> : null}
                {chatView.deferredNotice ? <DeferredCapabilityNotice notice={chatView.deferredNotice} /> : null}
              </div>
              <TurnNavigatorView
                turns={turnAnchors}
                visible={turnNavigatorVisible}
                open={turnNavigatorOpen}
                onToggle={() => setTurnNavigatorOpen((current) => !current)}
                onClose={() => setTurnNavigatorOpen(false)}
                onSelect={selectTurnFromNavigator}
              />
            </div>

          </section>
            <div className="composer-stack">
              {videoReply.quote ? <QuotedVideo text={videoReply.quote} onCancel={() => {
                videoReply.cancel();
                textareaRef.current?.focus();
              }} /> : <div
                className="toolbar panel-strip pill-strip"
                data-testid="native-action-strip"
                aria-label="Navia quick actions"
                tabIndex={0}
              >
                <button className="primary-quick-action" data-testid="summarize-page" disabled={!canStartChatAction} onClick={() => sendChat("总结当前页面")} type="button">总结当前页</button>
                <button data-testid="mindmap-page" disabled={!canStartChatAction} onClick={() => sendChat("生成当前页面的思维导图")} type="button">生成导图</button>
                <button data-testid="explain-selection" disabled={!canStartChatAction} onClick={() => sendChat("解释选中内容")} type="button">解释选区</button>
              </div>}

              <form
                className="chat-form composer-container"
                onSubmit={(event) => {
                  event.preventDefault();
                  void submitMessage();
                }}
              >
                <textarea
                  data-testid="chat-input"
                  ref={textareaRef}
                  value={composerText}
                  onChange={(event) => {
                    if (videoReply.quote) videoReply.edit(event.target.value);
                    else setInput(event.target.value);
                    event.currentTarget.style.height = "auto";
                    event.currentTarget.style.height = `${Math.min(event.currentTarget.scrollHeight, 160)}px`;
                  }}
                  onCompositionStart={() => setIsComposing(true)}
                  onCompositionEnd={() => setIsComposing(false)}
                  onKeyDown={handleInputKeyDown}
                  placeholder={runtimeStatus === "online" ? videoReply.quote ? "针对当前视频提问…" : "问点什么…" : "请先连接 Runtime。"}
                  rows={2}
                />
                <button data-testid="send-message" disabled={!canSubmitCurrentInput} title="Enter 发送，Shift+Enter 换行" type="submit">发送</button>
              </form>
            </div>
          </>
        ) : null}

        {activeView === "agent" ? (
          <section className="view-panel">
            <div className="panel-heading">
              <div>
                <h2>Agent</h2>
                <p className="muted">Agent 模式入口已预留，工具执行与长任务会在后续版本开放。</p>
              </div>
            </div>
            <div className="debug-grid">
              <div className="debug-card">
                <dt>Mode</dt>
                <dd>{modeState}</dd>
              </div>
              <div className="debug-card">
                <dt>Runtime</dt>
                <dd>{runtimeStatus}</dd>
              </div>
              <div className="debug-card">
                <dt>Profile</dt>
                <dd>{settings?.defaultProfile ?? "chat"}</dd>
              </div>
              <div className="debug-card">
                <dt>Tools</dt>
                <dd>disabled</dd>
              </div>
            </div>
            <div className="debug-log">
              <p className="muted">
                {runtimeStatus === "online"
                  ? "Agent 模式当前只做能力边界展示，不执行工具、不创建 AgentTask。你仍可继续使用 Chat 完成普通问答、页面总结、Mindmap 和解释选区。"
                  : "Agent 模式暂不可用。请先启动本地 Runtime；Chat 也会在 Runtime 恢复后继续可用。"}
              </p>
              <p className="muted">暂未开放：天气查询、实时搜索、Deep Research、PPT 生成、Code Task、本地文件和命令工具。</p>
            </div>
          </section>
        ) : null}

        {activeView === "knowledge" ? (
          <section className="view-panel knowledge-view-panel" data-testid="knowledge-view-panel" tabIndex={0}>
            <KnowledgeItemsPanel
              items={v3KnowledgeItems}
              selected={selectedV3KnowledgeItem}
              sort={v3KnowledgeSort}
              busy={v3KnowledgeBusy}
              error={v3KnowledgeError}
              onSort={(sort) => void refreshV3KnowledgeItems(sort)}
              onSelect={setSelectedV3KnowledgeItem}
              onChange={setSelectedV3KnowledgeItem}
              onSave={() => void persistV3KnowledgeItem()}
              onDelete={() => void removeV3KnowledgeItem()}
              onOpenSource={() => {
                const source = selectedV3KnowledgeItem?.sourceRefs[0];
                if (source?.url) void chrome.tabs.create({ url: source.timestampMs ? `${source.url}#t=${Math.floor(source.timestampMs / 1000)}` : source.url });
              }}
            />
          </section>
        ) : null}

        {activeView === "debug" ? (
          <section className="view-panel">
            <div className="panel-heading">
              <div>
                <h2>运行诊断</h2>
                <p className="muted">扩展 UX007.1 · 伴侣 {runtimeStatus === "online" ? document.documentElement.dataset.readingBuild ?? "未核对" : "未连接"}</p>
                {runtimeStatus === "online" && document.documentElement.dataset.readingBuild !== "UX007.1" &&
                  <p role="status">版本未对齐，请在任务结束后重启本机伴侣。</p>}
              </div>
              <button id="setup-runtime" className="ghost-button" onClick={checkRuntime} type="button">重连</button>
            </div>
            <div className="debug-grid">
              <div className="debug-card" data-testid="debug-runtime">
                <dt>Runtime</dt>
                <dd>{runtimeStatus}</dd>
              </div>
              <div className="debug-card">
                <dt>Session</dt>
                <dd>{sessionId ?? "未创建"}</dd>
              </div>
              <div className="debug-card" data-testid="debug-page-state">
                <dt>Page</dt>
                <dd>{pageContextState} · {pageContext?.title ?? "尚未读取"}</dd>
              </div>
              <div className="debug-card">
                <dt>Mode</dt>
                <dd>{modeState}</dd>
              </div>
              <div className="debug-card">
                <dt>Stream</dt>
                <dd>{streamStatus} · {chatTurnState}</dd>
              </div>
              <div className="debug-card" data-testid="debug-core-provider">
                <dt>Core Provider</dt>
                <dd>{formatCoreProvider(settings?.profiles?.chat?.coreProvider ?? settings?.chatProvider?.coreProvider ?? chatProviderDraft.coreProvider)}</dd>
              </div>
              <div className="debug-card" data-testid="debug-sidecar-health">
                <dt>Pi Sidecar</dt>
                <dd>{sidecarHealthLabel(sidecarHealth)}</dd>
              </div>
            </div>
            <div className="debug-log" data-testid="debug-log">
              <p className="muted">Runtime: {runtimeStatus}</p>
              <p className="muted">Stream: {streamStatus}</p>
              <p className="muted">Settings: {settingsStatus}</p>
              <p className="muted">{submitStatus}</p>
              <p className="muted">
                Provider test: {providerTestResult ? providerTestResult.message : "未执行"}
              </p>
              <p className="muted">
                Reconnect: {runtimeStatus === "checking" ? "checking" : runtimeStatus === "online" ? "online" : "offline"}
              </p>
              <p className="muted">
                Reconnect note: {runtimeStatus === "offline" ? "请启动本地 Runtime 后点击重连。" : runtimeStatus === "online" ? "Runtime 已连接。" : "正在检查 Runtime..."}
              </p>
              <p className="muted">
                Profile config: {settings?.profiles?.chat?.coreProvider && settings?.chatProvider?.coreProvider && settings.profiles.chat.coreProvider !== settings.chatProvider.coreProvider
                  ? `profiles.chat=${settings.profiles.chat.coreProvider} / chatProvider=${settings.chatProvider.coreProvider}`
                  : "profiles.chat 与 chatProvider 未发现冲突"}
              </p>
              <p className="muted">
                Provider/model: {getProviderById(settings, settings?.profiles?.chat?.llmProviderId ?? settings?.chatProvider?.llmProviderId)?.name ?? "未配置"} / {settings?.profiles?.chat?.model ?? settings?.chatProvider?.model ?? "未配置"}
              </p>
              <p className="muted">
                Pi Sidecar: {sidecarHealthLabel(sidecarHealth)}
              </p>
              <p className="muted">{settingsMessage}</p>
              <p className="muted">Raw events: {chatView.debugEvents.length}</p>
              <p className="muted">Reducer warnings: {chatView.debugWarnings.length}</p>
              <p className="muted">
                Settings diagnostic event: {settingsDiagnosticEvent ? JSON.stringify(settingsDiagnosticEvent) : "none"}
              </p>
            </div>
          </section>
        ) : null}

        {activeView === "settings" ? (
          <section className="view-panel">
            <div className="panel-heading panel-heading-tight">
              <div>
                <h2>{settingsSection === "chat" ? "模型设置" : "媒体与语音"}</h2>
                <p className="muted">{settingsSection === "chat" ? "按两步完成：先保存服务商凭据，再选择对话生效模型。" : "管理 B 站登录态、下载工具、画面理解与本地语音转写。"}</p>
              </div>
              <ThemeToggle />
            </div>
            <div className="settings-section-tabs" role="tablist" aria-label="设置分类">
              <button type="button" role="tab" aria-selected={settingsSection === "chat"} className={settingsSection === "chat" ? "active" : ""} onClick={() => setSettingsSection("chat")}>聊天模型</button>
              <button type="button" role="tab" aria-selected={settingsSection === "media"} className={settingsSection === "media" ? "active" : ""} onClick={() => setSettingsSection("media")}>媒体与语音</button>
            </div>
            {settingsSection === "media" ? <>
              <nav className="settings-quick-jump" aria-label="媒体设置快速跳转">
                <button type="button" onClick={() => document.getElementById("setup-portal")?.scrollIntoView({ behavior: "smooth", block: "start" })}>B站登录态</button>
                <button type="button" onClick={() => document.getElementById("setup-tools")?.scrollIntoView({ behavior: "smooth", block: "start" })}>下载工具</button>
                <button type="button" onClick={() => document.getElementById("setup-vision")?.scrollIntoView({ behavior: "smooth", block: "start" })}>画面模型</button>
                <button type="button" onClick={() => document.getElementById("setup-asr")?.scrollIntoView({ behavior: "smooth", block: "start" })}>本地语音</button>
              </nav>
              <div id="setup-portal" className="settings-step-card"><MediaPortalSettingsPanel runtimeStatus={runtimeStatus} onSettingsChange={(settings) => {
                mediaPortalSettingsEnabledRef.current = settings?.enabled === true;
                setMediaPortalSettings(settings);
              }} /></div>
              <div id="setup-tools" className="settings-step-card"><MediaDependencySettingsPanel runtimeStatus={runtimeStatus === "checking" ? "connecting" : runtimeStatus} transport={mediaDependencyTransport} /></div>
              {runtimeStatus === "online" && <div className="settings-step-card"><ReadingRoutes /></div>}
              <div id="setup-vision" className="settings-step-card"><VisionProviderSettingsPanel runtimeStatus={runtimeStatus} /></div>
              <div id="setup-asr" className="settings-step-card"><AsrModelSettingsPanel runtimeStatus={runtimeStatus} /></div>
            </> : (
            <div className="settings-steps-stack">
            <section id="setup-provider" className="settings-step-card" aria-labelledby="settings-step-1-title">
              <div className="settings-step-header">
                <span className="settings-step-badge">步骤 1</span>
                <div>
                  <h3 id="settings-step-1-title">服务商与凭据管理</h3>
                  <p className="muted">保存 API Key 到本机凭据库，不会自动切换当前对话模型。</p>
                </div>
              </div>
              <div className="settings-summary">
                <div>
                  <dt>当前 Provider</dt>
                  <dd>{getDefaultProvider(settings)?.name ?? "未配置"}</dd>
                </div>
                <div>
                  <dt>默认模型</dt>
                  <dd>{getDefaultProvider(settings)?.defaultModel ?? providerDraft.defaultModel}</dd>
                </div>
                <div>
                  <dt>API Key</dt>
                  <dd>{getProviderById(settings, managedProviderId)?.apiKeyMasked ?? "未配置"}</dd>
                </div>
                <div>
                  <dt>连接状态</dt>
                  <dd>{getProviderById(settings, managedProviderId)?.testStatus?.status ?? "untested"}</dd>
                </div>
              </div>
              <div className="settings-grid">
                <label>
                  <span>服务商</span>
                  <select
                    value={providerDraft.providerType}
                    onChange={(event) => {
                      const providerType = event.target.value as "" | keyof typeof LLM_PROVIDER_PRESETS;
                      const preset = providerType ? LLM_PROVIDER_PRESETS[providerType] : null;
                      setProviderDraft({
                        providerType,
                        displayName: preset?.displayName ?? "",
                        baseUrl: preset?.baseUrl ?? "",
                        apiKey: "",
                        defaultModel: preset?.models[0] ?? ""
                      });
                      setManagedProviderId(null);
                      setSettingsMessage(providerType ? "填写密钥只会保存配置，不会切换当前 Chat 模型。" : "请选择要配置的服务商。");
                    }}
                  >
                    <option value="">请选择服务商</option>
                    <option value="minimax">MiniMax</option>
                    <option value="deepseek">DeepSeek</option>
                  </select>
                </label>
                <label>
                  <span>显示名称</span>
                  <input
                    value={providerDraft.displayName}
                    onChange={(event) => setProviderDraft((current) => ({ ...current, displayName: event.target.value }))}
                    autoComplete="off"
                  />
                </label>
                <label>
                  <span>Base URL</span>
                  <input
                    value={providerDraft.baseUrl}
                    onChange={(event) => setProviderDraft((current) => ({ ...current, baseUrl: event.target.value }))}
                    autoComplete="off"
                  />
                </label>
                <label>
                  <span>API Key</span>
                  <input
                    type="password"
                    value={providerDraft.apiKey}
                    onChange={(event) => setProviderDraft((current) => ({ ...current, apiKey: event.target.value }))}
                    autoComplete="off"
                    placeholder="仅保存在本机；保存不会自动切换"
                  />
                </label>
                <div>
                  <span>默认模型</span>
                  <ModelPicker key={providerDraft.providerType + managedProviderId} source={providerDraft.providerType}
                    credentialId={managedProviderId ?? undefined} disabled={!providerDraft.providerType || settingsStatus === "saving"}
                    fallback={getProviderById(settings, managedProviderId ?? undefined)?.models ?? []}
                    value={providerDraft.defaultModel} onChange={defaultModel => setProviderDraft(current => ({...current, defaultModel}))} />
                </div>
              </div>
              <div className="quick-actions settings-actions">
                <button className="settings-btn-primary" disabled={runtimeStatus !== "online" || settingsStatus === "saving" || settingsStatus === "testing"} onClick={saveProvider} type="button">
                  保存 Provider
                </button>
                <button disabled={runtimeStatus !== "online" || settingsStatus === "saving" || settingsStatus === "testing"} onClick={() => void runProviderTest()} type="button">
                  测试连接
                </button>
                {providerDraft.providerType === "deepseek" && managedProviderId && (
                  <button type="button" disabled={runtimeStatus !== "online" || settingsStatus !== "idle"}
                    onClick={() => {
                      const saved = getProviderById(settings, managedProviderId);
                      if (saved && window.confirm(`向 DeepSeek 的 ${saved.defaultModel} 发送一次合成结构测试，可能计费。不发送视频内容。继续？`)) void runProviderTest(true);
                    }}>验证严格结构（可能计费）</button>
                )}
                <button className="settings-btn-danger" disabled={runtimeStatus !== "online" || settingsStatus === "saving" || !getProviderById(settings, managedProviderId ?? chatProviderDraft.llmProviderId)} onClick={removeProvider} type="button">
                  删除 Provider
                </button>
              </div>
            </section>

            <section className="settings-step-card" aria-labelledby="settings-step-2-title">
              <div className="settings-step-header">
                <span className="settings-step-badge">步骤 2</span>
                <div>
                  <h3 id="settings-step-2-title">当前对话生效模型（Chat Provider）</h3>
                  <p className="muted">选择聊天与视频结构化理解实际使用的引擎、服务商与模型。</p>
                </div>
              </div>
              <div className="settings-summary">
                <div>
                  <dt>Core</dt>
                  <dd>{formatCoreProvider(settings?.profiles?.chat?.coreProvider ?? settings?.chatProvider?.coreProvider ?? settings?.coreProvider ?? chatProviderDraft.coreProvider)}</dd>
                </div>
                <div>
                  <dt>Runtime 当前生效配置</dt>
                  <dd>
                    {getProviderById(settings, settings?.profiles?.chat?.llmProviderId ?? settings?.chatProvider?.llmProviderId)?.name ?? "未配置"} / {settings?.profiles?.chat?.model ?? settings?.chatProvider?.model ?? "未配置"}
                  </dd>
                </div>
              </div>
              <div className="settings-grid">
                <label>
                  <span>Core Provider</span>
                  <select
                    value={chatProviderDraft.coreProvider}
                    onChange={(event) => setChatProviderDraft((current) => ({ ...current, coreProvider: event.target.value as CoreProviderId }))}
                  >
                    {CORE_PROVIDERS.map((provider) => (
                      <option value={provider} key={provider}>{formatCoreProvider(provider)}</option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>LLM Provider</span>
                  <select
                    value={chatProviderDraft.llmProviderId ?? ""}
                    onChange={(event) => {
                      const provider = getProviderById(settings, event.target.value);
                      setChatProviderDraft((current) => ({
                        ...current,
                        llmProviderId: provider?.id,
                        model: provider?.defaultModel ?? current.model
                      }));
                    }}
                  >
                    <option value="">未配置</option>
                    {(settings?.providers ?? []).map((provider) => (
                      <option value={provider.id} key={provider.id}>{provider.name}</option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>聊天模型</span>
                  <select
                    disabled={!chatAccount}
                    value={chatProviderDraft.model ?? ""}
                    onChange={(event) => setChatProviderDraft((current) => ({ ...current, model: event.target.value }))}
                  >
                    {(chatAccount?.chatModels ?? chatAccount?.models ?? []).map((model) => (
                      <option value={model} key={model}>{model}</option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="quick-actions settings-actions">
                <button className="settings-btn-primary" disabled={runtimeStatus !== "online" || settingsStatus === "saving" || settingsStatus === "testing"} onClick={saveChatProvider} type="button">
                  保存 Chat Provider
                </button>
                <button disabled={runtimeStatus !== "online" || settingsStatus === "saving" || settingsStatus === "testing"} onClick={testChatProvider} type="button">
                  测试 Chat Provider
                </button>
              </div>
            </section>

            <details className="settings-diagnostics-drawer">
              <summary>高级状态与 Pi Sidecar 诊断</summary>
              <div className="settings-diagnostics-body">
                <div className="settings-summary">
                  <div>
                    <dt>草稿 Core</dt>
                    <dd>{formatCoreProvider(chatProviderDraft.coreProvider)}</dd>
                  </div>
                  <div>
                    <dt>草稿 Model</dt>
                    <dd>{getProviderById(settings, chatProviderDraft.llmProviderId)?.name ?? "未配置"} / {chatProviderDraft.model ?? "未配置"}</dd>
                  </div>
                </div>
                <div className="settings-summary" data-testid="settings-sidecar-health">
                  <div>
                    <dt>Pi Sidecar</dt>
                    <dd>{sidecarHealthLabel(sidecarHealth)}</dd>
                  </div>
                  <div>
                    <dt>PiAgent 下一步</dt>
                    <dd>{sidecarNextStepText(sidecarHealth)}</dd>
                  </div>
                </div>
              </div>
            </details>

            <div className="settings-feedback" role="status" aria-live="polite">
              <p className="muted settings-feedback-message">{settingsMessage}</p>
              {providerTestResult ? (
                <p className="muted settings-feedback-submessage">
                  Provider test: {providerTestResult.message}
                </p>
              ) : null}
            </div>
            </div>
            )}
          </section>
        ) : null}
      </section>

      <aside className="tool-rail" aria-label="Side tools">
        <button
          className={`tool-button ${activeView === "chat" ? "active" : ""}`}
          data-testid="nav-chat-tab"
          type="button"
          aria-current={activeView === "chat" ? "true" : undefined}
          onClick={() => syncView("chat")}
          title="伴读与对话"
        >
          <span className="tool-glyph" aria-hidden="true">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
          </span>
          <span className="tool-label">伴读</span>
        </button>
        <button
          className={`tool-button ${activeView === "knowledge" ? "active" : ""}`}
          data-testid="nav-knowledge-tab"
          type="button"
          aria-current={activeView === "knowledge" ? "true" : undefined}
          onClick={() => syncView("knowledge")}
          title="本地知识条目"
        >
          <span className="tool-glyph" aria-hidden="true">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
          </span>
          <span className="tool-label">知识</span>
        </button>
        {showDevelopmentNavigation ? <button
          className={`tool-button ${activeView === "agent" ? "active" : ""}`}
          data-testid="nav-agent-tab"
          type="button"
          aria-current={activeView === "agent" ? "true" : undefined}
          onClick={() => syncView("agent")}
          title="Agent 模式"
        >
          <span className="tool-glyph" aria-hidden="true">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="10" rx="2"/><circle cx="12" cy="5" r="2"/><path d="M12 7v4"/></svg>
          </span>
          <span className="tool-label">Agent</span>
        </button> : null}
        {showDevelopmentNavigation ? <button
          className={`tool-button ${activeView === "debug" ? "active" : ""}`}
          data-testid="nav-debug-tab"
          type="button"
          aria-current={activeView === "debug" ? "true" : undefined}
          onClick={() => syncView("debug")}
          title="运行诊断"
        >
          <span className="tool-glyph" aria-hidden="true">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/></svg>
          </span>
          <span className="tool-label">诊断</span>
        </button> : null}
        <button
          className={`tool-button ${activeView === "settings" ? "active" : ""}`}
          data-testid="nav-settings-tab"
          type="button"
          aria-current={activeView === "settings" ? "true" : undefined}
          onClick={() => syncView("settings")}
          title="设置"
        >
          <span className="tool-glyph" aria-hidden="true">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
          </span>
          <span className="tool-label">设置</span>
        </button>
      </aside>
    </main>
  );
}

function pageStateLabel(state: PageContextState): string {
  if (state === "captured") return "已解析";
  if (state === "capturing") return "解析中";
  if (state === "capture_ready") return "可读取";
  if (state === "stale") return "需刷新";
  if (state === "unsupported") return "不支持";
  if (state === "failed") return "失败";
  return "未解析";
}
function sourceReturnStatusLabel(status: SourceReturnStatus): string {
  if (status === "returned_to_existing_source_tab") return "已返回来源页。";
  if (status === "reopened_bound_source_tab") return "来源标签页已关闭，已在新标签页打开来源。";
  if (status === "refused_source_url_invalid") return "该会话的来源不是合法网页地址，无法返回。";
  if (status === "refused_source_not_bound") return "此会话没有绑定来源页面。";
  return "返回来源失败。";
}


function renderChatMessage(message: ChatMessageView): React.ReactNode {
  if (message.role === "user") return <UserMessage message={message} key={message.id} />;
  if (message.role === "assistant") return <AssistantMessage message={message} key={message.id} />;
  return (
    <article className={`message system ${message.kind}`} key={message.id}>
      <pre>{message.text}</pre>
    </article>
  );
}

function turnDomId(turnId: string): string {
  return `conversation-turn-${turnId.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
}

type E2ECommand =
  | { action: "snapshot" }
  | { action: "panel_identity" }
  | { action: "check_runtime" }
  | { action: "new_session" }
  | { action: "view"; view: SideView }
  | { action: "capture" }
  | { action: "submit" }
  | { action: "summarize" }
  | { action: "question"; message?: string }
  | { action: "mindmap" }
  | { action: "source_cards_snapshot" }
  | { action: "jumpback_source_card"; index?: number }
  | { action: "return_to_source" }
  | { action: "t01_dom"; operation: "click" | "fill" | "text" | "count"; testId: string; value?: string }
  | { action: "t01_secret_scan"; secret: string };

type E2EHandlers = {
  checkRuntime?: () => Promise<boolean>;
  newSession?: () => Promise<ChatSession | null>;
  captureCurrentPage?: () => Promise<void>;
  submitPageContext?: () => Promise<void>;
  sendChat?: (message: string, retriedAfterCapture?: boolean) => Promise<void>;
  syncView?: (nextView: SideView) => void;
};

function isE2ECommandMessage(value: unknown): value is { type: string; commandId: string; command: unknown } {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return record.type === "navia.e2e.command" && typeof record.commandId === "string";
}

function isE2ECommand(value: unknown): value is E2ECommand {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  const action = record.action;
  if (action === "view") {
    return record.view === "chat" || record.view === "agent" || record.view === "debug" || record.view === "settings";
  }
  if (action === "t01_dom") {
    return (
      (record.operation === "click" || record.operation === "fill" || record.operation === "text" || record.operation === "count") &&
      typeof record.testId === "string" &&
      (record.value === undefined || typeof record.value === "string")
    );
  }
  if (action === "t01_secret_scan") return typeof record.secret === "string" && record.secret.length >= 32;
  return (
    action === "snapshot" ||
    action === "panel_identity" ||
    action === "check_runtime" ||
    action === "new_session" ||
    action === "capture" ||
    action === "submit" ||
    action === "summarize" ||
    action === "question" ||
    action === "mindmap" ||
    action === "source_cards_snapshot" ||
    action === "return_to_source" ||
    (action === "jumpback_source_card" && (record.index === undefined || typeof record.index === "number"))
  );
}

const T01_E2E_TEST_IDS = new Set([
  "navia-sidepanel-root",
  "read-current-page",
  "current-page-context-card",
  "nav-knowledge-tab",
  "local-runtime-token-input",
  "local-runtime-connect",
  "local-runtime-disconnect",
  "local-runtime-status",
  "local-runtime-error",
  "save-current-source",
  "quick-source-identity",
  "open-workspace",
  "view-source",
  "media-companion-launch",
  "media-companion-enable",
  "media-companion-retry",
  "media-connection-settings",
  "media-consent-card",
  "media-consent-authorize",
  "media-consent-refresh",
  "media-consent-revoke",
  "media-credential-card",
  "media-credential-start",
  "media-credential-status",
  "media-credential-ready"
]);

function executeT01DomCommand(command: Extract<E2ECommand, { action: "t01_dom" }>): Record<string, unknown> {
  if (!T01_E2E_TEST_IDS.has(command.testId)) throw new Error(`T01 testid is not allowed: ${command.testId}`);
  const elements = Array.from(document.querySelectorAll<HTMLElement>(`[data-testid="${CSS.escape(command.testId)}"]`));
  if (command.operation === "count") return { action: command.action, operation: command.operation, testId: command.testId, count: elements.length };
  const element = elements[0];
  if (!element) throw new Error(`T01 DOM element not found: ${command.testId}`);
  if (command.operation === "click") {
    element.click();
    return { action: command.action, operation: command.operation, testId: command.testId };
  }
  if (command.operation === "text") {
    return { action: command.action, operation: command.operation, testId: command.testId, text: element.textContent ?? "" };
  }
  if (!(element instanceof HTMLInputElement) || command.testId !== "local-runtime-token-input") {
    throw new Error(`T01 fill is not allowed for: ${command.testId}`);
  }
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  if (!setter) throw new Error("Native input value setter is unavailable.");
  setter.call(element, command.value ?? "");
  element.dispatchEvent(new Event("input", { bubbles: true }));
  element.dispatchEvent(new Event("change", { bubbles: true }));
  return { action: command.action, operation: command.operation, testId: command.testId };
}

async function inspectT01SecretExposure(secret: string): Promise<Record<string, unknown>> {
  const storage: Record<string, unknown> = {};
  for (const area of ["local", "session", "sync"] as const) {
    try { storage[area] = await chrome.storage[area].get(null); }
    catch { storage[area] = null; }
  }
  let databases: Array<{ name?: string; version?: number }> = [];
  try { databases = await indexedDB.databases(); } catch { databases = []; }
  const input = document.querySelector<HTMLInputElement>("[data-testid='local-runtime-token-input']");
  return {
    action: "t01_secret_scan",
    urlContains: location.href.includes(secret),
    referrerContains: document.referrer.includes(secret),
    localStorageContains: JSON.stringify({ ...localStorage }).includes(secret),
    sessionStorageContains: JSON.stringify({ ...sessionStorage }).includes(secret),
    chromeStorageContains: JSON.stringify(storage).includes(secret),
    indexedDbContains: JSON.stringify(databases).includes(secret),
    bodyTextContains: (document.body.innerText || "").includes(secret),
    inputValueEmpty: !input || input.value === ""
  };
}

function sourceCardsSnapshot(): Array<{ index: number; testId: string | null; nodeId: string; sourceRefIds: string[]; label: string; excerpt: string }> {
  const scope = latestMindmapScope();
  return Array.from(scope.querySelectorAll<HTMLButtonElement>("[data-testid^='mindmap-source-card-']")).map((button, index) => {
    const label = button.querySelector("span")?.textContent?.trim() ?? button.textContent?.trim() ?? "";
    const excerpt = button.querySelector("small")?.textContent?.trim() ?? "";
    return {
      index,
      testId: button.getAttribute("data-testid"),
      nodeId: button.dataset.nodeId ?? "",
      sourceRefIds: (button.dataset.sourceRefIds ?? "").split(",").map((item) => item.trim()).filter(Boolean),
      label,
      excerpt
    };
  });
}

function evidenceCardLabelsSnapshot(scope: ParentNode): string[] {
  return Array.from(scope.querySelectorAll<HTMLButtonElement>("[data-testid^='evidence-card-node-']"))
    .map((button) => button.querySelector("strong")?.textContent?.replace(/\s+/g, " ").trim() ?? "")
    .filter(Boolean)
    .slice(0, 20);
}

function sourceEvidenceSnapshot(): { visible: boolean; text: string } {
  const scope = latestMindmapScope();
  const element = Array.from(scope.querySelectorAll<HTMLElement>("[data-testid='mindmap-source-evidence']")).at(-1) ?? null;
  if (!element) return { visible: false, text: "" };
  const rect = element.getBoundingClientRect();
  const style = window.getComputedStyle(element);
  const visible =
    rect.width > 0 &&
    rect.height > 0 &&
    style.display !== "none" &&
    style.visibility !== "hidden" &&
    Number(style.opacity || "1") > 0;
  return {
    visible,
    text: element.textContent?.replace(/\s+/g, " ").trim() ?? ""
  };
}

function readingMapSnapshot(): { visible: boolean; navCount: number; detailText: string } {
  const scope = latestEvidenceCardScope();
  const map = scope.querySelector<HTMLElement>("[data-testid='reading-map']");
  const nav = scope.querySelector<HTMLElement>("[data-testid='reading-map-nav']");
  const detail = scope.querySelector<HTMLElement>("[data-testid='reading-map-detail']");
  if (!map) return { visible: false, navCount: 0, detailText: "" };
  const rect = map.getBoundingClientRect();
  const style = window.getComputedStyle(map);
  return {
    visible: rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden" && Number(style.opacity || "1") > 0,
    navCount: nav ? nav.querySelectorAll("[data-testid^='reading-map-nav-']").length : 0,
    detailText: detail?.textContent?.replace(/\s+/g, " ").trim() ?? ""
  };
}

function panelIdentitySnapshot(): Record<string, unknown> {
  const root = document.querySelector<HTMLElement>("[data-testid='navia-sidepanel-root']");
  const scope = latestEvidenceCardScope();
  const evidenceCardCount = scope.querySelectorAll("[data-testid^='evidence-card-node-']").length;
  const evidenceCardLabels = evidenceCardLabelsSnapshot(scope);
  const readingMap = readingMapSnapshot();
  const sourceEvidence = sourceEvidenceSnapshot();
  const bodyText = scope.textContent?.replace(/\s+/g, " ").trim() ?? "";
  return {
    locationHref: window.location.href,
    title: document.title,
    viewport: {
      width: window.innerWidth,
      height: window.innerHeight
    },
    hasNaviaRoot: Boolean(root),
    naviaRootVisible: Boolean(root && root.getBoundingClientRect().width > 0 && root.getBoundingClientRect().height > 0),
    evidenceCardCount,
    evidenceCardLabels,
    containsEvidenceCardMindmap: evidenceCardCount > 0,
    containsReadingMap: readingMap.visible,
    readingMapNavCount: readingMap.navCount,
    readingMapDetailText: readingMap.detailText,
    containsSourcePanel: Boolean(document.querySelector("[data-testid='mindmap-source-panel']")),
    sourceEvidenceVisible: sourceEvidence.visible,
    sourceEvidenceText: sourceEvidence.text,
    visibleTextSample: bodyText.slice(0, 320)
  };
}

async function jumpbackSourceCard(index: number): Promise<Record<string, unknown>> {
  const scope = latestMindmapScope();
  const cards = Array.from(scope.querySelectorAll<HTMLButtonElement>("[data-testid^='mindmap-source-card-']"));
  const card = cards[index];
  if (!card) {
    throw new Error(`Mindmap source card not found at index ${index}.`);
  }
  card.click();
  const startedAt = Date.now();
  let evidenceText = "";
  while (Date.now() - startedAt < 10_000) {
    evidenceText = sourceEvidenceSnapshot().text;
    if (evidenceText.includes("已定位并高亮来源") || evidenceText.includes("未能定位到原文位置")) {
      break;
    }
    await new Promise((resolve) => window.setTimeout(resolve, 150));
  }
  return {
    action: "jumpback_source_card",
    index,
    sourceCards: sourceCardsSnapshot(),
    evidenceText,
    sourceEvidenceVisible: sourceEvidenceSnapshot().visible,
    status: evidenceText.includes("已定位并高亮来源") ? "highlighted" : evidenceText.includes("未能定位到原文位置") ? "fallback_shown" : "blocked"
  };
}

function latestMindmapScope(): ParentNode {
  const panels = Array.from(document.querySelectorAll<HTMLElement>("[data-testid='mindmap-source-panel']"));
  return panels.at(-1) ?? document;
}

function latestEvidenceCardScope(): ParentNode {
  const mindmaps = Array.from(document.querySelectorAll<HTMLElement>("[data-testid='evidence-card-mindmap']"));
  const latest = mindmaps.at(-1) ?? null;
  return latest?.closest(".artifact-inline-card") ?? latest ?? document;
}

function isTerminalChatProviderTestStatus(status: ChatProviderTestStatus): boolean {
  return (
    status === "tool_boundary" ||
    status === "provider_error" ||
    status === "pi_rpc_no_text" ||
    status === "pi_normalizer_no_delta" ||
    status === "provider_auth_failed" ||
    status === "piagent_provider_config_missing"
  );
}

class PageUnsupportedError extends Error {}

async function readCurrentPageContext(): Promise<ExtractedPageContext> {
  const tab = await resolveReadableTab();
  if (!tab.id || !tab.url) {
    throw new Error("无法定位当前标签页。");
  }
  if (!/^https?:|^file:/.test(tab.url)) {
    throw new PageUnsupportedError("当前页面无法读取，但你仍可以普通聊天。");
  }

  let context: ExtractedPageContext | null = null;
  try {
    const response = await chrome.tabs.sendMessage(tab.id, { type: "navia.extractPageContext" });
    if (response?.ok) context = response.context;
  } catch {
    context = null;
  }

  if (!context) {
    const [result] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractPageContextInTab
    });
    context = result?.result as ExtractedPageContext | null;
  }

  if (!context) {
    throw new Error("页面未返回上下文。");
  }
  return context;
}

async function resolveReadableTab(): Promise<chrome.tabs.Tab> {
  const e2eTabId = getE2ETabId();
  if (e2eTabId && /^\d+$/.test(e2eTabId)) {
    const tab = await chrome.tabs.get(Number(e2eTabId));
    if (tab?.id) return tab;
  }
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

function createClientTurnId(): string {
  return `turn_ui_${crypto.randomUUID().replaceAll("-", "")}`;
}

function syntheticEvent(type: string, turnId: string, data: Record<string, unknown>): AgentEvent {
  return {
    event_id: `evt_ui_${crypto.randomUUID().replaceAll("-", "")}`,
    session_id: "sess_ui",
    turn_id: turnId,
    type,
    data
  };
}

function extractPageContextInTab(): ExtractedPageContext {
  const normalizeText = (text: string) => text.replace(/\s+/g, " ").trim();
  const cssEscape = (value: string) => value.replace(/[^a-zA-Z0-9_-]/g, "\\$&");
  const cssPath = (node: Element): string => {
    const parts: string[] = [];
    let current: Element | null = node;
    while (current && current.nodeType === Node.ELEMENT_NODE && parts.length < 5) {
      let part = current.tagName.toLowerCase();
      if (current.id) {
        part += `#${cssEscape(current.id)}`;
        parts.unshift(part);
        break;
      }
      const className = String(current.getAttribute("class") || "")
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((item) => `.${cssEscape(item)}`)
        .join("");
      part += className;
      const parent = current.parentElement;
      if (parent) {
        const siblings = Array.from(parent.children).filter((item) => item.tagName === current?.tagName);
        if (siblings.length > 1) part += `:nth-of-type(${siblings.indexOf(current) + 1})`;
      }
      parts.unshift(part);
      current = current.parentElement;
    }
    return parts.join(" > ");
  };
  const pageStateHints = (text: string, title: string, href: string) => {
    const haystack = `${title} ${href} ${text.slice(0, 1200)}`.toLowerCase();
    const hints: string[] = [];
    if (/请先登录|扫码登录|登录后.{0,12}(查看|继续|评论|发布)|需要登录|未登录|sign in to|login to|please log in/.test(haystack)) {
      hints.push("auth_gated");
    }
    if (/验证码|安全验证|滑动验证|人机验证|verify you are human|verification required|captcha/.test(haystack)) {
      hints.push("verification_gated");
    }
    if (/404|not found|页面不见了|无法浏览|isn'?t available/.test(haystack)) hints.push("not_found");
    if (/弹幕|倍速|字幕|播放|video|bilibili|小红书|red/.test(haystack)) hints.push("media_dom_limited");
    return Array.from(new Set(hints));
  };
  const classifyLink = (href: string, text: string) => {
    const lowered = `${href} ${text}`.toLowerCase();
    if (/video|bvid|直播|play|watch/.test(lowered)) return "media_link";
    if (/explore|note|item|post|article|shtml|read/.test(lowered)) return "content_link";
    if (/login|passport|account|signin/.test(lowered)) return "auth_link";
    return "link";
  };
  const classifyBlock = (node: HTMLElement, text: string) => {
    const marker = `${node.tagName} ${node.className || ""} ${node.getAttribute("role") || ""} ${text.slice(0, 160)}`.toLowerCase();
    if (/login|验证码|扫码|sign in/.test(marker)) return "auth_block";
    if (/404|not found|页面不见了|无法浏览/.test(marker)) return "not_found_block";
    if (/video|bvid|弹幕|播放|字幕|倍速/.test(marker)) return "media_block";
    if (/card|item|feed|note|li/.test(marker)) return "feed_card";
    return "content_block";
  };
  const url = window.location.href;
  const parsedUrl = new URL(url);
  const headings = Array.from(document.querySelectorAll("h1,h2,h3"))
    .slice(0, 80)
    .map((node) => ({
      level: Number(node.tagName.slice(1)),
      text: normalizeText(node.textContent ?? "")
    }))
    .filter((heading) => heading.text.length > 0);
  const selection = document.getSelection()?.toString();
  const body = document.body;
  const rawVisibleText = body ? body.innerText || body.textContent || "" : "";
  const visibleText = normalizeText(rawVisibleText);
  const meta = Array.from(document.querySelectorAll<HTMLMetaElement>("meta[name], meta[property]"))
    .map((node) => ({
      name: normalizeText(node.getAttribute("name") || node.getAttribute("property") || ""),
      content: normalizeText(node.getAttribute("content") || "")
    }))
    .filter((item) => item.name && item.content)
    .slice(0, 40);
  const canonical = document.querySelector<HTMLLinkElement>("link[rel='canonical']");
  if (canonical?.href) meta.push({ name: "canonical", content: canonical.href });
  const linkKeys = new Set<string>();
  const links = Array.from(document.querySelectorAll<HTMLAnchorElement>("a[href]"))
    .map((node) => ({
      text: normalizeText(node.textContent || node.getAttribute("aria-label") || node.getAttribute("title") || ""),
      href: node.href,
      selector: cssPath(node),
      role: classifyLink(node.href, node.textContent || "")
    }))
    .filter((item) => item.text.length >= 2 && item.href)
    .filter((item) => {
      const key = `${item.text.slice(0, 80)}|${item.href.replace(/#.*$/, "")}`;
      if (linkKeys.has(key)) return false;
      linkKeys.add(key);
      return true;
    })
    .slice(0, 160);
  const blockKeys = new Set<string>();
  const blocks = Array.from(
    document.querySelectorAll<HTMLElement>("article,[role='article'],main section,li,[class*='card'],[class*='item'],[class*='video'],[class*='note'],[class*='feed']")
  )
    .map((node) => {
      const text = normalizeText(node.innerText || node.textContent || "");
      const firstLink = node.querySelector<HTMLAnchorElement>("a[href]");
      return {
        text: text.slice(0, 520),
        selector: cssPath(node),
        href: firstLink?.href,
        role: classifyBlock(node, text)
      };
    })
    .filter((item) => item.text.length >= 16 && item.text.length <= 900)
    .filter((item) => {
      const key = item.text.slice(0, 120);
      if (blockKeys.has(key)) return false;
      blockKeys.add(key);
      return true;
    })
    .slice(0, 120);

  return {
    url,
    title: document.title || parsedUrl.hostname,
    domain: parsedUrl.hostname,
    captured_at: new Date().toISOString(),
    headings,
    selected_text: selection ? normalizeText(selection) : undefined,
    visible_text: visibleText.slice(0, 24000),
    cleaned_text: visibleText.slice(0, 24000),
    dom_signals: {
      meta,
      links,
      blocks,
      pageStateHints: pageStateHints(visibleText, document.title, url)
    }
  };
}

function getDefaultProvider(settings: MercurySettings | null): LLMProviderConfig | null {
  const providers = settings?.providers ?? [];
  return providers.find((provider) => provider.id === settings?.defaultProviderId) ?? null;
}

function getProviderById(settings: MercurySettings | null, providerId: string | null | undefined): LLMProviderConfig | null {
  if (!providerId) return null;
  return (settings?.providers ?? []).find((provider) => provider.id === providerId) ?? null;
}

function formatCoreProvider(provider: CoreProviderId | string | null | undefined): string {
  if (provider === "piagent") return "PiAgent Core";
  if (provider === "llm_direct") return "LLM Direct";
  if (provider === "mock") return "Mock";
  if (provider === "custom") return "Custom";
  return "未配置";
}

function sidecarHealthLabel(health: PiSidecarHealth | null): string {
  if (!health) return "未检查";
  if (health.status === "ok") return "ok · reachable";
  return `${health.code ?? "piagent_sidecar_unavailable"} · recoverable`;
}

function sidecarNextStepText(health: PiSidecarHealth | null): string {
  if (!health) return "打开 Settings / Debug 或发送 PiAgent 消息时检查。";
  if (health.status === "ok") return "PiAgent Sidecar 可用。";
  return (health.nextSteps ?? ["启动 Pi Sidecar", "检查模型服务与 model", "或手动切换到 LLM Direct"]).join(" / ");
}

async function getActiveTabUrl(): Promise<string | null> {
  try {
    const e2eTabId = getE2ETabId();
    if (e2eTabId && /^\d+$/.test(e2eTabId)) {
      const tab = await chrome.tabs.get(Number(e2eTabId));
      return typeof tab?.url === "string" ? tab.url : null;
    }
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    return typeof tab?.url === "string" ? tab.url : null;
  } catch {
    return null;
  }
}

function getE2ETabId(): string | null {
  if (!__NAVIA_E2E_BRIDGE__) return null;
  return new URLSearchParams(window.location.search).get("naviaE2ETabId");
}

class ChatProviderTestTerminalError extends Error {}
class ChatProviderTestTimeoutError extends Error {}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => reject(new ChatProviderTestTimeoutError("Chat Provider test timeout.")), timeoutMs);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

function isSamePageUrl(restoredUrl: string, currentUrl: string): boolean {
  try {
    const restored = new URL(restoredUrl);
    const current = new URL(currentUrl);
    restored.hash = "";
    current.hash = "";
    return restored.toString() === current.toString();
  } catch {
    return restoredUrl === currentUrl;
  }
}


if (window.parent !== window && new URLSearchParams(location.search).get("naviaInPage") === "1") {
  let mode = "auto";
  try {
    const saved = localStorage.getItem("navia.mist");
    if (saved === "glass" || saved === "solid") mode = saved;
  } catch { /* use the system preference */ }
  document.documentElement.dataset.naviaMist = mode;
}
createRoot(document.getElementById("root")!).render(<LaunchGate><App /></LaunchGate>);
