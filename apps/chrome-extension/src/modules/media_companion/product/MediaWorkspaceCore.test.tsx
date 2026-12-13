import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { RuntimeRequestError, type MediaComprehensionProjection, type MediaOutlineTask } from "../../../runtimeClient";
import { MediaWorkspaceShell } from "./MediaWorkspaceShell";
import { resolveMediaWorkspaceRoute } from "./MediaWorkspaceRouter";

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const taskId = `media_task_${"6".repeat(32)}`;
const chapterId = `chapter_${"a".repeat(16)}`;
const otherChapterId = `chapter_${"9".repeat(16)}`;
const sourceIdentity = "portal:bilibili:BV1TEST:1:1";

const task: MediaOutlineTask = {
  taskId, sourceIdentity, state: "ready", revision: 4,
  createdAt: "2026-11-21T00:00:00Z", updatedAt: "2026-11-21T00:01:00Z",
  knowledgeImportStatus: "deferred_to_v4", terminalFailureCode: null, currentOutlineId: "outline_core",
  projections: {
    schemaVersion: "v3-media-outline-taskstore/v2",
    task: { taskId, sourceIdentity, state: "ready", revision: 4, knowledgeImportStatus: "deferred_to_v4" },
    evidenceCatalog: [],
    outline: { outlineId: "outline_core", taskId, taskRevision: 4, title: "旧投影", summary: "旧投影", sections: [], contentSha256: "a".repeat(64) },
    timeline: [], mindmap: { projectionId: "mindmap_core", outlineId: "outline_core", taskId, contentSha256: "b".repeat(64), nodes: [] }, terminalFailureCode: null,
  },
};

const projection: MediaComprehensionProjection = {
  schemaVersion: "v3-media-workspace-comprehension-projection/v1",
  task: { taskId, taskRevision: 4, sourceIdentity, mediaDurationMs: 90_000, outlineId: "outline_semantic" },
  authorization: { groundedTextCloudStatus: "disabled", providerId: null, modelId: null, outboundDerivedTextSha256: null, rawMediaUploadCount: 0 },
  evidenceCatalog: [],
  outline: {
    outlineId: "outline_semantic", taskId, taskRevision: 4, title: "真实章节大纲", summary: "摘要。", contentSha256: "d".repeat(64),
    chapters: [{ chapterId, parentChapterId: null, depth: 1, order: 0, startMs: 0, endMs: 90_000, title: "第一章", thesis: "论点", keyPoints: ["关键点"], evidenceIds: [], representativeFrameEvidenceId: null }],
  },
  timeline: { projectionId: "timeline_semantic", outlineId: "outline_semantic", contentSha256: "e".repeat(64), chapterIds: [chapterId], moments: [] },
  mindmap: { projectionId: "mindmap_semantic", outlineId: "outline_semantic", contentSha256: "f".repeat(64), nodes: [] },
};

const getTask = vi.fn(async (_id: string) => task);
const getComprehension = vi.fn(async (_id: string, _revision: number) => projection);
const getWorkspace = vi.fn(async (_id: string) => { throw new RuntimeRequestError({ kind: "api", httpStatus: 404, message: "no workspace" }); });

vi.mock("../../../runtimeClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../runtimeClient")>()),
  getMediaOutlineTask: (id: string) => getTask(id),
  getMediaWorkspaceComprehension: (id: string, revision: number) => getComprehension(id, revision),
  getMediaDisplayWorkspace: (id: string) => getWorkspace(id),
  listMediaOutlineTasks: async () => [],
  listMediaOutlineTaskAsks: async () => [],
}));
vi.mock("../../knowledge_workspace/LocalRuntimeAccess", () => ({
  LocalRuntimeAccess: ({ onChange }: { onChange: (value: { status: string }) => void }) => {
    queueMicrotask(() => onChange({ status: "connected" }));
    return <div>本机伴侣已连接</div>;
  },
}));

describe("the workspace shell of the current task", () => {
  beforeAll(() => {
    // The DOM of the test has no layout: the scroll of a selected chapter is
    // a browser capability and it is doubled here.
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => { document.body.replaceChildren(); vi.clearAllMocks(); });

  it("applies a query only navigation without reading the task again", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    window.location.hash = `#/media/tasks/${taskId}/outline`;
    await act(async () => {
      root.render(<MediaWorkspaceShell resolution={resolveMediaWorkspaceRoute(window.location.hash)!} />);
      await new Promise((resolve) => setTimeout(resolve, 0));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(getTask).toHaveBeenCalledTimes(1);
    expect(host.querySelector("[data-testid='media-semantic-outline']")).not.toBeNull();

    // The QUERY ONLY navigation: the same task and the same view.
    await act(async () => {
      window.location.hash = `#/media/tasks/${taskId}/outline?chapter=${chapterId}`;
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(getTask).toHaveBeenCalledTimes(1);
    expect(host.querySelector(".media-chapter-unavailable")).toBeNull();

    // A chapter of another video is refused against the current projection.
    await act(async () => {
      window.location.hash = `#/media/tasks/${taskId}/outline?chapter=${otherChapterId}`;
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(getTask).toHaveBeenCalledTimes(1);
    expect(host.querySelector(".media-chapter-unavailable")?.textContent).toContain("该章节不属于当前视频任务");
    await act(async () => root.unmount());
  });
});
