import { useEffect, useRef, useState } from "react";
import {
  getMediaSynthesisStatus, getMediaWorkspaceComprehension, synthesizeMediaWorkspaceComprehension,
  type MediaComprehensionProjection, type MediaSynthesisStatus
} from "../../../runtimeClient";

const storageKey = "navia.structured-reading.v1";
export function preference() {
  try { return localStorage.getItem(storageKey) ?? "manual"; }
  catch { return "manual"; }
}

export function AutomaticUnderstanding({ taskId, revision, grounded, onResult, onState, manualFailed = false }: {
  manualFailed?: boolean;
  taskId: string; revision: number; grounded: boolean;
  onResult: (projection: MediaComprehensionProjection, publishedElsewhere: boolean) => void;
  onState: (manualDisabled: boolean) => void;
}) {
  const [mode, setMode] = useState(preference);
  const [status, setStatus] = useState<MediaSynthesisStatus>();
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const result = useRef(onResult);
  result.current = onResult;
  const recipient = status?.recipient;
  const authorized = /^[a-f0-9]{64}$/.test(mode);
  const enabled = authorized && recipient?.providerConfigSha256 === mode;
  const pending = status?.state === "pending";
  const exhausted = status?.budgetExhausted === true;
  useEffect(() => onState(pending || exhausted || mode === "local"), [pending, exhausted, mode, onState]);
  useEffect(() => {
    // Revocations apply immediately. A new grant in another window is not
    // permission to submit an already-open task.
    const sync = (event: StorageEvent) => {
      if (event.key !== storageKey && event.key !== null) return;
      setConfirm(false);
      const next = preference();
      setMode(previous => next === previous || next === "local" ? next : "manual");
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  useEffect(() => {
    let stale = false;
    let timer = 0;
    let polls = 0;
    let observeOnly = manualFailed;
    const read = async () => {
      try {
        const next = await getMediaSynthesisStatus(taskId, revision);
        if (stale) return;
        setError("");
        setStatus(next);
        if (next.state === "pending") {
          observeOnly = true;
          if (++polls < 150) timer = window.setTimeout(read, 2000);
          else setError("仍在处理，请稍后重新打开任务查看。");
        } else if (grounded || mode === "local") return;
        else if (next.state === "published") {
          const projection = await getMediaWorkspaceComprehension(taskId, revision);
          if (!stale) result.current(projection, true);
        } else if (!observeOnly && next.state === "eligible" && /^[a-f0-9]{64}$/.test(mode)
          && next.recipient?.providerConfigSha256 === mode && preference() === mode) {
          setStatus({ ...next, state: "pending" });
          try {
            const projection = await synthesizeMediaWorkspaceComprehension(taskId, revision, "structured", {automaticRecipient: mode});
            if (!stale) {
              setStatus({ ...next, state: "published" });
              result.current(projection, false);
            }
          } catch {
            // Another workspace may have won the reservation. Only observe, never resubmit.
            if (!stale) {
              observeOnly = true;
              setError("本次请求未返回结果，正在核对任务状态。");
              timer = window.setTimeout(read, 1500);
            }
          }
        } else if (observeOnly && next.state === "eligible") {
          setError("未收到生成结果，已保留本地转写，请检查模型设置。");
        }
      } catch {
        if (!stale) {
          setStatus({ state: "unavailable", recipient: null });
          setError("暂时无法核对理解模型，请检查本机伴侣连接。");
        }
      }
    };
    setError("");
    void read();
    return () => { stale = true; clearTimeout(timer); };
  }, [taskId, revision, grounded, mode, manualFailed]);
  function choose(value: string) {
    setConfirm(false);
    try { localStorage.setItem(storageKey, value); setMode(value); }
    catch { setError("无法保存偏好，未变更授权。"); }
  }
  return <div className="media-reading-mode">
    <label className="media-reading-mode-picker"><span>理解方式</span> <select disabled={pending} value={authorized && (!recipient || enabled) ? "auto" : mode === "local" ? "local" : "manual"}
      onChange={e => e.target.value === "auto" ? setConfirm(true) : choose(e.target.value)}>
      <option value="manual">每次确认</option><option value="local">仅本地摘录</option>
      <option value="auto" disabled={!recipient}>自动结构化理解</option>
    </select></label>
    {confirm && recipient && <div className="media-reading-confirm" role="group" aria-label="确认启用自动结构化理解">
      <p>将本次及以后打开的未理解视频的字幕、OCR、画面描述和证据编号发送给 <strong>{recipient.providerId} · {recipient.modelId}</strong>，可能产生费用。不发送原视频、截图或 Cookie。不自动生成概念图。</p>
      <div className="media-reading-confirm-actions">
        <button type="button" className="media-reading-confirm-primary" onClick={() => choose(recipient.providerConfigSha256)}>同意并启用自动理解</button>
        <button type="button" className="media-reading-confirm-cancel" onClick={() => setConfirm(false)}>取消</button>
      </div>
    </div>}
    {pending && <p className="media-reading-note is-progress" role="status">正在生成结构化理解，仍可阅读本地内容。</p>}
    {exhausted && <p className="media-reading-note is-warning" role="status">当前视频任务的模型请求已用完（8/8）。理解、修复与概念图共用次数。已有内容可继续查看，刷新不会重置次数。</p>}
    {!exhausted && status?.state === "blocked" && !grounded && <p className="media-reading-note is-warning">未生成新结果，已保留本地转写。请检查模型设置后手动生成。</p>}
    {status?.state === "unavailable" && !error && <p className="media-reading-note">请在侧栏设置中验证理解模型后启用自动模式。</p>}
    {recipient && !enabled && authorized && <p className="media-reading-note is-warning">模型配置已变更，自动理解暂停。请重新确认接收方。<button type="button" onClick={() => choose("manual")}>撤销旧授权</button></p>}
    {error && <p className="media-reading-note is-warning" role="status">{error}</p>}
  </div>;
}
