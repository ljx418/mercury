import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import {
  RuntimeRequestError, downloadMediaDisplayFrame, getMediaDisplayGeneration, type MediaDisplayWorkspace,
  downloadMediaEvidenceThumbnail,
  getMediaDisplayWorkspace,
  type MediaOutlineTask
} from "../../../runtimeClient";
import { compactBrief, highlightBrief } from "./compactBrief";
import { rationalToSeconds } from "./mediaDisplayTarget";
import { currentSemanticProjection, manifestMatchesWorkspace } from "./currentSemanticProjection";
import { mediaChapterPath } from "./MediaWorkspaceRouter";
import { formatElapsedVideoTime } from "./mediaTimelineState";
import "./ReadingBrief.css";

export type ReadingBriefProps = {
  task: MediaOutlineTask;
  /** Opens the full brief surface; wired by the caller. */
  onOpen: () => void;
  onAsk: (brief: string) => void;
};

type Frame = { id: string; generation?: string; timestampStartMs: number };
type FrameState = { identity: string; url: string | null; timestampStartMs: number };

function currentFrame(projection: NonNullable<ReturnType<typeof currentSemanticProjection>>): Frame | null {
  const frames = projection.evidenceCatalog.filter(e => e.kind === "frame" && e.thumbnailAvailable
    && Number.isFinite(e.timestampStartMs));
  const ids = [...projection.outline.chapters.map(c => c.representativeFrameEvidenceId),
    ...projection.timeline.moments.map(m => m.frameEvidenceId)];
  const item = ids.map(id => frames.find(e => e.evidenceId === id)).find(Boolean) ?? frames[0];
  return item ? { id: item.evidenceId, timestampStartMs: item.timestampStartMs } : null;
}

// A read-only view: opening a panel never schedules synthesis.
export function ReadingBrief({ task, onOpen, onAsk }: ReadingBriefProps) {
  const [offline, setOffline] = useState(false);
  const [workspace, setWorkspace] = useState<MediaDisplayWorkspace | null>(null);
  const [display, setDisplay] = useState<{ workspace: MediaDisplayWorkspace; frame: Frame } | null>(null);
  useEffect(() => {
    let active = true;
    let serial = 0;
    const read = async () => {
      const id = ++serial;
      try {
        const workspace = await getMediaDisplayWorkspace(task.taskId);
        if (active && id === serial) {
          setOffline(false);
          setWorkspace(workspace);
        }
      } catch (error) {
        if (!active || id !== serial) return;
        const unavailable = error instanceof RuntimeRequestError && error.kind === "transport";
        setOffline(unavailable);
        if (!unavailable) setWorkspace(null);
      }
    };
    void read();
    const refresh = () => { if (document.visibilityState === "visible") void read(); };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    const channel = typeof BroadcastChannel === "function" ? new BroadcastChannel("navia:reading-ready") : null;
    if (channel) channel.onmessage = ({ data }) => {
      if (data === task.taskId) refresh();
    };
    return () => {
      active = false;
      channel?.close();
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [task.taskId, task.sourceIdentity, task.revision]);

  // A projection of another source or revision is never shown.
  const semantic = useMemo(() => workspace ? currentSemanticProjection(workspace, task) : null, [workspace, task]);
  const evidence = semantic && currentFrame(semantic);
  useEffect(() => {
    const generation = workspace?.display?.generationId;
    if (!workspace || !semantic || evidence || !generation || workspace.display.state !== "committed") return;
    let active = true;
    void getMediaDisplayGeneration(task.taskId, generation).then(manifest => {
      if (!active || !manifestMatchesWorkspace(manifest, workspace, semantic)) return;
      const frame = manifest.frames.find(f => f.frameId === manifest.chapters[0]?.frameId);
      if (frame) setDisplay({ workspace, frame: { id: frame.frameId, generation,
        timestampStartMs: rationalToSeconds(frame.timelineTime).roundedMs } });
    }).catch(() => { /* A missing optional frame must not block reading. */ });
    return () => { active = false; };
  }, [workspace, semantic, evidence?.id, task.taskId]);
  const local = task.projections;
  const bound = local?.task.taskId === task.taskId
    && local.task.sourceIdentity === task.sourceIdentity && local.task.revision === task.revision
    && local.outline.taskId === task.taskId && local.outline.taskRevision === task.revision
    && local.outline.outlineId === task.currentOutlineId ? local : null;
  const summary = semantic?.outline.summary ?? bound?.outline.summary;

  const brief = useMemo(() => summary ? compactBrief(summary) || "请打开详情查看完整内容。" : "", [summary]);
  // Local outlines omit thumbnailAvailable. Only try retained artifacts of this exact task.
  const displayFrame = semantic && display?.workspace === workspace ? display.frame : null;
  const candidates = (bound?.evidenceCatalog ?? []).filter(item =>
    item.taskId === task.taskId && item.kind === "frame" && Number.isFinite(item.timestampStartMs));
  const preferred = new Set(bound?.outline.sections?.[0]?.evidenceIds);
  candidates.sort((a,b) => Number(preferred.has(b.evidenceId)) - Number(preferred.has(a.evidenceId)));
  const frames: Frame[] = [evidence, displayFrame, ...candidates.slice(0, 3).map(item =>
    ({ id: item.evidenceId, timestampStartMs: item.timestampStartMs }))]
    .filter((f): f is Frame => !!f).filter((f,i,list) => list.findIndex(x => x.id === f.id) === i).slice(0, 3);
  const frameIdentity = JSON.stringify([task.taskId, task.revision, task.sourceIdentity, task.currentOutlineId, frames]);
  const [frameState, setFrameState] = useState<FrameState | null>(null);
  const [enlarged, setEnlarged] = useState(false);
  const viewerRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const captionId = useId();

  // The frame blob belongs to ONE identity: a task, source or revision change
  // releases it and a late answer of another identity is never shown.
  useEffect(() => {
    let disposed = false;
    const objectUrls: string[] = [];
    setFrameState(null);
    setEnlarged(false);
    if (!frames.length) return;
    void (async () => {
      for (const frame of frames) {
        try {
          const blob = frame.generation
            ? await downloadMediaDisplayFrame(task.taskId, frame.generation, frame.id)
            : await downloadMediaEvidenceThumbnail(task.taskId, frame.id);
          if (disposed) return;
          const url = URL.createObjectURL(blob);
          objectUrls.push(url);
          setFrameState({ identity: frameIdentity, url, timestampStartMs: frame.timestampStartMs });
          return;
        } catch (error) {
          if (disposed) return;
          if (!(error instanceof RuntimeRequestError && error.httpStatus === 404)) break;
        }
      }
      setFrameState({ identity: frameIdentity, url: null, timestampStartMs: 0 });
    })();
    return () => {
      disposed = true;
      objectUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [task.taskId, frameIdentity]);

  const visibleFrame = frameState?.identity === frameIdentity ? frameState : null;
  useEffect(() => {
    if (enlarged) viewerRef.current?.showModal();
  }, [enlarged]);
  const closeViewer = () => {
    setEnlarged(false);
    triggerRef.current?.focus({ preventScroll: true });
  };
  const timestamp = visibleFrame?.url ? formatElapsedVideoTime(visibleFrame.timestampStartMs) : null;

  if (!summary) return workspace?.binding?.sourceIdentity === task.sourceIdentity &&
    workspace.binding.taskId === task.taskId ? <button type="button" onClick={onOpen}>查看视频详情</button> : null;
  return <section className="reading-brief" data-testid="reading-brief" aria-label="视频简报">
    <header className="reading-brief-head">
      <h3>视频简报</h3>
      <span className="reading-brief-source" data-source={semantic ? "semantic" : "local"}>{semantic ? "核心观点" : "转写摘录"}</span>
    </header>
    {offline && <small role="status">连接中断，当前为上次读取的内容</small>}
    <div
      className="reading-brief-card"
      role="button"
      tabIndex={0}
      aria-label="双击或按回车打开完整简报"
      onDoubleClick={() => onOpen()}
      onKeyDown={(event: ReactKeyboardEvent<HTMLDivElement>) => {
        if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onOpen(); }
      }}
    >
      <p className="reading-brief-text">{highlightBrief(brief).map((span,i) =>
        span.strong ? <strong key={i}>{span.text}</strong> : span.text)}</p>
    </div>
    {frames.length > 0 && (!visibleFrame || visibleFrame.url) ? <figure className="reading-brief-frame" data-state={visibleFrame?.url ? "ready" : "loading"}>
      <button
        type="button"
        ref={triggerRef}
        className="reading-brief-frame-button"
        aria-haspopup="dialog"
        aria-describedby={captionId}
        aria-label={`放大查看${timestamp ? ` ${timestamp}` : ""} 的画面证据`}
        disabled={!visibleFrame?.url}
        onClick={() => setEnlarged(true)}
      >
        {visibleFrame?.url
          ? <img src={visibleFrame.url} alt="" loading="lazy" />
          : <span className="reading-brief-frame-empty">{visibleFrame ? "画面暂不可用" : "正在读取画面"}</span>}
      </button>
      <figcaption id={captionId}>
        {timestamp ? <time>{timestamp}</time> : null}
        <span>视频画面</span>
      </figcaption>
    </figure> : <small className="brief-no-frame">{visibleFrame ? "暂时无法读取画面" : "此任务未留存视频截图"}</small>}
    <div className="reading-brief-actions">
      <button type="button" className="reading-brief-open" onClick={() => onOpen()}>{semantic ? "查看详情" : "查看与理解"}</button>
      <button type="button" className="reading-brief-ask" onClick={() => onAsk(brief)}>追问视频</button>
    </div>
    {semantic && <details className="reading-brief-chapters">
      <summary>按章节阅读 · {semantic.outline.chapters.length}</summary>
      {semantic.outline.chapters.map(ch => <article key={ch.chapterId}>
        <button type="button" onClick={() => void chrome.tabs.create({
          url: chrome.runtime.getURL("workspace.html" + mediaChapterPath(task.taskId, ch.chapterId))
        })}><time>{formatElapsedVideoTime(ch.startMs)}</time>{ch.title}</button>
        <p>{ch.thesis}</p>
      </article>)}
    </details>}
    {enlarged && visibleFrame?.url ? <dialog
      className="reading-brief-viewer"
      onCancel={closeViewer}
      onClick={event => { if (event.target === event.currentTarget) closeViewer(); }}
      aria-label="画面预览"
      ref={viewerRef}
    >
      <img src={visibleFrame.url} alt={`${timestamp ?? ""} 画面证据`} />
      <p>{timestamp ? `${timestamp} · ` : ""}视频画面</p>
      <button type="button" onClick={closeViewer}>关闭</button>
    </dialog> : null}
  </section>;
}
