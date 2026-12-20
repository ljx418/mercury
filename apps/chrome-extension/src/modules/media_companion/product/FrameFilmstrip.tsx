import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import type { MediaComprehensionChapter, MediaComprehensionEvidence } from "../../../runtimeClient";
import { chapterIdAtElapsed, clampElapsedMs, formatElapsedVideoTime as formatTime } from "./mediaTimelineState";
import "./FrameFilmstrip.css";

/**
 * UX6 — the FRAME FILMSTRIP of the current source.
 *
 * One strip of the frames the CURRENT projection serves, in elapsed video
 * time.  Every cell links its frame, its chapter and the subtitle that was
 * recognised at that moment; a frame whose blob is not available is shown as
 * an explicit MISSING frame and is never invented.
 *
 * The strip reuses the blob object URLs that the timeline already owns: it
 * never downloads anything and it never creates a second object URL.
 */

/** The structural part of the projection the filmstrip reads. */
export type FrameFilmstripProjection = {
  task: { mediaDurationMs: number };
  evidenceCatalog: MediaComprehensionEvidence[];
  outline: { chapters: MediaComprehensionChapter[] };
  timeline: {
    moments: Array<{
      momentId: string;
      chapterId: string;
      timestampMs: number;
      kind: string;
      title: string;
      frameEvidenceId: string | null;
    }>;
  };
};

/** One frame of the strip. */
export type FrameFilmstripCell = {
  id: string;
  evidenceId: string | null;
  timestampMs: number;
  chapterId: string | null;
  chapterLabel: string;
  title: string;
  /** The blob object URL of the frame, when it is already known. */
  url: string | null;
  /** The frame has no readable image: it is shown as missing. */
  missing: boolean;
  /** True while the thumbnail is marked available and still loading asynchronously. */
  loading: boolean;
  subtitle: string;
};

export type FrameFilmstripProps = {
  taskId: string;
  projection: FrameFilmstripProjection;
  /** The object URLs of the existing blob hook of the timeline. */
  thumbnailUrls: ReadonlyMap<string, string>;
  /** Evidence ids whose thumbnail downloads failed. */
  failedThumbnailIds?: ReadonlySet<string>;
  /** True while the timeline is still fetching available thumbnails. */
  thumbnailsLoading?: boolean;
  activeChapterId?: string | null;
  /** The inspected position, or the observed playback position. */
  cursorMs?: number | null;
  onInspect?: (timestampMs: number) => void;
  onSeekToVideo: (timestampMs: number, origin: "frame") => void;
};

export const FILMSTRIP_MIN_WIDTH = 96;
export const FILMSTRIP_MAX_WIDTH = 320;
export const FILMSTRIP_ZOOM_STEP = 40;
export const FILMSTRIP_VIEWER_MIN_ZOOM = 1;
export const FILMSTRIP_VIEWER_MAX_ZOOM = 4;

/**
 * The subtitle of ONE moment.
 *
 * Only show the recognised text covering this instant, never a previous segment.
 */
export function subtitleAt(items: MediaComprehensionEvidence[], timestampMs: number): string {
  const covering = items.filter((item) => item.kind === "transcript" && item.timestampStartMs <= timestampMs && timestampMs <= item.timestampEndMs);
  // At a shared boundary the new caption replaces the one that just ended.
  const startsHere = covering.some((item) => item.timestampStartMs === timestampMs);
  return covering.filter((item) => !startsHere || item.timestampEndMs > timestampMs || item.timestampStartMs === timestampMs)
    .sort((a, b) => a.timestampStartMs - b.timestampStartMs)
    .map((item) => item.excerpt.trim()).filter(Boolean).join(" ");
}

/** The next zoom width of the strip, inside its bounds. */
export function nextFilmstripWidth(currentWidth: number, direction: -1 | 1): number {
  const next = currentWidth + direction * FILMSTRIP_ZOOM_STEP;
  return Math.max(FILMSTRIP_MIN_WIDTH, Math.min(FILMSTRIP_MAX_WIDTH, next));
}

/**
 * The CELLS of the strip, in elapsed video time.
 *
 * A served frame becomes one cell.  A timeline moment that names a frame the
 * CURRENT catalog does not serve becomes an explicit missing cell, so a
 * missing frame stays visible instead of silently disappearing.
 */
export function buildFrameFilmstripCells(
  projection: FrameFilmstripProjection,
  urls: ReadonlyMap<string, string>,
  failedIds?: ReadonlySet<string>,
  thumbnailsLoading = false
): FrameFilmstripCell[] {
  const chapters = projection.outline.chapters;
  const chapterLabel = (timestampMs: number) => {
    const chapterId = chapterIdAtElapsed(chapters, timestampMs);
    const index = chapters.findIndex((chapter) => chapter.chapterId === chapterId);
    return { chapterId, chapterLabel: index >= 0 ? `${String(index + 1).padStart(2, "0")} ${chapters[index].title}` : "未归入章节" };
  };
  const frames = projection.evidenceCatalog
    .filter((item) => item.kind === "frame")
    .slice()
    .sort((left, right) => left.timestampStartMs - right.timestampStartMs);
  const served = new Set(frames.map((frame) => frame.evidenceId));
  const cells: FrameFilmstripCell[] = frames.map((frame) => {
    const url = urls.get(frame.evidenceId) ?? null;
    const isLoading = url === null && frame.thumbnailAvailable && thumbnailsLoading && !(failedIds?.has(frame.evidenceId) ?? false);
    const { chapterId, chapterLabel: label } = chapterLabel(frame.timestampStartMs);
    return {
      id: `frame-${frame.evidenceId}`,
      evidenceId: frame.evidenceId,
      timestampMs: frame.timestampStartMs,
      chapterId,
      chapterLabel: label,
      title: frame.excerpt?.trim() || projection.timeline.moments.find((moment) => moment.frameEvidenceId === frame.evidenceId)?.title || label,
      url,
      loading: isLoading,
      missing: url === null && !isLoading,
      subtitle: subtitleAt(projection.evidenceCatalog, frame.timestampStartMs),
    };
  });
  const orphans = new Map<string, FrameFilmstripCell>();
  for (const moment of projection.timeline.moments) {
    if (!moment.frameEvidenceId || served.has(moment.frameEvidenceId) || orphans.has(moment.frameEvidenceId)) continue;
    const { chapterId, chapterLabel: label } = chapterLabel(moment.timestampMs);
    orphans.set(moment.frameEvidenceId, {
      id: `missing-${moment.frameEvidenceId}`,
      evidenceId: null,
      timestampMs: moment.timestampMs,
      chapterId,
      chapterLabel: label,
      title: moment.title,
      url: null,
      loading: false,
      missing: true,
      subtitle: subtitleAt(projection.evidenceCatalog, moment.timestampMs),
    });
  }
  return [...cells, ...orphans.values()].sort((left, right) => left.timestampMs - right.timestampMs || left.id.localeCompare(right.id));
}

export function FrameFilmstrip({
  taskId,
  projection,
  thumbnailUrls,
  failedThumbnailIds,
  thumbnailsLoading = false,
  activeChapterId = null,
  cursorMs = null,
  onInspect,
  onSeekToVideo,
}: FrameFilmstripProps) {
  const durationMs = Math.max(1, projection.task.mediaDurationMs);
  const cells = useMemo(
    () => buildFrameFilmstripCells(projection, thumbnailUrls, failedThumbnailIds, thumbnailsLoading),
    [projection.evidenceCatalog, projection.outline.chapters, projection.timeline.moments, thumbnailUrls, failedThumbnailIds, thumbnailsLoading]
  );
  const [cellWidth, setCellWidth] = useState(168);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [viewerOpen, setViewerOpen] = useState(false);
  const contextId = useId();
  const [viewerZoom, setViewerZoom] = useState(1);
  const [viewerOffset, setViewerOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const trackRef = useRef<HTMLDivElement>(null);
  const cellRefs = useRef(new Map<string, HTMLElement>());
  const viewerRef = useRef<HTMLDivElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const dragRef = useRef<{ pointerId: number; startX: number; startY: number; scrollLeft: number; offsetX: number; offsetY: number } | null>(null);

  // The cells of a previous task never survive a task change.
  useEffect(() => {
    setSelectedId(null);
    setViewerOpen(false);
    restoreFocusRef.current = null;
    dragRef.current = null;
    setDragging(false);
    setViewerZoom(1);
    setViewerOffset({ x: 0, y: 0 });
  }, [taskId]);

  const selectedIndex = cells.findIndex((cell) => cell.id === selectedId);
  const activeIndex = selectedIndex >= 0
    ? selectedIndex
    : cursorMs === null
      ? -1
      : cells.reduce((best, cell, index) => (best < 0 || Math.abs(cell.timestampMs - cursorMs) < Math.abs(cells[best].timestampMs - cursorMs) ? index : best), -1);
  const activeCell = activeIndex >= 0 ? cells[activeIndex] : null;
  const viewerIndex = viewerOpen ? selectedIndex : -1;
  const viewerCell = cells[viewerIndex] ?? null;
  const missingCount = cells.filter((cell) => cell.missing).length;

  useEffect(() => {
    if (!viewerOpen && cells[selectedIndex]?.timestampMs !== cursorMs) setSelectedId(null);
  }, [cursorMs]);

  // The ACTIVE cell stays in view; the strip is never scrolled by a render.
  useEffect(() => {
    const element = activeCell ? cellRefs.current.get(activeCell.id) : null;
    if (element && typeof element.scrollIntoView === "function") element.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [activeCell?.id, cellWidth]);

  const select = useCallback((index: number) => {
    const cell = cells[index];
    if (!cell) return;
    setSelectedId(cell.id);
    cellRefs.current.get(cell.id)?.querySelector<HTMLButtonElement>(".media-filmstrip-frame")?.focus({ preventScroll: true });
    onInspect?.(clampElapsedMs(cell.timestampMs, durationMs));
  }, [cells, durationMs, onInspect]);

  const seek = useCallback((cell: FrameFilmstripCell) => {
    setSelectedId(cell.id);
    onInspect?.(clampElapsedMs(cell.timestampMs, durationMs));
    onSeekToVideo(clampElapsedMs(cell.timestampMs, durationMs), "frame");
  }, [durationMs, onInspect, onSeekToVideo]);

  const openViewer = useCallback((index: number) => {
    const cell = cells[index];
    if (!cell) return;
    restoreFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setSelectedId(cell.id);
    setViewerOpen(true);
    setViewerZoom(1);
    setViewerOffset({ x: 0, y: 0 });
    onInspect?.(clampElapsedMs(cell.timestampMs, durationMs));
  }, [cells, durationMs, onInspect]);

  const closeViewer = useCallback(() => {
    setViewerOpen(false);
    dragRef.current = null;
    setViewerZoom(1);
    setViewerOffset({ x: 0, y: 0 });
    const figure = selectedId ? cellRefs.current.get(selectedId) : null;
    const opener = restoreFocusRef.current;
    const target = opener && figure?.contains(opener) ? opener : figure?.querySelector<HTMLButtonElement>(".media-filmstrip-frame");
    (target ?? trackRef.current)?.focus({ preventScroll: true });
    restoreFocusRef.current = null;
  }, [selectedId]);

  const seekFromViewer = () => {
    if (!viewerCell) return;
    closeViewer();
    seek(viewerCell);
  };

  const stepViewer = useCallback((direction: -1 | 1) => {
    if (viewerIndex < 0) return;
    const next = viewerIndex + direction;
    const cell = cells[next];
    if (!cell) return;
    dragRef.current = null;
    setSelectedId(cell.id);
    setViewerZoom(1);
    setViewerOffset({ x: 0, y: 0 });
    onInspect?.(clampElapsedMs(cell.timestampMs, durationMs));
  }, [cells, durationMs, onInspect, viewerIndex]);

  useEffect(() => {
    if (!viewerOpen) return;
    if (!viewerCell) {
      closeViewer();
      return;
    }
    const dialog = viewerRef.current;
    if (dialog && (!dialog.contains(document.activeElement) || document.activeElement?.matches(":disabled"))) dialog.focus();
  }, [viewerOpen, viewerCell, viewerZoom, closeViewer]);

  const zoomStrip = (direction: -1 | 1) => setCellWidth((width) => nextFilmstripWidth(width, direction));
  const panStrip = (direction: -1 | 1) => {
    const track = trackRef.current;
    if (!track) return;
    track.scrollLeft += direction * Math.max(160, track.clientWidth * 0.8);
  };
  const zoomViewer = (direction: -1 | 1) => setViewerZoom((zoom) => {
    const next = Math.max(FILMSTRIP_VIEWER_MIN_ZOOM, Math.min(FILMSTRIP_VIEWER_MAX_ZOOM, Number((zoom + direction * 0.5).toFixed(2))));
    if (next <= 1) setViewerOffset({ x: 0, y: 0 });
    return next;
  });

  const onTrackKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) return;
    if (event.key === "+" || event.key === "=") { event.preventDefault(); zoomStrip(1); return; }
    if (event.key === "-" || event.key === "_") { event.preventDefault(); zoomStrip(-1); return; }
    const focusedId = target?.closest<HTMLElement>("[data-filmstrip-cell]")?.dataset.filmstripCell;
    const focusedIndex = cells.findIndex((cell) => cell.id === focusedId);
    const current = focusedIndex >= 0 ? focusedIndex : Math.max(0, activeIndex);
    if (target === trackRef.current && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault(); openViewer(current); return;
    }
    if (event.key === "ArrowRight") { event.preventDefault(); select(Math.min(cells.length - 1, current + 1)); return; }
    if (event.key === "ArrowLeft") { event.preventDefault(); select(Math.max(0, current - 1)); return; }
    if (event.key === "Home") { event.preventDefault(); select(0); return; }
    if (event.key === "End") { event.preventDefault(); select(cells.length - 1); }
  };

  const onViewerKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement | null;
    const onControl = Boolean(target?.closest("button, a, [role='button']"));
    if (event.key === "Escape") { event.preventDefault(); closeViewer(); return; }
    if (event.key === "Tab") {
      const dialog = viewerRef.current;
      const focusable = Array.from(dialog?.querySelectorAll<HTMLElement>("button:not(:disabled), a[href], [tabindex='0']") ?? []);
      if (focusable.length) {
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && (document.activeElement === dialog || document.activeElement === first || !dialog?.contains(document.activeElement))) {
          event.preventDefault(); last.focus();
        } else if (!event.shiftKey && (document.activeElement === last || !dialog?.contains(document.activeElement))) {
          event.preventDefault(); first.focus();
        }
      }
      return;
    }
    if (event.key === "ArrowRight") { event.preventDefault(); stepViewer(1); return; }
    if (event.key === "ArrowLeft") { event.preventDefault(); stepViewer(-1); return; }
    if (event.key === "+" || event.key === "=") { event.preventDefault(); zoomViewer(1); return; }
    if (event.key === "-" || event.key === "_") { event.preventDefault(); zoomViewer(-1); return; }
    if (event.key === "0") { event.preventDefault(); setViewerZoom(1); setViewerOffset({ x: 0, y: 0 }); return; }
    if ((event.key === "Enter" || event.key === " ") && !onControl && viewerCell) { event.preventDefault(); seekFromViewer(); }
  };

  // The PAN of the strip: a drag scrolls the track and never selects a cell.
  const onTrackPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement | null;
    if (target?.closest("button, a")) return;
    const track = trackRef.current;
    if (!track) return;
    dragRef.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, scrollLeft: track.scrollLeft, offsetX: 0, offsetY: 0 };
    setDragging(true);
  };
  const onTrackPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const track = trackRef.current;
    if (!drag || !track || drag.pointerId !== event.pointerId) return;
    track.scrollLeft = drag.scrollLeft - (event.clientX - drag.startX);
  };
  const endDrag = () => { dragRef.current = null; setDragging(false); };

  // The PAN of the viewer: only allowed when zoomed > 1x, with clamped bounds.
  const onStagePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (viewerZoom <= 1) return;
    dragRef.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, scrollLeft: 0, offsetX: viewerOffset.x, offsetY: viewerOffset.y };
  };
  const onStagePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId || viewerZoom <= 1) return;
    const maxPan = Math.round((viewerZoom - 1) * 420);
    const nextX = Math.max(-maxPan, Math.min(maxPan, drag.offsetX + (event.clientX - drag.startX)));
    const nextY = Math.max(-maxPan, Math.min(maxPan, drag.offsetY + (event.clientY - drag.startY)));
    setViewerOffset({ x: nextX, y: nextY });
  };
  const onStageWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    event.preventDefault();
    zoomViewer(event.deltaY < 0 ? 1 : -1);
  };

  return <section className="media-frame-filmstrip" data-testid="media-frame-filmstrip" aria-label="画面胶片条">
    <header className="media-filmstrip-bar">
      <div><h3>画面胶片</h3></div>
      <span>{cells.length} 帧{missingCount ? ` · ${missingCount} 帧缺失` : ""}</span>
      <div className="media-filmstrip-tools" role="toolbar" aria-label="胶片缩放与平移">
        <button type="button" aria-label="向左平移" title="向左平移" onClick={() => panStrip(-1)}>◀</button>
        <button type="button" aria-label="向右平移" title="向右平移" onClick={() => panStrip(1)}>▶</button>
        <button type="button" aria-label="缩小画面" title="缩小画面" onClick={() => zoomStrip(-1)} disabled={cellWidth <= FILMSTRIP_MIN_WIDTH}>−</button>
        <output aria-live="polite">{cellWidth}px</output>
        <button type="button" aria-label="放大画面" title="放大画面" onClick={() => zoomStrip(1)} disabled={cellWidth >= FILMSTRIP_MAX_WIDTH}>＋</button>
      </div>
    </header>
    {cells.length === 0
      ? <p role="status" className="media-filmstrip-empty">本次任务没有可展示的画面帧。</p>
      : <div
        className={`media-filmstrip-track${dragging ? " dragging" : ""}`}
        ref={trackRef}
        tabIndex={0}
        role="group"
        aria-label="按时间排序的画面帧，可缩放、平移并全屏查看"
        onKeyDown={onTrackKeyDown}
        onPointerDown={onTrackPointerDown}
        onPointerMove={onTrackPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onPointerLeave={endDrag}
      >
        {cells.map((cell, index) => {
          const active = activeCell?.id === cell.id;
          const reachable = active || (activeCell === null && index === 0);
          const captionId = `${contextId}-caption-${index}`;
          const chapterActive = Boolean(activeChapterId && cell.chapterId === activeChapterId);
          return <figure
            className={`media-filmstrip-cell${active ? " active is-selected" : ""}${!active && chapterActive ? " is-chapter-active" : ""}`}
            key={cell.id}
            style={{ width: cellWidth }}
            data-filmstrip-cell={cell.id}
            data-filmstrip-missing={String(cell.missing)}
            data-filmstrip-loading={String(cell.loading)}
            data-filmstrip-chapter={cell.chapterId ?? ""}
            ref={(element) => { if (element) cellRefs.current.set(cell.id, element); else cellRefs.current.delete(cell.id); }}
          >
            <button
              type="button"
              className="media-filmstrip-frame"
              tabIndex={reachable ? 0 : -1}
              aria-current={active ? "time" : undefined}
              aria-haspopup="dialog"
              aria-describedby={captionId}
              aria-label={`${formatTime(cell.timestampMs)} ${cell.title}，${cell.loading ? "加载中" : cell.missing ? "画面缺失" : "全屏查看"}`}
              onClick={() => openViewer(index)}
            >
              {cell.url
                ? <img src={cell.url} alt="" width={cellWidth} draggable={false} />
                : cell.loading
                  ? <span className="media-filmstrip-loading" aria-hidden="true">加载画面…</span>
                  : <span className="media-filmstrip-missing" aria-hidden="true">画面缺失</span>}
            </button>
            <figcaption>
              <time>{formatTime(cell.timestampMs)}</time>
              <div id={captionId}>
                <span className="media-filmstrip-chapter" title={cell.chapterLabel}>{cell.chapterLabel}</span>
                <p className={`media-filmstrip-subtitle${cell.subtitle ? "" : " muted"}`}>{cell.subtitle || "无字幕"}</p>
              </div>
              <span className="media-filmstrip-actions">
                <button type="button" tabIndex={reachable ? 0 : -1} aria-label={`跳到视频 ${formatTime(cell.timestampMs)}`} onClick={() => seek(cell)}>跳到视频</button>
                <button type="button" tabIndex={reachable ? 0 : -1} aria-haspopup="dialog" aria-label={`全屏查看 ${formatTime(cell.timestampMs)}`} onClick={() => openViewer(index)}>全屏</button>
              </span>
            </figcaption>
          </figure>;
        })}
      </div>}
    {viewerCell ? <div
      className="media-filmstrip-viewer"
      role="dialog"
      aria-modal="true"
      aria-label="画面全屏查看"
      aria-describedby={contextId}
      data-testid="media-filmstrip-viewer"
      tabIndex={-1}
      ref={viewerRef}
      onKeyDown={onViewerKeyDown}
    >
      <div
        className={`media-filmstrip-viewer-stage${viewerZoom > 1 ? " is-pannable" : ""}`}
        onPointerDown={onStagePointerDown}
        onPointerMove={onStagePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onWheel={onStageWheel}
      >
        <button type="button" className="media-filmstrip-viewer-close-top" onClick={closeViewer} aria-label="关闭全屏">✕ Esc</button>
        {viewerCell.url
          ? <img
            src={viewerCell.url}
            alt={`${formatTime(viewerCell.timestampMs)} ${viewerCell.title}`}
            draggable={false}
            style={{ transform: `translate(${viewerOffset.x}px, ${viewerOffset.y}px) scale(${viewerZoom})` }}
          />
          : viewerCell.loading
            ? <p className="media-filmstrip-loading large">加载画面…</p>
            : <p className="media-filmstrip-missing large">画面缺失</p>}
      </div>
      <footer>
        <div id={contextId} className="media-filmstrip-viewer-status" aria-live="polite" aria-atomic="true">
          <strong>{viewerIndex + 1} / {cells.length} · {formatTime(viewerCell.timestampMs)} · {viewerCell.chapterLabel} · {Math.round(viewerZoom * 100)}%</strong>
          {viewerCell.title !== viewerCell.chapterLabel && <p>{viewerCell.title}</p>}
          <p className={`media-filmstrip-viewer-subtitle${viewerCell.subtitle ? "" : " is-empty"}`}>{viewerCell.subtitle || "无字幕"}</p>
        </div>
        <button type="button" onClick={() => stepViewer(-1)} disabled={viewerIndex === 0} aria-label="上一帧">‹ 上一帧</button>
        <button type="button" onClick={() => stepViewer(1)} disabled={viewerIndex === cells.length - 1} aria-label="下一帧">下一帧 ›</button>
        <button type="button" onClick={() => zoomViewer(-1)} disabled={viewerZoom <= FILMSTRIP_VIEWER_MIN_ZOOM} aria-label="缩小">−</button>
        <button type="button" onClick={() => zoomViewer(1)} disabled={viewerZoom >= FILMSTRIP_VIEWER_MAX_ZOOM} aria-label="放大">＋</button>
        <button type="button" onClick={() => { setViewerZoom(1); setViewerOffset({ x: 0, y: 0 }); }} aria-label="复位">复位</button>
        <button type="button" className="media-filmstrip-seek" onClick={seekFromViewer}>跳到视频该帧 · {formatTime(viewerCell.timestampMs)}</button>
        <button type="button" onClick={closeViewer} aria-label="关闭全屏">关闭</button>
      </footer>
    </div> : null}
  </section>;
}
