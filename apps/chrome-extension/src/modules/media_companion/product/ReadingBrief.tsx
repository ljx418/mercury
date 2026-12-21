import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import {
  RuntimeRequestError, downloadMediaDisplayFrame, getMediaDisplayGeneration, type MediaDisplayWorkspace,
  downloadMediaEvidenceThumbnail,
  getMediaDisplayWorkspace, getMediaWorkspaceComprehension, type MediaComprehensionProjection, getMediaSynthesisStatus,
  type MediaOutlineTask,
  type MediaSynthesisStatus
} from "../../../runtimeClient";

import { deriveKnowledge } from "./videoKnowledge";
import { compactBrief, highlightBrief } from "./compactBrief";
import { rationalToSeconds } from "./mediaDisplayTarget";
import { currentSemanticProjection, manifestMatchesWorkspace } from "./currentSemanticProjection";
import { mediaChapterPath, mediaTaskPath } from "./MediaWorkspaceRouter";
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
type SemanticProjection = NonNullable<ReturnType<typeof currentSemanticProjection>>;

/** The read interval while the surface is visible and nothing semantic is published. */
const PENDING_REFRESH_MS = 2500;

/**
 * The retained frames of ONE semantic projection, in reading order: the
 * evidence the brief itself cites first, then the chapter frames, then the
 * timeline moments. At most three are kept.
 */
function semanticFrames(projection: SemanticProjection): Frame[] {
  const frames = projection.evidenceCatalog.filter(e => e.kind === "frame" && e.thumbnailAvailable
    && Number.isFinite(e.timestampStartMs));
  const ids = [...(projection.grounded?.brief?.evidenceIds ?? []),
    ...projection.outline.chapters.map(c => c.representativeFrameEvidenceId),
    ...projection.timeline.moments.map(m => m.frameEvidenceId)];
  const ordered = [...ids.map(id => frames.find(e => e.evidenceId === id)).filter((e): e is typeof frames[number] => !!e), ...frames];
  // A cited chapter can contain a cutaway. Prefer images whose own OCR
  // or caption also supports the published brief, not adjacent narration.
  const scores = new Map(frames.map(frame => {
    const chapter = projection.outline.chapters.find(c =>
      c.startMs <= frame.timestampStartMs && frame.timestampStartMs < c.endMs);
    const visual = projection.evidenceCatalog.filter(e => e.timestampStartMs === frame.timestampStartMs
      && (e.kind === "vision_caption" || e.kind === "ocr_block")).map(e => e.excerpt).join(" ");
    const terms = new Set(Array.from(visual, (_, i) => visual.slice(i, i + 2))
      .filter(term => /^[\p{L}\d]{2}$/u.test(term)));
    const overlap = (text: string) => [...terms].filter(term => text.includes(term)).length;
    const score = overlap(projection.outline.summary) * 3
      + Math.min(4, chapter ? overlap(chapter.title + chapter.thesis) : 0);
    return [frame.evidenceId, score] as const;
  }));
  return ordered.filter((f, i, list) => list.findIndex(x => x.evidenceId === f.evidenceId) === i)
    .sort((a,b) => (scores.get(b.evidenceId) ?? 0) - (scores.get(a.evidenceId) ?? 0))
    .slice(0, 3)
    .map(item => ({ id: item.evidenceId, timestampStartMs: item.timestampStartMs }));
}

// A legacy generation has no v2 display binding. Read it through the same
// read-only comprehension endpoint as the workspace, never as a display grant.
function legacyBrief(p: MediaComprehensionProjection | null, task: MediaOutlineTask) {
  if (p?.schemaVersion !== "v3-media-workspace-comprehension-projection/v2" ||
    p.task.taskId !== task.taskId || p.task.sourceIdentity !== task.sourceIdentity ||
    p.task.taskRevision !== task.revision || p.task.outlineId !== p.outline.outlineId ||
    p.outline.taskId !== task.taskId || p.outline.taskRevision !== task.revision ||
    p.authorization.groundedTextCloudStatus !== "granted" || p.quality?.mode !== "grounded_model" ||
    !["complete", "limited"].includes(p.quality.status ?? "") || !p.grounded?.brief.text ||
    p.grounded.brief.text !== p.outline.summary || !p.outline.chapters.length ||
    !p.evidenceCatalog.length || p.evidenceCatalog.some(item => item.taskId !== task.taskId)) return null;
  return p;
}

/** What the synthesis status means for a reader; a read never bills anything. */
const STATUS_TEXT: Record<string, string> = {
  eligible: "完整理解可生成",
  pending: "完整理解生成中",
  published: "完整理解已发布",
  blocked: "完整理解暂不可用",
  unavailable: "完整理解暂不可用"
};

function openWorkspacePath(path: string) {
  void chrome.tabs.create({ url: chrome.runtime.getURL("workspace.html" + path) });
}

// A read-only view: opening a panel never schedules synthesis.
export function ReadingBrief({ task, onOpen, onAsk }: ReadingBriefProps) {
  const [offline, setOffline] = useState(false);
  const [workspace, setWorkspace] = useState<MediaDisplayWorkspace | null>(null);
  const [display, setDisplay] = useState<{ workspace: MediaDisplayWorkspace; frame: Frame } | null>(null);
  const [status, setStatus] = useState<MediaSynthesisStatus | null>(null);
  const [legacy, setLegacy] = useState<MediaComprehensionProjection | null>(null);
  useEffect(() => {
    let active = true;
    let serial = 0;
    let timer: number | undefined;
    let remaining = 120;
    const read = async () => {
      const id = ++serial;
      window.clearTimeout(timer);
      try {
        const started = performance.now();
        const next = await getMediaDisplayWorkspace(task.taskId);
        if (!active || id !== serial) return;
        const fallback = next.semanticState === "legacy_readonly"
          ? await getMediaWorkspaceComprehension(task.taskId, task.revision) : null;
        if (!active || id !== serial) return;
        setOffline(false);
        setWorkspace(next);
        setLegacy(fallback);
        if (typeof performance.measure === "function") {
          performance.clearMeasures("navia:brief-fetch");
          performance.measure("navia:brief-fetch", {start: started});
        }
        if (currentSemanticProjection(next, task) || legacyBrief(fallback, task)) return;
        const state = await getMediaSynthesisStatus(task.taskId, task.revision);
        if (!active || id !== serial) return;
        setStatus(state);
        if (remaining-- > 0 && (state.state === "pending" || state.state === "published" || state.state === "eligible")) {
          timer = window.setTimeout(refresh, state.state === "eligible" ? 15000 : PENDING_REFRESH_MS);
        }
      } catch (error) {
        if (!active || id !== serial) return;
        setOffline(error instanceof RuntimeRequestError && error.kind === "transport");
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
      window.clearTimeout(timer);
      channel?.close();
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [task.taskId, task.sourceIdentity, task.revision]);

  // A projection of another source or revision is never shown.
  const semantic = workspace?.semanticState === "legacy_readonly"
    ? legacyBrief(legacy, task) : workspace ? currentSemanticProjection(workspace, task) : null;
  const semanticFrameList = semantic ? semanticFrames(semantic) : [];
  const evidence = semanticFrameList[0] ?? null;
  useEffect(() => {
    const generation = workspace?.display?.generationId;
    if (!workspace || workspace.semanticState !== "current" || !semantic || evidence || !generation || workspace.display.state !== "committed") return;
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
  const knowledge = useMemo(() => semantic ? deriveKnowledge(semantic) : null, [semantic]);
  const summary = semantic?.outline.summary ?? bound?.outline.summary;

  // The semantic brief is shown WHOLE: it is never compacted or clamped.
  const semanticText = semantic?.outline.summary ?? "";
  const brief = useMemo(() => summary ? compactBrief(summary) || "请打开详情查看完整内容。" : "", [summary]);
  const shownText = semantic ? semanticText : brief;
  const thesis = useMemo(() => {
    if (!semanticText) return null;
    const head = semanticText.match(/^[^。！？!?\n，；]*[。！？!?\n，；]?/)?.[0] ?? "";
    return { head, rest: semanticText.slice(head.length) };
  }, [semanticText]);
  // Local outlines omit thumbnailAvailable. Only try retained artifacts of this exact task.
  const displayFrame = semantic && display?.workspace === workspace ? display.frame : null;
  const candidates = (bound?.evidenceCatalog ?? []).filter(item =>
    item.taskId === task.taskId && item.kind === "frame" && Number.isFinite(item.timestampStartMs));
  const preferred = new Set(bound?.outline.sections?.[0]?.evidenceIds);
  candidates.sort((a,b) => Number(preferred.has(b.evidenceId)) - Number(preferred.has(a.evidenceId)));
  const frames: Frame[] = [...semanticFrameList, displayFrame, ...candidates.slice(0, 3).map(item =>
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
  // The time of a retained frame opens its own chapter, or the timeline.
  const openTimeLocation = (ms: number) => {
    const chapter = semantic?.outline.chapters.find(c => ms >= c.startMs && ms < c.endMs);
    openWorkspacePath(chapter ? mediaChapterPath(task.taskId, chapter.chapterId) : mediaTaskPath(task.taskId, "timeline"));
  };

  if (!summary) return workspace?.binding?.sourceIdentity === task.sourceIdentity &&
    workspace.binding.taskId === task.taskId ? <button type="button" onClick={onOpen}>查看视频详情</button> : null;
  const statusText = status ? STATUS_TEXT[status.state] ?? "完整理解尚未发布" : "完整理解尚未发布";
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
      {semantic
        ? <p className="reading-brief-text is-full">
          {thesis?.head ? <strong className="reading-brief-thesis">{thesis.head}</strong> : null}
          {thesis?.rest ? highlightBrief(thesis.rest).map((span,i) =>
            span.strong ? <strong key={i}>{span.text}</strong> : span.text) : null}
        </p>
        : <p className="reading-brief-prompt">完整理解尚未在此处展示，请打开详情查看。</p>}
    </div>
    {!semantic && <p className="reading-brief-status" role="status">
      {statusText}{status?.budgetExhausted ? " · 本次额度已用尽" : ""} · 打开详情可查看或申请完整理解
    </p>}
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
        {timestamp && visibleFrame
          ? <button type="button" className="reading-brief-time-link" onClick={() => openTimeLocation(visibleFrame.timestampStartMs)}>
            <time>{timestamp}</time>
          </button>
          : null}
        <span>视频画面</span>
      </figcaption>
    </figure> : <small className="brief-no-frame">{visibleFrame ? "暂时无法读取画面" : "此任务未留存视频截图"}</small>}
    <div className="reading-brief-actions">
      <button type="button" className="reading-brief-open" onClick={() => onOpen()}>{semantic ? "查看详情" : "查看与理解"}</button>
      <button type="button" className="reading-brief-ask" onClick={() => onAsk(shownText)}>追问视频</button>
    </div>
    {!semantic && brief && <details className="reading-brief-local">
      <summary>转写摘录（本地证据，未生成完整理解）</summary>
      <p className="reading-brief-text">{highlightBrief(brief).map((span,i) =>
        span.strong ? <strong key={i}>{span.text}</strong> : span.text)}</p>
    </details>}
    {knowledge?.arguments.length ? <details className="reading-brief-chapters">
      <summary>观点与出处 · {knowledge.arguments.length}</summary>
      {knowledge.arguments.map(a => <article key={a.id}>
        <p>{a.text}</p>
        {a.evidenceIds.map(id => {
          const unit = knowledge.units.find(u => u.evidenceId === id);
          const hint = knowledge.inquiry.passages.find(p => p.id === id)?.cues[0];
          return unit && <button type="button" key={id} onClick={() => openWorkspacePath(
            "#/media/tasks/" + encodeURIComponent(task.taskId) + "/evidence/" + encodeURIComponent(id)
          )}><time>{formatElapsedVideoTime(unit.startMs)}</time>{hint || "核对证据"}</button>;
        })}
      </article>)}
    </details> : null}
    {semantic && <details className="reading-brief-chapters">
      <summary>按章节阅读 · {semantic.outline.chapters.length}</summary>
      {semantic.outline.chapters.map(ch => <article key={ch.chapterId}>
        <button type="button" onClick={() => openWorkspacePath(mediaChapterPath(task.taskId, ch.chapterId))}><time>{formatElapsedVideoTime(ch.startMs)}</time>{ch.title}</button>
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
