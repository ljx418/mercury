import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { readingRoutes, getLocalRuntimeSessionSnapshot, subscribeLocalRuntimeSession } from "../../../runtimeClient";

/**
 * The routes of the two model recipients of the product: the structured
 * understanding and the explicit video follow-up questions.
 *
 * This panel only READS on mount and only WRITES on an explicit save.  A
 * null digest means "inherit the current legacy automatic choice"; a digest
 * is an exact recipient.  A saved digest that is not offered any more is
 * never silently dropped: it stays selected and is annotated as currently
 * unavailable.  The panel has no other effect: it queues nothing, it stores
 * nothing locally and it never shows a credential.
 */
type RouteOption = { digest: string; model: string; origin: string };
type Routes = { options: RouteOption[]; synthesis: string | null; ask: string | null };

const INHERIT = "";

function describe(routes: Routes, digest: string | null): string {
  if (!digest) return "沿用当前自动选择";
  const option = routes.options.find((item) => item.digest === digest);
  return option ? `${option.model} · ${option.origin}` : "已保存的接收方当前不可用（保留原选择）";
}

function choices(routes: Routes, digest: string | null): Array<{ digest: string; label: string }> {
  const list = routes.options.map((option) => ({ digest: option.digest, label: `${option.model} · ${option.origin}` }));
  if (digest && !list.some((item) => item.digest === digest)) {
    list.push({ digest, label: "已保存的接收方 · 当前不可用" });
  }
  return list;
}

function activeGeneration() {
  const session = getLocalRuntimeSessionSnapshot();
  return session.hasToken ? session.generation : null;
}

export function ReadingRoutes() {
  const generation = useSyncExternalStore(subscribeLocalRuntimeSession, activeGeneration);
  const [opened, setOpened] = useState(false);
  return <details className="nv-reading-routes" onToggle={event => setOpened(event.currentTarget.open)}>
    <summary>理解与追问模型</summary>
    {opened && (generation === null ? <p role="status">正在连接本机伴侣…</p> : <SessionRoutes key={generation} />)}
  </details>;
}

function SessionRoutes() {
  const [routes, setRoutes] = useState<Routes | null>(null);
  const [synthesis, setSynthesis] = useState(INHERIT);
  const [ask, setAsk] = useState(INHERIT);
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  // The only read of this panel: once, on mount.
  useEffect(() => {
    let cancelled = false;
    setReading(true);
    readingRoutes().then((value) => {
      if (cancelled) return;
      setRoutes(value);
      setSynthesis(value.synthesis ?? INHERIT);
      setAsk(value.ask ?? INHERIT);
      setError(null);
    }).catch(() => {
      if (!cancelled) setError("无法读取模型路由，请检查本机伴侣连接。");
    }).finally(() => {
      if (!cancelled) setReading(false);
    });
    return () => { cancelled = true; };
  }, []);

  // The only write of this panel: an explicit save, never an effect.
  const save = async () => {
    setBusy(true);
    setSaved(false);
    setError(null);
    try {
      const value = await readingRoutes({ synthesis: synthesis || null, ask: ask || null });
      if (!mounted.current) return;
      setRoutes(value);
      setSynthesis(value.synthesis ?? INHERIT);
      setAsk(value.ask ?? INHERIT);
      setSaved(true);
    } catch {
      if (mounted.current) setError("未能保存，请确认本机伴侣已升级后重试。");
    } finally {
      if (mounted.current) setBusy(false);
    }
  };

  const dirty = routes !== null && (synthesis !== (routes.synthesis ?? INHERIT) || ask !== (routes.ask ?? INHERIT));
  const synthesisChoices = routes ? choices(routes, synthesis || null) : [];
  const askChoices = routes ? choices(routes, ask || null) : [];

  return <div className="media-reading-mode">
      {reading ? <p className="media-reading-note" role="status">正在读取模型路由…</p> : null}
      {routes ? <>
        <label className="media-reading-mode-picker"><span>结构化理解</span> <select
          value={synthesis}
          disabled={busy}
          onChange={(event) => { setSynthesis(event.target.value); setSaved(false); }}
        >
          <option value={INHERIT}>沿用当前自动选择</option>
          {synthesisChoices.map((item) => <option key={item.digest} value={item.digest}>{item.label}</option>)}
        </select></label>
        <label className="media-reading-mode-picker"><span>视频追问</span> <select
          value={ask}
          disabled={busy}
          onChange={(event) => { setAsk(event.target.value); setSaved(false); }}
        >
          <option value={INHERIT}>沿用当前自动选择</option>
          {askChoices.map((item) => <option key={item.digest} value={item.digest}>{item.label}</option>)}
        </select></label>
        <p className="media-reading-note">仅列出已验证可用的接收方；概念图沿用原有选择，不在此更改。</p>
        <p className="media-reading-note">更改自动理解所用的接收方需要重新授权。</p>
        <p className="media-reading-note">之后显式发起的追问会发送到所选接收方，可能产生费用。</p>
        <div className="media-reading-confirm-actions">
          <button type="button" className="media-reading-confirm-primary" disabled={busy || !dirty} onClick={() => void save()}>{busy ? "正在保存…" : "保存"}</button>
        </div>
        {saved ? <p className="media-reading-note" role="status">
          已保存：结构化理解 → {describe(routes, routes.synthesis)}；视频追问 → {describe(routes, routes.ask)}
        </p> : null}
      </> : null}
      {error ? <p className="media-reading-note is-warning" role="alert">{error}</p> : null}
    </div>;
}
