import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { ReactFlow, Background, Controls, MiniMap, useNodesState, type Edge, type Node, type NodeChange, type NodeMouseHandler } from "@xyflow/react";
import { DataSet } from "vis-data";
import { Timeline } from "vis-timeline";
import "@xyflow/react/dist/style.css";
import "vis-timeline/styles/vis-timeline-graph2d.min.css";
import {
  downloadMediaDisplayFrame,
  downloadMediaEvidenceThumbnail,
  cancelMediaConceptOperation,
  getMediaConceptGeneration,
  getMediaConceptLayout,
  getMediaConceptOperation,
  getMediaConceptStatus,
  requestMediaConceptGeneration,
  saveMediaConceptLayout,
  servedCatalogSha256,
  type MediaComprehensionChapter,
  type MediaComprehensionProjection as LegacyMediaComprehensionProjection,
  type MediaConceptEdge,
  type MediaConceptGraph,
  type MediaConceptLayout,
  type MediaConceptNode,
  type MediaConceptPosition,
  type MediaConceptStatus,
  type MediaConceptOperation,
  type MediaDisplayBinding,
  type MediaDisplayChapter,
  type MediaDisplayFrame,
  type MediaOutlineTask,
  RuntimeRequestError,
} from "../../../runtimeClient";
import { MediaJumpbackController, type MediaDisplaySeekReceipt, type MediaJumpbackOrigin, type MediaSeekReceipt } from "./MediaJumpbackController";
import { mediaChapterPath, mediaConceptPath, mediaTaskPath } from "./MediaWorkspaceRouter";
import { recordEvidenceReturn } from "./evidenceReturn";
// The ONE visible elapsed time formatter and the shared range rules of the
// timeline.  Every visible time of the product is the elapsed video time of
// the current source, including zero and more than one hour.
import {
  chapterIdAtElapsed,
  clampElapsedMs,
  elapsedVideoTimeAxisLabels,
  formatElapsedVideoTime as formatTime,
  nextTimelineCursorMs,
  timelineZoomBounds,
} from "./mediaTimelineState";

export type MediaComprehensionViewProjection = Omit<LegacyMediaComprehensionProjection, "schemaVersion"> & {
  schemaVersion: LegacyMediaComprehensionProjection["schemaVersion"] | "navia-semantic-projection/v1";
};
type MediaComprehensionProjection = MediaComprehensionViewProjection;


export type MediaDisplayChapterBinding = {
  generationId: string;
  manifestSha256: string;
  // GC-B6AE-C (F3): the COMPLETE binding of the generation.  The exact
  // seek target digest is computed from it, so it must be the real one.
  binding: MediaDisplayBinding;
  chapters: MediaDisplayChapter[];
  frames: MediaDisplayFrame[];
};

/** The ITEM of the media timeline: one moment of the current projection. */
type MediaTimelineItem = {
  id: string;
  group: string;
  start: Date;
  content: string;
  kind: string;
  timestampMs: number;
  thumbnail: string | null;
  title: string;
  className: string;
};

/**
 * A seek receipt that belongs to ONE identity.
 *
 * The receipt, the busy state and the failure of a task, a revision, a
 * generation or a target that no longer applies are never shown: the late
 * result of a previous identity is dropped and the state of a previous
 * identity never survives the change.
 */
export function useFencedSeekReceipt<T>(identity: string): {
  receipt: T | null;
  busy: boolean;
  error: string | null;
  run: (action: () => Promise<T>) => void;
} {
  const [receiptState, setReceiptState] = useState<{ identity: string; receipt: T } | null>(null);
  const [busyState, setBusyState] = useState<{ identity: string; busy: boolean } | null>(null);
  const [errorState, setErrorState] = useState<{ identity: string; error: string } | null>(null);
  const generationRef = useRef(0);
  useEffect(() => {
    // The IDENTITY changed: every late result of the previous identity is
    // dropped.
    generationRef.current += 1;
  }, [identity]);
  const receipt = receiptState?.identity === identity ? receiptState.receipt : null;
  const busy = busyState?.identity === identity ? busyState.busy : false;
  const error = errorState?.identity === identity ? errorState.error : null;
  const run = (action: () => Promise<T>) => {
    const generation = ++generationRef.current;
    setBusyState({ identity, busy: true });
    setErrorState(null);
    void action().then((value) => {
      if (generation !== generationRef.current) return;
      setReceiptState({ identity, receipt: value });
      setBusyState({ identity, busy: false });
    }).catch((failure) => {
      if (generation !== generationRef.current) return;
      setBusyState({ identity, busy: false });
      setErrorState({ identity, error: failure instanceof Error ? failure.message : "播放器定位失败" });
    });
  };
  return { receipt, busy, error, run };
}

export function SemanticOutlineView({ task, projection, selectedChapterId = null, display = null }: { task: MediaOutlineTask; projection: MediaComprehensionProjection; selectedChapterId?: string | null; display?: MediaDisplayChapterBinding | null }) {
  const [presentation, setPresentation] = useState<"video" | "article" | "note" | "column">("video");
  const recoveryFocusPending = useRef(false);
  const frameCount = projection.evidenceCatalog.filter((item) => item.kind === "frame").length;
  const chapterUnavailable = Boolean(selectedChapterId && !projection.outline.chapters.some((item) => item.chapterId === selectedChapterId));
  useEffect(() => {
    if (selectedChapterId || !recoveryFocusPending.current) return;
    recoveryFocusPending.current = false;
    document.querySelector<HTMLAnchorElement>(".media-semantic-outline .media-chapter-index a")?.focus();
  }, [selectedChapterId]);
  useEffect(() => {
    if (!selectedChapterId || !projection.outline.chapters.some((item) => item.chapterId === selectedChapterId)) return;
    setPresentation("video");
    const timer = window.setTimeout(() => {
      const chapter = document.getElementById(selectedChapterId);
      if (chapter instanceof HTMLDetailsElement) chapter.open = true;
      chapter?.scrollIntoView({ block: "start", behavior: "smooth" });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [selectedChapterId, projection.outline.contentSha256]);
  return <section className="media-semantic-outline" data-testid="media-semantic-outline">
    <header className="media-view-intro">
      <div><p>STRUCTURED OUTLINE</p><h2>{projection.outline.title}</h2></div>
      <span>{projection.outline.chapters.length} 章 · {formatTime(projection.task.mediaDurationMs)}</span>
    </header>
    {chapterUnavailable ? <p role="alert" className="media-chapter-unavailable">该章节不属于当前视频任务。<a href={mediaTaskPath(task.taskId, "outline")} onClick={() => { recoveryFocusPending.current = true; }}>返回本任务大纲</a></p> : null}
    <div className="media-outline-presentation" role="group" aria-label="大纲呈现方式">
      <button className={presentation === "video" ? "active" : ""} onClick={() => setPresentation("video")} type="button">视频章节</button>
      <button className={presentation === "article" ? "active" : ""} onClick={() => setPresentation("article")} type="button">知识长文</button>
      <button className={presentation === "note" ? "active" : ""} onClick={() => setPresentation("note")} type="button">图文笔记</button>
      <button className={presentation === "column" ? "active" : ""} onClick={() => setPresentation("column")} type="button">深度专栏</button>
    </div>
    <article className={`media-editorial-lead presentation-${presentation}`}>
      <p className="media-editorial-kicker">{presentationLabel(presentation)}</p>
      <h3>{projection.outline.title}</h3>
      <p>{projection.outline.summary}</p>
      <FrameStack task={task} projection={projection} evidenceIds={projection.evidenceCatalog.filter((item) => item.kind === "frame").slice(0, 4).map((item) => item.evidenceId)} originKey={`lead-${presentation}`} compact />
    </article>
    {frameCount === 0 ? <VisualEvidenceNotice /> : null}
  <OutlinePresentationContent task={task} projection={projection} presentation={presentation} display={display} />
  </section>;
}


function OutlinePresentationContent({ task, projection, presentation, display = null }: { task: MediaOutlineTask; projection: MediaComprehensionProjection; presentation: "video" | "article" | "note" | "column"; display?: MediaDisplayChapterBinding | null }) {
  const chapters = projection.outline.chapters;
  if (presentation === "video") return <div data-outline-layout="video">
    <nav className="media-chapter-index" aria-label="章节目录">
      {chapters.map((chapter) => <a key={chapter.chapterId} href={mediaChapterPath(task.taskId, chapter.chapterId)}><time>{formatTime(chapter.startMs)}</time><span><strong>{chapter.title}</strong><small>{chapter.thesis}</small></span></a>)}
    </nav>
    <div className="media-chapter-list">
      {chapters.map((chapter, index) => <details id={chapter.chapterId} key={chapter.chapterId} open={index === 0}>
        <summary><span>{String(index + 1).padStart(2, "0")}</span><div><time>{formatTime(chapter.startMs)} - {formatTime(chapter.endMs)}</time><strong>{chapter.title}</strong></div></summary>
        <div className="media-chapter-body"><ChapterFrameStack task={task} projection={projection} chapter={chapter} /><ChapterDisplayFrame task={task} display={display} chapter={chapter} /><ChapterCopy task={task} chapter={chapter} /></div>
      </details>)}
    </div>
  </div>;
  if (presentation === "article") return <div className="media-knowledge-article" data-outline-layout="article">
    {chapters.map((chapter, index) => <article key={chapter.chapterId}>
      <header><span>{String(index + 1).padStart(2, "0")}</span><div><time>{formatTime(chapter.startMs)}</time><h3>{chapter.title}</h3></div></header>
      <div className="media-knowledge-article-body"><ChapterFrameStack task={task} projection={projection} chapter={chapter} compact /><div><p className="media-article-thesis">{chapter.thesis}</p>{chapter.keyPoints.map((point) => <p key={point}>{point}</p>)}<ComprehensionSeekButton task={task} timestampMs={chapter.startMs} origin="chapter" label="回到原片核对" compact /></div></div>
    </article>)}
  </div>;
  if (presentation === "note") return <div className="media-visual-notes" data-outline-layout="note">
    {chapters.map((chapter, index) => <article key={chapter.chapterId}>
      <ChapterFrameStack task={task} projection={projection} chapter={chapter} compact />
      <div><span className="media-note-index">NOTE {String(index + 1).padStart(2, "0")}</span><h3>{chapter.title}</h3><p>{chapter.thesis}</p><ul>{chapter.keyPoints.slice(0, 3).map((point) => <li key={point}>{point}</li>)}</ul><ComprehensionSeekButton task={task} timestampMs={chapter.startMs} origin="chapter" label={formatTime(chapter.startMs)} compact /></div>
    </article>)}
  </div>;
  return <div className="media-deep-column" data-outline-layout="column">
    <aside><strong>本期论述路径</strong>{chapters.map((chapter, index) => <a href={`#column-${chapter.chapterId}`} key={chapter.chapterId}><span>{index + 1}</span>{chapter.title}</a>)}</aside>
    <div>{chapters.map((chapter, index) => <section id={`column-${chapter.chapterId}`} key={chapter.chapterId}><header><span>SECTION {String(index + 1).padStart(2, "0")}</span><time>{formatTime(chapter.startMs)}–{formatTime(chapter.endMs)}</time></header><h3>{chapter.title}</h3><p className="media-column-thesis">{chapter.thesis}</p><ChapterFrameStack task={task} projection={projection} chapter={chapter} compact /><ol>{chapter.keyPoints.map((point) => <li key={point}>{point}</li>)}</ol>{chapter.evidenceNote ? <blockquote>{chapter.evidenceNote}</blockquote> : null}</section>)}</div>
  </div>;
}


/**
 * The committed display frame of one chapter.
 *
 * The display frame is rendered *alongside* the existing semantic citation
 * thumbnails: it never replaces them and its frame id never becomes a
 * semantic evidence id.
 */
export function ChapterDisplayFrame({ task, display, chapter }: { task: MediaOutlineTask; display: MediaDisplayChapterBinding | null; chapter: MediaComprehensionChapter }) {
  const [url, setUrl] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "ready" | "failed">("idle");
  const displayChapter = display?.chapters.find((item) => item.chapterId === chapter.chapterId) ?? null;
  const frame = displayChapter
    ? display?.frames.find((item) => item.frameId === displayChapter.frameId) ?? null
    : null;

  useEffect(() => {
    if (!display || !displayChapter || !frame) {
      setUrl(null);
      setState("idle");
      return;
    }
    let cancelled = false;
    let objectUrl: string | null = null;
    // The STALE image of the previous generation is CLEARED: a released
    // object URL is never rendered and the frame of another task or
    // generation never survives a change of the identity.
    setUrl(null);
    setState("loading");
    downloadMediaDisplayFrame(task.taskId, display.generationId, frame.frameId)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
        setState("ready");
      })
      .catch(() => {
        if (!cancelled) setState("failed");
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [task.taskId, display?.generationId, displayChapter?.frameId, frame?.frameId]);

  if (!display || !displayChapter || !frame) return null;
  if (state === "failed") {
    return <p role="status" className="media-display-frame-unavailable">截图不可用</p>;
  }
  return <figure className="media-display-frame" data-testid="media-display-frame" data-frame-id={frame.frameId}>
    {state === "ready" && url
      ? <img src={url} alt={`章节截图 ${chapter.title}`} width={frame.widthPx} height={frame.heightPx} />
      : <span role="status">准备截图中</span>}
    <figcaption>{formatTime(displayChapter.startMs)} - {formatTime(displayChapter.endMs)}</figcaption>
    <DisplaySeekAction task={task} display={display} chapter={displayChapter} frame={frame} />
  </figure>;
}

/**
 * The exact seek of one committed display frame.
 *
 * The action sends the EXACT rational target of the frame through the
 * production seek adapter.  The receipt keeps the three facts apart: the
 * target was bound, the command was accepted and an observed time was
 * available.  A frame that was presented is never claimed.
 */
function DisplaySeekAction({
  task,
  display,
  chapter,
  frame
}: {
  task: MediaOutlineTask;
  display: MediaDisplayChapterBinding;
  chapter: MediaDisplayChapter;
  frame: MediaDisplayFrame;
}) {
  // The receipt belongs to the CURRENT identity: the receipt of another
  // generation, chapter or frame is never shown and a late result is dropped.
  const identity = `${task.taskId}:${task.revision}:${display.generationId}:${chapter.chapterId}:${frame.frameId}`;
  const { receipt, busy, run } = useFencedSeekReceipt<MediaDisplaySeekReceipt>(identity);
  const seek = () => run(() => new MediaJumpbackController().seekToDisplayTarget(
    task.sourceIdentity,
    chapter.seekTarget,
    { startMs: chapter.startMs, endMs: chapter.endMs },
    "frame",
    {
      binding: display.binding,
      displayGenerationId: display.generationId,
      manifestSha256: display.manifestSha256,
      chapterId: chapter.chapterId,
      frameId: frame.frameId
    }
  ));
  return (
    <span className="media-seek-control">
      <button
        type="button"
        data-display-seek="true"
        data-display-seek-chapter={chapter.chapterId}
        data-display-seek-target={`${chapter.seekTarget.numerator}/${chapter.seekTarget.denominator}`}
        onClick={(event) => { event.stopPropagation(); void seek(); }}
        disabled={busy}
      >{busy ? "定位中…" : "跳到该帧"}</button>
      {receipt ? (
        <small
          role="status"
          data-display-seek-outcome={receipt.targetBound && receipt.commandAccepted ? "located" : "blocked"}
          data-display-seek-target-sha256={receipt.targetSha256 ?? ""}
          data-display-seek-target-bound={String(receipt.targetBound)}
          data-display-seek-command-accepted={String(receipt.commandAccepted)}
          data-display-seek-observed-ms={receipt.observedMs === null ? "" : String(receipt.observedMs)}
          data-display-seek-failure={receipt.failureCode ?? ""}
        >{receipt.failureCode
          ? `未定位 · ${receipt.failureCode}`
          : receipt.observedTimeAvailable
            ? `已发送定位 · 时间回读 ${formatTime(receipt.observedMs ?? 0)}`
            : "已发送定位 · 未回读时间"}</small>
      ) : null}
    </span>
  );
}

function ChapterCopy({ task, chapter }: { task: MediaOutlineTask; chapter: MediaComprehensionChapter }) {
  return <div className="media-chapter-copy"><p>{chapter.thesis}</p><ol>{chapter.keyPoints.map((point) => <li key={point}>{point}</li>)}</ol>{chapter.evidenceNote ? <p className="media-evidence-note"><strong>证据校核</strong>{chapter.evidenceNote}</p> : null}<div className="media-chapter-actions"><ComprehensionSeekButton task={task} timestampMs={chapter.startMs} origin="chapter" label="从本章播放" /><EvidenceLinks taskId={task.taskId} ids={chapter.evidenceIds} originKey={`chapter-${chapter.chapterId}`} /></div></div>;
}


function VisualEvidenceNotice() {
  return <div className="media-visual-evidence-notice" role="status"><strong>本轮只完成了文字分析</strong><p>本次任务在视频下载、抽帧或画面理解阶段未能发布截图；“高质量图文大纲”不会补造画面。请先在 Settings / 媒体与语音确认“B站登录态下载”已启用且验证通过，再从侧边栏重新分析当前视频。新任务会复用一次下载的本地缓存并重新抽帧。</p></div>;
}


export function InteractiveTimelineView({ task, projection }: { task: MediaOutlineTask; projection: MediaComprehensionProjection }) {
  const viewport = useRef<HTMLDivElement>(null);
  const timelineRef = useRef<Timeline | null>(null);
  const itemsRef = useRef<DataSet<MediaTimelineItem> | null>(null);
  // The OBSERVED playback position of the current source.  It comes from a
  // playback read and it is never invented by the keyboard.
  const [observedMs, setObservedMs] = useState<number | null>(null);
  // The INSPECTED position of the user.  It is an inspection of the
  // timeline and it is never presented as an observed playback.
  const [inspectedMs, setInspectedMs] = useState<number | null>(null);
  const [seekReceipt, setSeekReceipt] = useState<MediaSeekReceipt | null>(null);
  // The LIFECYCLE of the current timeline instance: a selection of a
  // destroyed timeline never publishes a receipt.
  const timelineLifecycleRef = useRef(0);
  // The GENERATION of the seeks of this timeline: a late result of a
  // previous seek is dropped.
  const seekGenerationRef = useRef(0);
  const duration = Math.max(1, projection.task.mediaDurationMs);
  const hasFrames = projection.evidenceCatalog.some((item) => item.kind === "frame");
  const thumbnailUrls = useFrameThumbnailUrls(task.taskId, projection);
  // The internal Date origin of the timeline.  It is never visible: every
  // visible time is the elapsed video time of the current source.
  const origin = Date.UTC(2020, 0, 1);
  const chapters = projection.outline.chapters;
  const frameKey = projection.evidenceCatalog.filter((item) => item.kind === "frame")
    .map((item) => item.evidenceId).join(":");

  // The items of the timeline.  They are built from the CURRENT projection
  // and from the thumbnails that are already known.  A thumbnail that
  // arrives later is updated IN PLACE: the window, the selection and the
  // scroll position of the timeline survive it.
  const buildItems = useCallback((urls: Map<string, string>): MediaTimelineItem[] => projection.timeline.moments.map((moment) => {
    const frameId = timelineFrameEvidenceId(moment.chapterId, moment.frameEvidenceId ?? null, projection);
    const thumbnail = frameId ? urls.get(frameId) ?? null : null;
    return {
      id: moment.momentId,
      group: moment.chapterId,
      start: new Date(origin + moment.timestampMs),
      content: moment.title,
      kind: moment.kind,
      timestampMs: moment.timestampMs,
      thumbnail,
      title: `${formatTime(moment.timestampMs)} ${moment.title}`,
      className: `media-vis-item kind-${moment.kind}${thumbnail ? " has-frame" : ""}`,
    };
  }), [projection.timeline.contentSha256, projection.outline.contentSha256, frameKey, origin]);

  useEffect(() => {
    let cancelled = false;
    const controller = new MediaJumpbackController();
    // The PLAYBACK facts of the previous task never survive a task change:
    // the observed position, the inspected position and the seek receipt
    // are reset here.
    setObservedMs(null);
    setInspectedMs(null);
    setSeekReceipt(null);
    const read = async () => {
      const value = await controller.read(task.sourceIdentity).catch(() => null);
      if (cancelled || !value) return;
      const next = clampElapsedMs(Math.round(value.currentTimeSeconds * 1000), duration);
      setObservedMs(next);
    };
    void read();
    const timer = window.setInterval(() => void read(), 1000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [task.taskId, task.revision, task.sourceIdentity, projection.task.outlineId, projection.outline.contentSha256, duration]);

  useEffect(() => {
    if (!viewport.current) return;
    const groups = new DataSet(projection.outline.chapters.map((chapter, index) => ({ id: chapter.chapterId, content: `${String(index + 1).padStart(2, "0")} ${chapter.title}` })));
    const items = new DataSet(buildItems(thumbnailUrls));
    const zoom = timelineZoomBounds(duration);
    const timeline = new Timeline(viewport.current, items, groups, {
      start: new Date(origin), end: new Date(origin + duration), min: new Date(origin), max: new Date(origin + duration),
      stack: true, zoomMin: zoom.zoomMin, zoomMax: zoom.zoomMax, horizontalScroll: true,
      verticalScroll: true, zoomKey: "ctrlKey", orientation: { axis: "top", item: "top" }, showCurrentTime: false,
      tooltip: { followMouse: true, overflowMethod: "cap" }, margin: { item: 10, axis: 12 },
      // The VISIBLE axis is the ELAPSED video time of the current source and
      // never the internal Date origin of the timeline.
      format: elapsedVideoTimeAxisLabels(origin),
      template: (item: unknown) => {
        const value = item as { kind: string; content: string; timestampMs: number; thumbnail?: string | null };
        return timelineItemContent(value.kind, value.content, value.timestampMs, value.thumbnail ?? null);
      },
    });
    timeline.addCustomTime(new Date(origin), "playback");
    const lifecycle = ++timelineLifecycleRef.current;
    timeline.on("select", (properties) => {
      const selected = projection.timeline.moments.find((moment) => moment.momentId === String(properties.items[0] ?? ""));
      if (!selected) return;
      const generation = ++seekGenerationRef.current;
      const seekOrigin = selected.kind === "frame" ? "frame" : "moment";
      void new MediaJumpbackController()
        .seek(task.sourceIdentity, selected.timestampMs, seekOrigin)
        .then((receipt) => {
          // The TIMELINE that produced the selection is gone or a newer seek
          // won: the receipt of a previous identity is never published.
          if (generation !== seekGenerationRef.current) return;
          if (lifecycle !== timelineLifecycleRef.current) return;
          setSeekReceipt(receipt);
        })
        .catch(() => {
          if (generation !== seekGenerationRef.current) return;
          if (lifecycle !== timelineLifecycleRef.current) return;
          setSeekReceipt({ origin: seekOrigin, requestedMs: selected.timestampMs, observedMs: 0, deltaMs: selected.timestampMs, outcome: "blocked", pageIdentityMatched: false, observedAt: new Date().toISOString(), failureCode: "V3_MEDIA_PORTAL_UNSUPPORTED" });
        });
    });
    timelineRef.current = timeline;
    itemsRef.current = items;
    return () => {
      // The DESTROYED timeline never publishes a receipt: its lifecycle and
      // its pending seeks are invalidated here.
      timelineLifecycleRef.current += 1;
      seekGenerationRef.current += 1;
      timeline.destroy();
      timelineRef.current = null;
      itemsRef.current = null;
    };
  }, [buildItems, projection.timeline.contentSha256, projection.outline.contentSha256, task.taskId, task.revision, task.sourceIdentity, duration, origin]);

  // The THUMBNAILS are updated IN PLACE.  The whole timeline is never
  // rebuilt for one blob, so the window and the selection of the user
  // survive the arrival of a frame.
  useEffect(() => {
    const items = itemsRef.current;
    if (!items) return;
    items.update(buildItems(thumbnailUrls));
  }, [buildItems, thumbnailUrls]);

  useEffect(() => {
    if (observedMs === null || !timelineRef.current) return;
    timelineRef.current.setCustomTime(new Date(origin + observedMs), "playback");
  }, [observedMs, origin]);

  // The ACTIVE chapter follows the INSPECTED position while the user
  // inspects the timeline and the OBSERVED playback otherwise.
  const activeChapterId = inspectedMs !== null
    ? chapterIdAtElapsed(chapters, inspectedMs)
    : observedMs !== null ? chapterIdAtElapsed(chapters, observedMs) : null;

  // The ACTIVATION of the inspected position: the seek of the SAME source
  // that the timeline shows.  It carries the source identity of the current
  // task and it publishes a receipt of the CURRENT timeline only.
  const activateInspectedPosition = (targetMs: number) => {
    const generation = ++seekGenerationRef.current;
    void new MediaJumpbackController()
      .seek(task.sourceIdentity, targetMs, "moment")
      .then((receipt) => {
        if (generation !== seekGenerationRef.current) return;
        setSeekReceipt(receipt);
      })
      .catch(() => {
        if (generation !== seekGenerationRef.current) return;
        setSeekReceipt({ origin: "moment", requestedMs: targetMs, observedMs: 0, deltaMs: targetMs, outcome: "blocked", pageIdentityMatched: false, observedAt: new Date().toISOString(), failureCode: "V3_MEDIA_PORTAL_UNSUPPORTED" });
      });
  };

  // The KEYBOARD equivalent of the pointer navigation of the timeline.  The
  // handler belongs to the timeline region: it never captures a page wide
  // scrolling and it never captures the keystrokes of an input.
  const onTimelineKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA"
      || target.tagName === "SELECT" || target.isContentEditable)) return;
    if (event.key === "+" || event.key === "=") {
      event.preventDefault();
      timelineRef.current?.zoomIn(.35);
      return;
    }
    if (event.key === "-" || event.key === "_") {
      event.preventDefault();
      timelineRef.current?.zoomOut(.35);
      return;
    }
    if (event.key === "Enter") {
      // The ACTIVATION of a child control is never hijacked and an
      // inspection that does not exist is never activated.
      if (target && target.closest("button, a, [role='button']")) return;
      if (inspectedMs === null) return;
      event.preventDefault();
      activateInspectedPosition(inspectedMs);
      return;
    }
    const next = nextTimelineCursorMs(inspectedMs, event.key, duration);
    if (next === null) return;
    event.preventDefault();
    // The INSPECTED position belongs to the user: the playback poll never
    // overwrites it and it is never presented as an observed playback.
    setInspectedMs(next);
  };

  return <section className="media-interactive-timeline" data-testid="media-interactive-timeline">
    <header className="media-view-intro"><div><p>VIDEO TIMELINE</p><h2>章节时间线</h2></div><span>{formatTime(duration)} · {projection.timeline.moments.length} 个节点</span></header>
    {!hasFrames ? <VisualEvidenceNotice /> : null}
    <nav className="media-chapter-storyboard media-frame-storyboard" aria-label="章节画面导航">
      {projection.outline.chapters.map((chapter, index) => <article className={activeChapterId === chapter.chapterId ? "active" : ""} key={chapter.chapterId}>
        <ChapterFrameStack task={task} projection={projection} chapter={chapter} compact />
        <div><small>{formatTime(chapter.startMs)}–{formatTime(chapter.endMs)}</small><ComprehensionSeekButton task={task} timestampMs={chapter.startMs} origin="chapter" label={chapter.title} compact /></div>
      </article>)}
    </nav>
    <div className="media-timeline-toolbar" role="toolbar" aria-label="时间线控制">
      <button type="button" title="缩小时间线" aria-label="缩小时间线" onClick={() => timelineRef.current?.zoomOut(.35)}>−</button>
      <button type="button" title="放大时间线" aria-label="放大时间线" onClick={() => timelineRef.current?.zoomIn(.35)}>＋</button>
      <button type="button" title="缩放到整段视频" aria-label="缩放到整段视频" onClick={() => timelineRef.current?.fit({ animation: true })}>适应全片</button>
      <output aria-live="polite">{observedMs === null && inspectedMs === null ? "未读取播放位置"
        : observedMs === null ? `检查位置 ${formatTime(inspectedMs ?? 0)}`
        : inspectedMs === null ? `播放位置 ${formatTime(observedMs)}`
        : `播放位置 ${formatTime(observedMs)} · 检查位置 ${formatTime(inspectedMs)}`}</output>
    </div>
    <div className="media-vis-timeline" ref={viewport} tabIndex={0} role="region" aria-label="可缩放、拖动并按章节分组的视频时间线" onKeyDown={onTimelineKeyDown} />
    {seekReceipt ? <p role="status" data-seek-outcome={seekReceipt.outcome}>{seekReceipt.outcome === "located" ? `已回读 ${formatTime(seekReceipt.observedMs)}` : `未定位到视频：${seekReceipt.failureCode ?? seekReceipt.outcome}`}</p> : null}
  </section>;
}

export function layoutTimelineMoments(timestamps: number[], durationMs: number): {
  widthPx: number;
  trackHeightPx: number;
  positions: Array<{ leftPx: number; topPx: number; lane: number }>;
} {
  const cardWidth = 172;
  let widthPx = Math.max(900, timestamps.length * 90);
  let lanes: number[] = [];
  let assigned: number[] = [];
  for (let attempt = 0; attempt < 8; attempt += 1) {
    lanes = [];
    assigned = [];
    for (const timestamp of timestamps) {
      const left = Math.max(0, Math.min(widthPx - cardWidth, timestamp * widthPx / Math.max(1, durationMs)));
      let lane = lanes.findIndex((lastLeft) => left - lastLeft >= cardWidth);
      if (lane < 0) { lane = lanes.length; lanes.push(left); }
      else lanes[lane] = left;
      assigned.push(lane);
    }
    if (lanes.length <= 3) break;
    widthPx = Math.ceil(widthPx * 1.35);
  }
  const laneCount = Math.max(1, lanes.length);
  return {
    widthPx,
    trackHeightPx: 58 + laneCount * 100,
    positions: timestamps.map((timestamp, index) => ({
      leftPx: Math.max(0, Math.min(widthPx - cardWidth, timestamp * widthPx / Math.max(1, durationMs))),
      topPx: 48 + assigned[index] * 100,
      lane: assigned[index],
    })),
  };
}


export function InteractiveMindmapView({ task, projection }: { task: MediaOutlineTask; projection: MediaComprehensionProjection }) {
  const chapterNodes = projection.mindmap.nodes.filter((node) => node.kind === "chapter");
  const [expanded, setExpanded] = useState(() => new Set(chapterNodes.map((node) => node.nodeId)));
  const [focusedNodeId, setFocusedNodeId] = useState(() => projection.mindmap.nodes.find((node) => node.kind === "root")!.nodeId);
  const treeRef = useRef<HTMLDivElement>(null);
  const children = useMemo(() => new Map(projection.mindmap.nodes.map((node) => [node.nodeId, projection.mindmap.nodes.filter((item) => item.parentNodeId === node.nodeId)])), [projection.mindmap.contentSha256]);
  const root = projection.mindmap.nodes.find((node) => node.kind === "root")!;
  useEffect(() => {
    setExpanded(new Set(chapterNodes.map((node) => node.nodeId)));
    setFocusedNodeId(root.nodeId);
  }, [task.taskId, projection.mindmap.contentSha256]);
  const flow = useMemo(() => mindmapFlow(projection), [projection.mindmap.contentSha256]);
  // The receipt of the graph seek belongs to the CURRENT identity: the
  // receipt of another task or revision is never shown.
  const graphIdentity = `${task.taskId}:${task.revision}:mindmap`;
  const { receipt: graphSeekReceipt, run: runGraphSeek } = useFencedSeekReceipt<MediaSeekReceipt>(graphIdentity);
  const [graphSeekErrorState, setGraphSeekErrorState] = useState<{ identity: string; error: string } | null>(null);
  const graphSeekError = graphSeekErrorState?.identity === graphIdentity ? graphSeekErrorState.error : null;
  const handleNodeClick: NodeMouseHandler = (_, node) => {
    const timestamp = node.data.timestampMs;
    if (typeof timestamp !== "number" || !Number.isFinite(timestamp)) return;
    setGraphSeekErrorState(null);
    runGraphSeek(() => new MediaJumpbackController().seek(task.sourceIdentity, timestamp, "mindmap_node")
      .catch((error) => {
        setGraphSeekErrorState({ identity: graphIdentity, error: error instanceof Error ? error.message : "播放器定位失败" });
        throw error;
      }));
  };
  const toggle = (id: string) => {
    const chapter = Array.from(treeRef.current?.querySelectorAll<HTMLElement>("[data-tree-node-id]") ?? []).find((item) => item.dataset.treeNodeId === id);
    const childGroup = chapter?.querySelector<HTMLElement>(":scope > [role='group']");
    if (expanded.has(id)) {
      if ((children.get(id) ?? []).some((node) => node.nodeId === focusedNodeId)) setFocusedNodeId(id);
      if (childGroup?.contains(document.activeElement)) chapter?.focus();
    }
    setExpanded((value) => { const next = new Set(value); next.has(id) ? next.delete(id) : next.add(id); return next; });
  };
  const treeKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest("button, a")) return;
    const item = (event.target as HTMLElement).closest<HTMLElement>("[role='treeitem']");
    if (!item) return;
    const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("[role='treeitem']"));
    const index = items.indexOf(item);
    let next: HTMLElement | undefined;
    if (event.key === "ArrowDown") next = items[index + 1];
    else if (event.key === "ArrowUp") next = items[index - 1];
    else if (event.key === "Home") next = items[0];
    else if (event.key === "End") next = items.at(-1);
    if (next) {
      event.preventDefault();
      setFocusedNodeId(next.dataset.treeNodeId ?? root.nodeId);
      next.focus();
      return;
    }
    const nodeId = item.dataset.treeNodeId;
    if (nodeId && event.key === "ArrowRight" && !expanded.has(nodeId)) {
      event.preventDefault();
      toggle(nodeId);
    } else if (nodeId && event.key === "ArrowLeft" && expanded.has(nodeId)) {
      event.preventDefault();
      toggle(nodeId);
    }
  };
  return <section className="media-interactive-mindmap" data-testid="media-interactive-mindmap">
    <header className="media-view-intro"><div><p>MEDIA MINDMAP</p><h2>章节逻辑导图</h2></div><span>主题 → 章节 → 关键点</span></header>
    <nav className="media-concept-modes" aria-label="导图模式">
      <a href={mediaTaskPath(task.taskId, "mindmap")} aria-current="page">章节树</a>
      <a href={mediaConceptPath(task.taskId)}>概念图</a>
    </nav>
    <div className="media-flow-canvas" aria-label="可缩放拖动的章节逻辑导图">
      <ReactFlow nodes={flow.nodes} edges={flow.edges} defaultViewport={{ x: 36, y: 52, zoom: .72 }} minZoom={.35} maxZoom={1.8} nodesDraggable nodesConnectable={false} elementsSelectable onNodeClick={handleNodeClick}>
        <MiniMap pannable zoomable nodeColor={(node) => String(node.style?.background ?? "#dcece7")} />
        <Controls showInteractive={false} />
        <Background gap={22} size={1} color="#dce6e3" />
      </ReactFlow>
    </div>
    {graphSeekReceipt ? <p role="status" data-testid="media-mindmap-seek-status" data-seek-outcome={graphSeekReceipt.outcome}>{graphSeekReceipt.outcome === "located" ? `已定位到 ${formatTime(graphSeekReceipt.observedMs)}` : `未定位到视频：${graphSeekReceipt.failureCode ?? graphSeekReceipt.outcome}`}</p> : null}
    {graphSeekError ? <p role="alert" data-testid="media-mindmap-seek-status">定位失败：{graphSeekError}</p> : null}
    <div className="media-mindmap-accessible" role="tree" aria-label="导图键盘视图" onKeyDown={treeKeyDown} ref={treeRef}>
      <div role="treeitem" aria-level={1} tabIndex={focusedNodeId === root.nodeId ? 0 : -1} data-tree-node-id={root.nodeId} onFocus={(event) => { if (event.target === event.currentTarget) setFocusedNodeId(root.nodeId); }}>{root.label}</div>
      {chapterNodes.map((chapter) => <div role="treeitem" aria-level={2} aria-expanded={expanded.has(chapter.nodeId)} tabIndex={focusedNodeId === chapter.nodeId ? 0 : -1} data-tree-node-id={chapter.nodeId} onFocus={(event) => { if (event.target === event.currentTarget) setFocusedNodeId(chapter.nodeId); }} key={`tree-${chapter.nodeId}`}>
        <button type="button" aria-label={`${expanded.has(chapter.nodeId) ? "折叠" : "展开"}${chapter.label}`} onClick={() => toggle(chapter.nodeId)}>{chapter.label}</button>
        {chapter.timestampMs !== null ? <ComprehensionSeekButton task={task} timestampMs={chapter.timestampMs} origin="mindmap_node" label="定位章节" compact /> : null}
        {expanded.has(chapter.nodeId) ? <div role="group">{(children.get(chapter.nodeId) ?? []).map((node) => <div role="treeitem" aria-level={3} tabIndex={focusedNodeId === node.nodeId ? 0 : -1} data-tree-node-id={node.nodeId} onFocus={(event) => { if (event.target === event.currentTarget) setFocusedNodeId(node.nodeId); }} key={`tree-${node.nodeId}`}>
          <span>{node.label}</span>
          {node.timestampMs !== null ? <ComprehensionSeekButton task={task} timestampMs={node.timestampMs} origin="mindmap_node" label="定位关键点" compact /> : null}
        </div>)}</div> : null}
      </div>)}
    </div>
  </section>;
}


/**
 * The CONCEPT GRAPH surface of the mindmap.
 *
 * The graph is ONE explicit, user confirmed, grounded completion of the
 * CURRENT task.  Nothing is inferred in the renderer: every node, every
 * edge and every relation comes from the published graph of the Runtime.
 * A read never creates a graph and a drag never invents a relation.
 */
/**
 * The ACTUAL mounted viewport of the concept canvas.
 *
 * It is the viewport of the canvas BEFORE any saved layout exists, so
 * the first save of a graph carries the viewport the user really sees
 * and never an unrelated default.
 */
const CONCEPT_INITIAL_VIEWPORT = { x: 36, y: 52, zoom: 0.72 };

export function MediaConceptSurface({ task, projection }: { task: MediaOutlineTask; projection: MediaComprehensionProjection | null }) {
  const [status, setStatus] = useState<MediaConceptStatus | null>(null);
  const [graph, setGraph] = useState<MediaConceptGraph | null>(null);
  const [layout, setLayout] = useState<MediaConceptLayout | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "conflict" | "failed">("idle");
  // The scope token drops EVERY late answer of a previous task or
  // generation: a stale read never lands in the visible surface.
  const scopeRef = useRef(0);
  const [flowNodes, setFlowNodes, onNodesChangeBase] = useNodesState<Node>([]);
  // The positions of the FULL layout: every node of the published graph
  // has one, so a save is always a complete snapshot.
  const positionsRef = useRef<Record<string, MediaConceptPosition>>({});
  const [viewport, setViewport] = useState(CONCEPT_INITIAL_VIEWPORT);
  // The LAYOUT STATE of the current generation: the viewport is only
  // known after the layout of the SERVED graph was read, and a graph
  // without a layout is a different state than an unknown layout.
  const [layoutState, setLayoutState] = useState<"unresolved" | "authorized-null" | "saved">("unresolved");
  const generationId = graph?.graphGenerationId ?? null;
  const identity = `${task.taskId}:${task.revision}:${generationId ?? "none"}`;
  const { receipt, busy: seeking, run: runSeek } = useFencedSeekReceipt<MediaSeekReceipt>(identity);
  // The CURRENT identity of the surface.  Every late answer is compared
  // with it, so a completion of a PREVIOUS task, revision or generation
  // never lands in the visible surface.
  const identityRef = useRef(identity);
  identityRef.current = identity;
  // The identity that produced the VISIBLE graph: an action of a
  // lagging projection never acts on the graph of another task.
  const graphIdentityRef = useRef<string | null>(null);

  const read = useCallback(async () => {
    const scope = ++scopeRef.current;
    const readIdentity = `${task.taskId}:${task.revision}`;
    setError(null);
    try {
      const current = await getMediaConceptStatus(task.taskId);
      if (scope !== scopeRef.current) return;
      setStatus(current);
      if (current.state !== "published" || !current.graph) {
        // The OLD identity leaves no graph and no action behind: a
        // revoked or a failed read never keeps the old graph active.
        setGraph(null);
        graphIdentityRef.current = null;
        setLayout(null);
        setFlowNodes([]);
        positionsRef.current = {};
        setSaveState("idle");
        setLayoutState("unresolved");
        return;
      }
      const document = await getMediaConceptGeneration(task.taskId, current.graph.graphGenerationId);
      if (scope !== scopeRef.current) return;
      const saved = await getMediaConceptLayout(task.taskId, current.graph.graphGenerationId);
      if (scope !== scopeRef.current) return;
      if (`${task.taskId}:${task.revision}` !== readIdentity) return;
      // The graph AND its layout are accepted TOGETHER: a graph whose
      // layout was not read never becomes the visible surface.
      setGraph(document.graph);
      graphIdentityRef.current = readIdentity;
      setLayout(saved);
      // The layout state distinguishes an UNKNOWN layout from an
      // AUTHORIZED null one.
      setLayoutState(saved ? "saved" : "authorized-null");
    } catch (failure) {
      if (scope !== scopeRef.current) return;
      // A FAILED read leaves no stale graph and no stale action behind.
      setGraph(null);
      graphIdentityRef.current = null;
      setLayout(null);
      setFlowNodes([]);
      positionsRef.current = {};
      setSaveState("idle");
      setLayoutState("unresolved");
      setError(failure instanceof Error ? failure.message : "概念图读取失败");
    }
  }, [task.taskId, task.revision]);

  useEffect(() => {
    void read();
    return () => { scopeRef.current += 1; };
  }, [read]);

  // The LOCAL DRAFT of the user: the positions of a save that CONFLICTED
  // with another writer.  The draft survives the read of the winning
  // layout, so the user can still resolve the conflict.
  const draftRef = useRef<Record<string, MediaConceptPosition> | null>(null);
  // The LOCAL VIEWPORT DRAFT of the user: the view of the canvas that
  // the user was looking at when the save conflicted.  It survives the
  // winning layout exactly like the positions do: a conflict never
  // throws away what the user can still resolve.
  const viewportDraftRef = useRef<{ x: number; y: number; zoom: number } | null>(null);
  // A NEW generation drops the draft of the previous one: a draft never
  // crosses the generation boundary.
  useEffect(() => {
    draftRef.current = null;
    viewportDraftRef.current = null;
  }, [graph?.graphGenerationId]);

  // The published graph becomes the flow.  The positions are the SAVED
  // ones; a graph without a saved layout starts from a deterministic grid
  // that the user can drag.
  useEffect(() => {
    if (!graph) { setFlowNodes([]); positionsRef.current = {}; return; }
    const draft = draftRef.current;
    const positions: Record<string, MediaConceptPosition> = {};
    const nodes = graph.nodes.map((node, index) => {
      const draftPosition = draft?.[node.nodeId];
      const saved = layout?.nodes[node.nodeId];
      const position = draftPosition
        ?? (saved ? { x: saved.x, y: saved.y } : { x: (index % 3) * 260, y: Math.floor(index / 3) * 150 });
      positions[node.nodeId] = position;
      return {
        id: node.nodeId,
        position,
        data: { label: node.label, node },
        style: conceptNodeStyle(node.kind),
      };
    });
    positionsRef.current = positions;
    setFlowNodes(nodes);
  }, [graph?.graphGenerationId, layout?.layoutPayloadSha256]);

  // The PERSISTED viewport is applied BEFORE the actions are enabled:
  // the saved view is what the user sees, and a save never overwrites an
  // unknown viewport with a default one.
  const [viewportReady, setViewportReady] = useState(false);
  useEffect(() => {
    if (!graph) { setViewportReady(false); return; }
    if (layoutState === "unresolved") {
      // The viewport of the CURRENT generation is not known yet: no
      // save may be offered with a guessed viewport.
      setViewportReady(false);
      return;
    }
    if (!layout) {
      // The AUTHORIZED null: the graph exists and its layout is
      // legitimately absent.  The first save carries the ACTUAL mounted
      // viewport of the canvas.
      setViewport(CONCEPT_INITIAL_VIEWPORT);
      setViewportReady(true);
      return;
    }
    // The DRAFT of the user wins over the persisted view: a conflict
    // that the user can still resolve never loses the view either.
    const draft = viewportDraftRef.current;
    setViewport(draft ? { ...draft } : layout.viewport);
    setViewportReady(true);
  }, [graph?.graphGenerationId, layout?.layoutPayloadSha256, layoutState]);

  const handleNodesChange = useCallback((changes: NodeChange[]) => {
    onNodesChangeBase(changes);
    for (const change of changes) {
      if (change.type === "position" && change.position) {
        positionsRef.current[change.id] = { x: change.position.x, y: change.position.y };
      }
    }
  }, [onNodesChangeBase]);

  const requestGeneration = async () => {
    if (!status?.expectedInput || !status.recipient || !status.confirmationInputSha256) return;
    // The CURRENT identity of the surface: a completion of another
    // identity never lands in the visible surface.
    const requestIdentity = identityRef.current;
    setBusy(true);
    setError(null);
    try {
      const operation = await requestMediaConceptGeneration(task.taskId, {
        schemaVersion: "navia-concept-request/v1",
        idempotencyKey: crypto.randomUUID(),
        expected: status.expectedInput,
        policyId: "concept-graph-grounded-v1",
        consent: true,
        confirmation: {
          purposeId: "concept-graph-grounded-v1",
          inputSha256: status.confirmationInputSha256,
          recipientConfigSha256: status.recipient.providerConfigSha256,
        },
      });
      setConfirming(false);
      await pollOperation(task.taskId, operation.operationId, () => identityRef.current === requestIdentity);
      await read();
    } catch (failure) {
      if (identityRef.current !== requestIdentity) return;
      setError(failure instanceof Error ? failure.message : "概念图生成失败");
    } finally {
      setBusy(false);
    }
  };

  const cancelOperation = async () => {
    const operationId = status?.operation?.operationId;
    if (!operationId) return;
    const cancelIdentity = identityRef.current;
    setBusy(true);
    try {
      await cancelMediaConceptOperation(task.taskId, operationId);
      if (identityRef.current !== cancelIdentity) return;
      await read();
    } catch (failure) {
      if (identityRef.current !== cancelIdentity) return;
      setError(failure instanceof Error ? failure.message : "概念图取消失败");
    } finally {
      setBusy(false);
    }
  };

  const saveLayout = async (positions: Record<string, MediaConceptPosition>, nextViewport: { x: number; y: number; zoom: number }) => {
    if (!graph) return;
    const savingIdentity = identityRef.current;
    const savingGeneration = graph.graphGenerationId;
    setSaveState("saving");
    try {
      const saved = await saveMediaConceptLayout(task.taskId, savingGeneration, {
        schemaVersion: "navia-concept-layout-request/v1",
        taskId: task.taskId,
        graphGenerationId: savingGeneration,
        expectedLayoutPayloadSha256: layout?.layoutPayloadSha256 ?? null,
        nodes: positions,
        viewport: nextViewport,
      });
      // A LATE answer of another generation never replaces the visible
      // layout of the current one.
      if (saved.graphGenerationId !== savingGeneration) return;
      if (identityRef.current !== savingIdentity) return;
      draftRef.current = null;
      viewportDraftRef.current = null;
      setLayout(saved);
      setSaveState("saved");
    } catch (failure) {
      if (identityRef.current !== savingIdentity) return;
      const code = conceptFailureCode(failure);
      if (code === "CONCEPT_LAYOUT_CONFLICT") {
        // The WINNER is the truth: the conflict is resolved by reading the
        // winning layout back, never by overwriting it.  The LOCAL draft
        // of the user is preserved: it is never thrown away by a
        // conflict that the user can still resolve.
        draftRef.current = { ...positionsRef.current };
        viewportDraftRef.current = { ...nextViewport };
        setSaveState("conflict");
        try {
          const winner = await getMediaConceptLayout(task.taskId, savingGeneration);
          if (identityRef.current !== savingIdentity) return;
          if (winner) setLayout(winner);
        } catch { /* the winner stays unreadable and the conflict remains visible */ }
      } else {
        setSaveState("failed");
        setError(failure instanceof Error ? failure.message : "布局保存失败");
      }
    }
  };

  const edges = useMemo<Edge[]>(() => (graph ? graph.edges.map((edge) => ({
    id: edge.edgeId,
    source: edge.sourceNodeId,
    target: edge.targetNodeId,
    label: conceptRelationLabel(edge.relation),
    data: { edge },
    style: { stroke: "#829b94" },
  })) : []), [graph?.graphPayloadSha256]);

  const activateNode = (node: MediaConceptNode) => {
    // The evidence and the seek of a node need the CURRENT authoritative
    // binding: an unbound graph never opens another catalog.
    if (!graphBound) return;
    const seekMs = conceptNodeSeekMs(node, projection);
    if (seekMs === null) {
      // The node has NO supported seek: the EVIDENCE is opened instead
      // of a claimed jump.  The evidence return is registered, so the
      // Back returns to THIS surface and not to another task.
      // The fallback evidence is the SERVED one: a raw cited id of
      // another catalog never opens an unrelated evidence.
      const evidenceId = servedEvidence(node.evidenceIds)[0];
      if (evidenceId) {
        const triggerKey = `concept-${graph?.graphGenerationId ?? "none"}-node-${node.nodeId}-${evidenceId}`;
        recordEvidenceReturn(task.taskId, evidenceId, triggerKey);
        window.location.hash = `#/media/tasks/${task.taskId}/evidence/${evidenceId}`;
      }
      return;
    }
    void runSeek(() => new MediaJumpbackController()
      .seek(task.sourceIdentity, seekMs, "mindmap_node")
      .catch(() => ({
        origin: "mindmap_node" as const, requestedMs: seekMs, observedMs: 0,
        deltaMs: seekMs, outcome: "blocked" as const, pageIdentityMatched: false,
        observedAt: new Date().toISOString(), failureCode: "V3_MEDIA_PORTAL_UNSUPPORTED",
      })));
  };

  // The CURRENT served catalog: a node or an edge that cites an evidence
  // the current task does NOT serve has no evidence action at all.
  const servedEvidence = useMemo(() => {
    const catalog = new Set((projection?.evidenceCatalog ?? []).map((item) => item.evidenceId));
    return (ids: string[]) => ids.filter((id) => catalog.has(id));
  }, [projection?.evidenceCatalog]);

  // The AUTHORITATIVE binding of the visible graph: the expected input of
  // the CURRENT status names the semantic generation, and the SERVED
  // catalog is the catalog that the evidence routes actually serve.  It
  // is NOT the catalog of the status grant: a grant names the input of
  // its own operation, and a projection of another catalog never
  // becomes valid by repeating an evidence id.
  const servedCatalog = useMemo(
    () => servedCatalogSha256(projection?.evidenceCatalog ?? []),
    [projection?.evidenceCatalog]
  );
  // The AUTHORITATIVE binding of the visible graph: it belongs to the
  // CURRENT source and to the catalog that is ACTUALLY served.  A graph
  // that does not match it has no evidence action and no seek.
  const graphBound = graph !== null
    && projection !== null
    // The graph belongs to the CURRENTLY DISPLAYED task: a component
    // that switched its task with a lagging projection never acts on
    // the graph of the previous one.
    && graphIdentityRef.current === `${task.taskId}:${task.revision}`
    && status?.expectedInput !== null
    && status?.expectedInput !== undefined
    && graph.binding.taskId === projection.task.taskId
    && graph.binding.sourceIdentity === projection.task.sourceIdentity
    && graph.binding.sourceIdentity === task.sourceIdentity
    && graph.binding.semanticGenerationId === status.expectedInput.semanticGenerationId
    && graph.binding.evidenceCatalogSha256 === servedCatalog;

  const pending = status?.state === "pending";
  const absent = status?.state === "absent";
  const unavailable = absent && status?.availability.canGenerate === false;
  return <section className="media-concept-surface" data-testid="media-concept-surface" data-concept-state={status?.state ?? "loading"}>
    <header className="media-view-intro"><div><p>CONCEPT GRAPH</p><h2>概念关系图</h2></div><span>{graph ? `${graph.nodes.length} 个概念 · ${graph.edges.length} 条关系` : "尚未生成"}</span></header>
    <nav className="media-concept-modes" aria-label="导图模式">
      <a href={mediaTaskPath(task.taskId, "mindmap")} aria-current={graph ? undefined : "page"}>章节树</a>
      <a href={mediaConceptPath(task.taskId)} aria-current={graph ? "page" : undefined}>概念图</a>
    </nav>
    {error ? <p role="alert" className="media-concept-error">{error}</p> : null}
    {pending ? <p role="status" className="media-concept-pending">概念图正在生成，完成后会自动显示。</p> : null}
    {status?.state === "failed" ? <p role="alert" className="media-concept-error">概念图生成失败：{status.operation?.failureCode ?? "未知原因"}</p> : null}
    {status?.state === "cancelled" ? <p role="status" className="media-concept-pending">本次概念图生成已取消。</p> : null}
    {status?.state === "revoked" ? <p role="alert" className="media-concept-error">本次概念图授权已失效。</p> : null}
    {unavailable ? <p role="status" className="media-concept-pending">当前任务不能生成概念图：{status?.availability.failureCode ?? "条件不满足"}</p> : null}
    {absent && status?.availability.canGenerate ? <div className="media-concept-confirm" data-testid="media-concept-confirm">
      <p>生成概念图会把当前任务的派生证据交给已固定的模型一次；只保留派生文本，不发送原始媒体、Cookie 或密钥。</p>
      {confirming ? <div role="group" aria-label="确认本次概念图生成">
        <dl><div><dt>用途</dt><dd>concept-graph-grounded-v1</dd></div><div><dt>接收方</dt><dd>{status.recipient?.providerId} · {status.recipient?.modelId}</dd></div><div><dt>输入摘要</dt><dd><code>{status.confirmationInputSha256?.slice(0, 16)}</code></dd></div></dl>
        <button type="button" data-testid="media-concept-confirm-send" onClick={() => void requestGeneration()} disabled={busy}>{busy ? "生成中…" : "确认并生成"}</button>
        <button type="button" onClick={() => setConfirming(false)} disabled={busy}>取消</button>
      </div> : <button type="button" data-testid="media-concept-request" onClick={() => setConfirming(true)} disabled={busy}>生成概念图</button>}
    </div> : null}
    {pending && status?.operation ? <button type="button" data-testid="media-concept-cancel" onClick={() => void cancelOperation()} disabled={busy}>取消本次生成</button> : null}
    {graph ? <>
      <div className="media-flow-canvas" aria-label="可缩放拖动的概念关系图">
        <ReactFlow
          nodes={flowNodes}
          edges={edges}
          onNodesChange={handleNodesChange}
          onMoveEnd={(_event, next) => setViewport(next)}
          nodesDraggable
          nodesConnectable={false}
          elementsSelectable
          minZoom={0.35}
          maxZoom={1.8}
          onNodeClick={(_event, node) => {
            const current = graph.nodes.find((item) => item.nodeId === node.id);
            if (current) activateNode(current);
          }}
          onNodeDragStop={(_event, node) => {
            // The drag save uses the SAME gate as the explicit save: an
            // unknown viewport never writes a default one.
            if (!viewportReady) return;
            void saveLayout({ ...positionsRef.current, [node.id]: { x: node.position.x, y: node.position.y } }, viewport);
          }}
          defaultViewport={layout ? { x: layout.viewport.x, y: layout.viewport.y, zoom: layout.viewport.zoom } : CONCEPT_INITIAL_VIEWPORT}
          key={layout?.layoutPayloadSha256 ?? graph.graphGenerationId}
        >
          <MiniMap pannable zoomable nodeColor={(node) => String(node.style?.background ?? "#dcece7")} />
          <Controls showInteractive={false} />
          <Background gap={22} size={1} color="#dce6e3" />
        </ReactFlow>
      </div>
      <div className="media-concept-actions">
        <button type="button" data-testid="media-concept-save-layout" onClick={() => void saveLayout({ ...positionsRef.current }, viewport)} disabled={busy || !viewportReady}>保存布局</button>
        {saveState === "saving" ? <span role="status">正在保存布局…</span> : null}
        {saveState === "saved" ? <span role="status">布局已保存</span> : null}
        {saveState === "conflict" ? <span role="alert">布局已被其他改动覆盖，当前布局已读取最新版本。</span> : null}
        {saveState === "failed" ? <span role="alert">布局保存失败。</span> : null}
      </div>
      {receipt ? <p role="status" data-testid="media-concept-seek-status" data-seek-outcome={receipt.outcome}>{receipt.outcome === "located" ? `已定位到 ${formatTime(receipt.observedMs)}` : `未定位到视频：${receipt.failureCode ?? receipt.outcome}`}</p> : null}
      <ul className="media-concept-accessible" aria-label="概念关系键盘视图">
        {graph.nodes.map((node) => <li key={node.nodeId} data-concept-node-id={node.nodeId}>
          <button type="button" onClick={() => activateNode(node)}>{node.label}</button>
          {/* The SECOND seek control is bound by the SAME fence as the
              node activation: a graph that does not match the served
              catalog offers no seek at all. */}
          {graphBound && conceptNodeSeekMs(node, projection) !== null ? <ComprehensionSeekButton task={task} timestampMs={conceptNodeSeekMs(node, projection) as number} origin="mindmap_node" label="定位证据" compact /> : null}
          <EvidenceLinks taskId={task.taskId} ids={graphBound ? servedEvidence(node.evidenceIds) : []} originKey={`concept-${graph.graphGenerationId}-node-${node.nodeId}`} />
        </li>)}
      </ul>
      <ul className="media-concept-edges" aria-label="概念关系列表">
        {graph.edges.map((edge) => <li key={edge.edgeId}>
          <span>{graph.nodes.find((node) => node.nodeId === edge.sourceNodeId)?.label ?? edge.sourceNodeId} → {graph.nodes.find((node) => node.nodeId === edge.targetNodeId)?.label ?? edge.targetNodeId}：{conceptRelationLabel(edge.relation)}</span>
          <EvidenceLinks taskId={task.taskId} ids={graphBound ? servedEvidence(edge.evidenceIds) : []} originKey={`concept-${graph.graphGenerationId}-edge-${edge.edgeId}`} />
        </li>)}
      </ul>
    </> : null}
  </section>;
}

export function FrameThumbnail({ taskId, evidenceId, alt, retryable = true }: { taskId: string; evidenceId: string; alt: string; retryable?: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let disposed = false;
    let objectUrl: string | null = null;
    // The STALE image of the previous evidence is CLEARED before the new
    // blob is read: a released object URL is never rendered.
    setUrl(null);
    setState("loading");
    void downloadMediaEvidenceThumbnail(taskId, evidenceId).then((blob) => {
      if (disposed) return;
      objectUrl = URL.createObjectURL(blob);
      setUrl(objectUrl);
      setState("ready");
    }).catch(() => { if (!disposed) { setUrl(null); setState("failed"); } });
    return () => { disposed = true; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [taskId, evidenceId, attempt]);
  return url ? <img src={url} alt={alt} /> : <div className="media-frame-placeholder" data-frame-state={state} aria-label={`${alt}${state === "loading" ? "加载中" : "暂不可用"}`}><span>{state === "loading" ? "LOADING" : "FRAME"}</span><small>{state === "loading" ? "正在读取私有缩略图" : "缩略图读取失败"}</small>{state === "failed" && retryable ? <button type="button" onClick={() => setAttempt((value) => value + 1)}>重试</button> : null}</div>;
}

function FrameStack({ task, projection, evidenceIds, originKey, compact = false, proximityFallback = false }: { task: MediaOutlineTask; projection: MediaComprehensionProjection; evidenceIds: string[]; originKey: string; compact?: boolean; proximityFallback?: boolean }) {
  const ids = evidenceIds.slice(0, compact ? 4 : 3);
  if (!ids.length) return <div className="media-frame-unavailable"><span>TEXT EVIDENCE</span><p>本章节没有可保留的代表画面，继续显示可追溯文字证据。</p></div>;
  return <div className={`media-frame-stack${compact ? " compact" : ""}`} aria-label={`${ids.length} 张章节视频证据${proximityFallback ? "，来自章节边界附近" : ""}，聚焦后展开`}>
    {proximityFallback ? <span className="media-frame-proximity">邻近画面</span> : null}
    {ids.map((id, index) => { const evidence = projection.evidenceCatalog.find((item) => item.evidenceId === id); const triggerKey = `${originKey}-${id}`; return <figure key={id} style={{ "--frame-index": index } as React.CSSProperties}>
      <a href={`#/media/tasks/${task.taskId}/evidence/${id}`} data-evidence-return-id={id} data-evidence-return-key={triggerKey} onClick={() => recordEvidenceReturn(task.taskId, id, triggerKey)} aria-label={`查看 ${formatTime(evidence?.timestampStartMs ?? 0)} 视频画面证据`}>
        <FrameThumbnail taskId={task.taskId} evidenceId={id} alt={`视频证据 ${formatTime(evidence?.timestampStartMs ?? 0)}`} retryable={false} />
      </a>
      <figcaption>{formatTime(evidence?.timestampStartMs ?? 0)}</figcaption>
    </figure>; })}
  </div>;
}

function ChapterFrameStack({ task, projection, chapter, compact = false }: { task: MediaOutlineTask; projection: MediaComprehensionProjection; chapter: MediaComprehensionChapter; compact?: boolean }) {
  const selection = chapterFrameSelection(chapter, projection);
  return <FrameStack task={task} projection={projection} evidenceIds={selection.evidenceIds} originKey={`frame-${chapter.chapterId}-${compact ? "compact" : "full"}`} compact={compact} proximityFallback={selection.proximityFallback} />;
}

function chapterFrameSelection(chapter: MediaComprehensionChapter, projection: MediaComprehensionProjection): { evidenceIds: string[]; proximityFallback: boolean } {
  const frames = projection.evidenceCatalog.filter((item) => item.kind === "frame");
  const direct = frames.filter((item) => item.timestampStartMs >= chapter.startMs && item.timestampStartMs <= chapter.endMs).map((item) => item.evidenceId);
  if (direct.length) return { evidenceIds: direct, proximityFallback: false };
  if (chapter.representativeFrameEvidenceId) return { evidenceIds: [chapter.representativeFrameEvidenceId], proximityFallback: false };
  const midpoint = chapter.startMs + (chapter.endMs - chapter.startMs) / 2;
  const nearest = [...frames].sort((left, right) => Math.abs(left.timestampStartMs - midpoint) - Math.abs(right.timestampStartMs - midpoint))[0];
  return { evidenceIds: nearest ? [nearest.evidenceId] : [], proximityFallback: Boolean(nearest) };
}

function useFrameThumbnailUrls(taskId: string, projection: MediaComprehensionProjection): Map<string, string> {
  const [urls, setUrls] = useState<Map<string, string>>(() => new Map());
  const frameKey = projection.evidenceCatalog.filter((item) => item.kind === "frame").map((item) => item.evidenceId).join(":");
  useEffect(() => {
    let disposed = false;
    const objectUrls: string[] = [];
    // The THUMBNAILS of the previous task are released before the new ones
    // are read: a released object URL is never rendered.
    setUrls(new Map());
    const frames = projection.evidenceCatalog.filter((item) => item.kind === "frame");
    void Promise.all(frames.map(async (frame) => {
      try {
        const blob = await downloadMediaEvidenceThumbnail(taskId, frame.evidenceId);
        if (disposed) return null;
        const url = URL.createObjectURL(blob);
        objectUrls.push(url);
        return [frame.evidenceId, url] as const;
      } catch {
        return null;
      }
    })).then((entries) => {
      if (!disposed) setUrls(new Map(entries.filter((entry): entry is readonly [string, string] => entry !== null)));
    });
    return () => { disposed = true; objectUrls.forEach((url) => URL.revokeObjectURL(url)); };
  }, [taskId, frameKey]);
  return urls;
}

function timelineFrameEvidenceId(chapterId: string, explicitFrameId: string | null, projection: MediaComprehensionProjection): string | null {
  const frames = projection.evidenceCatalog.filter((item) => item.kind === "frame");
  if (explicitFrameId && frames.some((item) => item.evidenceId === explicitFrameId)) return explicitFrameId;
  const chapter = projection.outline.chapters.find((item) => item.chapterId === chapterId);
  if (!chapter) return null;
  return chapterFrameSelection(chapter, projection).evidenceIds[0] ?? null;
}

function mindmapFlow(projection: MediaComprehensionProjection): { nodes: Node[]; edges: Edge[] } {
  const root = projection.mindmap.nodes.find((node) => node.kind === "root");
  const chapters = projection.mindmap.nodes.filter((node) => node.kind === "chapter");
  const children = projection.mindmap.nodes.filter((node) => node.kind !== "root" && node.kind !== "chapter");
  const nodes: Node[] = [];
  const edges: Edge[] = [];
  if (root) nodes.push({ id: root.nodeId, position: { x: 0, y: 80 }, data: { label: root.label }, style: flowNodeStyle("root") });
  chapters.forEach((chapter, index) => {
    const relation = projection.outline.chapters.find((item) => item.chapterId === chapter.chapterId)?.relationToPrevious;
    nodes.push({ id: chapter.nodeId, position: { x: 330, y: index * 220 }, data: { label: `${String(index + 1).padStart(2, "0")}  ${chapter.label}`, timestampMs: chapter.timestampMs }, style: flowNodeStyle("chapter") });
    const previous = chapters[index - 1];
    const source = previous?.nodeId ?? root?.nodeId;
    if (source) edges.push({ id: `${source}-${chapter.nodeId}`, source, target: chapter.nodeId, animated: relation === "contrast" || relation === "cause_effect", label: index === 0 ? "主题展开" : relationLabel(relation) || "继续论述", type: "smoothstep", style: { strokeWidth: 2, stroke: index === 0 ? "#0b765f" : "#829b94" } });
    children.filter((node) => node.parentNodeId === chapter.nodeId).forEach((child, childIndex) => {
      nodes.push({ id: child.nodeId, position: { x: 720, y: index * 220 + childIndex * 66 }, data: { label: child.label, timestampMs: child.timestampMs }, style: flowNodeStyle("point") });
      edges.push({ id: `${chapter.nodeId}-${child.nodeId}`, source: chapter.nodeId, target: child.nodeId, type: "smoothstep", style: { stroke: "#aec1bc" } });
    });
  });
  return { nodes, edges };
}

function flowNodeStyle(kind: "root" | "chapter" | "point"): React.CSSProperties {
  if (kind === "root") return { width: 220, padding: 16, border: "2px solid #075d4d", borderRadius: 6, background: "#075d4d", color: "#fff", fontWeight: 800 };
  if (kind === "chapter") return { width: 250, padding: 13, border: "1px solid #9fc2b8", borderLeft: "5px solid #ad7115", borderRadius: 6, background: "#fff", color: "#173a33", fontWeight: 800 };
  return { width: 280, padding: 10, border: "1px solid #bed0cb", borderRadius: 5, background: "#f5f9f8", color: "#42534e", fontSize: 12 };
}

function presentationLabel(value: "video" | "article" | "note" | "column") {
  return value === "video" ? "视频章节综述" : value === "article" ? "知识长文式综述" : value === "note" ? "图文笔记式速览" : "深度专栏式导读";
}

function conceptNodeStyle(kind: "concept" | "claim"): React.CSSProperties {
  if (kind === "claim") return { width: 240, padding: 13, border: "1px solid #9fc2b8", borderLeft: "5px solid #ad7115", borderRadius: 6, background: "#fff", color: "#173a33", fontWeight: 700 };
  return { width: 220, padding: 11, border: "1px solid #bed0cb", borderRadius: 5, background: "#f5f9f8", color: "#42534e", fontSize: 12 };
}

function conceptRelationLabel(relation: string): string {
  return ({
    supports: "支持",
    contradicts: "冲突",
    causes: "导致",
    precedes: "先于",
    co_occurs_with: "共现",
    generalizes: "概括",
    specializes: "细化",
    qualifies: "限定",
  } as Record<string, string>)[relation] ?? relation;
}

/**
 * The seek of ONE concept node, when the CURRENT source supports it.
 *
 * The node may only claim a seek that lies inside one of its OWN cited
 * evidence intervals of the CURRENT served catalog.  A node without such
 * an evidence opens the evidence instead of claiming a jump.
 */
function conceptNodeSeekMs(node: MediaConceptNode, projection: MediaComprehensionProjection | null): number | null {
  if (node.seekMs === null || !Number.isInteger(node.seekMs) || node.seekMs < 0) return null;
  const catalog = projection?.evidenceCatalog ?? [];
  const supported = node.evidenceIds.some((evidenceId) => {
    const item = catalog.find((candidate) => candidate.evidenceId === evidenceId);
    return Boolean(item) && node.seekMs! >= item!.timestampStartMs && node.seekMs! <= item!.timestampEndMs;
  });
  return supported ? node.seekMs : null;
}

/**
 * The stable code of ONE refusal.
 *
 * The code is read from the refusal itself and never from a message, so a
 * wrapped refusal keeps its identity.
 */
function conceptFailureCode(failure: unknown): string | null {
  if (failure instanceof RuntimeRequestError) return failure.code ?? null;
  if (failure && typeof failure === "object" && "code" in failure) {
    const code = (failure as { code?: unknown }).code;
    if (typeof code === "string") return code;
  }
  return null;
}

/**
 * Poll ONE concept operation until it is terminal.
 *
 * The poll is BOUNDED and it NEVER retries the model work: it only reads
 * the state of the operation that the Runtime already owns.
 */
async function pollOperation(taskId: string, operationId: string, isCurrent?: () => boolean): Promise<void> {
  // The poll is BOUNDED by the operation deadline of the Runtime and it
  // NEVER retries the model work: it only reads the state of the
  // operation that the Runtime already owns.
  for (let attempt = 0; attempt < 450; attempt += 1) {
    // The poll belongs to ONE identity: it stops as soon as the surface
    // moved to another task, revision or generation.
    if (isCurrent && !isCurrent()) return;
    const operation = await getMediaConceptOperation(taskId, operationId);
    if (["published", "failed", "cancelled"].includes(operation.state)) return;
    await new Promise((resolve) => window.setTimeout(resolve, 500));
  }
}

function timelineKindLabel(kind: string) { return kind === "frame" ? "画面" : kind === "chapter" ? "章节" : kind === "quote" ? "引述" : "要点"; }
function relationLabel(value: string | undefined) { return value === "contrast" ? "对照" : value === "cause_effect" ? "因果" : value === "example" ? "例证" : value === "conclusion" ? "归纳" : ""; }
function escapeHtml(value: string) { return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!); }

function timelineItemContent(kind: string, title: string, timestampMs: number, thumbnail: string | null): HTMLElement {
  const host = document.createElement("div");
  if (thumbnail) {
    const image = document.createElement("img");
    image.className = "media-vis-thumbnail";
    image.src = thumbnail;
    image.alt = "";
    host.append(image);
  }
  const badge = document.createElement("span");
  badge.className = "media-vis-kind";
  badge.textContent = timelineKindLabel(kind);
  const heading = document.createElement("strong");
  heading.textContent = title;
  const time = document.createElement("small");
  time.textContent = formatTime(timestampMs);
  host.append(badge, heading, time);
  return host;
}


export function ComprehensionSeekButton({ task, timestampMs, origin, label, compact = false }: { task: MediaOutlineTask; timestampMs: number; origin: MediaJumpbackOrigin; label: string; compact?: boolean }) {
  // The receipt belongs to the CURRENT identity: the receipt of another
  // task, revision or target is never shown and a late result is dropped.
  const identity = `${task.taskId}:${task.revision}:${timestampMs}:${origin}`;
  const { receipt, busy, error, run } = useFencedSeekReceipt<MediaSeekReceipt>(identity);
  const seek = () => run(() => new MediaJumpbackController().seek(task.sourceIdentity, timestampMs, origin));
  // The receipt is reported HONESTLY: a read back of the player time is
  // never presented as a frame that was shown.
  return <span className={`media-seek-control${compact ? " compact" : ""}`}><button type="button" data-seek-ms={timestampMs} data-seek-origin={origin} onClick={(event) => { event.stopPropagation(); void seek(); }} disabled={busy}>{busy ? "定位中…" : label}</button>{receipt ? <small role="status" data-seek-outcome={receipt.outcome} data-seek-requested-ms={receipt.requestedMs} data-seek-observed-ms={receipt.observedMs} data-seek-delta-ms={receipt.deltaMs} data-seek-observed-at={receipt.observedAt} data-seek-failure-code={receipt.failureCode ?? undefined} data-seek-failure-phase={receipt.failurePhase}>{receipt.outcome === "located" ? `已回读 ${formatTime(receipt.observedMs)} · 误差 ${receipt.deltaMs}ms` : receipt.outcome === "fallback" ? `未精确回读 · 误差 ${receipt.deltaMs}ms` : `未定位 · ${receipt.failureCode}`}</small> : null}{error ? <small role="alert">定位失败 · {error}</small> : null}</span>;
}


function EvidenceLinks({ taskId, ids, originKey }: { taskId: string; ids: string[]; originKey: string }) {
  return <div className="media-evidence-links">{ids.map((id) => { const triggerKey = `${originKey}-${id}`; return <a href={`#/media/tasks/${taskId}/evidence/${id}`} key={id} data-evidence-return-id={id} data-evidence-return-key={triggerKey} onClick={() => recordEvidenceReturn(taskId, id, triggerKey)}>证据 {id.slice(-6)}</a>; })}</div>;
}
