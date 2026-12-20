import { useEffect, useState } from "react";
import { getMediaDisplayWorkspace, type MediaOutlineTask } from "../../../runtimeClient";
import { currentSemanticProjection } from "./currentSemanticProjection";
import { mediaChapterPath } from "./MediaWorkspaceRouter";
import { formatElapsedVideoTime } from "./mediaTimelineState";

// A read-only view: opening a panel never schedules synthesis.
export function ReadingBrief({ task }: { task: MediaOutlineTask }) {
  const [result, setResult] = useState<ReturnType<typeof currentSemanticProjection>>(null);
  useEffect(() => {
    let active = true;
    let serial = 0;
    const read = async () => {
      const id = ++serial;
      try {
        const workspace = await getMediaDisplayWorkspace(task.taskId);
        if (active && id === serial) setResult(currentSemanticProjection(workspace, task));
      } catch {
        if (active && id === serial) setResult(null);
      }
    };
    void read();
    const refresh = () => { if (document.visibilityState === "visible") void read(); };
    document.addEventListener("visibilitychange", refresh);
    const channel = typeof BroadcastChannel === "function" ? new BroadcastChannel("navia:reading-ready") : null;
    if (channel) channel.onmessage = ({ data }) => {
      if (data === task.taskId) refresh();
    };
    return () => {
      active = false;
      channel?.close();
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [task.taskId, task.sourceIdentity, task.revision]);
  const local = task.projections;
  const summary = result?.outline.summary ?? (local?.task.taskId === task.taskId
    && local.task.sourceIdentity === task.sourceIdentity && local.task.revision === task.revision
    && local.outline.taskId === task.taskId && local.outline.taskRevision === task.revision
    && local.outline.outlineId === task.currentOutlineId ? local.outline.summary : null);
  if (!summary) return null;
  return <section className="reading-brief" aria-label="视频导读">
    <h3>{result ? "核心观点" : "本地大纲"}</h3>
    <p>{summary}</p>
    {result && <details>
      <summary>按章节阅读 · {result.outline.chapters.length}</summary>
      {result.outline.chapters.map(ch => <article key={ch.chapterId}>
        <button type="button" onClick={() => void chrome.tabs.create({
          url: chrome.runtime.getURL("workspace.html" + mediaChapterPath(task.taskId, ch.chapterId))
        })}><time>{formatElapsedVideoTime(ch.startMs)}</time>{ch.title}</button>
        <p>{ch.thesis}</p>
      </article>)}
    </details>}
  </section>;
}
