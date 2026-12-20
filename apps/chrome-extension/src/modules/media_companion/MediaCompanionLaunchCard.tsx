import type { LocalRuntimeAccessState } from "../knowledge_workspace/LocalRuntimeAccess";
import type { MediaAcquisitionUiState } from "./acquisition";
import type { MediaConsentScopeItem } from "./MediaConsentCard";
import type { MediaCredentialLeaseUiState } from "./MediaCredentialLeaseCard";
import type { MediaConsentPolicyRecord, PortalSessionCapability } from "./session/contracts";
import { isExactStageAObservation, type StageAObservation } from "./session/StageAOrchestrator";

export type MediaCompanionLaunchCardProps = {
  portalLabel: string;
  policy: MediaConsentPolicyRecord | null;
  capability: PortalSessionCapability | null;
  scopes: readonly MediaConsentScopeItem[];
  sessionBusy: boolean;
  sessionError: string | null;
  runtimeStatus: LocalRuntimeAccessState;
  runtimeError: string | null;
  credentialState: MediaCredentialLeaseUiState;
  credentialError: string | null;
  acquisitionState: MediaAcquisitionUiState;
  acquisitionError: string | null;
  persistentSessionEnabled?: boolean;
  /**
   * GC-B6T: the EXACT, privacy-safe observation of the Stage A owner.
   *
   * It is published verbatim and it is only published when it satisfies the
   * EXACT key set and the allowlisted enums of the owner: a malformed
   * observation is never published.
   */
  stageAObservation?: StageAObservation | null;
  onEnable: () => void;
  onRetry: () => void;
  onRevoke: () => void;
  onOpenWorkspace?: () => void;
};

export function friendlyFailure(code: string | null) {
  if (!code) return null;
  if (code === "V3_MEDIA_PLATFORM_REJECTED") return "视频平台拒绝了本次获取。请确认当前账号能播放该视频，并在媒体与语音设置中检查登录状态。";
  if (code.includes("DEPENDENCY")) return "本机依赖未就绪，请在媒体与语音设置中检查下载工具。";
  if (code.includes("TRANSCRIPT_MODEL")) return "语音模型未就绪，请在媒体与语音设置中检查本地模型。";
  if (code === "V3_MEDIA_POLICY_NOT_GRANTED") return "授权状态已变化，请重新启用当前视频伴读。";
  if (code === "V3_MEDIA_SESSION_COOKIE_MISSING") return "未检测到可用的 B站登录会话，请先在当前浏览器登录 B站。";
  if (code === "V3_MEDIA_PAGE_CONTEXT_UNAVAILABLE") return "暂时无法读取当前视频页。请确认视频已打开，然后重试。";
  if (code === "V3_MEDIA_TEMP_FILE_MODE_INVALID") {
    return "本机媒体临时目录不满足私有权限要求，请重启 Navia 本机伴侣后重试。";
  }
  if (code === "V3_COMPANION_NOT_CONFIGURED" || code === "V3_COMPANION_ORIGIN_MISMATCH") {
    return "本机伴侣与当前 Navia 版本未绑定，请重新运行桌面的 Navia 启动图标。";
  }
  if (code.includes("fetch") || code.includes("offline") || code.includes("未启动")) {
    return "Navia 本机伴侣未启动，请先运行桌面的 Navia 启动图标。";
  }
  return "当前视频准备失败，可以重新尝试；诊断信息已保留在下方设置中。";
}

function launchStatus(props: MediaCompanionLaunchCardProps) {
  if (!props.policy || props.sessionBusy) return { label: "正在检查", detail: "正在读取当前页面与授权状态。", tone: "neutral" };
  if (props.policy.status !== "granted") return { label: "首次启用", detail: "一次授权后，Navia 会自动连接本机伴侣并分析当前视频。", tone: "action" };
  if (props.runtimeStatus === "connecting") return { label: "正在连接", detail: "正在自动连接 Navia 本机伴侣。", tone: "progress" };
  if (props.runtimeStatus !== "connected") return { label: "需要本机伴侣", detail: friendlyFailure(props.runtimeError) ?? "请先启动 Navia 本机伴侣。", tone: "error" };
  if (props.sessionError === "V3_MEDIA_PAGE_CONTEXT_UNAVAILABLE") return { label: "当前视频未就绪", detail: friendlyFailure(props.sessionError), tone: "error" };
  if (props.credentialState === "failed") return { label: "准备失败", detail: friendlyFailure(props.sessionError ?? props.credentialError), tone: "error" };
  if (props.acquisitionState === "failed" || props.acquisitionState === "blocked") return { label: "分析受阻", detail: friendlyFailure(props.acquisitionError), tone: "error" };
  if (props.acquisitionState === "succeeded") return { label: "视频已就绪", detail: "当前视频内容已准备完成，可以继续伴读和提问。", tone: "success" };
  if (props.acquisitionState === "awaiting_capture") return { label: "当前输入不可用", detail: "字幕和本机媒体获取均失败。浏览器音频采集仍为实验能力，本版本不会自动启动。", tone: "error" };
  if (props.credentialState === "establishing" || props.acquisitionState !== "idle") return { label: "正在分析", detail: "已自动建立安全会话，正在准备字幕与本地媒体。", tone: "progress" };
  if (!props.persistentSessionEnabled && props.capability === null) return { label: "正在检查", detail: "正在确认当前浏览器中的 B站会话。", tone: "neutral" };
  if (!props.persistentSessionEnabled && props.capability && props.capability.status !== "available") return { label: "需要登录会话", detail: friendlyFailure(props.capability.failureCode), tone: "error" };
  return { label: "正在准备", detail: "授权有效，Navia 将自动开始分析当前视频。", tone: "progress" };
}

export function MediaCompanionLaunchCard(props: MediaCompanionLaunchCardProps) {
  const status = launchStatus(props);
  const granted = props.policy?.status === "granted";
  const failed = props.runtimeStatus === "offline"
    || props.runtimeStatus === "authentication_required"
    || props.sessionError === "V3_MEDIA_PAGE_CONTEXT_UNAVAILABLE"
    || props.credentialState === "failed"
    || props.acquisitionState === "failed"
    || props.acquisitionState === "blocked"
    || (!props.persistentSessionEnabled && props.capability !== null && props.capability.status !== "available");
  const technicalError = props.sessionError ?? props.runtimeError ?? props.credentialError ?? props.acquisitionError;

  // GC-B6M: the MACHINE-READABLE state of the product.
  //
  // The attributes carry the product's OWN state enums and nothing else:
  // no title, no URL, no response body, no Cookie and no token. The
  // acceptance harness observes them instead of inferring a permission from
  // a click.
  const isCompactSuccess = granted && status.tone === "success" && !failed;
  return <section
    className={`media-launch-card is-${status.tone}${isCompactSuccess ? " is-compact" : ""}`}
    data-testid="media-companion-launch"
    aria-labelledby="media-launch-title"
    data-media-policy-status={props.policy?.status ?? "absent"}
    data-media-capability-status={props.capability?.status ?? "absent"}
    data-media-runtime-status={props.runtimeStatus ?? "absent"}
    data-media-credential-state={props.credentialState ?? "absent"}
    data-media-acquisition-state={props.acquisitionState ?? "absent"}
    data-media-context-error-code={props.sessionError === "V3_MEDIA_PAGE_CONTEXT_UNAVAILABLE" ? "V3_MEDIA_PAGE_CONTEXT_UNAVAILABLE" : ""}
    data-media-permission-named={props.capability?.permissionState?.namedPermissionGranted === true ? "true" : (props.capability?.permissionState?.namedPermissionGranted === false ? "false" : "absent")}
    data-media-permission-host={props.capability?.permissionState?.hostPermissionGranted === true ? "true" : (props.capability?.permissionState?.hostPermissionGranted === false ? "false" : "absent")}
    data-media-stage-a-observation={isExactStageAObservation(props.stageAObservation) ? JSON.stringify(props.stageAObservation) : ""}
  >
    <div className="media-launch-heading">
      <div>
        <span className="media-consent-kicker">视频伴读</span>
        <h2 id="media-launch-title">{props.portalLabel} 当前视频</h2>
      </div>
      <div className="media-launch-heading-actions">
        <span className={`media-launch-status is-${status.tone}`} role="status" aria-live="polite">{status.label}</span>
        {isCompactSuccess && props.onOpenWorkspace ? (
          <button className="media-launch-workspace-btn" data-testid="media-companion-open-workspace" type="button" onClick={props.onOpenWorkspace}>
            打开工作台
          </button>
        ) : null}
      </div>
    </div>
    {!isCompactSuccess ? <p className="media-launch-detail">{status.detail}</p> : null}

    {!granted ? <button className="media-launch-primary" data-testid="media-companion-enable" type="button" disabled={props.sessionBusy} onClick={props.onEnable}>
      {props.sessionBusy ? "正在启用" : "启用并分析当前视频"}
    </button> : null}
    {granted && failed ? <button className="media-launch-primary" data-testid="media-companion-retry" type="button" onClick={props.onRetry}>重新尝试</button> : null}

    <details className="media-launch-settings" data-testid="media-connection-settings">
      <summary>连接与隐私设置</summary>
      <div className="media-launch-settings-body">
        <p>{props.persistentSessionEnabled
          ? "已启用本机登录态下载。Cookie 仅从系统凭据库读取，不会在此显示。"
          : "Cookie 仅通过任务级一次性通道使用，不会在此显示或保存。"}</p>
        <dl>
          <div><dt>站点授权</dt><dd>{granted ? "已启用" : "未启用"}</dd></div>
          <div><dt>本机伴侣</dt><dd>{props.runtimeStatus === "connected" ? "已连接" : "未连接"}</dd></div>
          <div><dt>媒体来源</dt><dd>{props.persistentSessionEnabled ? "本机登录态下载" : "浏览器一次性会话"}</dd></div>
        </dl>
        <ul aria-label="授权用途">
          {props.scopes.map((scope) => <li key={scope.scopeId}><strong>{scope.label}</strong><span>{scope.description}</span></li>)}
        </ul>
        {technicalError ? <p className="media-launch-diagnostic">诊断：{technicalError}</p> : null}
        {granted ? <button className="media-launch-revoke" data-testid="media-consent-revoke" type="button" disabled={props.sessionBusy} onClick={props.onRevoke}>撤销 B站视频授权</button> : null}
      </div>
    </details>
  </section>;
}

