import { useEffect, useMemo, useState } from "react";
import {
  downloadMediaEvidenceThumbnail,
  type MediaComprehensionChapter,
  type MediaComprehensionEvidence,
  type MediaOutlineTask
} from "../../../runtimeClient";
import type { MediaComprehensionViewProjection as MediaComprehensionProjection } from "./ComprehensionViews";
import { mediaChapterPath, mediaTaskPath } from "./MediaWorkspaceRouter";
import { recordEvidenceReturn } from "./evidenceReturn";
import { formatElapsedVideoTime } from "./mediaTimelineState";
import "./BriefHighlights.css";

/**
 * UX3 — brief highlights of one media task.
 *
 * A compact visual index in front of the existing claims summary: a few
 * chapter-linked representative frames, their evidence timestamps and the
 * most-evidenced concepts of the projection. Everything rendered here comes
 * from the CURRENT projection — no fallback copy, no synthetic frame, no
 * placeholder image. A frame is requested only when the Runtime marked its
 * evidence `thumbnailAvailable`, and a failed read degrades to text.
 */

export type BriefHighlightsProps = {
  task: MediaOutlineTask;
  projection: MediaComprehensionProjection;
};

export type BriefHighlightFrame = {
  evidenceId: string;
  chapterId: string;
  chapterTitle: string;
  chapterOrder: number;
  startMs: number;
  endMs: number;
  excerpt: string;
};

export type BriefHighlightConcept = {
  nodeId: string;
  label: string;
  chapterId: string | null;
  timestampMs: number | null;
  evidenceId: string;
  evidenceCount: number;
};

type ThumbnailState = { identity: string; urls: Record<string, string>; failed: string[] };

function evidencePath(taskId: string, evidenceId: string): string {
  return `#/media/tasks/${taskId}/evidence/${evidenceId}`;
}

/**
 * 3-5 chapter-linked frames of the CURRENT projection.
 *
 * Preference order per chapter: the chapter's own representative frame, then
 * a frame moment of that chapter, then a frame evidence inside the chapter
 * range. Only evidence the Runtime reports as thumbnail-available is used.
 */
export function selectBriefHighlightFrames(projection: MediaComprehensionProjection, limit = 5): BriefHighlightFrame[] {
  const catalog: MediaComprehensionEvidence[] = projection.evidenceCatalog ?? [];
  const chapters: MediaComprehensionChapter[] = projection.outline?.chapters ?? [];
  const moments = projection.timeline?.moments ?? [];
  const byId = new Map(catalog.map((item) => [item.evidenceId, item]));
  const frames = catalog.filter((item) => item.kind === "frame");
  const picked: BriefHighlightFrame[] = [];
  const used = new Set<string>();

  const push = (chapter: MediaComprehensionChapter, evidence: MediaComprehensionEvidence) => {
    used.add(evidence.evidenceId);
    picked.push({
      evidenceId: evidence.evidenceId,
      chapterId: chapter.chapterId,
      chapterTitle: chapter.title,
      chapterOrder: chapter.order,
      startMs: evidence.timestampStartMs,
      endMs: evidence.timestampEndMs,
      excerpt: evidence.excerpt
    });
  };
  const usable = (evidenceId: string) => {
    const evidence = byId.get(evidenceId);
    return evidence && evidence.kind === "frame" && evidence.thumbnailAvailable && !used.has(evidence.evidenceId)
      ? evidence
      : null;
  };

  for (const chapter of chapters) {
    if (picked.length >= limit) break;
    const candidates: string[] = [];
    if (chapter.representativeFrameEvidenceId) candidates.push(chapter.representativeFrameEvidenceId);
    for (const moment of moments) {
      if (moment.chapterId === chapter.chapterId && moment.frameEvidenceId) candidates.push(moment.frameEvidenceId);
    }
    for (const frame of frames) {
      if (frame.timestampStartMs >= chapter.startMs && frame.timestampStartMs <= chapter.endMs) candidates.push(frame.evidenceId);
    }
    const chosen = candidates.map(usable).find((item): item is MediaComprehensionEvidence => item !== null);
    if (chosen) push(chapter, chosen);
  }

  // Fewer than three chapters carry a frame: fill from the remaining frames
  // that still belong to a chapter of this projection.
  if (picked.length < 3) {
    for (const frame of frames) {
      if (picked.length >= 3) break;
      if (!frame.thumbnailAvailable || used.has(frame.evidenceId)) continue;
      const chapter = chapters.find((item) => frame.timestampStartMs >= item.startMs && frame.timestampStartMs <= item.endMs);
      if (chapter) push(chapter, frame);
    }
  }

  return picked.slice(0, limit);
}

/** The most-evidenced key points of the mindmap projection, deduplicated by chapter + label. */
export function selectBriefHighlightConcepts(projection: MediaComprehensionProjection, limit = 6): BriefHighlightConcept[] {
  const nodes = projection.mindmap?.nodes ?? [];
  const seen = new Set<string>();
  return nodes
    .filter((node) => node.kind === "key_point" && node.evidenceIds.length > 0)
    .slice()
    .sort((left, right) => right.evidenceIds.length - left.evidenceIds.length
      || (left.timestampMs ?? Number.MAX_SAFE_INTEGER) - (right.timestampMs ?? Number.MAX_SAFE_INTEGER))
    .filter((node) => {
      const key = `${node.chapterId ?? ""}:${node.label}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, limit)
    .map((node) => ({
      nodeId: node.nodeId,
      label: node.label,
      chapterId: node.chapterId,
      timestampMs: node.timestampMs,
      evidenceId: node.evidenceIds[0],
      evidenceCount: node.evidenceIds.length
    }));
}

export function BriefHighlights({ task, projection }: BriefHighlightsProps) {
  const frames = useMemo(() => selectBriefHighlightFrames(projection), [projection]);
  const concepts = useMemo(() => selectBriefHighlightConcepts(projection), [projection]);
  // The IDENTITY of the visible thumbnails: a task, revision or evidence
  // change releases every blob of the previous identity.
  const identity = `${task.taskId}:${projection.task?.taskRevision ?? task.revision}:${frames.map((frame) => frame.evidenceId).join(",")}`;
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<ThumbnailState | null>(null);

  useEffect(() => {
    let disposed = false;
    const objectUrls: string[] = [];
    // A released object URL is never rendered: the previous identity is
    // cleared before the new blobs are read.
    setState(null);
    if (frames.length === 0) return;
    void Promise.all(frames.map(async (frame) => {
      try {
        const blob = await downloadMediaEvidenceThumbnail(task.taskId, frame.evidenceId);
        if (disposed) return null;
        const url = URL.createObjectURL(blob);
        objectUrls.push(url);
        return [frame.evidenceId, url] as const;
      } catch {
        return null;
      }
    })).then((entries) => {
      if (disposed) return;
      const urls: Record<string, string> = {};
      const failed: string[] = [];
      for (const frame of frames) {
        const entry = entries.find((item): item is readonly [string, string] => item !== null && item[0] === frame.evidenceId);
        if (entry) urls[frame.evidenceId] = entry[1];
        else failed.push(frame.evidenceId);
      }
      setState({ identity, urls, failed });
    });
    return () => {
      disposed = true;
      objectUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [task.taskId, identity, attempt]);

  // A late result of another identity is never shown.
  const visible = state?.identity === identity ? state : null;
  if (frames.length === 0 && concepts.length === 0) return null;

  return (
    <section className="brief-highlights" data-testid="brief-highlights" aria-labelledby="brief-highlights-title">
      <header className="brief-highlights-header">
        <div>
          <p className="brief-highlights-kicker">VISUAL INDEX</p>
          <h3 id="brief-highlights-title">重点速览</h3>
        </div>
        <span className="brief-highlights-meta" data-testid="brief-highlights-meta">
          {frames.length} 张章节画面 · {concepts.length} 个高频概念
        </span>
      </header>

      {frames.length > 0 ? (
        <ol className="brief-highlights-frames">
          {frames.map((frame) => {
            const url = visible?.urls[frame.evidenceId] ?? null;
            const failed = visible?.failed.includes(frame.evidenceId) ?? false;
            const triggerKey = `brief-${frame.chapterId}-${frame.evidenceId}`;
            const time = formatElapsedVideoTime(frame.startMs);
            return (
              <li
                key={frame.evidenceId}
                className="brief-highlights-card"
                data-testid={`brief-highlight-${frame.evidenceId}`}
                data-state={url ? "ready" : failed ? "failed" : "loading"}
              >
                <a
                  className="brief-highlights-thumb"
                  href={evidencePath(task.taskId, frame.evidenceId)}
                  data-evidence-return-id={frame.evidenceId}
                  data-evidence-return-key={triggerKey}
                  onClick={() => recordEvidenceReturn(task.taskId, frame.evidenceId, triggerKey)}
                  aria-label={`查看 ${time} 的画面证据`}
                >
                  {url
                    ? <img src={url} alt={`${frame.chapterTitle} · ${time} 画面`} loading="lazy" />
                    : <span className="brief-highlights-placeholder" role="status">{failed ? "画面暂不可用" : "正在读取画面"}</span>}
                </a>
                <div className="brief-highlights-card-body">
                  <a className="brief-highlights-chapter" href={mediaChapterPath(task.taskId, frame.chapterId)}>
                    <span>{String(frame.chapterOrder + 1).padStart(2, "0")}</span>{frame.chapterTitle}
                  </a>
                  <time className="brief-highlights-time">
                    {time}{frame.endMs > frame.startMs ? `–${formatElapsedVideoTime(frame.endMs)}` : ""}
                  </time>
                  {frame.excerpt ? <p className="brief-highlights-excerpt">{frame.excerpt}</p> : null}
                </div>
                {failed ? (
                  <button type="button" className="brief-highlights-retry" onClick={() => setAttempt((value) => value + 1)}>
                    重试
                  </button>
                ) : null}
              </li>
            );
          })}
        </ol>
      ) : null}

      {concepts.length > 0 ? (
        <div className="brief-highlights-concepts">
          <h4>高频概念</h4>
          <ul>
            {concepts.map((concept) => {
              const triggerKey = `brief-concept-${concept.nodeId}-${concept.evidenceId}`;
              return (
                <li key={concept.nodeId} data-testid={`brief-concept-${concept.nodeId}`}>
                  <a
                    href={evidencePath(task.taskId, concept.evidenceId)}
                    data-evidence-return-id={concept.evidenceId}
                    data-evidence-return-key={triggerKey}
                    onClick={() => recordEvidenceReturn(task.taskId, concept.evidenceId, triggerKey)}
                  >
                    <strong>{concept.label}</strong>
                    <small>
                      {concept.evidenceCount} 条证据{concept.timestampMs !== null ? ` · ${formatElapsedVideoTime(concept.timestampMs)}` : ""}
                    </small>
                  </a>
                  {concept.chapterId ? (
                    <a className="brief-highlights-concept-chapter" href={mediaChapterPath(task.taskId, concept.chapterId)}>章节</a>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      <nav className="brief-highlights-links" aria-label="重点速览导航">
        <a href={mediaTaskPath(task.taskId, "timeline")}>证据时间线</a>
        <a href={mediaTaskPath(task.taskId, "mindmap")}>逻辑导图</a>
        <a href={mediaTaskPath(task.taskId, "outline")}>图文大纲</a>
      </nav>
    </section>
  );
}
