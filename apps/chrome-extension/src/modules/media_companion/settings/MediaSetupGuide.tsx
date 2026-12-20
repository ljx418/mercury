import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createMediaDependencyClient, type MediaDependencyStatus } from "../MediaDependencyRuntimeClient";
import {
  getAsrCatalog,
  getAsrSettings,
  getMediaPortalSettings,
  getSettings,
  listVisionProviders,
  mediaDependencyTransport,
  type AsrCatalog,
  type AsrSelection,
  type MediaPortalSettings,
  type MercurySettings,
  type VisionProviderSettings
} from "../../../runtimeClient";
import "./MediaSetupGuide.css";

/**
 * UX1 — media onboarding guide.
 *
 * The guide is a READ-ONLY checklist over what the local Runtime already
 * stores. It never runs a probe that costs money or traffic:
 * `testVisionProvider`, `testMediaPortalSettings` and `testProvider` are
 * deliberately NOT imported here. Every "已验证" claim comes from a status the
 * Runtime persisted earlier, and "已配置" is never rendered as "已验证".
 *
 * Sources of truth (all GET reads):
 * - runtime   : the `connected` prop owned by the caller.
 * - deps      : createMediaDependencyClient(mediaDependencyTransport).status()
 *               (overallState only; the guide never starts a repair job).
 * - asr       : getAsrCatalog() + getAsrSettings() (effective model + install state).
 * - vision    : listVisionProviders() (credentialConfigured / stored testStatus).
 * - portal    : getMediaPortalSettings() (configured / stored testStatus).
 * - provider  : getSettings() (active profile core provider + stored testStatus).
 */

export type MediaSetupSection = "runtime" | "portal" | "asr" | "vision" | "tools" | "provider";

export type MediaSetupGuideProps = {
  connected: boolean;
  onSettings: (section: MediaSetupSection) => void;
};

export type MediaSetupItemState =
  /** Runtime persisted a passing verification for the thing actually in use. */
  | "verified"
  /** Saved, but no passing verification is stored (or the selection is not active). */
  | "configured"
  /** Works only through an explicit fallback. */
  | "degraded"
  /** Not configured at all. */
  | "missing"
  /** Nothing could be read; never rendered as ready. */
  | "unknown"
  /** The active configuration does not need this item. */
  | "not_needed";

export type MediaSetupItem = {
  /** Stable row id; two rows can link to the same settings section. */
  id?: string;
  section: MediaSetupSection;
  title: string;
  required: boolean;
  state: MediaSetupItemState;
  statusText: string;
  detail: string;
  /** Next step for the user; empty when nothing has to be done. */
  action: string;
};

export type MediaSetupRead<T> = { value: T | null; error: string | null };

export type MediaSetupAsrSnapshot = { catalog: AsrCatalog; selection: AsrSelection };

export type MediaSetupSnapshot = {
  deps: MediaSetupRead<MediaDependencyStatus>;
  asr: MediaSetupRead<MediaSetupAsrSnapshot>;
  vision: MediaSetupRead<VisionProviderSettings>;
  portal: MediaSetupRead<MediaPortalSettings>;
  llm: MediaSetupRead<MercurySettings>;
};

export const emptyMediaSetupSnapshot: MediaSetupSnapshot = {
  deps: { value: null, error: null },
  asr: { value: null, error: null },
  vision: { value: null, error: null },
  portal: { value: null, error: null },
  llm: { value: null, error: null }
};

const SECTION_TITLES: Record<MediaSetupSection, string> = {
  runtime: "本机伴侣",
  portal: "B站登录态下载",
  asr: "本地转写模型",
  vision: "画面理解模型",
  tools: "下载工具依赖",
  provider: "对话与生成模型"
};

/** Checklist order: what blocks everything first, optional enhancements last. */
const SECTION_ORDER: MediaSetupSection[] = ["runtime", "asr", "vision", "portal", "provider"];

/** Static requirement used only while the Runtime cannot be read. */
const STATIC_REQUIRED: Record<MediaSetupSection, boolean> = {
  runtime: true,
  asr: true,
  portal: false,
  vision: false,
  tools: false,
  provider: false
};

function errorMessage(error: unknown): string {
  return error instanceof Error && error.name === "AbortError" ? "检查已中断。" : "暂时无法读取本机状态。";
}

async function settle<T>(read: () => Promise<T>): Promise<MediaSetupRead<T>> {
  try {
    return { value: await read(), error: null };
  } catch (error) {
    return { value: null, error: errorMessage(error) };
  }
}

function formatTimestamp(value: string | null | undefined): string | null {
  if (!value) return null;
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) return value;
  return new Date(parsed).toLocaleString("zh-CN", { hour12: false });
}

function isPast(value: string): boolean {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) && parsed < Date.now();
}

function dependenciesItem(read: MediaSetupRead<MediaDependencyStatus>): MediaSetupItem {
  const base = { id: "dependencies", section: "tools" as const, title: "下载工具依赖", required: true };
  if (read.error) {
    return {
      ...base,
      state: "unknown",
      statusText: "读取失败",
      detail: read.error,
      action: "点击“重新检查”；若持续失败，请在媒体依赖设置中查看详情。"
    };
  }
  const status = read.value;
  if (!status) {
    return { ...base, state: "unknown", statusText: "未读取", detail: "尚未读取到本机依赖状态。", action: "" };
  }
  if (status.overallState === "ready") {
    return { ...base, state: "verified", statusText: "已就绪", detail: "本机下载与分析依赖已由 Runtime 确认就绪。", action: "" };
  }
  if (status.overallState === "installing") {
    return {
      ...base,
      state: "configured",
      statusText: "正在修复",
      detail: "本机依赖修复任务正在运行。",
      action: "修复完成后点击“重新检查”。"
    };
  }
  if (status.overallState === "failed") {
    return {
      ...base,
      state: "missing",
      statusText: "修复失败",
      detail: "最近一次本机依赖修复失败。",
      action: "在媒体依赖设置中查看失败原因并重新修复。"
    };
  }
  return {
    ...base,
    state: "missing",
    statusText: "需要修复",
    detail: "本机下载与分析依赖尚未就绪。",
    action: "在媒体依赖设置中修复本机依赖。"
  };
}

function asrItem(read: MediaSetupRead<MediaSetupAsrSnapshot>): MediaSetupItem {
  const base = { section: "asr" as const, title: SECTION_TITLES.asr, required: true };
  if (read.error) {
    return {
      ...base,
      state: "unknown",
      statusText: "读取失败",
      detail: read.error,
      action: "点击“重新检查”；若持续失败，请在本地转写模型设置中查看详情。"
    };
  }
  const value = read.value;
  if (!value) {
    return { ...base, state: "unknown", statusText: "未读取", detail: "尚未读取到本地转写配置。", action: "" };
  }
  const { catalog, selection } = value;
  const effectiveId = selection.effectiveModelId;
  const effectiveModel = effectiveId ? catalog.models.find((model) => model.modelId === effectiveId) ?? null : null;
  const requested = `请求模型：${selection.requestedModelId}`;
  if (!effectiveId) {
    return {
      ...base,
      state: "missing",
      statusText: "无生效模型",
      detail: `${requested}；当前没有可生效的转写模型。`,
      action: "在本地转写模型设置中安装并选择一个可用模型。"
    };
  }
  if (selection.fallbackActive) {
    return {
      ...base,
      state: "degraded",
      statusText: "兜底运行",
      detail: `实际生效：${effectiveId}（兜底模型）。原因：${selection.fallbackReason ?? "Runtime 未提供原因"}。`,
      action: "请求的模型尚未生效；如需更高质量，请在设置中完成安装后重新选择。"
    };
  }
  if (!effectiveModel) {
    return {
      ...base,
      state: "unknown",
      statusText: "无法确认",
      detail: `实际生效：${effectiveId}，但该模型不在本机 catalog 中。`,
      action: "点击“重新检查”以刷新 catalog。"
    };
  }
  const verifiedAt = formatTimestamp(effectiveModel.installation.verifiedAt);
  if (effectiveModel.installation.state === "ready") {
    return {
      ...base,
      state: "verified",
      statusText: "已自检并生效",
      detail: `实际生效：${effectiveId}${verifiedAt ? ` · 自检于 ${verifiedAt}` : ""}。`,
      action: ""
    };
  }
  return {
    ...base,
    state: "configured",
    statusText: "已选择未就绪",
    detail: `实际生效：${effectiveId} · 安装状态：${effectiveModel.installation.state}${verifiedAt ? ` · 最近校验 ${verifiedAt}` : ""}。`,
    action: "在设置中完成安装或自检后再转写。"
  };
}

function visionItem(read: MediaSetupRead<VisionProviderSettings>): MediaSetupItem {
  const base = { section: "vision" as const, title: SECTION_TITLES.vision, required: false };
  if (read.error) {
    return {
      ...base,
      state: "unknown",
      statusText: "读取失败",
      detail: read.error,
      action: "点击“重新检查”；若持续失败，请在画面理解设置中查看详情。"
    };
  }
  const settings = read.value;
  if (!settings) {
    return { ...base, state: "unknown", statusText: "未读取", detail: "尚未读取到画面理解配置。", action: "" };
  }
  const configured = settings.providers.filter((provider) => provider.credentialConfigured);
  const selected = settings.selectedProviderId
    ? settings.providers.find((provider) => provider.id === settings.selectedProviderId) ?? null
    : null;
  if (configured.length === 0) {
    return {
      ...base,
      state: "missing",
      statusText: "未配置",
      detail: `本机未保存任何画面理解密钥（catalog 提供 ${settings.catalog.length} 个服务商）。`,
      action: "如需关键帧画面理解，请在设置中保存 API Key。"
    };
  }
  if (!selected) {
    return {
      ...base,
      state: "configured",
      statusText: "已配置未选用",
      detail: `已保存 ${configured.length} 个服务商密钥；尚未选择当前路由。`,
      action: "在设置中选择要使用的服务商。"
    };
  }
  if (!selected.credentialConfigured) {
    return {
      ...base,
      state: "configured",
      statusText: "缺少密钥",
      detail: `当前路由为 ${selected.name} · ${selected.model}，但本机没有它的密钥。`,
      action: "在设置中为该服务商保存 API Key。"
    };
  }
  const test = selected.testStatus;
  if (test?.status === "ok") {
    const testedAt = formatTimestamp(test.testedAt);
    return {
      ...base,
      state: "verified",
      statusText: "已验证并启用",
      detail: `${selected.name} · ${selected.model}${testedAt ? ` · 上次测试 ${testedAt}` : ""}。`,
      action: ""
    };
  }
  return {
    ...base,
    state: "configured",
    statusText: "已配置未验证",
    detail: `${selected.name} · ${selected.model}；本机没有通过的能力测试记录。`,
    action: "在设置中执行一次测试；本向导不会发起计费测试。"
  };
}

function portalItem(read: MediaSetupRead<MediaPortalSettings>): MediaSetupItem {
  const base = { section: "portal" as const, title: SECTION_TITLES.portal, required: false };
  if (read.error) {
    return {
      ...base,
      state: "unknown",
      statusText: "读取失败",
      detail: read.error,
      action: "点击“重新检查”；若持续失败，请在媒体下载设置中查看详情。"
    };
  }
  const settings = read.value;
  if (!settings) {
    return { ...base, state: "unknown", statusText: "未读取", detail: "尚未读取到媒体下载配置。", action: "" };
  }
  if (!settings.configured) {
    return {
      ...base,
      state: "missing",
      statusText: "未配置",
      detail: "本机未保存 B站登录态；分析将使用一次性浏览器会话。",
      action: "如需登录态下载，请在媒体下载设置中导入 Cookie。"
    };
  }
  const test = settings.testStatus;
  const verifiedAt = test?.status === "ok" ? formatTimestamp(test.verifiedAt) : null;
  const loggedIn = test?.status === "ok" && test.loggedIn === true;
  const expiresAt = formatTimestamp(settings.expiresAt);
  const expired = settings.expiresAt ? isPast(settings.expiresAt) : false;
  const usage = settings.enabled ? "已启用登录态下载" : "未启用（使用一次性浏览器会话）";
  if (loggedIn && expired) {
    return {
      ...base,
      state: "configured",
      statusText: "需重新验证",
      detail: `已保存 ${settings.cookieCount} 项凭据；Runtime 报告的到期时间 ${expiresAt ?? settings.expiresAt} 已过。`,
      action: "在媒体下载设置中重新验证登录态。"
    };
  }
  if (loggedIn) {
    return {
      ...base,
      state: "verified",
      statusText: "已验证",
      detail: `已保存 ${settings.cookieCount} 项凭据 · ${usage}${verifiedAt ? ` · 上次验证 ${verifiedAt}` : ""}。`,
      action: ""
    };
  }
  if (test?.status === "ok") {
    return {
      ...base,
      state: "configured",
      statusText: "验证未登录",
      detail: `上次验证（${verifiedAt ?? "时间未提供"}）未处于登录状态。`,
      action: "在媒体下载设置中重新验证或更新 Cookie。"
    };
  }
  return {
    ...base,
    state: "configured",
    statusText: "已配置未验证",
    detail: `已保存 ${settings.cookieCount} 项凭据，本机没有通过的登录验证记录。`,
    action: "在媒体下载设置中点击“重新验证”。"
  };
}

function providerItem(read: MediaSetupRead<MercurySettings>): MediaSetupItem {
  const base = { section: "provider" as const, title: SECTION_TITLES.provider };
  if (read.error) {
    return {
      ...base,
      required: false,
      state: "unknown",
      statusText: "读取失败",
      detail: read.error,
      action: "点击“重新检查”；若持续失败，请在模型设置中查看详情。"
    };
  }
  const settings = read.value;
  if (!settings) {
    return { ...base, required: false, state: "unknown", statusText: "未读取", detail: "尚未读取到模型设置。", action: "" };
  }
  const core = settings.chatProvider?.coreProvider ?? settings.coreProvider;
  const providerId = settings.chatProvider?.llmProviderId;
  const provider = providerId
    ? settings.providers.find((entry) => entry.id === providerId) ?? null
    : settings.providers.find((entry) => entry.isDefault) ?? null;
  // Only a direct LLM core actually depends on a saved provider.
  const required = core === "llm_direct";
  if (!required && !provider) {
    return {
      ...base,
      required,
      state: "not_needed",
      statusText: "当前不需要",
      detail: `当前 Core Provider 为 ${core ?? "未读取"}，不依赖已保存的 LLM Provider。`,
      action: ""
    };
  }
  if (!provider) {
    return {
      ...base,
      required,
      state: "missing",
      statusText: "未配置",
      detail: "当前 Core Provider 为 llm_direct，但本机没有可用的 LLM Provider。",
      action: "在模型设置中保存并选择 LLM Provider。"
    };
  }
  const label = `${provider.name} · ${provider.defaultModel}${core ? ` · Core：${core}` : ""}`;
  const test = provider.testStatus;
  if (test?.status === "ok") {
    return { ...base, required, state: "verified", statusText: "已验证", detail: `${label}；本机记录的上次测试通过。`, action: "" };
  }
  if (test?.status === "error") {
    return {
      ...base,
      required,
      state: "configured",
      statusText: "上次测试未通过",
      detail: `${label}；上次测试报错：${test.error?.message ?? test.message}`,
      action: "在模型设置中重新测试或更换密钥。"
    };
  }
  return {
    ...base,
    required,
    state: "configured",
    statusText: "已配置未验证",
    detail: `${label}；本机没有通过的连接测试记录。`,
    action: "在模型设置中执行一次连接测试；本向导不会发起计费测试。"
  };
}

export function buildMediaSetupItems(connected: boolean, snapshot: MediaSetupSnapshot): MediaSetupItem[] {
  const runtime: MediaSetupItem = {
    section: "runtime",
    title: SECTION_TITLES.runtime,
    required: true,
    state: connected ? "verified" : "missing",
    statusText: connected ? "已连接" : "未连接",
    detail: connected
      ? "本机 Runtime 在线；以下各项均读取自本机保存的状态。"
      : "未检测到本机伴侣；连接前无法读取其余项目。",
    action: connected ? "" : "启动 Navia 本机伴侣后点击“重新检查”。"
  };
  if (!connected) {
    const rows = SECTION_ORDER.map((section) => section === "runtime"
      ? runtime
      : {
        section,
        title: SECTION_TITLES[section],
        required: STATIC_REQUIRED[section],
        state: "unknown" as const,
        statusText: "未检查",
        detail: section === "provider"
          ? "本机伴侣未连接；连接后根据当前 Core Provider 确认是否必需。"
          : "本机伴侣未连接，连接后自动检查。",
        action: ""
      });
    const offlineDependencies: MediaSetupItem = {
      id: "dependencies",
      section: "tools",
      title: "下载工具依赖",
      required: true,
      state: "unknown",
      statusText: "未检查",
      detail: "本机伴侣未连接，连接后自动检查。",
      action: ""
    };
    return [rows[0], offlineDependencies, ...rows.slice(1)];
  }
  return [
    runtime,
    dependenciesItem(snapshot.deps),
    asrItem(snapshot.asr),
    visionItem(snapshot.vision),
    portalItem(snapshot.portal),
    providerItem(snapshot.llm)
  ];
}

export function MediaSetupGuide({ connected, onSettings }: MediaSetupGuideProps) {
  const [snapshot, setSnapshot] = useState<MediaSetupSnapshot>(emptyMediaSetupSnapshot);
  const [loading, setLoading] = useState(false);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<boolean | null>(null);
  // Every read is fenced: a late response of an abandoned check is discarded.
  const requestRef = useRef(0);
  const dependencyClient = useMemo(() => createMediaDependencyClient(mediaDependencyTransport), []);

  const readAll = useCallback(async () => {
    if (!connected) return;
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    setLoading(true);
    const [llm, asr, deps, portal, vision] = await Promise.all([
      settle(() => getSettings()),
      settle(async () => ({ catalog: await getAsrCatalog(), selection: await getAsrSettings() })),
      settle(() => dependencyClient.status()),
      settle(() => getMediaPortalSettings()),
      settle(() => listVisionProviders())
    ]);
    if (requestRef.current !== requestId) return;
    setSnapshot({ deps, asr, vision, portal, llm });
    setCheckedAt(new Date().toISOString());
    setLoading(false);
  }, [connected, dependencyClient]);

  useEffect(() => {
    if (!connected) {
      requestRef.current += 1;
      setLoading(false);
      setSnapshot(emptyMediaSetupSnapshot);
      setCheckedAt(null);
      return;
    }
    void readAll();
    return () => {
      requestRef.current += 1;
    };
  }, [connected, readAll]);

  const items = useMemo(() => buildMediaSetupItems(connected, snapshot), [connected, snapshot]);
  const hasData = snapshot.deps.value !== null || snapshot.asr.value !== null || snapshot.vision.value !== null
    || snapshot.portal.value !== null || snapshot.llm.value !== null;
  const blockers = items.filter((item) => item.required && item.state !== "verified");
  const optionalPending = items.filter((item) => !item.required
    && item.state !== "verified" && item.state !== "not_needed" && item.state !== "unknown");
  const ready = connected && blockers.length === 0;
  const collapsed = expanded === null ? ready || !hasData : !expanded;

  const summary = !connected
    ? "本机伴侣未连接：其余项目在连接后自动检查。"
    : loading && !hasData
      ? "正在读取本机状态…"
      : ready
        ? optionalPending.length > 0
          ? `必需项已就绪；另有 ${optionalPending.length} 项可选项未完成。`
          : "必需项已就绪。"
        : `还差 ${blockers.length} 项必需配置：${blockers.map((item) => `${item.title}（${item.statusText}）`).join("、")}。`;
  const checkedAtText = formatTimestamp(checkedAt);

  return (
    <section
      className="media-setup-guide"
      data-testid="media-setup-guide"
      data-state={ready ? "ready" : "pending"}
      aria-busy={loading}
      aria-labelledby="media-setup-guide-title"
    >
      <header className="media-setup-guide-header">
        <div className="media-setup-guide-heading">
          <h3 id="media-setup-guide-title">媒体功能向导</h3>
          <p className="media-setup-guide-summary" role="status" aria-live="polite" data-testid="media-setup-guide-summary">
            {summary}
          </p>
        </div>
        <div className="media-setup-guide-actions">
          <button
            type="button"
            className="media-setup-guide-button"
            data-testid="media-setup-guide-recheck"
            disabled={loading || !connected}
            onClick={() => void readAll()}
          >
            {loading ? "检查中…" : "重新检查"}
          </button>
            <button
              type="button"
              className="media-setup-guide-button"
              data-testid="media-setup-guide-toggle"
              aria-expanded={!collapsed}
              onClick={() => setExpanded(collapsed)}
            >
              {collapsed ? "展开" : "收起"}
            </button>
        </div>
      </header>

      {collapsed ? null : (
        <>
          <ul className="media-setup-guide-list">
            {items.map((item) => {
              const itemId = item.id ?? item.section;
              return (
                <li
                  key={itemId}
                  className="media-setup-guide-item"
                  data-testid={`media-setup-item-${itemId}`}
                  data-state={item.state}
                  data-required={item.required ? "required" : "optional"}
                >
                  <div className="media-setup-guide-item-head">
                    <span className="media-setup-guide-item-title">{item.title}</span>
                    <span className={`media-setup-guide-badge is-${item.required ? "required" : "optional"}`}>
                      {item.required ? "必需" : "可选"}
                    </span>
                    <span className={`media-setup-guide-state is-${item.state}`} data-testid={`media-setup-state-${itemId}`}>
                      {item.statusText}
                    </span>
                  </div>
                  <p className="media-setup-guide-detail">{item.detail}</p>
                  {item.action ? <p className="media-setup-guide-action">{item.action}</p> : null}
                  <button
                    type="button"
                    className="media-setup-guide-link"
                    data-testid={`media-setup-open-${itemId}`}
                    onClick={() => onSettings(item.section)}
                  >
                    前往设置
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="media-setup-guide-footnote">
            本向导只读取本机 Runtime 已保存的状态，不会发起任何计费测试或下载。
            {checkedAtText ? ` 上次检查：${checkedAtText}。` : ""}
          </p>
        </>
      )}
    </section>
  );
}
