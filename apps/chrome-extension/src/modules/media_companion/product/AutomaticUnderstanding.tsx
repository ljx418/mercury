import { useEffect, useRef, useState } from "react";
import {
  runtimeReadingPreference, getMediaSynthesisStatus, getMediaWorkspaceComprehension, queueReading,
  type MediaComprehensionProjection, type MediaSynthesisStatus
} from "../../../runtimeClient";

const backgroundKey = "navia.background-reading.v1";
const storageKey = "navia.structured-reading.v1";
const settingsHref = "sidepanel.html#settings";
const manualKey = "navia.reading.manual.explicit";
function optedIn() {
  try { return localStorage.getItem(backgroundKey); } catch { return null; }
}
const isDigest = (value: unknown): value is string => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);

export function preference() {
  try { return localStorage.getItem(storageKey) ?? "recommended"; }
  catch { return "manual"; }
}

type Recipient = NonNullable<MediaSynthesisStatus["recipient"]>;
type Configuration = "available" | "missing" | "unverified";
type Probe = { phase: "checking" | "ready" | "network" | "upgrade"; recipient: Recipient | null; configuration?: Configuration };
type Notice = "" | "revoked" | "changed" | "save" | "queue" | "status-network";

export function AutomaticUnderstanding({ taskId, revision, grounded, onResult, onState, manualFailed = false }: {
  manualFailed?: boolean;
  taskId: string; revision: number; grounded: boolean;
  onResult: (projection: MediaComprehensionProjection, publishedElsewhere: boolean) => void;
  onState: (manualDisabled: boolean) => void;
}) {
  const [mode, setMode] = useState(preference);
  const [probe, setProbe] = useState<Probe>({ phase: "checking", recipient: null });
  const [status, setStatus] = useState<MediaSynthesisStatus>();
  const [notice, setNotice] = useState<Notice>("");
  const [confirm, setConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [reload, setReload] = useState(0);
  const [migrated, setMigrated] = useState(() => {
    try { return localStorage.getItem(manualKey) === "yes"; } catch { return false; }
  });
  const [bound, setBound] = useState<string | null>(null);
  const result = useRef(onResult);
  result.current = onResult;
  const queued = useRef("");

  const recipient = probe.recipient;
  const authorized = isDigest(mode);
  const enabled = authorized && recipient?.providerConfigSha256 === mode;
  const granted = enabled && bound === mode && optedIn() === mode;
  const pending = status?.state === "pending";
  const exhausted = status?.budgetExhausted === true;
  const selected = authorized || mode === "recommended" ? "auto" : mode === "local" ? "local" : "manual";
  // A stored value that is neither an explicit digest nor local keeps its old
  // behaviour and asks once, instead of silently becoming automatic.
  const ambiguous = !authorized && mode !== "local" && mode !== "recommended";

  useEffect(() => {
    let active = true;
    setProbe(previous => ({ ...previous, phase: "checking" }));
    runtimeReadingPreference().then(raw => {
      if (!active) return;
      setBound(raw.preference?.mode === "auto" ? raw.preference.providerConfigSha256 : null);
      setProbe({ phase: "ready", recipient: raw.recipient ?? null, configuration: raw.configuration });
    }).catch(error => {
      if (active) setProbe({ phase: error?.httpStatus === 404 ? "upgrade" : "network", recipient: null });
    });
    return () => { active = false; };
  }, [taskId, revision, reload]);

  // Setup happens outside this panel; re-read whenever the window comes back.
  useEffect(() => {
    const again = () => setReload(value => value + 1);
    const visible = () => { if (document.visibilityState === "visible") again(); };
    window.addEventListener("focus", again);
    document.addEventListener("visibilitychange", visible);
    return () => { window.removeEventListener("focus", again); document.removeEventListener("visibilitychange", visible); };
  }, []);

  // Observation only: this component never starts a paid synthesis.
  useEffect(() => {
    let stale = false;
    let timer = 0;
    let polls = 0;
    const read = async () => {
      try {
        const next = await getMediaSynthesisStatus(taskId, revision);
        if (stale) return;
        setStatus(next);
        if (next.state === "pending") {
          if (++polls < 150) timer = window.setTimeout(read, 2000);
          else setNotice("queue");
        } else if (next.state === "published" && !grounded && mode !== "local") {
          const projection = await getMediaWorkspaceComprehension(taskId, revision);
          if (!stale) result.current(projection, true);
        }
      } catch {
        if (!stale) setNotice("status-network");
      }
    };
    void read();
    return () => { stale = true; clearTimeout(timer); };
  }, [taskId, revision, grounded, mode, reload]);

  useEffect(() => {
    if (!pending) return;
    const start = Date.now();
    setElapsed(0);
    const timer = window.setInterval(() => setElapsed(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, [pending]);

  useEffect(() => onState(pending || exhausted || mode === "local"), [pending, exhausted, mode, onState]);

  useEffect(() => {
    // Revocations apply immediately, and another window's grant is never
    // permission to submit an already-open task.
    const sync = (event: StorageEvent) => {
      if (event.key !== storageKey && event.key !== backgroundKey && event.key !== null) return;
      const next = preference();
      setConfirm(false);
      if (isDigest(mode) && next !== mode) setNotice("revoked");
      setMode(next);
      setReload(count => count + 1);
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [mode]);

  async function queueOnce(value: string) {
    const stamp = `${taskId}:${revision}:${value}`;
    if (grounded || queued.current === stamp) return;
    let next: MediaSynthesisStatus;
    try { next = await getMediaSynthesisStatus(taskId, revision); }
    catch { setNotice("status-network"); return; }
    setStatus(next);
    if (next.state !== "eligible" || next.recipient?.providerConfigSha256 !== value) return;
    queued.current = stamp;
    try {
      await queueReading(taskId, revision, value);
      setStatus({ ...next, state: "pending" });
    } catch {
      setNotice("queue");
    }
  }

  async function choose(value: string) {
    setConfirm(false);
    setSaving(true);
    try {
      let previousBackground: string | null = null;
      try { previousBackground = localStorage.getItem(backgroundKey); } catch { previousBackground = null; }
      if (previousBackground) await runtimeReadingPreference({ mode: value === "local" ? "local" : "manual", providerConfigSha256: null });
      localStorage.removeItem(backgroundKey);
      localStorage.setItem(storageKey, value);
      localStorage.setItem(manualKey, "yes");
      setMode(value);
      setMigrated(true);
      setNotice(previousBackground ? "revoked" : "");
      setReload(count => count + 1);
    } catch { setNotice("save"); }
    finally { setSaving(false); }
  }

  async function consent() {
    if (!recipient || probe.phase !== "ready") return;
    const value = recipient.providerConfigSha256;
    setSaving(true);
    try {
      const update = await runtimeReadingPreference({ mode: "auto", providerConfigSha256: value });
      if (update.preference.mode !== "auto" || update.preference.providerConfigSha256 !== value) {
        setNotice("changed");
        return;
      }
      localStorage.setItem(backgroundKey, value);
      localStorage.setItem(storageKey, value);
      setMode(value);
      setConfirm(false);
      setMigrated(true);
      setNotice("");
      await queueOnce(value);
      setReload(count => count + 1);
    } catch { setNotice("save"); }
    finally { setSaving(false); }
  }

  const setupLink = <a href={settingsHref} target="_blank" rel="noopener noreferrer">打开设置</a>;
  return <div className="media-reading-mode">
    <label className="media-reading-mode-picker"><span>理解方式</span> <select disabled={pending || saving} value={selected}
      onChange={e => {
        if (e.target.value !== "auto") return void choose(e.target.value);
        if (!authorized) {
          try { localStorage.setItem(storageKey, "recommended"); } catch { setNotice("save"); }
          setMode("recommended");
        }
        setConfirm(true);
      }}>
      <option value="auto">{granted ? "自动结构化理解" : "自动结构化理解 · 待授权"}</option>
      <option value="manual">每次确认</option><option value="local">仅本地摘录</option>
    </select></label>
    {!granted && mode !== "local" && !pending && !saving && !confirm && (
      <button type="button" onClick={() => setConfirm(true)}>启用自动理解</button>
    )}
    {ambiguous && !migrated && !pending && !confirm && <div className="media-reading-migrate" role="group" aria-label="迁移历史设置">
      <p>检测到历史设置为每次确认，请选择后续方式：</p>
      <button type="button" onClick={() => void choose("manual")}>保持每次确认</button>
      <button type="button" onClick={() => void choose("local")}>仅本地摘录</button>
      <button type="button" onClick={() => setConfirm(true)}>改为自动理解</button>
    </div>}
    {confirm && <div className="media-reading-confirm" role="group" aria-label="确认启用自动结构化理解">
      {recipient ? <p>启用后，本机伴侣会在新视频证据就绪时自动理解，即使窗口关闭也会继续。将当前可生成任务及以后新分析视频的字幕、OCR、画面描述和证据编号发送给 <strong>{recipient.providerId} · {recipient.modelId}</strong>，可能产生费用。不发送原视频、截图或 Cookie。不自动生成概念图。可在此切换至每次确认或仅本地，停止后续自动生成。</p>
        : <p>自动理解需要已验证的理解模型。完成设置后回到本页即可继续，不会自动启用。</p>}
      {!recipient && <p className="media-reading-note is-warning">
        {probe.phase === "checking" ? "正在核对理解模型配置…" : probe.phase === "network" ? "无法连接本机伴侣，暂时无法核对理解模型。"
          : probe.configuration === "missing" ? "尚未配置理解模型。"
          : probe.configuration === "unverified" ? "理解模型尚未通过验证。" : "当前没有可用的接收方。"} {setupLink}
      </p>}
      <div className="media-reading-confirm-actions">
        <button type="button" className="media-reading-confirm-primary" disabled={!recipient || saving || probe.phase !== "ready"} onClick={() => void consent()}>同意并启用自动理解</button>
        <button type="button" className="media-reading-confirm-cancel" onClick={() => setConfirm(false)}>取消</button>
      </div>
    </div>}
    {probe.phase === "checking" && !pending && !confirm && <p className="media-reading-note" role="status">正在核对理解模型配置…</p>}
    {probe.phase === "upgrade" && <p role="status">伴侣版本过旧，请在托盘安全退出并重新打开 Navia。</p>}
    {probe.phase === "network" && !confirm && <p className="media-reading-note is-warning" role="status">无法连接本机伴侣，暂时无法核对理解模型。 {setupLink}</p>}
    {probe.phase === "ready" && !confirm && (probe.configuration === "missing" || probe.configuration === "unverified") && !pending && <p className="media-reading-note is-warning" role="status">
      {probe.configuration === "missing" ? "尚未配置理解模型，自动理解不会启动。" : "理解模型尚未通过验证，自动理解不会启动。"} {setupLink}
    </p>}
    {probe.phase === "ready" && !confirm && !probe.configuration && !recipient && !pending && <p className="media-reading-note" role="status">当前没有可用的接收方，自动理解暂不可用。 {setupLink}</p>}
    {status?.state === "unavailable" && !pending && <p className="media-reading-note">伴侣报告理解模型当前不可用。 {setupLink}</p>}
    {pending && <p className="media-reading-note is-progress" role="status">正在生成结构化理解 · 已等待 {elapsed} 秒，可先阅读本地证据。</p>}
    {exhausted && <p className="media-reading-note is-warning" role="status">当前视频任务的模型请求已用完（8/8）。理解、修复与概念图共用次数。已有内容可继续查看，刷新不会重置次数。</p>}
    {!exhausted && status?.state === "blocked" && !grounded && <p className="media-reading-note is-warning">未生成新结果，已保留本地转写。请检查模型设置后手动生成。</p>}
    {authorized && recipient && !enabled && <p className="media-reading-note is-warning">模型配置已变更，自动理解暂停。请重新确认接收方。<button type="button" onClick={() => void choose("manual")}>撤销旧授权</button></p>}
    {notice === "revoked" && <p className="media-reading-note is-warning" role="status">自动理解授权已撤销，后续任务不会自动生成。</p>}
    {notice === "changed" && <p className="media-reading-note is-warning" role="status">伴侣未确认同一接收方，自动理解未启用。</p>}
    {notice === "save" && <p className="media-reading-note is-warning" role="status">未能保存偏好，请确认伴侣已升级、模型未变化。</p>}
    {notice === "queue" && <p className="media-reading-note is-warning" role="status">排队请求未确认，正在核对任务状态；不会自动重发。</p>}
    {notice === "status-network" && <p className="media-reading-note is-warning" role="status">暂时无法核对任务状态，请检查本机伴侣连接。</p>}
    {manualFailed && <p className="media-reading-note is-warning">上次手动生成未成功，已保留本地转写。</p>}
  </div>;
}
