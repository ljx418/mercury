import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  useNodesState,
  type Edge,
  type Node,
  type NodeChange,
  type NodeMouseHandler,
  type NodeProps,
  type ReactFlowInstance,
} from "@xyflow/react";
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
import { FrameFilmstrip } from "./FrameFilmstrip";
import "./mindmapTree.css";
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
// UX4/UX5: the concept ENTITY layer over the raw graph, and its styles.
import {
  applyEntityDrag,
  autoLayoutConceptEntities,
  buildConceptEntities,
  conceptEntityNeighborhood,
  conceptEvidenceKindLabel,
  conceptKindLabel,
  conceptRelationLabel,
  searchConceptEntities,
  type ConceptEntity,
  type ConceptEntityGraph,
} from "./conceptEntities";
import {
  estimateEntityNodeSize,
  estimateMindmapTextHeight,
  smartEdgeSides,
  type ConceptLayoutMode,
  type MindmapLayoutMode,
} from "./graphLayouts";
import "./conceptExplorer.css";

const MINDMAP_BRANCH_COLORS = ["#066356", "#a36508", "#225a8c", "#6f4289", "#b04759", "#2f7d6b"];

const CONCEPT_RELATION_STYLES: Record<string, { color: string; dash?: string }> = {
  causes: { color: "var(--nv-amber, #9c620b)" },
  supports: { color: "var(--nv-ok, #176c3f)" },
  contradicts: { color: "var(--nv-danger, #a63228)", dash: "6 4" },
  specializes: { color: "var(--nv-info, #225a8c)" },
  generalizes: { color: "var(--nv-info, #225a8c)" },
  precedes: { color: "var(--nv-purple, #6f4289)", dash: "4 3" },
  qualifies: { color: "var(--nv-brand, #066356)" },
  co_occurs_with: { color: "var(--nv-ink-muted, #5e726c)", dash: "2 3" },
};

function conceptRelationStyle(relation: string): { color: string; dash?: string } {
  return CONCEPT_RELATION_STYLES[relation] ?? { color: "var(--nv-ink-muted, #5e726c)" };
}

type MindmapChapterNodeData = {
  label: string;
  timestampMs: number | null;
  collapsed: boolean;
  childCount: number;
  branchColor: string;
  onToggleCollapse?: () => void;
};

function MindmapChapterNode({ data }: NodeProps) {
  const payload = data as unknown as MindmapChapterNodeData;
  return (
    <div className={`media-mindmap-chapter-node${payload.collapsed ? " is-collapsed" : ""}`}>
      <Handle type="target" position={Position.Left} id="t-left" style={{ opacity: 0 }} />
      <Handle type="target" position={Position.Right} id="t-right" style={{ opacity: 0 }} />
      <Handle type="source" position={Position.Left} id="s-left" style={{ opacity: 0 }} />
      <Handle type="source" position={Position.Right} id="s-right" style={{ opacity: 0 }} />
      <div className="media-mindmap-chapter-node__body">
        <span className="media-mindmap-chapter-node__title">{payload.label}</span>
        {payload.timestampMs !== null ? (
          <time className="media-mindmap-chapter-node__time">{formatTime(payload.timestampMs)}</time>
        ) : null}
      </div>
      {payload.childCount > 0 && payload.onToggleCollapse ? (
        <button
          type="button"
          className="media-mindmap-collapse-chip nodrag nopan"
          aria-label={payload.collapsed ? `展开 ${payload.label}（${payload.childCount} 个要点）` : `折叠 ${payload.label}`}
          title={payload.collapsed ? `展开 ${payload.childCount} 个要点` : "折叠分支"}
          onClick={(event) => {
            event.stopPropagation();
            payload.onToggleCollapse?.();
          }}
        >
          {payload.collapsed ? `+${payload.childCount}` : "−"}
        </button>
      ) : null}
    </div>
  );
}

type ConceptEntityNodeData = {
  label: string;
  entity: ConceptEntity;
  isHub: boolean;
};

function ConceptEntityNode({ data }: NodeProps) {
  const payload = data as unknown as ConceptEntityNodeData;
  const entity = payload.entity;
  const kindLabel = entity.kind === "claim" ? "论断" : payload.isHub ? "核心概念" : "概念";
  return (
    <div className="media-concept-node-card">
      <Handle type="source" position={Position.Top} id="s-top" style={{ opacity: 0 }} />
      <Handle type="source" position={Position.Right} id="s-right" style={{ opacity: 0 }} />
      <Handle type="source" position={Position.Bottom} id="s-bottom" style={{ opacity: 0 }} />
      <Handle type="source" position={Position.Left} id="s-left" style={{ opacity: 0 }} />
      <Handle type="target" position={Position.Top} id="t-top" style={{ opacity: 0 }} />
      <Handle type="target" position={Position.Right} id="t-right" style={{ opacity: 0 }} />
      <Handle type="target" position={Position.Bottom} id="t-bottom" style={{ opacity: 0 }} />
      <Handle type="target" position={Position.Left} id="t-left" style={{ opacity: 0 }} />
      <div className="media-concept-node-card__head">
        <span className={`media-concept-node-card__kind${entity.kind === "claim" ? " is-claim" : payload.isHub ? " is-hub" : ""}`}>{kindLabel}</span>
        {entity.ambiguousWith.length > 0 ? (
          <span className="media-concept-node-card__ambig" title={`与「${entity.ambiguousWith.join("」「")}」按不同实体区分保留`}>
            区分保留
          </span>
        ) : null}
      </div>
      <div className="media-concept-node-card__title">{entity.label}</div>
      <div className="media-concept-node-card__meta">
        <span>{entity.merged ? `聚合 ${entity.nodeIds.length} 节点` : "单节点"}</span>
        <span>·</span>
        <span>{entity.evidenceIds.length} 条证据</span>
      </div>
    </div>
  );
}

function MindmapRootNode({ data }: NodeProps) {
  const payload = data as unknown as { label: string };
  return (
    <div className="media-mindmap-root-node">
      <Handle type="source" position={Position.Left} id="s-left" style={{ opacity: 0 }} />
      <Handle type="source" position={Position.Right} id="s-right" style={{ opacity: 0 }} />
      <span>{payload.label}</span>
    </div>
  );
}

const MINDMAP_NODE_TYPES = { mindmapRoot: MindmapRootNode, mindmapChapter: MindmapChapterNode };
const CONCEPT_NODE_TYPES = { conceptEntity: ConceptEntityNode };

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
      <div><p>结构化大纲</p><h2>图文大纲</h2></div>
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
        <div className="media-chapter-body">
          <div className="media-chapter-visuals">
            <ChapterDisplayFrame task={task} display={display} chapter={chapter} />
            <ChapterFrameStack task={task} projection={projection} chapter={chapter} />
          </div>
          <ChapterCopy task={task} chapter={chapter} />
        </div>
      </details>)}
    </div>
  </div>;
  if (presentation === "article") return <div className="media-knowledge-article" data-outline-layout="article">
    {chapters.map((chapter, index) => <article key={chapter.chapterId}>
      <header><span>{String(index + 1).padStart(2, "0")}</span><div><time>{formatTime(chapter.startMs)}</time><h3>{chapter.title}</h3></div></header>
      <div className="media-knowledge-article-body"><ChapterFrameStack task={task} projection={projection} chapter={chapter} compact /><div><p className="media-article-thesis">{chapter.thesis}</p>{chapter.keyPoints.filter(point => point !== chapter.thesis).map((point) => <p key={point}>{point}</p>)}<div className="media-chapter-actions"><ComprehensionSeekButton task={task} timestampMs={chapter.startMs} origin="chapter" label="回到原片核对" compact /><EvidenceLinks taskId={task.taskId} ids={chapter.evidenceIds} originKey={`article-${chapter.chapterId}`} /></div></div></div>
    </article>)}
  </div>;
  if (presentation === "note") return <div className="media-visual-notes" data-outline-layout="note">
    {chapters.map((chapter, index) => <article key={chapter.chapterId}>
      <ChapterFrameStack task={task} projection={projection} chapter={chapter} compact />
      <div><span className="media-note-index">NOTE {String(index + 1).padStart(2, "0")}</span><h3>{chapter.title}</h3><p>{chapter.thesis}</p><ul>{chapter.keyPoints.slice(0, 3).map((point) => <li key={point}>{point}</li>)}</ul><div className="media-chapter-actions"><ComprehensionSeekButton task={task} timestampMs={chapter.startMs} origin="chapter" label={formatTime(chapter.startMs)} compact /><EvidenceLinks taskId={task.taskId} ids={chapter.evidenceIds} originKey={`note-${chapter.chapterId}`} /></div></div>
    </article>)}
  </div>;
  return <div className="media-deep-column" data-outline-layout="column">
    <aside><strong>本期论述路径</strong>{chapters.map((chapter, index) => <button type="button" className="media-column-toc-btn" key={chapter.chapterId} onClick={() => document.getElementById(`column-${chapter.chapterId}`)?.scrollIntoView({ behavior: "smooth", block: "start" })}><span>{index + 1}</span><span>{chapter.title}</span></button>)}</aside>
    <div>{chapters.map((chapter, index) => <section id={`column-${chapter.chapterId}`} key={chapter.chapterId}><header><span>第 {String(index + 1).padStart(2, "0")} 节</span><time>{formatTime(chapter.startMs)}–{formatTime(chapter.endMs)}</time></header><h3>{chapter.title}</h3><p className="media-column-thesis">{chapter.thesis}</p><ChapterFrameStack task={task} projection={projection} chapter={chapter} compact />{chapter.keyPoints.some(point => point !== chapter.thesis) && <ol>{chapter.keyPoints.filter(point => point !== chapter.thesis).map((point) => <li key={point}>{point}</li>)}</ol>}{chapter.evidenceNote ? <blockquote>{chapter.evidenceNote}</blockquote> : null}<div className="media-chapter-actions"><ComprehensionSeekButton task={task} timestampMs={chapter.startMs} origin="chapter" label="从本节播放" compact /><EvidenceLinks taskId={task.taskId} ids={chapter.evidenceIds} originKey={`column-${chapter.chapterId}`} /></div></section>)}</div>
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
  return <div className="media-chapter-copy"><p>{chapter.thesis}</p>{chapter.keyPoints.some(point => point !== chapter.thesis) && <ol>{chapter.keyPoints.filter(point => point !== chapter.thesis).map((point) => <li key={point}>{point}</li>)}</ol>}{chapter.evidenceNote ? <p className="media-evidence-note"><strong>证据校核</strong>{chapter.evidenceNote}</p> : null}<div className="media-chapter-actions"><ComprehensionSeekButton task={task} timestampMs={chapter.startMs} origin="chapter" label="从本章播放" /><EvidenceLinks taskId={task.taskId} ids={chapter.evidenceIds} originKey={`chapter-${chapter.chapterId}`} /></div></div>;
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
  const { urls: thumbnailUrls, failedIds: failedThumbnailIds, loading: thumbnailsLoading } = useFrameThumbnailUrls(task.taskId, projection);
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
      setInspectedMs(clampElapsedMs(selected.timestampMs, duration));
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
  const activateInspectedPosition = (targetMs: number, origin: MediaJumpbackOrigin = "moment") => {
    const generation = ++seekGenerationRef.current;
    void new MediaJumpbackController()
      .seek(task.sourceIdentity, targetMs, origin)
      .then((receipt) => {
        if (generation !== seekGenerationRef.current) return;
        setSeekReceipt(receipt);
      })
      .catch(() => {
        if (generation !== seekGenerationRef.current) return;
        setSeekReceipt({ origin, requestedMs: targetMs, observedMs: 0, deltaMs: targetMs, outcome: "blocked", pageIdentityMatched: false, observedAt: new Date().toISOString(), failureCode: "V3_MEDIA_PORTAL_UNSUPPORTED" });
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
    <header className="media-view-intro"><div><p>视频时间线</p><h2>章节时间线</h2></div><span>{formatTime(duration)} · {projection.timeline.moments.length} 个节点</span></header>
    {!hasFrames ? <VisualEvidenceNotice /> : null}
    <nav className="media-chapter-pills" aria-label="章节快速定位">
      {projection.outline.chapters.map((chapter, index) => (
        <button
          type="button"
          key={chapter.chapterId}
          className={`media-chapter-pill${activeChapterId === chapter.chapterId ? " active" : ""}`}
          aria-pressed={activeChapterId === chapter.chapterId}
          onClick={() => {
            const target = clampElapsedMs(chapter.startMs, duration);
            setInspectedMs(target);
            timelineRef.current?.moveTo(new Date(origin + target), { animation: true });
            activateInspectedPosition(target, "chapter");
          }}
        >
          <span className="media-chapter-pill-num">{String(index + 1).padStart(2, "0")}</span>
          <span className="media-chapter-pill-title">{chapter.title}</span>
          <time>{formatTime(chapter.startMs)}</time>
        </button>
      ))}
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
    <FrameFilmstrip
      taskId={task.taskId}
      projection={projection}
      thumbnailUrls={thumbnailUrls}
      failedThumbnailIds={failedThumbnailIds}
      thumbnailsLoading={thumbnailsLoading}
      activeChapterId={activeChapterId}
      cursorMs={inspectedMs ?? observedMs}
      onInspect={(timestampMs) => setInspectedMs(clampElapsedMs(timestampMs, duration))}
      onSeekToVideo={(timestampMs) => {
        const target = clampElapsedMs(timestampMs, duration);
        setInspectedMs(target);
        activateInspectedPosition(target, "frame");
      }}
    />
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
  const flowRef = useRef<ReactFlowInstance | null>(null);
  // The FULLSCREEN canvas, layout mode, and zoom belong to the current task only.
  const [fullscreen, setFullscreen] = useState(false);
  const [mindmapMode, setMindmapMode] = useState<MindmapLayoutMode>("mindmap-balanced");
  const [canvasZoom, setCanvasZoom] = useState(0.78);
  const children = useMemo(() => new Map(projection.mindmap.nodes.map((node) => [node.nodeId, projection.mindmap.nodes.filter((item) => item.parentNodeId === node.nodeId)])), [projection.mindmap.contentSha256]);
  const root = projection.mindmap.nodes.find((node) => node.kind === "root")!;
  useEffect(() => {
    setExpanded(new Set(chapterNodes.map((node) => node.nodeId)));
    setFocusedNodeId(root.nodeId);
    setFullscreen(false);
    setCanvasZoom(0.78);
  }, [task.taskId, projection.mindmap.contentSha256]);
  const toggle = useCallback((id: string) => {
    const chapter = Array.from(treeRef.current?.querySelectorAll<HTMLElement>("[data-tree-node-id]") ?? []).find((item) => item.dataset.treeNodeId === id);
    const childGroup = chapter?.querySelector<HTMLElement>(":scope > [role='group']");
    setExpanded((value) => {
      const next = new Set(value);
      if (next.has(id)) {
        next.delete(id);
        if ((children.get(id) ?? []).some((node) => node.nodeId === focusedNodeId)) setFocusedNodeId(id);
        if (childGroup?.contains(document.activeElement)) chapter?.focus();
      } else {
        next.add(id);
      }
      return next;
    });
  }, [children, focusedNodeId]);
  // The CANVAS follows the SAME branch state as the keyboard tree: a
  // collapsed chapter hides its key points and closes its gap.
  const flow = useMemo(
    () => mindmapFlow(
      projection,
      new Set(chapterNodes.filter((node) => !expanded.has(node.nodeId)).map((node) => node.nodeId)),
      mindmapMode,
      toggle
    ),
    [projection.mindmap.contentSha256, expanded, mindmapMode, toggle]
  );
  const applyNativeZoom = (direction: -1 | 1) => {
    const next = Math.max(0.35, Math.min(1.8, Number((canvasZoom + direction * 0.15).toFixed(2))));
    setCanvasZoom(next);
    void flowRef.current?.zoomTo(next, { duration: 150 });
  };
  const resetNativeView = () => {
    void flowRef.current?.fitView({ padding: 0.14, duration: 180 });
  };
  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setFullscreen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fullscreen]);
  useEffect(() => {
    const timer = window.setTimeout(() => { void flowRef.current?.fitView({ padding: 0.14, duration: 160 }); }, 40);
    return () => window.clearTimeout(timer);
  }, [mindmapMode, fullscreen]);
  const onStageKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === "+" || event.key === "=") { event.preventDefault(); applyNativeZoom(1); return; }
    if (event.key === "-" || event.key === "_") { event.preventDefault(); applyNativeZoom(-1); }
  };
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
    <header className="media-view-intro"><div><p>思维导图</p><h2>章节逻辑导图</h2></div><span>主题 → 章节 → 关键点</span></header>
    <nav className="media-concept-modes" aria-label="导图模式">
      <a href={mediaTaskPath(task.taskId, "mindmap")} aria-current="page">章节树</a>
      <a href={mediaConceptPath(task.taskId)}>概念图</a>
    </nav>
    <div className={`media-mindmap-stage${fullscreen ? " fullscreen" : ""}`} data-mindmap-fullscreen={String(fullscreen)}>
      <div className="media-mindmap-toolbar" role="toolbar" aria-label="导图控制">
        <div className="media-concept-layout-modes" role="group" aria-label="导图排布形态">
          <button type="button" aria-pressed={mindmapMode === "mindmap-balanced"} onClick={() => setMindmapMode("mindmap-balanced")}>左右导图</button>
          <button type="button" aria-pressed={mindmapMode === "tree-right"} onClick={() => setMindmapMode("tree-right")}>向右逻辑树</button>
        </div>
        <button type="button" onClick={() => setExpanded(new Set(chapterNodes.map((node) => node.nodeId)))} disabled={chapterNodes.every((node) => expanded.has(node.nodeId))}>全部展开</button>
        <button type="button" onClick={() => setExpanded(new Set())} disabled={expanded.size === 0}>全部折叠</button>
        <button type="button" aria-label="缩小导图" title="缩小导图" onClick={() => applyNativeZoom(-1)} disabled={canvasZoom <= 0.35}>−</button>
        <output aria-live="polite">{Math.round(canvasZoom * 100)}%</output>
        <button type="button" aria-label="放大导图" title="放大导图" onClick={() => applyNativeZoom(1)} disabled={canvasZoom >= 1.8}>＋</button>
        <button type="button" onClick={resetNativeView}>适应全图</button>
        <button type="button" aria-pressed={fullscreen} onClick={() => setFullscreen((value) => !value)}>{fullscreen ? "退出全屏" : "全屏"}</button>
        <span className="media-mindmap-hint">{fullscreen ? "Esc 退出全屏" : "章节可点击 [−/+] 折叠 · 点击节点定位视频"}</span>
      </div>
      <div className="media-flow-canvas" aria-label="可缩放拖动的章节逻辑导图" tabIndex={0} onKeyDown={onStageKeyDown}>
        <ReactFlow
          nodes={flow.nodes}
          edges={flow.edges}
          nodeTypes={MINDMAP_NODE_TYPES}
          onInit={(instance) => {
            flowRef.current = instance;
            void instance.fitView({ padding: 0.14 });
          }}
          onMoveEnd={(_event, vp) => setCanvasZoom(Number(vp.zoom.toFixed(2)))}
          defaultViewport={{ x: 36, y: 52, zoom: 0.78 }}
          minZoom={0.35}
          maxZoom={1.8}
          nodesDraggable
          nodesConnectable={false}
          elementsSelectable
          onNodeClick={handleNodeClick}
        >
          <MiniMap pannable zoomable nodeColor={(node) => String(node.style?.background ?? "#dcece7")} />
          <Controls showInteractive={false} />
          <Background gap={22} size={1} color="var(--nv-bg-grid-dot, #cddcd7)" />
        </ReactFlow>
      </div>
    </div>
    {graphSeekReceipt ? <p role="status" data-testid="media-mindmap-seek-status" data-seek-outcome={graphSeekReceipt.outcome}>{graphSeekReceipt.outcome === "located" ? `已定位到 ${formatTime(graphSeekReceipt.observedMs)}` : `未定位到视频：${graphSeekReceipt.failureCode ?? graphSeekReceipt.outcome}`}</p> : null}
    {graphSeekError ? <p role="alert" data-testid="media-mindmap-seek-status">定位失败：{graphSeekError}</p> : null}
    <details className="media-graph-drawer">
      <summary><span>展开结构化与键盘树视图（{chapterNodes.length} 章）</span><small>支持方向键与读屏导航</small></summary>
      <div className="media-graph-drawer-body">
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
      </div>
    </details>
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

function conceptFailureMessage(code?: string | null) {
  switch (code) {
    case "CONCEPT_GRAPH_INVALID": return "概念图未通过校验，暂时无法展示。";
    case "CONCEPT_EVIDENCE_INSUFFICIENT": return "当前视频的证据不足，无法生成概念图。";
    case "CONCEPT_PROVIDER_TIMEOUT": return "生成概念图时，模型响应超时。";
    case "CONCEPT_PROVIDER_UNAVAILABLE": return "模型服务暂不可用。";
    case "CONCEPT_BUDGET_EXHAUSTED": return "当前任务没有可用的生成额度。";
    default: return "当前任务暂时无法生成概念图。";
  }
}

type ConceptSurfaceProps = { task: MediaOutlineTask; projection: MediaComprehensionProjection | null };
type LayoutDraft = Pick<MediaConceptLayout, "nodes" | "viewport">;

export function MediaConceptSurface(props: ConceptSurfaceProps) {
  const { taskId, revision, sourceIdentity } = props.task;
  return <ConceptGraphOwner key={JSON.stringify([taskId, revision, sourceIdentity])} {...props} />;
}

function ConceptGraphOwner({ task, projection }: ConceptSurfaceProps) {
  const [status, setStatus] = useState<MediaConceptStatus | null>(null);
  const [graph, setGraph] = useState<MediaConceptGraph | null>(null);
  const [layout, setLayout] = useState<MediaConceptLayout | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "conflict" | "failed">("idle");
  // The scope token drops EVERY late answer of a previous task or
  // generation: a stale read never lands in the visible surface.
  const scopeRef = useRef(0);
  const [flowNodes, setFlowNodes, onNodesChangeBase] = useNodesState<Node>([]);
  // UX4/UX5: the entity view of the SAME published graph.  The focus,
  // the search and the fullscreen are presentation only: they never
  // change the graph, the layout or a saved position.
  const [focusEntityId, setFocusEntityId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [layoutMode, setLayoutMode] = useState<ConceptLayoutMode>("radial");
  const [relationFilter, setRelationFilter] = useState<string>("ALL");
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [restoreNonce, setRestoreNonce] = useState(0);
  const explorerRef = useRef<HTMLDivElement | null>(null);
  const conceptFlowRef = useRef<ReactFlowInstance | null>(null);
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
  // Acknowledgements advance the CAS base, never the live canvas draft.
  const saves = useRef<{
    graph: MediaConceptGraph;
    persisted: MediaConceptLayout | null;
    pending: LayoutDraft | null;
    writing: boolean;
    conflict?: boolean;
  } | null>(null);
  const boundGraph = useRef<MediaConceptGraph | null>(null);
  // The identity that produced the VISIBLE graph: an action of a
  // lagging projection never acts on the graph of another task.
  const graphIdentityRef = useRef<string | null>(null);

  // The ENTITY VIEW of the published graph: the raw graph stays the
  // source of truth and every entity keeps the raw node ids it covers.
  const entityGraph = useMemo<ConceptEntityGraph | null>(
    () => (graph ? buildConceptEntities({ nodes: graph.nodes, edges: graph.edges }) : null),
    [graph],
  );
  const entityById = useMemo(
    () => new Map((entityGraph?.entities ?? []).map((entity) => [entity.entityId, entity])),
    [entityGraph],
  );
  // A NEW generation drops the focus and the query of the previous one:
  // a focus never crosses the generation boundary.
  useEffect(() => {
    setFocusEntityId(null);
    setQuery("");
  }, [graph?.graphGenerationId]);

  const read = useCallback(async (submissionFailed = false) => {
    const scope = ++scopeRef.current;
    saves.current = null;
    setSaveState("idle");
    const readIdentity = `${task.taskId}:${task.revision}`;
    submitting.current = false;
    setBusy(false);
    setConfirming(false);
    setStatus(null);
    setError(null);
    try {
      let current = await getMediaConceptStatus(task.taskId);
      if (scope !== scopeRef.current) return;
      if (current.taskId !== task.taskId) throw new Error();
      // Resume an existing operation after reopen or a lost POST reply. Never submit from a read.
      if (current.state === "pending" && current.operation) {
        setGraph(null);
        graphIdentityRef.current = null;
        setLayout(null);
        setLayoutState("unresolved");
        setSaveState("idle");
        setStatus(current);
        const terminal = await pollOperation(task.taskId, current.operation.operationId, () => scope === scopeRef.current);
        if (scope !== scopeRef.current) return;
        if (!terminal) {
          setError("等待时间较长，已暂停查询。可刷新状态查看进度。");
          return;
        }
        current = await getMediaConceptStatus(task.taskId);
        if (scope !== scopeRef.current) return;
        if (current.taskId !== task.taskId || current.state === "pending") throw new Error();
      }
      setStatus(current);
      if (submissionFailed && current.state === "absent" && current.availability.canGenerate) {
        setError("未确认生成请求已受理。请核对当前任务后重新确认。");
      }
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
      if (document.graph.binding.taskId !== task.taskId || document.graph.binding.sourceIdentity !== task.sourceIdentity
        || document.graph.graphGenerationId !== current.graph.graphGenerationId
        || document.graph.graphPayloadSha256 !== current.graph.graphPayloadSha256
        || (saved && (saved.taskId !== task.taskId || saved.graphGenerationId !== current.graph.graphGenerationId))) {
        throw new Error();
      }
      // The graph AND its layout are accepted TOGETHER: a graph whose
      // layout was not read never becomes the visible surface.
      setGraph(document.graph);
      graphIdentityRef.current = readIdentity;
      saves.current = { graph: document.graph, persisted: saved, pending: null, writing: false };
      setLayout(saved);
      // The layout state distinguishes an UNKNOWN layout from an
      // AUTHORIZED null one.
      setLayoutState(saved ? "saved" : "authorized-null");
    } catch {
      if (scope !== scopeRef.current) return;
      // A FAILED read leaves no stale graph and no stale action behind.
      setStatus(null);
      setGraph(null);
      graphIdentityRef.current = null;
      setLayout(null);
      setFlowNodes([]);
      positionsRef.current = {};
      setSaveState("idle");
      setLayoutState("unresolved");
      setError("暂时无法读取概念图，请刷新状态。");
    }
  }, [task.taskId, task.revision, task.sourceIdentity]);

  useEffect(() => {
    void read();
    return () => { scopeRef.current += 1; };
  }, [read]);

  // The published graph becomes the flow.  Every RAW node keeps a
  // position — the SAVED one, the local draft, or the deterministic
  // first layout — and the canvas renders ONE rich node per ENTITY at the
  // position of its representative.
  const hubEntityIds = useMemo(() => {
    if (!entityGraph) return new Set<string>();
    const concepts = entityGraph.entities.filter((e) => e.kind === "concept" && e.degree >= 2);
    concepts.sort((a, b) => b.degree - a.degree);
    return new Set(concepts.slice(0, Math.min(3, Math.ceil(concepts.length / 3))).map((e) => e.entityId));
  }, [entityGraph]);

  const buildEntityFlowNodes = useCallback((positions: Record<string, MediaConceptPosition>): Node[] => {
    if (!entityGraph) return [];
    return entityGraph.entities.map((entity) => {
      const position = positions[entity.nodeIds[0]] ?? { x: 0, y: 0 };
      const isHub = hubEntityIds.has(entity.entityId);
      return {
        id: entity.entityId,
        type: "conceptEntity",
        position: { x: position.x, y: position.y },
        data: { label: entity.label, entity, isHub },
        style: conceptEntityNodeStyle(entity, isHub),
        className: "media-concept-entity-node",
      } as Node;
    });
  }, [entityGraph, hubEntityIds]);

  useEffect(() => {
    if (!graph || !entityGraph) { setFlowNodes([]); positionsRef.current = {}; return; }
    const auto = autoLayoutConceptEntities(entityGraph, { mode: "radial" });
    const positions: Record<string, MediaConceptPosition> = {};
    for (const node of graph.nodes) {
      const saved = layout?.nodes[node.nodeId];
      positions[node.nodeId] = saved ? { x: saved.x, y: saved.y } : auto[node.nodeId] ?? { x: 0, y: 0 };
    }
    positionsRef.current = positions;
    setFlowNodes(buildEntityFlowNodes(positions));
  }, [graph?.graphGenerationId, layout?.layoutPayloadSha256, entityGraph, buildEntityFlowNodes]);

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
    setViewport(layout.viewport);
    setViewportReady(true);
  }, [graph?.graphGenerationId, layout?.layoutPayloadSha256, layoutState]);

  const handleNodesChange = useCallback((changes: NodeChange[]) => {
    onNodesChangeBase(changes);
    for (const change of changes) {
      if (change.type !== "position" || !change.position) continue;
      const entity = entityById.get(change.id);
      // The drag of a REPRESENTATIVE translates EVERY member of its
      // entity: no raw position is ever lost.
      positionsRef.current = entity
        ? applyEntityDrag(positionsRef.current, entity, { x: change.position.x, y: change.position.y })
        : { ...positionsRef.current, [change.id]: { x: change.position.x, y: change.position.y } };
    }
  }, [onNodesChangeBase, entityById]);

  const requestGeneration = async () => {
    if (submitting.current || !confirming || status?.taskId !== task.taskId || status.state !== "absent"
        || !status.availability.canGenerate || !status.expectedInput || !status.recipient || !status.confirmationInputSha256) return;
    const scope = scopeRef.current;
    submitting.current = true;
    setBusy(true);
    setError(null);
    try {
      await requestMediaConceptGeneration(task.taskId, {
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
    } catch {
      if (scope === scopeRef.current) await read(true);
      return;
    }
    if (scope === scopeRef.current) await read();
  };

  const cancelOperation = async () => {
    const operationId = status?.operation?.operationId;
    if (!operationId || busy || status?.taskId !== task.taskId) return;
    const scope = ++scopeRef.current;
    setBusy(true);
    try {
      await cancelMediaConceptOperation(task.taskId, operationId);
      if (scope === scopeRef.current) await read();
    } catch {
      if (scope !== scopeRef.current) return;
      setError("暂时无法确认取消结果，请刷新状态。");
      setBusy(false);
    }
  };

  const saveLayout = async (nodes: LayoutDraft["nodes"], nextViewport: LayoutDraft["viewport"], explicit = false) => {
    const owner = saves.current;
    if (!graph || !viewportReady || !owner || owner.graph !== graph || boundGraph.current !== graph) return;
    if (owner.conflict && !explicit) return;
    const current = () => saves.current === owner && boundGraph.current === graph;
    const generation = graph.graphGenerationId;
    const matches = (value: MediaConceptLayout) =>
      value.taskId === task.taskId && value.graphGenerationId === generation;

    // Coalesce rapid drag stops into one complete snapshot behind the active write.
    owner.pending = { nodes, viewport: { ...nextViewport } };
    if (owner.writing) return;
    owner.writing = true;
    setSaveState("saving");
    try {
      while (owner.pending && current()) {
        const draft: LayoutDraft = owner.pending;
        owner.pending = null;
        const saved = await saveMediaConceptLayout(task.taskId, generation, {
          schemaVersion: "navia-concept-layout-request/v1",
          taskId: task.taskId,
          graphGenerationId: generation,
          expectedLayoutPayloadSha256: owner.persisted?.layoutPayloadSha256 ?? null,
          ...draft,
        });
        if (!current()) return;
        if (!matches(saved)) throw new Error("布局与当前概念图不匹配");
        owner.persisted = saved;
      }
      if (current()) {
        owner.conflict = false;
        setSaveState("saved");
      }
    } catch (failure) {
      if (!current()) return;
      if (conceptFailureCode(failure) === "CONCEPT_LAYOUT_CONFLICT") {
        owner.conflict = true;
        // Keep the canvas untouched. Only an explicit later save may overwrite the winner.
        try {
          const winner = await getMediaConceptLayout(task.taskId, generation);
          if (current() && winner && matches(winner)) owner.persisted = winner;
        } catch { /* A missing winner cannot advance the CAS base. */ }
        if (current()) setSaveState("conflict");
      } else {
        setSaveState("failed");
        setError(failure instanceof Error ? failure.message : "布局保存失败");
      }
    } finally {
      owner.pending = null;
      owner.writing = false;
    }
  };

  // The FOCUS set of the current entity: its neighbours and its edges.
  const focusSet = useMemo(() => {
    if (!entityGraph || !focusEntityId) return null;
    const neighborhood = conceptEntityNeighborhood(entityGraph, focusEntityId);
    return {
      entityIds: new Set([focusEntityId, ...neighborhood.entityIds]),
      edgeIds: new Set(neighborhood.edgeIds),
    };
  }, [entityGraph, focusEntityId]);
  // The SEARCH matches of the current query.  An empty query matches
  // every entity.
  const matchedIds = useMemo(
    () => new Set(entityGraph ? searchConceptEntities(entityGraph, query) : []),
    [entityGraph, query],
  );

  const availableRelations = useMemo(() => {
    if (!entityGraph) return [];
    return Array.from(new Set(entityGraph.edges.filter((e) => !e.selfLoop).map((e) => e.relation)));
  }, [entityGraph]);

  // The AGGREGATED edges keep the direction of the raw edges, with smart
  // floating handles, semantic colors, directional arrowheads, and curve
  // separation for bidirectional pairs.
  const edges = useMemo<Edge[]>(() => {
    if (!entityGraph) return [];
    const nodePosByEntity = new Map(flowNodes.map((n) => [n.id, n.position]));
    const visibleEdges = entityGraph.edges.filter(
      (edge) => !edge.selfLoop && (relationFilter === "ALL" || edge.relation === relationFilter)
    );
    const pairKey = (a: string, b: string) => [a, b].sort().join("|");
    const pairTotals = new Map<string, number>();
    for (const edge of visibleEdges) {
      const pk = pairKey(edge.sourceEntityId, edge.targetEntityId);
      pairTotals.set(pk, (pairTotals.get(pk) ?? 0) + 1);
    }
    const pairSeen = new Map<string, number>();

    return visibleEdges.map((edge) => {
      const focused = focusSet ? focusSet.edgeIds.has(edge.entityEdgeId) : false;
      const dimmed = focusSet !== null && !focused;
      const relStyle = conceptRelationStyle(edge.relation);
      const sourceEnt = entityById.get(edge.sourceEntityId);
      const targetEnt = entityById.get(edge.targetEntityId);
      const sourcePos = nodePosByEntity.get(edge.sourceEntityId) ?? { x: 0, y: 0 };
      const targetPos = nodePosByEntity.get(edge.targetEntityId) ?? { x: 0, y: 0 };
      const sides = sourceEnt && targetEnt
        ? smartEdgeSides(sourcePos, targetPos, estimateEntityNodeSize(sourceEnt), estimateEntityNodeSize(targetEnt))
        : { sourceSide: "right" as const, targetSide: "left" as const };
      const pk = pairKey(edge.sourceEntityId, edge.targetEntityId);
      const total = pairTotals.get(pk) ?? 1;
      const seen = pairSeen.get(pk) ?? 0;
      pairSeen.set(pk, seen + 1);
      // Offset opposite/parallel edges cleanly via distinct handle sides or curvature
      const strokeColor = focused ? "var(--nv-amber, #9c620b)" : relStyle.color;
      return {
        id: edge.entityEdgeId,
        source: edge.sourceEntityId,
        target: edge.targetEntityId,
        sourceHandle: `s-${sides.sourceSide}`,
        targetHandle: `t-${sides.targetSide}`,
        type: total > 1 ? "default" : "smoothstep",
        pathOptions: total > 1 ? { curvature: seen === 0 ? 0.35 : -0.35 } : undefined,
        label: `${conceptRelationLabel(edge.relation)}${edge.count > 1 ? ` ×${edge.count}` : ""}`,
        labelBgPadding: [6, 3] as [number, number],
        labelBgBorderRadius: 999,
        labelBgStyle: { fill: "var(--nv-bg-surface, #ffffff)", fillOpacity: 0.94, stroke: focused ? "var(--nv-amber, #9c620b)" : "var(--nv-border, #d2dfdb)" },
        labelStyle: { fontSize: 10.5, fontWeight: focused ? 700 : 600, fill: focused ? "var(--nv-amber, #9c620b)" : "var(--nv-ink-2, #3a4f4a)" },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          width: 15,
          height: 15,
          color: strokeColor,
        },
        data: { edge },
        animated: focused,
        className: `media-concept-entity-edge${focused ? " is-focused" : ""}${dimmed ? " is-dimmed" : ""}`,
        style: {
          stroke: strokeColor,
          strokeWidth: focused ? 2.4 : 1.6,
          strokeDasharray: relStyle.dash,
        },
      };
    });
  }, [entityGraph, focusSet, flowNodes, relationFilter, entityById]);

  // The focus and the search decorate the MOUNTED nodes without
  // rebuilding their positions.
  useEffect(() => {
    setFlowNodes((current) => current.map((node) => ({
      ...node,
      selected: node.id === focusEntityId,
      className: [
        "media-concept-entity-node",
        node.id === focusEntityId ? "is-focused" : "",
        focusSet && !focusSet.entityIds.has(node.id) ? "is-dimmed" : "",
        query && matchedIds.has(node.id) ? "is-match" : "",
        query && !matchedIds.has(node.id) ? "is-filtered" : "",
      ].filter(Boolean).join(" "),
    })));
  }, [focusEntityId, focusSet, matchedIds, query]);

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
    && status?.state === "published"
    && status.taskId === task.taskId
    && status.graph?.graphGenerationId === graph.graphGenerationId
    && status.expectedInput?.taskId === task.taskId
    && status.expectedInput.taskRevision === task.revision
    && status.expectedInput.sourceIdentity === task.sourceIdentity
    && graph.binding.taskId === task.taskId
    && graph.binding.taskRevision === task.revision
    && projection.task.taskRevision === task.revision
    && graph.binding.taskId === projection.task.taskId
    && graph.binding.sourceIdentity === projection.task.sourceIdentity
    && graph.binding.sourceIdentity === task.sourceIdentity
    && graph.binding.semanticGenerationId === status.expectedInput.semanticGenerationId
    && graph.binding.evidenceCatalogSha256 === servedCatalog;

  useLayoutEffect(() => {
    boundGraph.current = graphBound ? graph : null;
    if (!graphBound && saves.current) {
      saves.current.pending = null;
      setSaveState("idle");
    }
    return () => { boundGraph.current = null; };
  }, [graphBound, graph]);

  // The activation of ONE entity: the seek of a member that the CURRENT
  // source supports, otherwise the EVIDENCE of the entity.  An unbound
  // graph never acts at all.
  const activateEntity = (entity: ConceptEntity) => {
    if (!graphBound || !graph) return;
    const members = entity.nodeIds
      .map((nodeId) => graph.nodes.find((node) => node.nodeId === nodeId))
      .filter((node): node is MediaConceptNode => Boolean(node));
    const seekable = members.find((node) => conceptNodeSeekMs(node, projection) !== null);
    if (seekable) { activateNode(seekable); return; }
    const evidenceId = servedEvidence(entity.evidenceIds)[0];
    if (!evidenceId) return;
    const triggerKey = `concept-${graph.graphGenerationId}-entity-${entity.entityId}-${evidenceId}`;
    recordEvidenceReturn(task.taskId, evidenceId, triggerKey);
    window.location.hash = `#/media/tasks/${task.taskId}/evidence/${evidenceId}`;
  };

  // Apply a deterministic layout algorithm to the LOCAL canvas draft only.
  // Never silently overwrites persisted layout until the user drags or clicks Save.
  const applyAlgorithmLayout = (nextMode: ConceptLayoutMode) => {
    setLayoutMode(nextMode);
    if (!graph || !entityGraph) return;
    const positions = autoLayoutConceptEntities(entityGraph, { mode: nextMode });
    positionsRef.current = positions;
    setFlowNodes(buildEntityFlowNodes(positions));
    setSaveState("idle");
    window.setTimeout(() => { void conceptFlowRef.current?.fitView({ padding: 0.14, duration: 180 }); }, 30);
  };

  // RESTORE: the saved layout is what the user sees again.  A restore
  // never saves and never invents a position: a node without a saved
  // position falls back to the deterministic first layout.
  const restoreSavedLayout = () => {
    const owner = saves.current;
    if (!graph || !entityGraph || owner?.graph !== graph || owner.writing) return;
    owner.conflict = false;
    const layout = owner.persisted;
    setLayout(layout);
    setSaveState("idle");
    setFocusEntityId(null);
    setQuery("");
    const auto = autoLayoutConceptEntities(entityGraph, { mode: layoutMode });
    const positions: Record<string, MediaConceptPosition> = {};
    for (const node of graph.nodes) {
      const saved = layout?.nodes[node.nodeId];
      positions[node.nodeId] = saved ? { x: saved.x, y: saved.y } : auto[node.nodeId] ?? { x: 0, y: 0 };
    }
    positionsRef.current = positions;
    setFlowNodes(buildEntityFlowNodes(positions));
    setViewport(layout ? { x: layout.viewport.x, y: layout.viewport.y, zoom: layout.viewport.zoom } : CONCEPT_INITIAL_VIEWPORT);
    // The canvas is remounted so the PERSISTED view is applied again.
    setRestoreNonce((value) => value + 1);
  };

  const leaveFullscreen = () => {
    setFullscreen(false);
    if (typeof document !== "undefined" && document.fullscreenElement && typeof document.exitFullscreen === "function") {
      try { void Promise.resolve(document.exitFullscreen()).catch(() => undefined); } catch { /* already left */ }
    }
  };

  const toggleFullscreen = () => {
    if (fullscreen) { leaveFullscreen(); return; }
    setFullscreen(true);
    const element = explorerRef.current;
    if (element && typeof element.requestFullscreen === "function") {
      // The CSS fullscreen applies even when the platform refuses.
      try { void Promise.resolve(element.requestFullscreen()).catch(() => undefined); } catch { /* CSS fullscreen still applies */ }
    }
  };

  // Leaving the native fullscreen (ESC) leaves the CSS fullscreen too.
  useEffect(() => {
    if (!fullscreen) return;
    const onChange = () => { if (!document.fullscreenElement) setFullscreen(false); };
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") leaveFullscreen(); };
    document.addEventListener("fullscreenchange", onChange);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      window.removeEventListener("keydown", onKey);
    };
  }, [fullscreen]);

  const focusEntity = focusEntityId ? entityById.get(focusEntityId) ?? null : null;

  const pending = status?.state === "pending";
  const absent = status?.state === "absent";
  const unavailable = absent && status?.availability.canGenerate === false;
  return <section className="media-concept-surface" data-testid="media-concept-surface" data-concept-state={status?.state ?? "loading"}>
    <header className="media-view-intro"><div><p>概念关系</p><h2>概念关系图</h2></div><span>{graph ? `${graph.nodes.length} 个概念 · ${graph.edges.length} 条关系` : "尚未生成"}</span></header>
    <nav className="media-concept-modes" aria-label="导图模式">
      <a href={mediaTaskPath(task.taskId, "mindmap")} aria-current={graph ? undefined : "page"}>章节树</a>
      <a href={mediaConceptPath(task.taskId)} aria-current={graph ? "page" : undefined}>概念图</a>
    </nav>
    {error ? <p role="alert" className="media-concept-error">{error}</p> : null}
    {pending && !error ? <p role="status" className="media-concept-pending">概念图正在生成，完成后会自动显示。</p> : null}
    {status?.state === "failed" ? <p role="alert" className="media-concept-error">{conceptFailureMessage(status.operation?.failureCode)}可返回章节树查看视频内容。刷新状态不会重新生成概念图。</p> : null}
    {status?.state === "cancelled" ? <p role="status" className="media-concept-pending">本次概念图生成已取消。</p> : null}
    {status?.state === "revoked" ? <p role="alert" className="media-concept-error">本次概念图授权已失效。</p> : null}
    {unavailable ? <p role="status" className="media-concept-pending">{conceptFailureMessage(status?.availability.failureCode)}</p> : null}
    {status?.state === "failed" || unavailable || (error && !graph) ? <button type="button" data-testid="media-concept-refresh" disabled={busy} onClick={() => void read()}>刷新状态</button> : null}
    {absent && status?.availability.canGenerate ? <div className="media-concept-confirm" data-testid="media-concept-confirm">
      <p>生成概念图会把当前任务的派生证据交给已固定的模型一次；只保留派生文本，不发送原始媒体、Cookie 或密钥。</p>
      {confirming ? <div role="group" aria-label="确认本次概念图生成">
        <dl><div><dt>用途</dt><dd>概念关系图生成</dd></div><div><dt>接收方</dt><dd>{status.recipient?.providerId} · {status.recipient?.modelId}</dd></div><div><dt>输入摘要</dt><dd><code>{status.confirmationInputSha256?.slice(0, 16)}</code></dd></div></dl>
        <button type="button" data-testid="media-concept-confirm-send" onClick={() => void requestGeneration()} disabled={busy}>{busy ? "生成中…" : "确认并生成"}</button>
        <button type="button" onClick={() => setConfirming(false)} disabled={busy}>取消</button>
      </div> : <button type="button" data-testid="media-concept-request" onClick={() => setConfirming(true)} disabled={busy}>生成概念图</button>}
    </div> : null}
    {pending && status?.operation ? <button type="button" data-testid="media-concept-cancel" onClick={() => void cancelOperation()} disabled={busy}>取消本次生成</button> : null}
    {graph && entityGraph ? <>
      <div className={`media-concept-explorer${fullscreen ? " is-fullscreen" : ""}`} data-testid="media-concept-explorer" ref={explorerRef}>
        <div className="media-concept-explorer__toolbar" role="group" aria-label="概念图工具">
          <div className="media-concept-layout-modes" role="group" aria-label="概念图布局算法">
            <button type="button" aria-pressed={layoutMode === "radial"} onClick={() => applyAlgorithmLayout("radial")}>核心辐射</button>
            <button type="button" aria-pressed={layoutMode === "layered"} onClick={() => applyAlgorithmLayout("layered")}>分层因果</button>
            <button type="button" aria-pressed={layoutMode === "lanes"} onClick={() => applyAlgorithmLayout("lanes")}>概念-论断泳道</button>
          </div>
          <label htmlFor="media-concept-search">搜索</label>
          <input id="media-concept-search" data-testid="media-concept-search" type="search" value={query} placeholder="搜索概念或论断" onChange={(event) => setQuery(event.target.value)} />
          {query ? <button type="button" data-testid="media-concept-search-clear" onClick={() => setQuery("")}>清除</button> : null}
          <span className="media-concept-explorer__count" role="status">{query ? `${matchedIds.size} / ${entityGraph.entities.length} 个实体匹配` : `${entityGraph.entities.length} 个实体 · 聚合自 ${entityGraph.rawNodeCount} 个原始节点`}</span>
          <button type="button" data-testid="media-concept-relayout" onClick={() => applyAlgorithmLayout(layoutMode)} disabled={busy || saveState === "saving"} title="按当前算法重新计算画布排布（不会自动覆盖已保存布局）">按算法重排</button>
          <button type="button" data-testid="media-concept-restore-layout" onClick={restoreSavedLayout} disabled={busy || saveState === "saving"}>恢复已保存布局</button>
          <button type="button" aria-pressed={inspectorOpen} onClick={() => setInspectorOpen((value) => !value)}>{inspectorOpen ? "隐藏详情" : "显示详情"}</button>
          <button type="button" data-testid="media-concept-fullscreen" aria-pressed={fullscreen} onClick={toggleFullscreen}>{fullscreen ? "退出全屏" : "全屏"}</button>
        </div>
        {availableRelations.length > 1 ? (
          <div className="media-concept-rel-bar" role="group" aria-label="按关系类型筛选">
            <button type="button" className="media-concept-rel-chip" aria-pressed={relationFilter === "ALL"} onClick={() => setRelationFilter("ALL")}>全部关系</button>
            {availableRelations.map((rel) => {
              const rs = conceptRelationStyle(rel);
              return (
                <button
                  key={rel}
                  type="button"
                  className="media-concept-rel-chip"
                  aria-pressed={relationFilter === rel}
                  onClick={() => setRelationFilter((cur) => (cur === rel ? "ALL" : rel))}
                >
                  <span className="media-concept-rel-dot" style={{ background: rs.color }} aria-hidden="true" />
                  {conceptRelationLabel(rel)}
                </button>
              );
            })}
          </div>
        ) : null}
        <div className={`media-concept-split${inspectorOpen ? "" : " no-inspector"}`}>
          <div className="media-flow-canvas" aria-label="可缩放拖动的概念关系图">
            <ReactFlow
              nodes={flowNodes}
              edges={edges}
              nodeTypes={CONCEPT_NODE_TYPES}
              onInit={(instance) => {
                conceptFlowRef.current = instance;
                if (!layout) {
                  void instance.fitView({ padding: 0.16 });
                }
              }}
              onNodesChange={handleNodesChange}
              onMoveEnd={(_event, next) => setViewport(next)}
              nodesDraggable={graphBound}
              nodesConnectable={false}
              elementsSelectable
              minZoom={0.35}
              maxZoom={1.8}
              onNodeClick={(_event, node) => {
                setFocusEntityId((current) => (current === node.id ? null : node.id));
                setInspectorOpen(true);
              }}
              onNodeDoubleClick={(_event, node) => {
                const entity = entityById.get(node.id);
                if (entity) activateEntity(entity);
              }}
              onNodeDragStop={(_event, node) => {
                // The drag save uses the SAME gate as the explicit save: an
                // unknown viewport never writes a default one.  Every RAW
                // node keeps a position: the drag of the REPRESENTATIVE
                // translates the members of its entity.
                if (!viewportReady || !graphBound) return;
                const entity = entityById.get(node.id);
                const positions = entity
                  ? applyEntityDrag(positionsRef.current, entity, { x: node.position.x, y: node.position.y })
                  : { ...positionsRef.current, [node.id]: { x: node.position.x, y: node.position.y } };
                positionsRef.current = positions;
                void saveLayout({ ...positions }, viewport);
              }}
              defaultViewport={layout ? { x: layout.viewport.x, y: layout.viewport.y, zoom: layout.viewport.zoom } : CONCEPT_INITIAL_VIEWPORT}
              key={`${layout?.layoutPayloadSha256 ?? graph.graphGenerationId}:${restoreNonce}`}
            >
              <MiniMap pannable zoomable nodeColor={(node) => String(node.style?.background ?? "#dcece7")} />
              <Controls showInteractive={false} />
              <Background gap={22} size={1} color="var(--nv-bg-grid-dot, #cddcd7)" />
            </ReactFlow>
          </div>
          {inspectorOpen ? (
            focusEntity
              ? <ConceptEntityDetail task={task} graph={graph} entity={focusEntity} entityGraph={entityGraph} projection={projection} graphBound={graphBound} servedEvidence={servedEvidence} onFocus={setFocusEntityId} onActivate={activateEntity} />
              : <aside className="media-concept-detail media-concept-detail--empty"><p className="media-concept-explorer__hint">点选画布中的任意概念或论断，在此查看有向关系、多时间点证据回跳与相似词区分说明。</p></aside>
          ) : null}
        </div>
      </div>
      <div className="media-concept-actions">
        <button type="button" data-testid="media-concept-save-layout" onClick={() => void saveLayout({ ...positionsRef.current }, viewport, true)} disabled={busy || !viewportReady || !graphBound || saveState === "saving"}>{saveState === "conflict" ? "用当前布局覆盖" : "保存布局"}</button>
        {saveState === "saving" ? <span role="status">正在保存布局…</span> : null}
        {saveState === "saved" ? <span role="status">布局已保存</span> : null}
        {saveState === "conflict" ? <span role="alert">其他窗口已保存布局。自动保存已暂停，请恢复已保存布局或选择覆盖。</span> : null}
        {saveState === "failed" ? <span role="alert">布局保存失败。</span> : null}
      </div>
      {receipt ? <p role="status" data-testid="media-concept-seek-status" data-seek-outcome={receipt.outcome}>{receipt.outcome === "located" ? `已定位到 ${formatTime(receipt.observedMs)}` : `未定位到视频：${receipt.failureCode ?? receipt.outcome}`}</p> : null}
      <details className="media-graph-drawer">
        <summary><span>展开结构化与键盘大纲列表（{entityGraph.entities.length} 个实体 · {graph.edges.length} 条关系）</span><small>聚合实体 / 原始节点 / 边列表</small></summary>
        <div className="media-graph-drawer-body">
          <ul className="media-concept-entities" aria-label="聚合概念列表">
            {entityGraph.entities.map((entity) => <li key={entity.entityId} data-concept-entity-id={entity.entityId} data-concept-entity-nodes={entity.nodeIds.length}>
              <button type="button" aria-pressed={focusEntityId === entity.entityId} onClick={() => { setFocusEntityId((current) => (current === entity.entityId ? null : entity.entityId)); setInspectorOpen(true); }}>{entity.label}</button>
              <span>{conceptKindLabel(entity.kind)}{entity.merged ? ` · ${entity.nodeIds.length} 个节点` : ""}{entity.evidenceIds.length ? ` · ${entity.evidenceIds.length} 条证据` : ""}</span>
            </li>)}
          </ul>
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
        </div>
      </details>
    </> : null}
  </section>;
}

/**
 * The DETAIL of ONE entity: its raw members, its aggregated relations
 * and EVERY seek time that its own evidence supports.
 *
 * Nothing is invented here: an unbound graph offers no link and no
 * seek at all, exactly like the raw lists of the surface.
 */
function ConceptEntityDetail({ task, graph, entity, entityGraph, projection, graphBound, servedEvidence, onFocus, onActivate }: {
  task: MediaOutlineTask;
  graph: MediaConceptGraph;
  entity: ConceptEntity;
  entityGraph: ConceptEntityGraph;
  projection: MediaComprehensionProjection | null;
  graphBound: boolean;
  servedEvidence: (ids: string[]) => string[];
  onFocus: (entityId: string | null) => void;
  onActivate: (entity: ConceptEntity) => void;
}) {
  const catalog = projection?.evidenceCatalog ?? [];
  const evidenceItems = graphBound
    ? servedEvidence(entity.evidenceIds)
      .map((id) => catalog.find((item) => item.evidenceId === id))
      .filter((item): item is (typeof catalog)[number] => Boolean(item))
    : [];
  const memberSeeks = graphBound
    ? entity.nodeIds
      .map((nodeId) => graph.nodes.find((node) => node.nodeId === nodeId))
      .filter((node): node is MediaConceptNode => Boolean(node))
      .map((node) => ({ node, seekMs: conceptNodeSeekMs(node, projection) }))
      .filter((item): item is { node: MediaConceptNode; seekMs: number } => item.seekMs !== null)
    : [];
  const incident = entityGraph.edges.filter((edge) => edge.sourceEntityId === entity.entityId || edge.targetEntityId === entity.entityId);
  return <aside className="media-concept-detail" data-testid="media-concept-detail" aria-label={`${entity.label} 的详情`}>
    <header className="media-concept-detail__head">
      <span className="media-concept-detail__kind" data-concept-kind={entity.kind}>{conceptKindLabel(entity.kind)}</span>
      <h3>{entity.label}</h3>
      <button type="button" data-testid="media-concept-detail-close" onClick={() => onFocus(null)}>关闭</button>
    </header>
    <p className="media-concept-detail__meta">
      {entity.merged ? `聚合 ${entity.nodeIds.length} 个同名概念节点` : "单个原始节点"}
      {` · ${entity.degree} 条原始关系`}
      {entity.ambiguousWith.length ? ` · 与「${entity.ambiguousWith.join("」「")}」名称相近，按不同概念保留` : ""}
    </p>
    {entity.merged ? <ul className="media-concept-detail__members" aria-label="合并的原始节点">
      {entity.nodeIds.map((nodeId) => <li key={nodeId} data-concept-member-id={nodeId}>
        <span>{graph.nodes.find((node) => node.nodeId === nodeId)?.label ?? nodeId}</span>
        <code>{nodeId}</code>
      </li>)}
    </ul> : null}
    <section aria-label="关系">
      <h4>关系</h4>
      {incident.length ? <ul className="media-concept-detail__relations">
        {incident.map((edge) => {
          const outgoing = !edge.selfLoop && edge.sourceEntityId === entity.entityId;
          const otherId = edge.selfLoop ? entity.entityId : (outgoing ? edge.targetEntityId : edge.sourceEntityId);
          const other = entityGraph.entities.find((item) => item.entityId === otherId);
          return <li key={edge.entityEdgeId} data-concept-entity-edge={edge.entityEdgeId}>
            <span className="media-concept-detail__relation">{conceptRelationLabel(edge.relation)}{edge.count > 1 ? ` ×${edge.count}` : ""}</span>
            <span aria-hidden="true">{edge.selfLoop ? "↻" : outgoing ? "→" : "←"}</span>
            {edge.selfLoop
              ? <span>{entity.label}</span>
              : <button type="button" onClick={() => onFocus(otherId)}>{other?.label ?? otherId}</button>}
            <EvidenceLinks taskId={task.taskId} ids={graphBound ? servedEvidence(edge.evidenceIds) : []} originKey={`concept-${graph.graphGenerationId}-entity-edge-${edge.entityEdgeId}`} />
          </li>;
        })}
      </ul> : <p>这个概念在当前图谱中没有关系。</p>}
    </section>
    <section aria-label="证据与可定位时间">
      <h4>证据与可定位时间</h4>
      {graphBound
        ? (evidenceItems.length
          ? <ul className="media-concept-detail__evidence">
            {evidenceItems.map((item) => {
              const triggerKey = `concept-${graph.graphGenerationId}-entity-${entity.entityId}-${item.evidenceId}`;
              return <li key={item.evidenceId} data-concept-evidence-id={item.evidenceId}>
                <span className="media-concept-detail__time">{formatTime(item.timestampStartMs)} – {formatTime(item.timestampEndMs)}</span>
                <span className="media-concept-detail__evidence-kind">{conceptEvidenceKindLabel(item.kind)}</span>
                {item.excerpt ? <p>{item.excerpt}</p> : null}
                <ComprehensionSeekButton task={task} timestampMs={item.timestampStartMs} origin="mindmap_node" label={`定位 ${formatTime(item.timestampStartMs)}`} compact />
                <a href={`#/media/tasks/${task.taskId}/evidence/${item.evidenceId}`} data-evidence-return-id={item.evidenceId} data-evidence-return-key={triggerKey} onClick={() => recordEvidenceReturn(task.taskId, item.evidenceId, triggerKey)}>查看证据</a>
              </li>;
            })}
          </ul>
          : <p>当前已提供的证据目录中没有这个概念的证据。</p>)
        : <p>当前图谱未绑定到已提供的证据目录，无法定位或打开证据。</p>}
      {memberSeeks.length ? <ul className="media-concept-detail__seeks" aria-label="原始节点定位">
        {memberSeeks.map((item) => <li key={item.node.nodeId}>
          <ComprehensionSeekButton task={task} timestampMs={item.seekMs} origin="mindmap_node" label={`定位节点 ${formatTime(item.seekMs)}`} compact />
        </li>)}
      </ul> : null}
      {graphBound ? <button type="button" data-testid="media-concept-detail-activate" onClick={() => onActivate(entity)}>定位或打开证据</button> : null}
    </section>
  </aside>;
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

function useFrameThumbnailUrls(taskId: string, projection: MediaComprehensionProjection): {
  urls: Map<string, string>;
  failedIds: Set<string>;
  loading: boolean;
} {
  const [urls, setUrls] = useState<Map<string, string>>(() => new Map());
  const [failedIds, setFailedIds] = useState<Set<string>>(() => new Set());
  const [loading, setLoading] = useState(false);
  const frameKey = projection.evidenceCatalog.filter((item) => item.kind === "frame").map((item) => item.evidenceId).join(":");
  useEffect(() => {
    let disposed = false;
    const objectUrls: string[] = [];
    // The THUMBNAILS of the previous task are released before the new ones
    // are read: a released object URL is never rendered.
    setUrls(new Map());
    setFailedIds(new Set());
    const frames = projection.evidenceCatalog.filter((item) => item.kind === "frame");
    if (frames.length === 0) {
      setLoading(false);
      return;
    }
    setLoading(true);
    void Promise.all(frames.map(async (frame) => {
      try {
        const blob = await downloadMediaEvidenceThumbnail(taskId, frame.evidenceId);
        if (disposed) return null;
        const url = URL.createObjectURL(blob);
        objectUrls.push(url);
        return { id: frame.evidenceId, url };
      } catch {
        return { id: frame.evidenceId, url: null as string | null };
      }
    })).then((entries) => {
      if (disposed) return;
      const nextUrls = new Map<string, string>();
      const nextFailed = new Set<string>();
      for (const entry of entries) {
        if (!entry) continue;
        if (entry.url) nextUrls.set(entry.id, entry.url);
        else nextFailed.add(entry.id);
      }
      setUrls(nextUrls);
      setFailedIds(nextFailed);
      setLoading(false);
    });
    return () => { disposed = true; objectUrls.forEach((url) => URL.revokeObjectURL(url)); };
  }, [taskId, frameKey]);
  return { urls, failedIds, loading };
}

function timelineFrameEvidenceId(chapterId: string, explicitFrameId: string | null, projection: MediaComprehensionProjection): string | null {
  const frames = projection.evidenceCatalog.filter((item) => item.kind === "frame");
  if (explicitFrameId && frames.some((item) => item.evidenceId === explicitFrameId)) return explicitFrameId;
  const chapter = projection.outline.chapters.find((item) => item.chapterId === chapterId);
  if (!chapter) return null;
  return chapterFrameSelection(chapter, projection).evidenceIds[0] ?? null;
}

function mindmapFlow(
  projection: MediaComprehensionProjection,
  collapsedChapterIds: ReadonlySet<string> = new Set(),
  mode: MindmapLayoutMode = "mindmap-balanced",
  onToggleChapter?: (chapterId: string) => void
): { nodes: Node[]; edges: Edge[] } {
  const root = projection.mindmap.nodes.find((node) => node.kind === "root");
  const chapters = projection.mindmap.nodes.filter((node) => node.kind === "chapter");
  const children = projection.mindmap.nodes.filter((node) => node.kind !== "root" && node.kind !== "chapter");
  const nodes: Node[] = [];
  const edges: Edge[] = [];
  const POINT_W = 280;
  const CHAPTER_W = 248;
  const ROOT_W = 236;
  const POINT_GAP = 14;
  const CHAPTER_GAP = 32;

  const buildBlock = (chapter: (typeof chapters)[number], index: number) => {
    const collapsed = collapsedChapterIds.has(chapter.nodeId);
    const allPoints = children.filter((node) => node.parentNodeId === chapter.nodeId);
    const points = collapsed ? [] : allPoints;
    const chapterH = estimateMindmapTextHeight(chapter.label, CHAPTER_W, 19, 34);
    const pointHeights = points.map((p) => estimateMindmapTextHeight(p.label, POINT_W, 18, 22));
    const pointsTotalH = pointHeights.reduce((sum, h) => sum + h, 0) + Math.max(0, points.length - 1) * POINT_GAP;
    const height = Math.max(chapterH, pointsTotalH, 68);
    const branchColor = MINDMAP_BRANCH_COLORS[index % MINDMAP_BRANCH_COLORS.length];
    return { chapter, index, collapsed, allPoints, points, chapterH, pointHeights, height, branchColor };
  };

  const allBlocks = chapters.map((ch, index) => buildBlock(ch, index));

  const placeSide = (
    blocks: ReturnType<typeof buildBlock>[],
    side: "left" | "right",
    chapterX: number,
    pointX: number,
    offsetY: number
  ) => {
    let cursorY = offsetY;
    for (const block of blocks) {
      const top = cursorY;
      cursorY += block.height + CHAPTER_GAP;
      const chY = Math.round(top + (block.height - block.chapterH) / 2);
      const label = `${String(block.index + 1).padStart(2, "0")} ${block.chapter.label}`;
      nodes.push({
        id: block.chapter.nodeId,
        type: "mindmapChapter",
        position: { x: chapterX, y: chY },
        sourcePosition: side === "left" ? Position.Left : Position.Right,
        targetPosition: side === "left" ? Position.Right : Position.Left,
        data: {
          label,
          timestampMs: block.chapter.timestampMs,
          collapsed: block.collapsed,
          childCount: block.allPoints.length,
          branchColor: block.branchColor,
          onToggleCollapse: onToggleChapter ? () => onToggleChapter(block.chapter.nodeId) : undefined,
        },
        style: flowNodeStyle("chapter", block.collapsed, block.branchColor),
      });
      if (root) {
        edges.push({
          id: `${root.nodeId}-${block.chapter.nodeId}`,
          source: root.nodeId,
          target: block.chapter.nodeId,
          sourceHandle: side === "left" ? "s-left" : "s-right",
          targetHandle: side === "left" ? "t-right" : "t-left",
          type: "default",
          style: { strokeWidth: 2.2, stroke: block.branchColor },
        });
      }
      let pCursorY = top;
      block.points.forEach((child, pi) => {
        const ph = block.pointHeights[pi];
        nodes.push({
          id: child.nodeId,
          position: { x: pointX, y: Math.round(pCursorY) },
          sourcePosition: side === "left" ? Position.Left : Position.Right,
          targetPosition: side === "left" ? Position.Right : Position.Left,
          data: { label: child.label, timestampMs: child.timestampMs },
          style: flowNodeStyle("point", false, block.branchColor),
        });
        edges.push({
          id: `${block.chapter.nodeId}-${child.nodeId}`,
          source: block.chapter.nodeId,
          target: child.nodeId,
          sourceHandle: side === "left" ? "s-left" : "s-right",
          type: "default",
          style: { strokeWidth: 1.5, stroke: block.branchColor, opacity: 0.72 },
        });
        pCursorY += ph + POINT_GAP;
      });
    }
  };

  if (mode === "mindmap-balanced" && allBlocks.length >= 2) {
    const split = Math.ceil(allBlocks.length / 2);
    const leftBlocks = allBlocks.slice(0, split);
    const rightBlocks = allBlocks.slice(split);
    const sumH = (list: typeof allBlocks) =>
      list.reduce((sum, b) => sum + b.height, 0) + Math.max(0, list.length - 1) * CHAPTER_GAP;
    const leftH = sumH(leftBlocks);
    const rightH = sumH(rightBlocks);
    const maxH = Math.max(leftH, rightH, 120);
    const rootH = root ? estimateMindmapTextHeight(root.label, ROOT_W, 20, 34) : 76;
    const ROOT_X = 660;
    const LEFT_CHAPTER_X = 340;
    const LEFT_POINT_X = 0;
    const RIGHT_CHAPTER_X = 980;
    const RIGHT_POINT_X = 1300;
    if (root) {
      nodes.push({
        id: root.nodeId,
        type: "mindmapRoot",
        position: { x: ROOT_X, y: Math.round((maxH - rootH) / 2) },
        data: { label: root.label },
        style: flowNodeStyle("root"),
      });
    }
    placeSide(leftBlocks, "left", LEFT_CHAPTER_X, LEFT_POINT_X, Math.round((maxH - leftH) / 2));
    placeSide(rightBlocks, "right", RIGHT_CHAPTER_X, RIGHT_POINT_X, Math.round((maxH - rightH) / 2));
    return { nodes, edges };
  }

  // Classic right-expanding variable-height flextree
  const totalH = allBlocks.reduce((sum, b) => sum + b.height, 0) + Math.max(0, allBlocks.length - 1) * CHAPTER_GAP;
  const rootH = root ? estimateMindmapTextHeight(root.label, ROOT_W, 20, 34) : 76;
  if (root) {
    nodes.push({
      id: root.nodeId,
      type: "mindmapRoot",
      position: { x: 0, y: Math.max(0, Math.round((totalH - rootH) / 2)) },
      data: { label: root.label },
      style: flowNodeStyle("root"),
    });
  }
  placeSide(allBlocks, "right", 320, 648, 0);
  return { nodes, edges };
}

function flowNodeStyle(kind: "root" | "chapter" | "point", collapsed = false, branchColor = "#066356"): React.CSSProperties {
  if (kind === "root") return { width: 236, padding: "14px 16px", borderWidth: 2, borderStyle: "solid", borderColor: "var(--nv-brand, #066356)", borderRadius: 10, background: "var(--nv-brand, #066356)", color: "var(--nv-brand-contrast, #ffffff)", fontWeight: 800, fontSize: 14, textAlign: "center" };
  if (kind === "chapter") {
    const edge = collapsed ? "1.5px dashed var(--nv-border-strong, #a7beb7)" : "1.5px solid var(--nv-border, #d2dfdb)";
    return { width: 248, padding: "10px 12px", borderTop: edge, borderRight: edge, borderBottom: edge, borderLeft: `5px solid ${branchColor}`, borderRadius: 10, background: collapsed ? "var(--nv-bg-subtle, #f7faf9)" : "var(--nv-bg-surface, #ffffff)", color: "var(--nv-ink, #13221f)", fontWeight: 700, fontSize: 13 };
  }
  const edge = "1px solid var(--nv-border, #d2dfdb)";
  return { width: 280, padding: "8px 11px", borderTop: edge, borderRight: edge, borderBottom: edge, borderLeft: `3px solid ${branchColor}`, borderRadius: 8, background: "var(--nv-bg-subtle, #f7faf9)", color: "var(--nv-ink-2, #3a4f4a)", fontSize: 12, lineHeight: 1.48 };
}

function presentationLabel(value: "video" | "article" | "note" | "column") {
  return value === "video" ? "视频章节综述" : value === "article" ? "知识长文式综述" : value === "note" ? "图文笔记式速览" : "深度专栏式导读";
}

function conceptEntityNodeStyle(entity: ConceptEntity, isHub = false): React.CSSProperties {
  if (entity.kind === "claim") {
    const edge = "1.5px solid var(--nv-amber-border, #e5c689)";
    return { width: 248, padding: "10px 12px", borderTop: edge, borderRight: edge, borderBottom: edge, borderLeft: "4px solid var(--nv-amber, #9c620b)", borderRadius: 10, background: "var(--nv-bg-surface, #ffffff)", color: "var(--nv-ink, #13221f)", fontSize: 13, lineHeight: 1.4 };
  }
  const edge = isHub ? "1.5px solid var(--nv-brand, #066356)" : "1.5px solid var(--nv-border-strong, #a7beb7)";
  return {
    width: 224,
    padding: "10px 12px",
    borderTop: edge,
    borderRight: edge,
    borderBottom: edge,
    borderLeft: `${isHub ? 5 : 4}px solid var(--nv-brand, #066356)`,
    borderRadius: 10,
    background: isHub ? "var(--nv-brand-soft, #e3f3ee)" : "var(--nv-bg-surface, #ffffff)",
    color: "var(--nv-ink, #13221f)",
    fontSize: 13,
    lineHeight: 1.4,
  };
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
async function pollOperation(taskId: string, operationId: string, isCurrent: () => boolean): Promise<boolean> {
  // The poll is BOUNDED by the operation deadline of the Runtime and it
  // NEVER retries the model work: it only reads the state of the
  // operation that the Runtime already owns.
  for (let attempt = 0; attempt < 450; attempt += 1) {
    // The poll belongs to ONE identity: it stops as soon as the surface
    // moved to another task, revision or generation.
    if (!isCurrent()) return false;
    const operation = await getMediaConceptOperation(taskId, operationId);
    if (operation.taskId !== taskId || operation.operationId !== operationId) throw new Error();
    if (["published", "failed", "cancelled"].includes(operation.state)) return true;
    await new Promise((resolve) => window.setTimeout(resolve, 500));
  }
  return false;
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
