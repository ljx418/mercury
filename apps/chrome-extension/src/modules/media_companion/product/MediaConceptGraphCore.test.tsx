import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  MediaComprehensionProjection,
  MediaConceptGraph,
  MediaConceptLayout,
  MediaConceptOperation,
  MediaConceptLayoutRequest,
  MediaConceptRequest,
  MediaConceptStatus,
  MediaOutlineTask,
} from "../../../runtimeClient";
import { MediaConceptSurface } from "./ComprehensionViews";

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
class TestResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
(globalThis as typeof globalThis & { ResizeObserver: typeof ResizeObserver }).ResizeObserver = TestResizeObserver as unknown as typeof ResizeObserver;

const taskId = `media_task_${"1".repeat(32)}`;
const generationId = "11111111-2222-4333-8444-555555555555";
const nodeOne = `concept_${"a".repeat(16)}`;
const nodeTwo = `concept_${"b".repeat(16)}`;
const edgeOne = `edge_${"c".repeat(16)}`;
const evidenceOne = "mtr_11111111111111111111111111111111";
const evidenceTwo = "mtr_22222222222222222222222222222222";

// The identity of the SERVED catalog of the fixture.  It is the digest
// that the Runtime computes over the served rows themselves, so the
// surface binds the graph to the catalog that the evidence routes
// ACTUALLY serve.  The status grant of the fixture names ANOTHER
// catalog on purpose: the binding of the surface is never the catalog
// of the grant.
const servedCatalogSha256 = "d329baa12c3861352d79a9a61d326743e889794be6cc99b3f1834263226282e8";

const task: MediaOutlineTask = {
  taskId,
  sourceIdentity: "portal:bilibili:BV11fixture:41828944992:p1",
  state: "ready",
  revision: 3,
  createdAt: "2026-11-22T00:00:00Z",
  updatedAt: "2026-11-22T00:00:00Z",
  knowledgeImportStatus: "deferred_to_v4",
  terminalFailureCode: null,
  currentOutlineId: "outline_core",
};

const projection = {
  schemaVersion: "navia-semantic-projection/v1",
  task: { taskId, taskRevision: 3, sourceIdentity: task.sourceIdentity, mediaDurationMs: 240000, outlineId: "outline_core" },
  authorization: { groundedTextCloudStatus: "granted", providerId: "provider_c3_core", modelId: "synthetic-grounded-model", outboundDerivedTextSha256: "a".repeat(64), rawMediaUploadCount: 0 },
  outline: { outlineId: "outline_core", taskId, taskRevision: 3, title: "测试视频", summary: "摘要", chapters: [], keyPoints: [], contentSha256: "b".repeat(64) },
  evidenceCatalog: [
    { evidenceId: evidenceOne, taskId, kind: "transcript", timestampStartMs: 0, timestampEndMs: 120000, contentSha256: "c".repeat(64), relativeArtifactRef: "evidence/one.json", thumbnailAvailable: false, excerpt: "字幕证据一" },
    { evidenceId: evidenceTwo, taskId, kind: "transcript", timestampStartMs: 120000, timestampEndMs: 240000, contentSha256: "d".repeat(64), relativeArtifactRef: "evidence/two.json", thumbnailAvailable: false, excerpt: "字幕证据二" },
  ],
  timeline: { chapterIds: [], moments: [] },
  mindmap: { projectionId: "mindmap_core", outlineId: "outline_core", taskId, contentSha256: "e".repeat(64), nodes: [] },
  grounded: null,
  quality: { status: "complete", mode: "grounded_model", style: "structured", styleRisk: null, failureCodes: [] },
} as unknown as MediaComprehensionProjection;

const graph: MediaConceptGraph = {
  schemaVersion: "navia-concept-graph/v1",
  graphGenerationId: generationId,
  graphPayloadSha256: "f".repeat(64),
  policyId: "concept-graph-grounded-v1",
  binding: {
    taskId, taskRevision: 3, sourceIdentity: task.sourceIdentity,
    semanticGenerationId: "00000000-0000-5000-8000-000000000000",
    evidenceCatalogSha256: servedCatalogSha256, derivativeSha256: "2".repeat(64), sourceAdapterId: "bilibili",
  },
  nodes: [
    { nodeId: nodeOne, label: "证据支撑的概念", kind: "concept", evidenceIds: [evidenceOne], seekMs: 1000 },
    { nodeId: nodeTwo, label: "被支撑的论断", kind: "claim", evidenceIds: [evidenceTwo], seekMs: null },
  ],
  edges: [{ edgeId: edgeOne, sourceNodeId: nodeOne, targetNodeId: nodeTwo, relation: "supports", evidenceIds: [evidenceOne] }],
  provenance: {
    recipient: {
      providerId: "provider_c3_core", modelId: "synthetic-grounded-model",
      endpointClass: "minimax_chat_completions", structureMode: "openai_chat_object",
      endpointOrigin: "https://provider.example.test", providerConfigSha256: "3".repeat(64),
    },
    grantId: "99999999-8888-4777-8666-555555555555",
    receiptSha256: "4".repeat(64),
  },
  liveAtPublication: {
    semanticAuthorityEpoch: 1, sourceAuthorityEpoch: 2,
    acquisitionPolicyId: "bilibili-policy/v1", acquisitionPolicyRevision: 3, sourceAuthorityState: "published",
  },
  createdAt: "2026-11-22T00:00:00Z",
};

const layout: MediaConceptLayout = {
  schemaVersion: "navia-concept-layout/v1",
  taskId,
  graphGenerationId: generationId,
  layoutPayloadSha256: "5".repeat(64),
  nodes: { [nodeOne]: { x: 10, y: -20 }, [nodeTwo]: { x: 270, y: 0 } },
  viewport: { x: 5, y: 6, zoom: 0.8 },
  updatedAt: "2026-11-22T00:00:00Z",
};

const operation: MediaConceptOperation = {
  schemaVersion: "navia-concept-operation/v1",
  operationId: "66666666-7777-4888-8999-aaaaaaaaaaaa",
  taskId,
  policyId: "concept-graph-grounded-v1",
  idempotencyKey: "bbbbbbbb-cccc-4ddd-8eee-ffffffffffff",
  requestSha256: "6".repeat(64),
  semanticGenerationId: graph.binding.semanticGenerationId,
  state: "published",
  failureCode: null,
  graphGenerationId: generationId,
  graphPayloadSha256: graph.graphPayloadSha256,
  graphBytesSha256: "7".repeat(64),
  cleanupState: "complete",
  counters: { durableAdmissions: 1, httpAttempts: 1, taskAdmissions: 2, nodesPublished: 2, edgesPublished: 1, elapsedMs: 12 },
  createdAt: "2026-11-22T00:00:00Z",
  updatedAt: "2026-11-22T00:00:00Z",
};

const absentStatus: MediaConceptStatus = {
  schemaVersion: "navia-concept-status/v1",
  taskId,
  policyId: "concept-graph-grounded-v1",
  state: "absent",
  expectedInput: {
    taskId, taskRevision: 3, sourceIdentity: task.sourceIdentity,
    semanticGenerationId: graph.binding.semanticGenerationId,
    evidenceCatalogSha256: "1".repeat(64), derivativeSha256: "2".repeat(64),
  },
  recipient: graph.provenance.recipient,
  availability: { canGenerate: true, failureCode: null },
  operation: null,
  graph: null,
  layout: null,
  confirmationInputSha256: "8".repeat(64),
};

const publishedStatus: MediaConceptStatus = {
  ...absentStatus,
  state: "published",
  operation,
  graph: { graphGenerationId: generationId, graphPayloadSha256: graph.graphPayloadSha256, graphBytesSha256: "7".repeat(64) },
  layout: { layoutPayloadSha256: layout.layoutPayloadSha256 },
};

const failedStatus: MediaConceptStatus = {
  ...absentStatus,
  state: "failed",
  availability: { canGenerate: false, failureCode: null },
  operation: {
    ...operation, state: "failed", failureCode: "CONCEPT_GRAPH_INVALID",
    graphGenerationId: null, graphPayloadSha256: null, graphBytesSha256: null,
    counters: { ...operation.counters, nodesPublished: 0, edgesPublished: 0 },
  },
};
const pendingStatus: MediaConceptStatus = {
  ...failedStatus, state: "pending",
  operation: { ...failedStatus.operation!, state: "generating", failureCode: null, cleanupState: "pending" },
};

// The AUTHORIZED null: the graph exists and its layout is legitimately
// absent.  It is a different state than an UNKNOWN layout.
const nullLayoutStatus: MediaConceptStatus = {
  ...publishedStatus,
  layout: null,
};

const getStatus = vi.fn(async (_taskId: string) => absentStatus);
const requestGeneration = vi.fn(async (_taskId: string, _body: MediaConceptRequest) => operation);
const getOperation = vi.fn(async (_taskId: string, _operationId: string) => operation);
const cancelOperation = vi.fn(async (_taskId: string, _operationId: string) => operation);
const getGeneration = vi.fn(async (_taskId: string, _generationId: string) => ({ graph, graphBytesSha256: "7".repeat(64) }));
const getLayout = vi.fn(async (_taskId: string, _generationId: string) => layout);
const saveLayout = vi.fn(async (_taskId: string, _generationId: string, _body: MediaConceptLayoutRequest) => layout);

vi.mock("../../../runtimeClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../runtimeClient")>()),
  getMediaConceptStatus: (taskId: string) => getStatus(taskId),
  requestMediaConceptGeneration: (taskId: string, body: MediaConceptRequest) => requestGeneration(taskId, body),
  getMediaConceptOperation: (taskId: string, operationId: string) => getOperation(taskId, operationId),
  cancelMediaConceptOperation: (taskId: string, operationId: string) => cancelOperation(taskId, operationId),
  getMediaConceptGeneration: (taskId: string, generationId: string) => getGeneration(taskId, generationId),
  getMediaConceptLayout: (taskId: string, generationId: string) => getLayout(taskId, generationId),
  saveMediaConceptLayout: (taskId: string, generationId: string, body: MediaConceptLayoutRequest) => saveLayout(taskId, generationId, body),
}));

describe("the concept graph surface", () => {
  let host: HTMLDivElement;

  beforeEach(() => {
    host = document.createElement("div");
    document.body.append(host);
    getStatus.mockReset().mockImplementation(async () => absentStatus);
    requestGeneration.mockReset().mockImplementation(async () => operation);
    getOperation.mockReset().mockImplementation(async () => operation);
    cancelOperation.mockClear();
    getGeneration.mockReset().mockImplementation(async () => ({ graph, graphBytesSha256: "7".repeat(64) }));
    getLayout.mockReset().mockImplementation(async () => layout);
    saveLayout.mockReset().mockImplementation(async () => layout);
    window.location.hash = "";
    sessionStorage.clear();
  });

  afterEach(() => host.remove());

  const flush = async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await new Promise((resolve) => setTimeout(resolve, 0));
  };

  const mount = async () => {
    const root = createRoot(host);
    await act(async () => { root.render(<MediaConceptSurface task={task} projection={projection} />); await flush(); });
    return root;
  };

  const button = (name: string) => host.querySelector<HTMLButtonElement>(`[data-testid="media-concept-${name}"]`);
  const click = async (name: string) => {
    await act(async () => { button(name)!.click(); await flush(); });
  };

  it("explains a failed graph and refreshes status without resubmitting the occupied slot", async () => {
    getStatus.mockResolvedValue(failedStatus);
    const root = await mount();
    try {
      expect(host.textContent).toContain("概念图未通过校验");
      expect(host.textContent).not.toContain("CONCEPT_GRAPH_INVALID");
      expect(host.textContent).toContain("不会重新生成");
      expect(button("request")).toBeNull();
      await click("refresh");
      expect(getStatus).toHaveBeenCalledTimes(2);
      expect(requestGeneration).not.toHaveBeenCalled();
      expect(button("request")).toBeNull();
    } finally { await act(async () => root.unmount()); }
  });

  it("reconciles a lost POST reply with a published graph and sends only once on double click", async () => {
    getStatus.mockResolvedValueOnce(absentStatus).mockResolvedValue(publishedStatus);
    requestGeneration.mockRejectedValueOnce(new Error("private transport details"));
    const root = await mount();
    try {
      await click("request");
      const confirm = button("confirm-send")!;
      await act(async () => { confirm.click(); confirm.click(); await flush(); });
      expect(requestGeneration).toHaveBeenCalledTimes(1);
      expect(host.textContent).toContain("证据支撑的概念");
      expect(host.textContent).not.toContain("private transport details");
      expect(button("confirm-send")).toBeNull();
    } finally { await act(async () => root.unmount()); }
  });

  it("requires a fresh eligible read and new confirmation after an uncertain submission", async () => {
    requestGeneration.mockRejectedValueOnce(new Error("private failure"));
    getStatus.mockResolvedValueOnce(absentStatus).mockRejectedValueOnce(new Error("private status"));
    const root = await mount();
    try {
      await click("request");
      await click("confirm-send");
      expect(button("confirm-send")).toBeNull();
      expect(button("request")).toBeNull();
      expect(host.textContent).not.toContain("private");
      await click("refresh");
      expect(button("request")?.disabled).toBe(false);
      expect(button("confirm-send")).toBeNull();
      expect(requestGeneration).toHaveBeenCalledTimes(1);
    } finally { await act(async () => root.unmount()); }
  });

  it("resumes a pending operation on reopen and reads its terminal status without POST", async () => {
    getStatus.mockResolvedValueOnce(pendingStatus).mockResolvedValue(failedStatus);
    getOperation.mockResolvedValue(failedStatus.operation!);
    const root = await mount();
    try {
      expect(getOperation).toHaveBeenCalledWith(taskId, operation.operationId);
      expect(host.textContent).toContain("概念图未通过校验");
      expect(button("cancel")).toBeNull();
      expect(requestGeneration).not.toHaveBeenCalled();
    } finally { await act(async () => root.unmount()); }
  });

  it("ignores a late POST reply after switching tasks", async () => {
    let finish!: (value: MediaConceptOperation) => void;
    requestGeneration.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const root = await mount();
    try {
      await click("request");
      await click("confirm-send");
      const next = { ...task, taskId: `media_task_${"2".repeat(32)}` };
      getStatus.mockResolvedValue({ ...absentStatus, taskId: next.taskId,
        expectedInput: { ...absentStatus.expectedInput!, taskId: next.taskId } });
      await act(async () => { root.render(<MediaConceptSurface task={next} projection={null} />); await flush(); });
      expect(button("request")?.disabled).toBe(false);
      await act(async () => { finish(operation); await flush(); });
      expect(getStatus).toHaveBeenCalledTimes(2);
      expect(getOperation).not.toHaveBeenCalled();
      expect(button("confirm-send")).toBeNull();
    } finally { await act(async () => root.unmount()); }
  });

  it("offers an EXPLICIT confirmation before ONE generation", async () => {
    const root = await mount();
    try {
      expect(host.querySelector("[data-testid='media-concept-surface']")?.getAttribute("data-concept-state")).toBe("absent");
      expect(host.querySelector("[data-testid='media-concept-request']")).not.toBeNull();
      expect(requestGeneration).not.toHaveBeenCalled();
      const opener = host.querySelector("[data-testid='media-concept-request']") as HTMLButtonElement;
      await act(async () => { opener.dispatchEvent(new MouseEvent("click", { bubbles: true })); await flush(); });
      expect(host.textContent).toContain("provider_c3_core");
      const confirm = host.querySelector("[data-testid='media-concept-confirm-send']") as HTMLButtonElement;
      expect(confirm).not.toBeNull();
      await act(async () => { confirm.dispatchEvent(new MouseEvent("click", { bubbles: true })); await flush(); });
      expect(requestGeneration).toHaveBeenCalledTimes(1);
      const body = requestGeneration.mock.calls[0][1];
      expect(body.consent).toBe(true);
      expect(body.confirmation.inputSha256).toBe(absentStatus.confirmationInputSha256);
      expect(body.confirmation.recipientConfigSha256).toBe(absentStatus.recipient?.providerConfigSha256);
      expect(body.expected).toEqual(absentStatus.expectedInput);
    } finally { await act(async () => root.unmount()); }
  });

  it("shows the PUBLISHED graph and its saved layout without a second request", async () => {
    getStatus.mockImplementation(async () => publishedStatus);
    const root = await mount();
    try {
      expect(host.querySelector("[data-testid='media-concept-surface']")?.getAttribute("data-concept-state")).toBe("published");
      expect(getGeneration).toHaveBeenCalledTimes(1);
      expect(getLayout).toHaveBeenCalledTimes(1);
      expect(host.textContent).toContain("证据支撑的概念");
      expect(host.textContent).toContain("被支撑的论断");
      expect(host.textContent).toContain("支持");
      expect(requestGeneration).not.toHaveBeenCalled();
    } finally { await act(async () => root.unmount()); }
  });

  it("saves the FULL layout with the prior digest and the PERSISTED viewport", async () => {
    getStatus.mockImplementation(async () => publishedStatus);
    const root = await mount();
    try {
      const save = host.querySelector("[data-testid='media-concept-save-layout']") as HTMLButtonElement;
      await act(async () => { save.dispatchEvent(new MouseEvent("click", { bubbles: true })); await flush(); });
      expect(saveLayout).toHaveBeenCalledTimes(1);
      const body = saveLayout.mock.calls[0][2];
      expect(body.expectedLayoutPayloadSha256).toBe(layout.layoutPayloadSha256);
      expect(Object.keys(body.nodes).sort()).toEqual([nodeOne, nodeTwo].sort());
      // The PERSISTED viewport is the one that is saved: a save never
      // overwrites the saved view with an unrelated default.
      expect(body.viewport).toEqual(layout.viewport);
      expect(host.textContent).toContain("布局已保存");
    } finally { await act(async () => root.unmount()); }
  });

  it("offers NO save while the viewport of the CURRENT generation is UNKNOWN", async () => {
    getStatus.mockImplementation(async () => publishedStatus);
    let release: ((value: MediaConceptLayout) => void) | null = null;
    getLayout.mockImplementation(async () => new Promise<MediaConceptLayout>((resolve) => { release = resolve; }));
    const root = await mount();
    try {
      const save = host.querySelector("[data-testid='media-concept-save-layout']") as HTMLButtonElement | null;
      // The layout of the generation was not read yet: the surface offers
      // NO save, because a graph without its layout is not the surface.
      expect(save === null || save.disabled).toBe(true);
      await act(async () => { release?.(layout); await flush(); });
      const enabled = host.querySelector("[data-testid='media-concept-save-layout']") as HTMLButtonElement;
      expect(enabled.disabled).toBe(false);
    } finally { await act(async () => root.unmount()); }
  });

  it("offers the FIRST save on an AUTHORIZED null layout with the ACTUAL mounted viewport", async () => {
    getStatus.mockImplementation(async () => nullLayoutStatus);
    getLayout.mockImplementation(async () => null as unknown as MediaConceptLayout);
    const root = await mount();
    try {
      const save = host.querySelector("[data-testid='media-concept-save-layout']") as HTMLButtonElement;
      expect(save).not.toBeNull();
      // The first save is POSSIBLE: the graph exists and its layout is
      // legitimately absent.
      expect(save.disabled).toBe(false);
      await act(async () => { save.dispatchEvent(new MouseEvent("click", { bubbles: true })); await flush(); });
      expect(saveLayout).toHaveBeenCalledTimes(1);
      const body = saveLayout.mock.calls[0][2];
      // The first save carries the ACTUAL mounted viewport of the
      // canvas and the ABSENT prior digest.
      expect(body.viewport).toEqual({ x: 36, y: 52, zoom: 0.72 });
      expect(body.expectedLayoutPayloadSha256).toBeNull();
    } finally { await act(async () => root.unmount()); }
  });

  it("clears the STALE graph and actions when a LATER read FAILS", async () => {
    getStatus.mockImplementation(async () => publishedStatus);
    const root = await mount();
    try {
      expect(host.textContent).toContain("证据支撑的概念");
      getStatus.mockImplementation(async () => { throw new Error("概念图读取失败"); });
      await act(async () => { root.render(<MediaConceptSurface task={{ ...task, revision: 4 }} projection={projection} />); await flush(); });
      // The FAILED read leaves no stale graph and no stale action
      // behind: the old surface never survives a failed read.
      expect(host.textContent).not.toContain("证据支撑的概念");
      expect(host.querySelector("[data-testid='media-concept-save-layout']")).toBeNull();
    } finally { await act(async () => root.unmount()); }
  });

  it("ignores a LATE generation of a PREVIOUS identity", async () => {
    getStatus.mockImplementation(async () => publishedStatus);
    let resolveFirst: ((value: { graph: MediaConceptGraph; graphBytesSha256: string }) => void) | null = null;
    let resolveSecond: ((value: { graph: MediaConceptGraph; graphBytesSha256: string }) => void) | null = null;
    getGeneration
      .mockImplementationOnce(async () => new Promise((resolve) => { resolveFirst = resolve; }))
      .mockImplementationOnce(async () => new Promise((resolve) => { resolveSecond = resolve; }));
    const root = createRoot(host);
    await act(async () => { root.render(<MediaConceptSurface task={task} projection={projection} />); await flush(); });
    await act(async () => { root.render(<MediaConceptSurface task={{ ...task, revision: 4 }} projection={projection} />); await flush(); });
    await act(async () => { resolveFirst?.({ graph, graphBytesSha256: "7".repeat(64) }); await flush(); });
    // The LATE answer of the PREVIOUS identity never lands: no graph of
    // another identity is ever published in this surface.
    expect(host.textContent).not.toContain("证据支撑的概念");
    await act(async () => { resolveSecond?.({ graph, graphBytesSha256: "7".repeat(64) }); await flush(); });
    expect(host.textContent).toContain("证据支撑的概念");
    await act(async () => root.unmount());
  });

  it("keeps the WINNER when a layout save conflicts", async () => {
    getStatus.mockImplementation(async () => publishedStatus);
    saveLayout.mockImplementation(async () => { throw Object.assign(new Error("布局已变化"), { name: "RuntimeRequestError", code: "CONCEPT_LAYOUT_CONFLICT", httpStatus: 409 }); });
    const root = await mount();
    try {
      const save = host.querySelector("[data-testid='media-concept-save-layout']") as HTMLButtonElement;
      await act(async () => { save.dispatchEvent(new MouseEvent("click", { bubbles: true })); await flush(); });
      expect(host.textContent).toContain("覆盖");
      // The winning layout is READ back; it is never overwritten.
      expect(getLayout.mock.calls.length).toBeGreaterThanOrEqual(2);
    } finally { await act(async () => root.unmount()); }
  });

  it("keeps the LOCAL draft of the user when a layout save conflicts", async () => {
    getStatus.mockImplementation(async () => publishedStatus);
    saveLayout.mockImplementation(async () => { throw Object.assign(new Error("布局已变化"), { name: "RuntimeRequestError", code: "CONCEPT_LAYOUT_CONFLICT", httpStatus: 409 }); });
    const root = await mount();
    try {
      const save = host.querySelector("[data-testid='media-concept-save-layout']") as HTMLButtonElement;
      await act(async () => { save.dispatchEvent(new MouseEvent("click", { bubbles: true })); await flush(); });
      // The WINNER of the other writer is READ back, with ITS positions.
      const winner: MediaConceptLayout = {
        ...layout,
        layoutPayloadSha256: "9".repeat(64),
        nodes: { [nodeOne]: { x: 999, y: 999 }, [nodeTwo]: { x: 888, y: 888 } },
      };
      getLayout.mockImplementation(async () => winner);
      await act(async () => { save.dispatchEvent(new MouseEvent("click", { bubbles: true })); await flush(); });
      expect(saveLayout).toHaveBeenCalledTimes(2);
      // The LOCAL draft of the user survives the conflict: the winner
      // never overwrites the positions the user can still resolve.
      expect(saveLayout.mock.calls[1][2].nodes).toEqual(layout.nodes);
    } finally { await act(async () => root.unmount()); }
  });

  it("keeps the LOCAL VIEWPORT draft of the user when a layout save conflicts", async () => {
    getStatus.mockImplementation(async () => publishedStatus);
    saveLayout.mockImplementation(async () => { throw Object.assign(new Error("布局已变化"), { name: "RuntimeRequestError", code: "CONCEPT_LAYOUT_CONFLICT", httpStatus: 409 }); });
    const root = await mount();
    try {
      const save = host.querySelector("[data-testid='media-concept-save-layout']") as HTMLButtonElement;
      await act(async () => { save.dispatchEvent(new MouseEvent("click", { bubbles: true })); await flush(); });
      expect(host.textContent).toContain("覆盖");
      // The WINNER of the other writer is READ back, with ITS view.
      const winner: MediaConceptLayout = {
        ...layout,
        layoutPayloadSha256: "9".repeat(64),
        nodes: { [nodeOne]: { x: 999, y: 999 }, [nodeTwo]: { x: 888, y: 888 } },
        viewport: { x: 700, y: 800, zoom: 1.5 },
      };
      getLayout.mockImplementation(async () => winner);
      await act(async () => { save.dispatchEvent(new MouseEvent("click", { bubbles: true })); await flush(); });
      expect(saveLayout).toHaveBeenCalledTimes(2);
      // The LOCAL draft survives the conflict: the VIEW of the user is
      // never thrown away by the winning layout.
      expect(saveLayout.mock.calls[1][2].viewport).toEqual(layout.viewport);
    } finally { await act(async () => root.unmount()); }
  });

  it("offers NO link and NO seek of a STALE projection with OVERLAPPING ids", async () => {
    getStatus.mockImplementation(async () => publishedStatus);
    // The STALE projection: the VERY SAME evidence ids, but another
    // catalog.  The identity of the served rows is another one, so the
    // graph is not bound to it.
    const stale = {
      ...projection,
      evidenceCatalog: projection.evidenceCatalog.map((item) => ({
        ...item,
        contentSha256: "9".repeat(64),
      })),
    } as unknown as MediaComprehensionProjection;
    const root = createRoot(host);
    await act(async () => { root.render(<MediaConceptSurface task={task} projection={stale} />); await flush(); });
    try {
      // The DIRECT seek control of the node is not offered at all.
      expect(host.querySelector("[data-seek-origin='mindmap_node']")).toBeNull();
      // The EVIDENCE of the node and of the edge is not offered either.
      expect(host.querySelector("[data-evidence-return-id]")).toBeNull();
      // The node activation of the SAME graph seeks NOTHING: the player
      // is never called for a graph that is not bound to the served
      // catalog.
      const buttons = [...host.querySelectorAll(".media-concept-accessible button")];
      const concept = buttons.find((button) => button.textContent?.includes("证据支撑的概念")) as HTMLButtonElement;
      expect(concept).toBeTruthy();
      await act(async () => { concept.dispatchEvent(new MouseEvent("click", { bubbles: true })); await flush(); });
      expect(host.querySelector("[data-testid='media-concept-seek-status']")).toBeNull();
      expect(window.location.hash).toBe("");
    } finally { await act(async () => root.unmount()); }
  });

  it("offers NO link and NO seek when the DISPLAYED task switched with a LAGGING projection", async () => {
    getStatus.mockImplementation(async () => publishedStatus);
    const root = await mount();
    try {
      // The graph of the FIRST task is visible and bound.
      expect(host.querySelector("[data-evidence-return-id]")).not.toBeNull();
      expect(host.querySelector("[data-seek-origin='mindmap_node']")).not.toBeNull();
      // The component switches its task while the read of the NEW task
      // is still PENDING: the projection and the status lag behind.
      getStatus.mockImplementation(async () => new Promise<MediaConceptStatus>(() => undefined));
      const otherTask = { ...task, taskId: `media_task_${"9".repeat(32)}`, revision: 4 };
      await act(async () => { root.render(<MediaConceptSurface task={otherTask} projection={projection} />); await flush(); });
      // The actions of the LAGGING graph are refused: there is no
      // evidence link and no player call.
      expect(host.querySelector("[data-evidence-return-id]")).toBeNull();
      expect(host.querySelector("[data-seek-origin='mindmap_node']")).toBeNull();
      expect(host.textContent).not.toContain("证据支撑的概念");
      expect(host.querySelector("[data-concept-entity-id]")).toBeNull();
      expect(host.querySelector("[data-testid='media-concept-save-layout']")).toBeNull();
      expect(host.querySelector("[data-testid='media-concept-seek-status']")).toBeNull();
      expect(window.location.hash).toBe("");
    } finally { await act(async () => root.unmount()); }
  });

  it("opens the EVIDENCE of a node without a supported seek", async () => {
    getStatus.mockImplementation(async () => publishedStatus);
    const root = await mount();
    try {
      const buttons = [...host.querySelectorAll(".media-concept-accessible button")];
      const claim = buttons.find((button) => button.textContent?.includes("被支撑的论断")) as HTMLButtonElement;
      expect(claim).toBeTruthy();
      await act(async () => { claim.dispatchEvent(new MouseEvent("click", { bubbles: true })); await flush(); });
      expect(window.location.hash).toContain(`/evidence/${evidenceTwo}`);
    } finally { await act(async () => root.unmount()); }
  });

  it("keeps the TREE reachable from the concept surface", async () => {
    getStatus.mockImplementation(async () => publishedStatus);
    const root = await mount();
    try {
      const modes = [...host.querySelectorAll(".media-concept-modes a")].map((item) => item.getAttribute("href"));
      expect(modes).toContain(`#/media/tasks/${taskId}/mindmap`);
      expect(modes).toContain(`#/media/tasks/${taskId}/mindmap?mode=concept`);
    } finally { await act(async () => root.unmount()); }
  });

  it("ignores a LATE answer of a PREVIOUS identity", async () => {
    let resolveFirst: ((value: MediaConceptStatus) => void) | null = null;
    let resolveSecond: ((value: MediaConceptStatus) => void) | null = null;
    getStatus
      .mockImplementationOnce(async () => new Promise<MediaConceptStatus>((resolve) => { resolveFirst = resolve; }))
      .mockImplementationOnce(async () => new Promise<MediaConceptStatus>((resolve) => { resolveSecond = resolve; }));
    const root = createRoot(host);
    await act(async () => { root.render(<MediaConceptSurface task={task} projection={projection} />); await flush(); });
    // The IDENTITY moves: the revision of the task changed.
    await act(async () => { root.render(<MediaConceptSurface task={{ ...task, revision: 4 }} projection={projection} />); await flush(); });
    await act(async () => { resolveSecond?.(absentStatus); await flush(); });
    expect(host.querySelector("[data-testid='media-concept-surface']")?.getAttribute("data-concept-state")).toBe("absent");
    // The LATE answer of the PREVIOUS identity never lands: no graph of
    // another identity is ever published in this surface.
    await act(async () => { resolveFirst?.(publishedStatus); await flush(); });
    expect(getGeneration).not.toHaveBeenCalled();
    expect(host.querySelector("[data-testid='media-concept-surface']")?.getAttribute("data-concept-state")).toBe("absent");
  });

  it("reports the REAL controller seek of a node with a seek target", async () => {
    getStatus.mockImplementation(async () => publishedStatus);
    const root = await mount();
    try {
      const buttons = [...host.querySelectorAll(".media-concept-accessible button")];
      const concept = buttons.find((button) => button.textContent?.includes("证据支撑的概念")) as HTMLButtonElement;
      expect(concept).toBeTruthy();
      await act(async () => { concept.dispatchEvent(new MouseEvent("click", { bubbles: true })); await flush(); });
      // The REAL controller runs and its answer is reported truthfully:
      // the absent player is a blocked seek and never a silent success.
      const receipt = host.querySelector("[data-testid='media-concept-seek-status']");
      expect(receipt?.getAttribute("data-seek-outcome")).toBe("blocked");
    } finally { await act(async () => root.unmount()); }
  });
});
