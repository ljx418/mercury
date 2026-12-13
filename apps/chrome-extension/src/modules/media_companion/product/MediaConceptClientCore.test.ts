import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cancelMediaConceptOperation,
  clearLocalRuntimeSession,
  getMediaConceptGeneration,
  getMediaConceptLayout,
  getMediaConceptOperation,
  getMediaConceptStatus,
  requestMediaConceptGeneration,
  saveMediaConceptLayout,
  setLocalRuntimeToken,
  type MediaConceptLayoutRequest,
  type MediaConceptRequest,
} from "../../../runtimeClient";

const taskId = `media_task_${"1".repeat(32)}`;
const generationId = "11111111-2222-4333-8444-555555555555";
const operationId = "66666666-7777-4888-8999-aaaaaaaaaaaa";

const expectedInput = {
  taskId,
  taskRevision: 3,
  sourceIdentity: "portal:bilibili:BV11fixture:41828944992:p1",
  semanticGenerationId: "00000000-0000-5000-8000-000000000000",
  evidenceCatalogSha256: "a".repeat(64),
  derivativeSha256: "b".repeat(64),
};

const recipient = {
  providerId: "provider_c3_core",
  modelId: "synthetic-grounded-model",
  endpointClass: "minimax_chat_completions",
  structureMode: "openai_chat_object",
  endpointOrigin: "https://provider.example.test",
  providerConfigSha256: "c".repeat(64),
};

const status = {
  schemaVersion: "navia-concept-status/v1" as const,
  taskId,
  policyId: "concept-graph-grounded-v1" as const,
  state: "absent" as const,
  expectedInput,
  recipient,
  availability: { canGenerate: true, failureCode: null },
  operation: null,
  graph: null,
  layout: null,
  confirmationInputSha256: "d".repeat(64),
};

const operation = {
  schemaVersion: "navia-concept-operation/v1" as const,
  operationId,
  taskId,
  policyId: "concept-graph-grounded-v1" as const,
  idempotencyKey: "bbbbbbbb-cccc-4ddd-8eee-ffffffffffff",
  requestSha256: "e".repeat(64),
  semanticGenerationId: expectedInput.semanticGenerationId,
  state: "reserved" as const,
  failureCode: null,
  graphGenerationId: null,
  graphPayloadSha256: null,
  graphBytesSha256: null,
  cleanupState: "pending" as const,
  counters: {
    durableAdmissions: null, httpAttempts: null, taskAdmissions: null,
    nodesPublished: 0, edgesPublished: 0, elapsedMs: 0,
  },
  createdAt: "2026-11-22T00:00:00Z",
  updatedAt: "2026-11-22T00:00:00Z",
};

const graph = {
  schemaVersion: "navia-concept-graph/v1" as const,
  graphGenerationId: generationId,
  graphPayloadSha256: "f".repeat(64),
  policyId: "concept-graph-grounded-v1" as const,
  binding: { ...expectedInput, sourceAdapterId: "bilibili" },
  nodes: [
    { nodeId: `concept_${"1".repeat(16)}`, label: "证据支撑的概念", kind: "concept" as const, evidenceIds: ["mtr_11111111111111111111111111111111"], seekMs: 1000 },
    { nodeId: `concept_${"2".repeat(16)}`, label: "被支撑的论断", kind: "claim" as const, evidenceIds: ["mtr_22222222222222222222222222222222"], seekMs: null },
  ],
  edges: [{
    edgeId: `edge_${"3".repeat(16)}`,
    sourceNodeId: `concept_${"1".repeat(16)}`,
    targetNodeId: `concept_${"2".repeat(16)}`,
    relation: "supports" as const,
    evidenceIds: ["mtr_11111111111111111111111111111111"],
  }],
  provenance: { recipient, grantId: "99999999-8888-4777-8666-555555555555", receiptSha256: "1".repeat(64) },
  liveAtPublication: {
    semanticAuthorityEpoch: 1, sourceAuthorityEpoch: 2,
    acquisitionPolicyId: "bilibili-policy/v1", acquisitionPolicyRevision: 3,
    sourceAuthorityState: "published" as const,
  },
  createdAt: "2026-11-22T00:00:00Z",
};

const layout = {
  schemaVersion: "navia-concept-layout/v1" as const,
  taskId,
  graphGenerationId: generationId,
  layoutPayloadSha256: "2".repeat(64),
  nodes: { [`concept_${"1".repeat(16)}`]: { x: 10, y: -20 } },
  viewport: { x: 0, y: 0, zoom: 1 },
  updatedAt: "2026-11-22T00:00:00Z",
};

describe("the concept graph client", () => {
  let requests: Array<{ url: string; method: string; body: unknown }>;

  beforeEach(() => {
    setLocalRuntimeToken("k".repeat(32));
    vi.stubGlobal("location", { protocol: "chrome-extension:" });
    requests = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      const body = init?.body ? JSON.parse(String(init.body)) : null;
      requests.push({ url, method: init?.method ?? "GET", body });
      const method = init?.method ?? "GET";
      const data = url.includes("/concept-representations") ? (method === "POST" ? { operation } : { status })
        : url.includes("/concept-operations/") ? { operation }
          : url.endsWith("/layout") ? { layout }
            : { graph, graphBytesSha256: "3".repeat(64) };
      return new Response(JSON.stringify({ ok: true, data, request_id: "req_1", error: null }), {
        status: 200, headers: { "Content-Type": "application/json" },
      });
    }));
  });

  afterEach(() => {
    clearLocalRuntimeSession();
    vi.unstubAllGlobals();
  });

  it("reads the discovery through the approved method and path", async () => {
    await expect(getMediaConceptStatus(taskId)).resolves.toMatchObject({ state: "absent" });
    expect(requests).toEqual([{ url: `http://127.0.0.1:17861/v2/media/tasks/${taskId}/concept-representations`, method: "GET", body: null }]);
  });

  it("sends the explicit confirmation of ONE generation", async () => {
    const request: MediaConceptRequest = {
      schemaVersion: "navia-concept-request/v1",
      idempotencyKey: "bbbbbbbb-cccc-4ddd-8eee-ffffffffffff",
      expected: expectedInput,
      policyId: "concept-graph-grounded-v1",
      consent: true,
      confirmation: {
        purposeId: "concept-graph-grounded-v1",
        inputSha256: status.confirmationInputSha256,
        recipientConfigSha256: recipient.providerConfigSha256,
      },
    };
    await expect(requestMediaConceptGeneration(taskId, request)).resolves.toMatchObject({ operationId });
    expect(requests[0].method).toBe("POST");
    expect(requests[0].body).toEqual(request);
  });

  it("reads and cancels ONE operation without a second allowance", async () => {
    await expect(getMediaConceptOperation(taskId, operationId)).resolves.toMatchObject({ operationId });
    await expect(cancelMediaConceptOperation(taskId, operationId)).resolves.toMatchObject({ operationId });
    expect(requests.map((item) => item.method)).toEqual(["GET", "DELETE"]);
    expect(requests[0].url).toContain(`/concept-operations/${operationId}`);
  });

  it("reads the published graph with its verified artifact digest", async () => {
    const document = await getMediaConceptGeneration(taskId, generationId);
    expect(document.graph.nodes).toHaveLength(2);
    expect(document.graphBytesSha256).toBe("3".repeat(64));
  });

  it("reads and saves the generation bound layout with its prior digest", async () => {
    await expect(getMediaConceptLayout(taskId, generationId)).resolves.toMatchObject({ layoutPayloadSha256: "2".repeat(64) });
    const request: MediaConceptLayoutRequest = {
      schemaVersion: "navia-concept-layout-request/v1",
      taskId,
      graphGenerationId: generationId,
      expectedLayoutPayloadSha256: null,
      nodes: { [`concept_${"1".repeat(16)}`]: { x: 10, y: -20 } },
      viewport: { x: 0, y: 0, zoom: 1 },
    };
    await expect(saveMediaConceptLayout(taskId, generationId, request)).resolves.toMatchObject({ graphGenerationId: generationId });
    expect(requests[1].method).toBe("PATCH");
    expect(requests[1].body).toEqual(request);
  });

  it("reports the stable refusal of the Runtime instead of a silent success", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      ok: false, data: null, request_id: "req_2",
      error: { code: "CONCEPT_LAYOUT_CONFLICT", message: "布局已变化", recoverable: true, details: {} },
    }), { status: 409, headers: { "Content-Type": "application/json" } })));
    await expect(getMediaConceptStatus(taskId)).rejects.toMatchObject({ code: "CONCEPT_LAYOUT_CONFLICT", httpStatus: 409 });
  });
});
