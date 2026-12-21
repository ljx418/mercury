import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { readModelCatalog } from "./runtimeClient";
import "./ModelPicker.css";

export type ModelPickerCatalogEntry = {
  modelId: string;
  vision: boolean | null;
  structuredOutput: boolean | null;
  reasoning: boolean | null;
  inputModalities: string[] | null;
  discoverySource: string;
  availability: string;
  verificationStatus: string;
  lastUpdatedAt: string | null;
};

type CatalogStatus =
  | "live"
  | "cache"
  | "stale"
  | "builtin"
  | "unconfigured"
  | "unsupported"
  | "failed";

type LoadState = {
  models: ModelPickerCatalogEntry[];
  status: CatalogStatus | "loading";
  error: string | null;
  loadedAt: string | null;
};

export type ModelPickerProps = {
  value: string;
  onChange: (id: string) => void;
  disabled: boolean;
  fallback: string[];
  source: string;
  credentialId?: string;
  fixedChoices?: boolean;
};

const STATUS_TEXT: Record<string, string> = {
  live: "实时目录",
  cache: "本地缓存",
  stale: "目录可能过期",
  builtin: "内置清单",
  unconfigured: "尚未配置凭据",
  unsupported: "兼容目录 · 无在线列表",
  failed: "读取失败",
  loading: "读取中…"
};

const STATUS_TONE: Record<string, string> = {
  live: "ok",
  cache: "info",
  stale: "warn",
  builtin: "info",
  unconfigured: "warn",
  unsupported: "warn",
  failed: "danger",
  loading: "muted"
};

const PROVENANCE_TEXT: Record<string, string> = {
  live: "实时发现",
  api: "接口发现",
  cache: "缓存记录",
  builtin: "内置",
  manual: "手动录入",
  custom: "自定义",
  fallback: "兜底清单",
  static: "静态清单",
  unknown: "来源未知"
};

const AVAILABILITY_TEXT: Record<string, string> = {
  available: "可用",
  listed: "目录已列出",
  not_listed: "目录未列出，保留原设置",
  unavailable: "不可用",
  deprecated: "已弃用",
  unknown: "账号可用性未知"
};

const VERIFICATION_TEXT: Record<string, string> = {
  verified: "已验证",
  unverified: "未验证",
  failed: "验证失败",
  unknown: "未知"
};

const MODALITY_TEXT: Record<string, string> = {
  text: "文本",
  image: "图片",
  audio: "音频",
  video: "视频",
  file: "文件"
};

function label(map: Record<string, string>, raw: string | null | undefined): string {
  const key = (raw ?? "").trim();
  if (!key) return map.unknown;
  return map[key] ?? key;
}

function triState(raw: boolean | null, yes: string, no: string): { text: string; tone: string } {
  if (raw === true) return { text: yes, tone: "ok" };
  if (raw === false) return { text: no, tone: "muted" };
  return { text: yes.slice(2) + "能力未知", tone: "muted" };
}

function formatTime(raw: string | null): string | null {
  if (!raw) return null;
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString("zh-CN", { hour12: false });
}

export function ModelPicker(props: ModelPickerProps) {
  const { value, onChange, disabled, fallback, source, credentialId } = props;
  const baseId = useId();
  const listId = baseId + "-list";
  const inputId = baseId + "-input";
  const statusId = baseId + "-status";

  const [state, setState] = useState<LoadState>({
    models: [],
    status: "loading",
    error: null,
    loadedAt: null
  });
  const [manual, setManual] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Guards against out-of-order responses: only the newest request may write state.
  const requestSeq = useRef(0);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const load = useCallback(
    async (refresh: boolean) => {
      const seq = ++requestSeq.current;
      setRefreshing(refresh);
      try {
        const result = await readModelCatalog(source, credentialId, refresh);
        if (!mounted.current || seq !== requestSeq.current) return;
        const models = Array.isArray(result?.models) ? result.models : [];
        const status = (result?.status ?? "failed") as CatalogStatus;
        setState({
          models,
          status,
          error: result.failure ?? null,
          loadedAt: new Date().toISOString()
        });
      } catch {
        if (!mounted.current || seq !== requestSeq.current) return;
        setState((prev) => ({ ...prev, status: "failed", error: "读取模型目录失败，可稍后手动刷新。" }));
      } finally {
        if (mounted.current && seq === requestSeq.current) setRefreshing(false);
      }
    },
    [source, credentialId]
  );

  // Initial read only: refresh=false. Catalog is never refreshed automatically.
  useEffect(() => {
    if (source) void load(false);
  }, [load]);

  const catalogIds = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const entry of state.models) {
      const id = (entry?.modelId ?? "").trim();
      if (id && !seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
    return out;
  }, [state.models]);

  const fallbackIds = useMemo(() => {
    const seen = new Set(catalogIds);
    const out: string[] = [];
    for (const id of fallback ?? []) {
      const trimmed = (id ?? "").trim();
      if (trimmed && !seen.has(trimmed)) {
        seen.add(trimmed);
        out.push(trimmed);
      }
    }
    return out;
  }, [fallback, catalogIds]);

  const selected = useMemo(
    () => state.models.find((entry) => entry.modelId === value) ?? null,
    [state.models, value]
  );

  const trimmedValue = value.trim();
  const isCustom = trimmedValue.length > 0 && !selected;
  const usingFallback = trimmedValue.length > 0 && fallbackIds.includes(trimmedValue);
  const statusTone = STATUS_TONE[state.status] ?? "muted";
  const loadedAtText = formatTime(state.loadedAt);
  const busy = disabled || refreshing;
  const choices = props.fixedChoices ? fallback : [...catalogIds, ...fallbackIds];
  const chat = source === "deepseek" || source === "minimax";

  return (
    <div className="nv-model-picker" role="group" aria-label="模型选择">
      <div className="nv-model-picker__row">
        {props.fixedChoices || (chat && !manual) ? (
          <select id={inputId} className="nv-model-picker__input" aria-label={chat ? "服务商默认模型" : "画面理解模型"}
            aria-describedby={statusId} value={value} disabled={disabled}
            onChange={event => onChange(event.target.value)}>
            {value && !choices.includes(value) && <option disabled value={value}>{value}</option>}
            {choices.map(id => <option key={id} value={id}>{id}</option>)}
          </select>
        ) : <input
          id={inputId}
          className="nv-model-picker__input"
          type="text"
          list={listId}
          onFocus={event => event.currentTarget.select()}
          value={value}
          disabled={disabled}
          autoComplete="off"
          spellCheck={false}
          placeholder="搜索或输入模型 ID"
          aria-label="模型 ID"
          aria-describedby={statusId}
          onChange={(event) => onChange(event.target.value)}
        />}
        <button
          type="button"
          className="nv-model-picker__refresh"
          onClick={() => {
            void load(true);
          }}
          disabled={busy}
          aria-label="手动刷新模型目录"
          title="仅在点击时重新读取目录"
        >
          {refreshing ? "刷新中…" : "刷新"}
        </button>
      </div>

      {chat && <button type="button" className="nv-model-picker__refresh" disabled={disabled}
        onClick={() => setManual(current => !current)}>
        {manual ? "返回模型列表" : "搜索或手动输入"}
      </button>}
      <datalist id={listId}>
        {catalogIds.map((id) => (
          <option key={"c-" + id} value={id} />
        ))}
        {fallbackIds.map((id) => (
          <option key={"f-" + id} value={id} />
        ))}
      </datalist>

      <div className="nv-model-picker__badges" id={statusId} aria-live="polite">
        <span className={"nv-model-picker__badge nv-model-picker__badge--" + statusTone}>
          {STATUS_TEXT[state.status] ?? state.status}
        </span>
        {state.error ? (
          <span className="nv-model-picker__badge nv-model-picker__badge--danger">{state.error}</span>
        ) : null}
        {catalogIds.length > 0 ? (
          <span className="nv-model-picker__badge nv-model-picker__badge--muted">目录 {catalogIds.length} 个</span>
        ) : null}
        {fallbackIds.length > 0 ? (
          <span className="nv-model-picker__badge nv-model-picker__badge--muted">兜底 {fallbackIds.length} 个</span>
        ) : null}
      </div>

      {selected ? (
        <div className="nv-model-picker__badges" aria-label="所选模型能力与来源">
          <span className="nv-model-picker__badge nv-model-picker__badge--info">
            {"来源：" + label(PROVENANCE_TEXT, selected.discoverySource)}
          </span>
          <span
            className={
              "nv-model-picker__badge nv-model-picker__badge--" +
              (selected.availability === "available" ? "ok" : selected.availability === "unavailable" ? "danger" : "muted")
            }
          >
            {label(AVAILABILITY_TEXT, selected.availability)}
          </span>
          <span
            className={
              "nv-model-picker__badge nv-model-picker__badge--" +
              (selected.verificationStatus === "verified" ? "ok" : selected.verificationStatus === "failed" ? "danger" : "muted")
            }
          >
            {label(VERIFICATION_TEXT, selected.verificationStatus)}
          </span>
          {(() => {
            const vision = triState(selected.vision, "支持视觉", "无视觉");
            return (
              <span className={"nv-model-picker__badge nv-model-picker__badge--" + vision.tone}>{vision.text}</span>
            );
          })()}
          {(() => {
            const structured = triState(selected.structuredOutput, "支持结构化输出", "无结构化输出");
            return (
              <span className={"nv-model-picker__badge nv-model-picker__badge--" + structured.tone}>
                {structured.text}
              </span>
            );
          })()}
          {(() => {
            const reasoning = triState(selected.reasoning, "支持推理", "无推理");
            return (
              <span className={"nv-model-picker__badge nv-model-picker__badge--" + reasoning.tone}>
                {reasoning.text}
              </span>
            );
          })()}
          {(selected.inputModalities ?? []).map((modality) => (
            <span key={modality} className="nv-model-picker__badge nv-model-picker__badge--muted">
              {MODALITY_TEXT[modality] ?? modality}
            </span>
          ))}
          {formatTime(selected.lastUpdatedAt) ? (
            <span className="nv-model-picker__badge nv-model-picker__badge--muted">
              {"更新于 " + formatTime(selected.lastUpdatedAt)}
            </span>
          ) : null}
        </div>
      ) : null}

      {!selected && isCustom ? (
        <p className="nv-model-picker__hint">
          {usingFallback ? "当前为兜底清单中的模型，目录中暂无详情。" : "自定义模型 ID，未在目录中找到，能力与来源未知。"}
        </p>
      ) : null}

      {loadedAtText ? <p className="nv-model-picker__hint">{"目录读取时间：" + loadedAtText}</p> : null}
    </div>
  );
}

export default ModelPicker;
