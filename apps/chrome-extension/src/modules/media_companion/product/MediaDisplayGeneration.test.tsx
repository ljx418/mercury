import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MediaComprehensionProjection, MediaDisplayManifest, MediaDisplayWorkspace, MediaOutlineTask } from "../../../runtimeClient";
import type { MediaComprehensionViewProjection } from "./ComprehensionViews";
import { MediaWorkspaceShell } from "./MediaWorkspaceShell";
import { ReadingBrief } from "./ReadingBrief";
import { resolveMediaWorkspaceRoute } from "./MediaWorkspaceRouter";
import { SemanticOutlineView } from "./ComprehensionViews";

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
class TestResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
(globalThis as typeof globalThis & { ResizeObserver: typeof ResizeObserver }).ResizeObserver = TestResizeObserver as unknown as typeof ResizeObserver;

const taskId = `media_task_${"1".repeat(32)}`;
const chapterId = `chapter_${"2".repeat(16)}`;
const frameId = "00000000-0000-4000-8000-0000000000aa";
const generationId = "11111111-2222-4333-8444-555555555555";

const binding = {
  taskId,
  taskRevision: 3,
  sourceIdentity: "portal:bilibili:BV1ZpYd66ELP:41828944992:p1",
  sourceBindingId: "00000000-0000-4000-8000-0000000000bb",
  sourceMediaSha256: "a".repeat(64),
  dependencyGeneration: `depgen_${"b".repeat(64)}`,
  semanticGenerationId: "00000000-0000-4000-8000-0000000000cc",
  evidenceCatalogSha256: "c".repeat(64),
  derivativeSha256: "d".repeat(64),
  providerReceiptSha256: "e".repeat(64),
  authorityEpoch: 1
};

const manifest: MediaDisplayManifest = {
  schemaVersion: "navia-display-manifest/v1",
  binding,
  policyId: "chapter-display-local-v1",
  decoderIdentitySha256: "f".repeat(64),
  timelineMapping: {
    kind: "affine-v1",
    streamIndex: 0,
    origin: { numerator: "0", denominator: "1" },
    sectionOffset: { numerator: "0", denominator: "1" },
    sourceDuration: { numerator: "1", denominator: "1" },
    mappingReceiptSha256: "0".repeat(64)
  },
  chapters: [{ chapterId, order: 0, startMs: 0, endMs: 1000, evidenceIds: [], frameId, seekTarget: { numerator: "1", denominator: "2" } }],
  frames: [{
    frameId,
    sourceEvidenceId: null,
    requestedTarget: { numerator: "1", denominator: "2" },
    streamIndex: 0,
    decodedPts: "500",
    decodeOrdinal: 0,
    timeBase: { numerator: "1", denominator: "1000" },
    timelineTime: { numerator: "1", denominator: "2" },
    pngSha256: "1".repeat(64),
    pixelSha256: "2".repeat(64),
    byteLength: 4,
    widthPx: 64,
    heightPx: 48,
    pixelTransformId: "navia-rgb24-fit1280-png-v1"
  }]
};

const workspace: MediaDisplayWorkspace = {
  schemaVersion: "navia-media-workspace/v2",
  semanticState: "current",
  binding,
  semanticProjection: null,
  display: { state: "committed", operationId: "33333333-4444-4555-8666-777777777777", generationId, manifestSha256: "3".repeat(64) }
};

const projection: MediaComprehensionProjection = {
  schemaVersion: "v3-media-workspace-comprehension-projection/v2",
  task: { taskId, taskRevision: 3, sourceIdentity: binding.sourceIdentity, mediaDurationMs: 1000, outlineId: "outline_test" },
  authorization: { groundedTextCloudStatus: "granted", providerId: "minimax", modelId: "MiniMax-M2.1", outboundDerivedTextSha256: "4".repeat(64), rawMediaUploadCount: 0 },
  quality: { mode: "grounded_model", humanQualityReviewRequired: true, warning: null, style: null, styleRisk: null, status: "complete", failureCodes: [] },
  grounded: {
    brief: { text: "章节摘要。", evidenceIds: [], regions: ["opening"], origin: "provider", sourceClaimIds: [] },
    claims: [{ claimId: `claim_${"5".repeat(16)}`, text: "一条表达。", evidenceIds: [], regions: ["opening"] }],
    regions: [{ name: "opening", startMs: 0, endMs: 1000, availability: "substantive", evidenceIds: [] }]
  },
  evidenceCatalog: [],
  outline: {
    outlineId: "outline_test",
    taskId,
    taskRevision: 3,
    title: "章节大纲",
    summary: "章节摘要。",
    contentSha256: "5".repeat(64),
    chapters: [{ chapterId, parentChapterId: null, depth: 1, order: 0, startMs: 0, endMs: 1000, title: "第一章", thesis: "第一章的表达。", keyPoints: ["第一章的表达。"], evidenceIds: [], representativeFrameEvidenceId: null }]
  },
  timeline: { projectionId: "timeline_test", outlineId: "outline_test", contentSha256: "6".repeat(64), chapterIds: [chapterId], moments: [] },
  mindmap: { projectionId: "mindmap_test", outlineId: "outline_test", contentSha256: "7".repeat(64), nodes: [] }
} as unknown as MediaComprehensionProjection;

// These are authored immutable derivative chapter IDs, deliberately different
// from the legacy comprehension projection's generated chapterId above.
const transcriptEvidenceId = `mtr_${"1".repeat(32)}`;
const derivativeChapters = [
  { ...projection.outline.chapters[0], chapterId: `chapter_${"a".repeat(16)}`, startMs: 0, endMs: 500, evidenceIds: [transcriptEvidenceId], evidenceNote: "", relationToPrevious: "opening" as const },
  { ...projection.outline.chapters[0], chapterId: `chapter_${"b".repeat(16)}`, order: 1, startMs: 500, endMs: 1000, title: "Second derivative chapter", evidenceIds: [transcriptEvidenceId], evidenceNote: "", relationToPrevious: "continuation" as const },
];
const semanticProjection: MediaComprehensionViewProjection = {
  ...projection,
  schemaVersion: "navia-semantic-projection/v1",
  grounded: {
    brief: { ...projection.grounded!.brief, evidenceIds: [transcriptEvidenceId] },
    claims: projection.grounded!.claims.map((claim) => ({ ...claim, evidenceIds: [transcriptEvidenceId] })),
    regions: projection.grounded!.regions.map((region) => ({ ...region, evidenceIds: [transcriptEvidenceId] })),
  },
  evidenceCatalog: [{
    evidenceId: transcriptEvidenceId, taskId, kind: "transcript", timestampStartMs: 0, timestampEndMs: 1000,
    contentSha256: "a".repeat(64), relativeArtifactRef: "evidence/owned-transcript.json", thumbnailAvailable: false, excerpt: "Owned transcript evidence.",
  }],
  outline: { ...projection.outline, chapters: derivativeChapters },
  timeline: { ...projection.timeline, chapterIds: derivativeChapters.map((chapter) => chapter.chapterId) },
};
const currentManifest: MediaDisplayManifest = {
  ...manifest,
  chapters: derivativeChapters.map((chapter, index) => ({
    chapterId: chapter.chapterId, order: chapter.order, startMs: chapter.startMs, endMs: chapter.endMs,
    evidenceIds: chapter.evidenceIds,
    frameId: index === 0 ? frameId : "00000000-0000-4000-8000-0000000000ab",
    seekTarget: { numerator: index === 0 ? "1" : "3", denominator: "4" },
  })),
  frames: derivativeChapters.map((_chapter, index) => ({
    ...manifest.frames[0], frameId: index === 0 ? frameId : "00000000-0000-4000-8000-0000000000ab",
    decodedPts: index === 0 ? "250" : "750", decodeOrdinal: index,
    requestedTarget: { numerator: index === 0 ? "1" : "3", denominator: "4" },
    timelineTime: { numerator: index === 0 ? "1" : "3", denominator: "4" },
  })),
};
const currentWorkspace: MediaDisplayWorkspace = { ...workspace, semanticProjection };

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((complete) => { resolve = complete; });
  return { promise, resolve };
}

const task: MediaOutlineTask = {
  taskId,
  sourceIdentity: binding.sourceIdentity,
  state: "ready",
  revision: 3,
  createdAt: "2026-11-04T00:00:00Z",
  updatedAt: "2026-11-04T00:01:00Z",
  knowledgeImportStatus: "deferred_to_v4",
  terminalFailureCode: null,
  currentOutlineId: "outline_test",
  projections: null
} as unknown as MediaOutlineTask;

const getDisplayWorkspace = vi.fn(async () => currentWorkspace);
const thumbnail = vi.fn(async (_task: string, _id: string) => new Blob(["frame"], {type:"image/png"}));
const getDisplayGeneration = vi.fn(async (_taskId?: string, _generationId?: string) => currentManifest);
// GC-B6AE-C (F3): the task the shell reads.  The lifecycle test needs the
// quality control to be rendered, so it publishes a projection.
let currentTask: MediaOutlineTask = task;
const requestDisplayRepresentation = vi.fn(async () => ({
  schemaVersion: "navia-display-operation/v1" as const,
  operationId: "33333333-4444-4555-8666-777777777777",
  requestSha256: "8".repeat(64),
  binding,
  policyId: "chapter-display-local-v1" as const,
  state: "reserved" as const,
  failureCode: null,
  displayGenerationId: null,
  manifestSha256: null,
  cleanupState: "pending" as const,
  counters: {
    sourceBorrowAttempts: 0, decodeAttempts: 0, decodedFrames: 0, inputBytesRead: 0,
    pngCount: 0, pngBytes: 0, elapsedMs: 0, providerCalls: 0, ocrCalls: 0, vlmCalls: 0,
    downloads: 0, uploads: 0
  }
}));
const downloadDisplayFrame = vi.fn(async (_taskId: string, _generationId: string, _frameId: string) => new Blob([new Uint8Array([1, 2, 3, 4])], { type: "image/png" }));
const getComprehension = vi.fn(async () => projection);
const synthesizeComprehension = vi.fn(async () => projection);
// GC-B6AE-C (F3): the operation lifecycle of the display generation.
// The operation state the runtime reports: "decoding" while it runs,
// "committed" once the generation is published.
let operationState: "decoding" | "committed" | "failed" = "decoding";
const getDisplayOperation = vi.fn(async (_taskId: string, _operationId: string) => ({
  schemaVersion: "navia-display-operation/v1" as const,
  operationId: "33333333-4444-4555-8666-777777777777",
  requestSha256: "8".repeat(64),
  binding,
  policyId: "chapter-display-local-v1" as const,
  state: operationState,
  failureCode: null,
  displayGenerationId: operationState === "committed" ? generationId : null,
  manifestSha256: operationState === "committed" ? currentWorkspace.display.manifestSha256 : null,
  cleanupState: "complete" as const,
  counters: {
    sourceBorrowAttempts: 1, decodeAttempts: 3, decodedFrames: 3, inputBytesRead: 10,
    pngCount: 3, pngBytes: 10, elapsedMs: 1, providerCalls: 0, ocrCalls: 0, vlmCalls: 0,
    downloads: 0, uploads: 0
  }
}));
const cancelDisplayOperation = vi.fn(async (_taskId: string, _operationId: string) => ({
  schemaVersion: "navia-display-operation/v1" as const,
  operationId: "33333333-4444-4555-8666-777777777777",
  requestSha256: "8".repeat(64),
  binding,
  policyId: "chapter-display-local-v1" as const,
  state: "cancelled" as const,
  failureCode: null,
  displayGenerationId: null,
  manifestSha256: null,
  cleanupState: "complete" as const,
  counters: {
    sourceBorrowAttempts: 0, decodeAttempts: 0, decodedFrames: 0, inputBytesRead: 0,
    pngCount: 0, pngBytes: 0, elapsedMs: 0, providerCalls: 0, ocrCalls: 0, vlmCalls: 0,
    downloads: 0, uploads: 0
  }
}));

vi.mock("../../../runtimeClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../runtimeClient")>()),
  getMediaOutlineTask: async () => currentTask,
  listMediaOutlineTasks: async () => [currentTask],
  getMediaWorkspaceComprehension: () => getComprehension(),
  synthesizeMediaWorkspaceComprehension: () => synthesizeComprehension(),
  getMediaDisplayWorkspace: () => getDisplayWorkspace(),
  downloadMediaEvidenceThumbnail: (task: string, id: string) => thumbnail(task, id),
  getMediaDisplayGeneration: (taskId: string, generationId: string) => getDisplayGeneration(taskId, generationId),
  requestMediaDisplayRepresentation: (_taskId: string, _binding: unknown, _key: string) => requestDisplayRepresentation(),
  getMediaDisplayOperation: (taskId: string, operationId: string) => getDisplayOperation(taskId, operationId),
  cancelMediaDisplayOperation: (taskId: string, operationId: string) => cancelDisplayOperation(taskId, operationId),
  downloadMediaDisplayFrame: (taskId: string, generationId: string, frameId: string) => downloadDisplayFrame(taskId, generationId, frameId)
}));

vi.mock("../../knowledge_workspace/LocalRuntimeAccess", () => ({
  LocalRuntimeAccess: ({ onChange }: { onChange: (change: { status: string }) => void }) => {
    queueMicrotask(() => onChange({ status: "connected" }));
    return <div data-testid="runtime-connected">本机伴侣已连接</div>;
  }
}));

describe("the chapter display generation", () => {
  let host: HTMLDivElement;
  beforeEach(() => {
    host = document.createElement("div");
    document.body.append(host);
    getDisplayWorkspace.mockReset();
    getDisplayWorkspace.mockImplementation(async () => currentWorkspace);
    getDisplayGeneration.mockReset();
    getDisplayGeneration.mockImplementation(async () => currentManifest);
    getComprehension.mockReset();
    getComprehension.mockImplementation(async () => projection);
    currentTask = task;
    requestDisplayRepresentation.mockClear();
    getDisplayOperation.mockClear();
    cancelDisplayOperation.mockClear();
    operationState = "decoding";
    downloadDisplayFrame.mockClear();
    synthesizeComprehension.mockClear();
    window.location.hash = "";
    sessionStorage.clear();
  });
  afterEach(() => host.remove());

  const flush = async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await new Promise((resolve) => setTimeout(resolve, 0));
  };
  it("shows retained frames before synthesis and refreshes the brief on return", async () => {
    const local = { ...task, projections: {
      task, outline: { taskId, taskRevision: 3, outlineId: task.currentOutlineId, summary: "原始摘录", sections: [] },
      evidenceCatalog: [
        {taskId: "other", kind: "frame", evidenceId: "foreign", timestampStartMs: 0},
        {taskId, kind: "frame", evidenceId: "local", timestampStartMs: 30000}
      ]
    }} as unknown as MediaOutlineTask;
    const root = createRoot(host);
    getDisplayWorkspace.mockResolvedValueOnce({...workspace, semanticProjection: null});
    await act(async () => root.render(<ReadingBrief task={local} onAsk={vi.fn()} onOpen={vi.fn()} />));
    expect(host.textContent).toContain("转写摘录");
    expect(thumbnail.mock.calls).toEqual([[taskId, "local"]]);
    expect(host.querySelector(".reading-brief-frame img")).toBeTruthy();
    await act(async () => { window.dispatchEvent(new Event("focus")); await flush(); });
    expect(host.textContent).toContain("核心观点");
    expect(host.textContent).not.toContain("原始摘录");
    await act(async () => root.unmount());
  });
  it("reads a published legacy brief without granting display authority or mixing sources", async () => {
    const root = createRoot(host);
    getDisplayWorkspace.mockResolvedValue({...workspace, semanticState:"legacy_readonly", binding:null});
    getComprehension.mockResolvedValue({...projection, evidenceCatalog:semanticProjection.evidenceCatalog});
    const actions = {onOpen: vi.fn(), onAsk: vi.fn()};
    await act(async () => root.render(<ReadingBrief task={task} {...actions}/>));
    expect(host.textContent).toContain("章节摘要");
    expect(host.textContent).toContain("核心观点");
    expect(getDisplayGeneration).not.toHaveBeenCalled();
    await act(async () => root.render(<ReadingBrief task={{...task, sourceIdentity:"other"}} {...actions}/>));
    expect(host.textContent).not.toContain("章节摘要");
    await act(async () => root.unmount());
  });
  it("reads the latest published brief without generating or showing a mismatched source", async () => {
    const stale = deferred<MediaDisplayWorkspace>();
    getDisplayWorkspace.mockReturnValueOnce(stale.promise);
    const beforeCalls = synthesizeComprehension.mock.calls.length;
    const root = createRoot(host);
    const actions = { onOpen: vi.fn(), onAsk: vi.fn() };
    await act(async () => root.render(<ReadingBrief task={task} {...actions} />));
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
      await flush();
    });
    expect(host.textContent).toContain("核心观点");
    const sections = Array.from(host.querySelectorAll("details"));
    const items = (name: string) => sections.find(section =>
      section.querySelector("summary")?.textContent?.includes(name))?.querySelectorAll("article");
    expect(items("按章节阅读")).toHaveLength(2);
    expect(items("观点与出处")).toHaveLength(1);
    const card = host.querySelector(".reading-brief-card")!;
    card.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    card.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    host.querySelector<HTMLButtonElement>(".reading-brief-open")!.click();
    host.querySelector<HTMLButtonElement>(".reading-brief-ask")!.click();
    expect(actions.onOpen).toHaveBeenCalledTimes(3);
    expect(actions.onAsk).toHaveBeenCalledOnce();
    expect(downloadDisplayFrame).toHaveBeenCalledWith(taskId, generationId, frameId);
    await act(async () => stale.resolve(workspace));
    expect(host.textContent).toContain("核心观点");
    await act(async () => root.render(<ReadingBrief {...actions} key="other" task={{ ...task, sourceIdentity: "other" }} />));
    expect(host.textContent).toBe("");
    expect(synthesizeComprehension.mock.calls.length).toBe(beforeCalls);
    await act(async () => root.unmount());
  });

  const mountShell = async () => {
    const root = createRoot(host);
    await act(async () => {
      root.render(<MediaWorkspaceShell resolution={resolveMediaWorkspaceRoute(`#/media/tasks/${taskId}/outline`)!} />);
      await flush();
    });
    return root;
  };
  const requestGeneration = async () => {
    const opener = host.querySelector("[data-testid='media-quality-control'] > button");
    expect(opener).not.toBeNull();
    await act(async () => { opener!.dispatchEvent(new MouseEvent("click", { bubbles: true })); await flush(); });
    const confirm = [...host.querySelectorAll("button")].find((button) => button.textContent?.includes("允许并生成"));
    expect(confirm).toBeTruthy();
    await act(async () => { confirm!.dispatchEvent(new MouseEvent("click", { bubbles: true })); await flush(); });
  };

  it("renders frozen derivative chapter IDs from the current authenticated semantic projection, not v1 IDs", async () => {
    currentTask = { ...task, projections: { outline: { outlineId: "outline_test", title: "Legacy outline", summary: "Legacy summary", sections: [] } } } as unknown as MediaOutlineTask;
    const root = await mountShell();
    try {
      expect(getComprehension).not.toHaveBeenCalled();
      expect(host.querySelector(`[id='${projection.outline.chapters[0].chapterId}']`)).toBeNull();
      for (const chapter of derivativeChapters) {
        expect(host.querySelector(`[id='${chapter.chapterId}'] [data-testid='media-display-frame']`)).not.toBeNull();
      }
      expect(downloadDisplayFrame).toHaveBeenCalledWith(taskId, generationId, frameId);
      expect(semanticProjection.schemaVersion).toBe("navia-semantic-projection/v1");
      expect(currentManifest.chapters.map((chapter) => chapter.chapterId)).toEqual(derivativeChapters.map((chapter) => chapter.chapterId));
    } finally { await act(async () => root.unmount()); }
  });

  it.each(["workspace binding", "stale projection", "source mismatch", "mixed chapter IDs", "legacy projection shape", "missing projection"])("does not fall back to v1 for a current workspace with %s", async (kind) => {
    const bad = structuredClone(currentWorkspace);
    if (kind === "workspace binding") bad.binding!.taskId = `media_task_${"9".repeat(32)}`;
    else if (kind === "missing projection") bad.semanticProjection = null;
    else if (kind === "legacy projection shape") bad.semanticProjection = projection;
    else {
      const semantic = bad.semanticProjection as MediaComprehensionViewProjection;
      if (kind === "stale projection") semantic.task.taskRevision += 1;
      else if (kind === "mixed chapter IDs") semantic.timeline.chapterIds = [chapterId];
      else semantic.task.sourceIdentity = "portal:bilibili:BV1TEST:999:p1";
    }
    getDisplayWorkspace.mockResolvedValue(bad);
    const root = await mountShell();
    try {
      expect(getComprehension).not.toHaveBeenCalled();
      expect(host.querySelector("[data-testid='media-semantic-outline']")).toBeNull();
      expect(host.querySelector("[data-testid='media-display-frame']")).toBeNull();
      expect(getDisplayGeneration).not.toHaveBeenCalled();
    } finally { await act(async () => root.unmount()); }
  });

  it("does not attach a manifest from another semantic head", async () => {
    getDisplayGeneration.mockResolvedValue({ ...currentManifest, binding: { ...binding, authorityEpoch: 2 } });
    const root = await mountShell();
    try {
      expect(host.querySelector(`[id='${derivativeChapters[0].chapterId}']`)).not.toBeNull();
      expect(host.querySelector("[data-testid='media-display-frame']")).toBeNull();
      expect(downloadDisplayFrame).not.toHaveBeenCalled();
    } finally { await act(async () => root.unmount()); }
  });

  it("keeps the legacy comprehension read and legacy chapter IDs for a legacy workspace", async () => {
    currentTask = { ...task, projections: { outline: { outlineId: "outline_test", title: "Legacy outline", summary: "Legacy summary", sections: [] } } } as unknown as MediaOutlineTask;
    getDisplayWorkspace.mockResolvedValue({ ...workspace, semanticState: "legacy_readonly", binding: null, semanticProjection: null,
      display: { state: "unavailable", operationId: null, generationId: null, manifestSha256: null } });
    const root = await mountShell();
    try {
      expect(getComprehension).toHaveBeenCalledTimes(1);
      expect(host.querySelector(`[id='${chapterId}']`)).not.toBeNull();
      expect(host.querySelector(`[id='${derivativeChapters[0].chapterId}']`)).toBeNull();
      expect(getDisplayGeneration).not.toHaveBeenCalled();
    } finally { await act(async () => root.unmount()); }
  });

  it("finishes one committed refresh when workspace and manifest resolve after separate React state flushes", async () => {
    const pending = { ...currentWorkspace, display: { state: "not_requested" as const, operationId: null, generationId: null, manifestSha256: null } };
    const workspaceRead = deferred<MediaDisplayWorkspace>();
    const manifestRead = deferred<MediaDisplayManifest>();
    getDisplayWorkspace.mockResolvedValueOnce(pending).mockResolvedValueOnce(pending).mockImplementationOnce(() => workspaceRead.promise);
    getDisplayGeneration.mockImplementationOnce(() => manifestRead.promise);
    operationState = "committed";
    const root = await mountShell();
    try {
      await requestGeneration();
      await act(async () => { await flush(); });
      expect(getDisplayOperation).toHaveBeenCalledTimes(1);
      expect(getDisplayWorkspace).toHaveBeenCalledTimes(3);
      expect(getDisplayGeneration).not.toHaveBeenCalled();
      // The old implementation cleared the operation state before this
      // resolution; its effect cleanup discarded this otherwise valid read.
      await act(async () => { workspaceRead.resolve(currentWorkspace); await flush(); });
      expect(getDisplayGeneration).toHaveBeenCalledExactlyOnceWith(taskId, generationId);
      expect(host.querySelector("[data-testid='media-display-frame']")).toBeNull();
      await act(async () => { await flush(); });
      await act(async () => { manifestRead.resolve(currentManifest); await flush(); });
      expect(host.querySelector(`[id='${derivativeChapters[0].chapterId}'] [data-testid='media-display-frame']`)).not.toBeNull();
      expect(requestDisplayRepresentation).toHaveBeenCalledTimes(1);
      expect(getDisplayOperation).toHaveBeenCalledTimes(1);
    } finally { await act(async () => root.unmount()); }
  });

  it.each(["workspace", "manifest"])("ignores an old task's late committed %s response after React flush", async (phase) => {
    const pending = { ...currentWorkspace, display: { state: "not_requested" as const, operationId: null, generationId: null, manifestSha256: null } };
    const workspaceRead = deferred<MediaDisplayWorkspace>();
    const manifestRead = deferred<MediaDisplayManifest>();
    getDisplayWorkspace.mockResolvedValueOnce(pending).mockResolvedValueOnce(pending).mockImplementationOnce(() => workspaceRead.promise);
    getDisplayGeneration.mockImplementationOnce(() => manifestRead.promise);
    operationState = "committed";
    const root = await mountShell();
    try {
      await requestGeneration();
      await act(async () => { await flush(); });
      if (phase === "manifest") {
        await act(async () => { workspaceRead.resolve(currentWorkspace); await flush(); });
        expect(getDisplayGeneration).toHaveBeenCalledTimes(1);
      }
      const otherTaskId = `media_task_${"9".repeat(32)}`;
      currentTask = { ...task, taskId: otherTaskId };
      getDisplayWorkspace.mockResolvedValue({ ...pending, semanticState: "before_publication", binding: null, semanticProjection: null });
      await act(async () => {
        root.render(<MediaWorkspaceShell resolution={resolveMediaWorkspaceRoute(`#/media/tasks/${otherTaskId}/outline`)!} />);
        await flush();
      });
      await act(async () => {
        workspaceRead.resolve(currentWorkspace);
        manifestRead.resolve(currentManifest);
        await flush();
      });
      expect(host.querySelector("[data-testid='media-product-shell']")?.getAttribute("data-task-id")).toBe(otherTaskId);
      expect(host.querySelector("[data-testid='media-display-frame']")).toBeNull();
      expect(host.querySelector(`[id='${derivativeChapters[0].chapterId}']`)).toBeNull();
      expect(downloadDisplayFrame).not.toHaveBeenCalled();
      expect(requestDisplayRepresentation).toHaveBeenCalledTimes(1);
    } finally { await act(async () => root.unmount()); }
  });

  it("renders the committed display frame of a chapter", async () => {
    const root = createRoot(host);
    await act(async () => {
      root.render(
        <SemanticOutlineView
          task={task}
          projection={projection}
          display={{ generationId, manifestSha256: workspace.display.manifestSha256 ?? "", binding, chapters: manifest.chapters, frames: manifest.frames }}
        />
      );
      await Promise.resolve();
      await Promise.resolve();
    });
    const frame = host.querySelector("[data-testid='media-display-frame']");
    expect(frame).not.toBeNull();
    expect(frame?.getAttribute("data-frame-id")).toBe(frameId);
    expect(downloadDisplayFrame).toHaveBeenCalledWith(taskId, generationId, frameId);
    await act(async () => root.unmount());
  });

  it("never replaces the semantic citation thumbnails", async () => {
    const root = createRoot(host);
    await act(async () => {
      root.render(
        <SemanticOutlineView
          task={task}
          projection={projection}
          display={{ generationId, manifestSha256: "", binding, chapters: manifest.chapters, frames: manifest.frames }}
        />
      );
      await Promise.resolve();
      await Promise.resolve();
    });
    // The chapter copy of the semantic projection is still rendered.
    expect(host.querySelector(".media-chapter-copy")).not.toBeNull();
    expect(host.querySelector("[data-testid='media-display-frame']")).not.toBeNull();
    await act(async () => root.unmount());
  });

  it("never starts a display generation on a read", async () => {
    const root = createRoot(host);
    await act(async () => {
      root.render(<MediaWorkspaceShell resolution={resolveMediaWorkspaceRoute(`#/media/tasks/${taskId}/outline`)!} />);
      await new Promise((resolve) => setTimeout(resolve, 0));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(getDisplayWorkspace).toHaveBeenCalled();
    expect(requestDisplayRepresentation).not.toHaveBeenCalled();
    await act(async () => root.unmount());
  });

  it("polls the operation and shows the committed generation", async () => {
    currentTask = { ...task, projections: {} } as unknown as MediaOutlineTask;
    const root = createRoot(host);
    await act(async () => {
      root.render(<MediaWorkspaceShell resolution={resolveMediaWorkspaceRoute(`#/media/tasks/${taskId}/outline`)!} />);
      await new Promise((resolve) => setTimeout(resolve, 0));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const control = host.querySelector("[data-testid='media-quality-control']");
    const opener = control?.querySelector(":scope > button");
    await act(async () => {
      opener!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const confirm = [...host.querySelectorAll("button")]
      .find((button) => button.textContent?.includes("允许并生成"));
    await act(async () => {
      confirm!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 0));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(requestDisplayRepresentation).toHaveBeenCalledTimes(1);
    expect(getDisplayOperation).toHaveBeenCalled();
    // The operation commits: the committed generation is read back.
    operationState = "committed";
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 600));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(getDisplayOperation.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(getDisplayGeneration).toHaveBeenCalledWith(taskId, generationId);
    await act(async () => root.unmount());
    currentTask = task;
  });

  it("cancels the owned operation when the visible task changes", async () => {
    currentTask = { ...task, projections: {} } as unknown as MediaOutlineTask;
    const root = createRoot(host);
    await act(async () => {
      root.render(<MediaWorkspaceShell resolution={resolveMediaWorkspaceRoute(`#/media/tasks/${taskId}/outline`)!} />);
      await new Promise((resolve) => setTimeout(resolve, 0));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    // The synthesis asks for ONE display generation.
    const control = host.querySelector("[data-testid='media-quality-control']");
    expect(control).toBeTruthy();
    const opener = control?.querySelector(":scope > button");
    expect(opener).toBeTruthy();
    await act(async () => {
      opener!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const confirm = [...host.querySelectorAll("button")]
      .find((button) => button.textContent?.includes("允许并生成"));
    expect(confirm).toBeTruthy();
    await act(async () => {
      confirm!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 0));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(requestDisplayRepresentation).toHaveBeenCalledTimes(1);
    // The visible task changes: the owned, uncommitted operation of the
    // task that is being left is cancelled.
    const otherTaskId = `media_task_${"9".repeat(32)}`;
    await act(async () => {
      root.render(<MediaWorkspaceShell resolution={resolveMediaWorkspaceRoute(`#/media/tasks/${otherTaskId}/outline`)!} />);
      await new Promise((resolve) => setTimeout(resolve, 0));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(cancelDisplayOperation).toHaveBeenCalledWith(
      taskId,
      "33333333-4444-4555-8666-777777777777"
    );
    await act(async () => root.unmount());
    currentTask = task;
  });
});
