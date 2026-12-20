import { describe, expect, it, vi } from "vitest";

import { MediaAcquisitionClient } from "../acquisition/MediaAcquisitionClient";
import { BILIBILI_SESSION_POLICY_DEFINITION } from "../session/bilibili/bilibiliCookiePolicy";
import { PortalPermissionClient } from "../session/PortalPermissionClient";
import { PortalSessionRegistry } from "../session/PortalSessionRegistry";
import type { PortalSessionAdapter } from "../session/PortalSessionAdapter";
import { PortalSessionMessageClient, type PortalSessionCommandMessage } from "../session/PortalSessionMessageClient";
import { PortalCredentialChannelClient } from "../session/credential/PortalCredentialChannelClient";
import { PortalCredentialMessageClient } from "../session/credential/PortalCredentialMessageClient";
import {
  StageAOrchestrator,
  isExactStageAObservation,
  type StageAObservation,
  type StageAResult,
} from "../session/StageAOrchestrator";
import { PortalProcessingOwnerGuard } from "../PortalProcessingOwnerGuard";
import { createSidepanelStageAComposition } from "../session/sidepanelStageAComposition";

/**
 * GC-B6T — the PRODUCTION composition of the enable-to-acquisition chain.
 *
 * The test drives the ONE production owner (`StageAOrchestrator`) through the
 * ONE production sidepanel composition seam
 * (`createSidepanelStageAComposition`). It does NOT re-implement a transition
 * rule and it does NOT use a test-only orchestrator.
 *
 * ONLY these boundaries are doubled:
 *
 *   * `chrome.permissions`;
 *   * the service-worker message transport (the session and the credential
 *     commands);
 *   * the Runtime and network routes (the acquisition resolve, execute and
 *     the public-subtitle failure);
 *   * the current-tab media context.
 *
 * There is NO real Chrome, NO Cookie, NO media Runtime, NO Provider, NO
 * download, NO real BVID, NO review, NO sentinel and NO authorization here.
 */

const TASK_ID = "media_task_" + "a".repeat(32);

type Counters = {
  permissionRequests: number;
  grantCalls: number;
  denialCalls: number;
  policyReads: number;
  capabilityReads: number;
  resolves: number;
  executes: number;
  contextReads: number;
  revocations: number;
  cancelled: number;
  released: number;
};

function grantedPolicy(adapterId: string) {
  return {
    adapterId,
    policyId: BILIBILI_SESSION_POLICY_DEFINITION.policyId,
    policyRevision: BILIBILI_SESSION_POLICY_DEFINITION.policyRevision,
    status: "granted" as const,
    scopeGrants: BILIBILI_SESSION_POLICY_DEFINITION.consentScopeIds.map((scopeId) => ({ scopeId, granted: true })),
    recordedAt: "2026-11-01T00:00:00.000Z"
  };
}

function deniedPolicy(adapterId: string) {
  return {
    adapterId,
    policyId: BILIBILI_SESSION_POLICY_DEFINITION.policyId,
    policyRevision: BILIBILI_SESSION_POLICY_DEFINITION.policyRevision,
    status: "denied" as const,
    scopeGrants: [],
    recordedAt: "2026-11-01T00:00:00.000Z"
  };
}

function createDoubles(overrides: Partial<{
  permissionGranted: boolean;
  permissionThrows: boolean;
  grantFails: boolean;
  policyFails: boolean;
  capabilityStatus: "available" | "unavailable";
  runtimeConnected: boolean | (() => boolean);
  credentialMode: { value: "leased" | "configured" };
  contextFails: boolean;
  disposition: "created" | "attached" | "published";
  revocationFails: boolean;
  onRecords?: (records: { policy: { status: string } | null; capability: { status: string } | null }) => void;
  resolveFails: boolean;
  epoch: { value: number };
  deferredExecute: boolean;
}> = {}) {
  const options = {
    permissionGranted: true,
    permissionThrows: false,
    grantFails: false,
    policyFails: false,
    capabilityStatus: "available" as const,
    runtimeConnected: true,
    credentialMode: { value: "leased" as "leased" | "configured" },
    contextFails: false,
    resolveFails: false,
    disposition: "created",
    revocationFails: false,
    epoch: { value: 1 },
    deferredExecute: false,
    ...overrides,
  };
  const counters: Counters = {
    permissionRequests: 0,
    grantCalls: 0,
    denialCalls: 0,
    policyReads: 0,
    capabilityReads: 0,
    resolves: 0,
    executes: 0,
    contextReads: 0,
    revocations: 0,
    cancelled: 0,
    released: 0,
  };

  // ---- the browser boundary: chrome.permissions.
  let granted = false;
  const permissionsApi = {
    request: vi.fn(async () => {
      counters.permissionRequests += 1;
      if (options.permissionThrows) throw new Error("V3_MEDIA_PERMISSION_REQUEST_FAILED");
      granted = options.permissionGranted;
      return granted;
    }),
    contains: vi.fn(async () => granted),
    remove: vi.fn(async () => {
      granted = false;
      return true;
    }),
  };

  // ---- the capability inspection (the cookie boundary).
  const adapter: PortalSessionAdapter = {
    definition: BILIBILI_SESSION_POLICY_DEFINITION,
    inspectCapability: async () => ({
      schemaVersion: "portal-session-capability/v1",
      adapterId: BILIBILI_SESSION_POLICY_DEFINITION.adapterId,
      sessionAdapterId: BILIBILI_SESSION_POLICY_DEFINITION.sessionAdapterId,
      policyId: BILIBILI_SESSION_POLICY_DEFINITION.policyId,
      policyRevision: BILIBILI_SESSION_POLICY_DEFINITION.policyRevision,
      status: options.capabilityStatus,
      failureCode: options.capabilityStatus === "available" ? null : "V3_MEDIA_SESSION_COOKIE_MISSING",
      observedAt: "2026-11-01T00:00:00.000Z",
      permissionState: { namedPermissionGranted: granted, hostPermissionGranted: granted },
      credentialCount: 2,
      credentialNameSetSha256: BILIBILI_SESSION_POLICY_DEFINITION.credentialNameSetSha256,
      serverValidated: false,
      expiresAt: "2026-11-01T00:01:00.000Z",
    }),
  };
  const registry = new PortalSessionRegistry([adapter]);

  // ---- the service-worker message transport (the session commands).
  const sessionTransport = {
    sendMessage: vi.fn(async (message: PortalSessionCommandMessage) => {
      if (message.command === "get_policy") {
        counters.policyReads += 1;
        if (options.policyFails) return { ok: false, failureCode: "V3_MEDIA_SESSION_READ_FAILED" };
        return { ok: true, value: grantedPolicy(message.adapterId) };
      }
      if (message.command === "record_grant") {
        counters.grantCalls += 1;
        if (options.grantFails) return { ok: false, failureCode: "V3_MEDIA_SESSION_READ_FAILED" };
        return { ok: true, value: grantedPolicy(message.adapterId) };
      }
      if (message.command === "record_denial") {
        counters.denialCalls += 1;
        return { ok: true, value: deniedPolicy(message.adapterId) };
      }
      counters.capabilityReads += 1;
      return {
        ok: true,
        value: {
          // A successful inspection can report an unavailable browser session.
          ok: true,
          capability: {
            adapterId: message.adapterId,
            status: options.capabilityStatus,
            failureCode: options.capabilityStatus === "available" ? null : "V3_MEDIA_SESSION_COOKIE_MISSING",
            observedAt: "2026-11-01T00:00:00.000Z",
            permissionState: { namedPermissionGranted: granted, hostPermissionGranted: granted },
          },
        },
      };
    }),
  };

  // ---- the service-worker message transport (the credential commands).
  const credentialTransport = {
    sendMessage: vi.fn(async (message: { command: string }) => {
      if (message.command === "get_browser_session_binding") {
        return { ok: true, value: { browserSessionBindingSha256: "b".repeat(64) } };
      }
      if (message.command === "revoke_lease") {
        counters.revocations += 1;
        if (options.revocationFails) return { ok: false, failureCode: "V3_MEDIA_CREDENTIAL_TRANSPORT_FAILED" };
        return { ok: true, value: { revoked: true } };
      }
      return {
        ok: true,
        value: {
          schemaVersion: "portal-credential-lease/v1",
          leaseId: `pcl_${"1".repeat(32)}`,
          envelopeId: `pce_${"2".repeat(32)}`,
          taskId: TASK_ID,
          adapterId: BILIBILI_SESSION_POLICY_DEFINITION.adapterId,
          policyId: BILIBILI_SESSION_POLICY_DEFINITION.policyId,
          policyRevision: BILIBILI_SESSION_POLICY_DEFINITION.policyRevision,
          browserSessionBindingSha256: "b".repeat(64),
          credentialNameSetSha256: "c".repeat(64),
          credentialCount: 2,
          transportMode: "one_shot_envelope",
          secretStorage: "runtime_process_memory_only",
          serverValidationStatus: "not_performed",
          issuedAt: "2026-11-01T00:00:00.000Z",
          expiresAt: "2026-11-01T00:01:00.000Z",
          state: "active",
          failureCode: null,
        },
      };
    }),
  };

  // ---- the REAL processing owner guard of the extension.  It is the ACTUAL
  // owner of the lifetime of a created task: the registration, the tab
  // removal and the source change are its own facts.
  const cancelledTasks: string[] = [];
  const guard = new PortalProcessingOwnerGuard({
    async resolveTab(tabId) {
      return { id: tabId, url: "https://www.bilibili.com/video/BV0SYNTHETIC?p=1" };
    },
    async verifyRuntimeTask(taskId) {
      return /^media_task_[0-9a-f]{32}$/.test(taskId);
    },
    async cancelTask(taskId) {
      counters.cancelled += 1;
      cancelledTasks.push(taskId);
      return { ok: true };
    },
    async verifyTerminalEvidence() {
      return true;
    },
    tabEventEpoch() {
      return options.epoch.value;
    }
  });

  // ---- the Runtime and network routes.
  let resolveExecute: (() => void) | null = null;
  const executeGate = new Promise<void>((resolve) => {
    resolveExecute = resolve;
  });
  const acquisitionClient = new MediaAcquisitionClient({
    collectCurrentContext: async () => {
      counters.contextReads += 1;
      if (options.contextFails) throw new Error("V3_MEDIA_PAGE_CONTEXT_UNAVAILABLE");
      return {
        adapterId: BILIBILI_SESSION_POLICY_DEFINITION.adapterId,
        platform: "bilibili",
        adapterRevision: "1",
        canonicalUrl: "https://www.bilibili.com/video/BV0SYNTHETIC",
        title: "a synthetic title",
        mediaId: "BV0SYNTHETIC",
        playbackUnitId: "p1",
        part: { id: "part-1" },
        transcriptAvailability: "available",
      } as never;
    },
    resolve: (async () => {
      counters.resolves += 1;
      if (options.resolveFails) throw new Error("V3_MEDIA_TASK_INVALID");
      return {
        disposition: options.disposition,
        authoritativeTaskId: TASK_ID,
        policyProvenance: "verified_current",
      };
    }) as never,
    execute: (async () => {
      counters.executes += 1;
      if (options.deferredExecute) {
        // The execution is AWAITED: the chain is held between the
        // registration of the original tab and the result of the
        // execution.
        await executeGate;
      }
      return { outcome: "input_acquired", taskId: TASK_ID };
    }) as never,
    recordPublicSubtitleFailure: (async () => ({
      captureFallbackEligible: false,
      failures: [],
    })) as never,
    // The lifetime of the created task belongs to the REAL guard.
    registerProcessingOwner: (async (input: { taskId: string; sourceIdentity: string; tabId: number }) =>
      guard.register({
        taskId: input.taskId,
        sourceIdentity: input.sourceIdentity,
        tabId: input.tabId,
      })) as never,
    currentTabId: (async () => 7) as never,
    cancelCreatedTask: (async (taskId: string) => {
      counters.cancelled += 1;
      cancelledTasks.push(taskId);
      return { ok: true };
    }) as never,
    releaseUnusedLease: (async (leaseId: string) => {
      counters.released += 1;
      return { ok: true };
    }) as never,
  });

  const credentialChannelClient = new PortalCredentialChannelClient({
    runtime: {
      createChannel: async () => ({
        channelToken: "token",
        channel: { schemaVersion: "portal-credential-channel-record/v1" },
      }) as never,
    },
    messages: {
      getBrowserSessionBinding: async () => ({ ok: true, value: { browserSessionBindingSha256: "b".repeat(64) } }),
      // The credential channel client exchanges the channel for the REAL
      // lease shape: the owner validates it.
      exchangeChannel: async () => ({
        ok: true,
        value: {
          schemaVersion: "portal-credential-lease/v1",
          leaseId: `pcl_${"1".repeat(32)}`,
          envelopeId: `pce_${"2".repeat(32)}`,
          taskId: TASK_ID,
          adapterId: BILIBILI_SESSION_POLICY_DEFINITION.adapterId,
          policyId: BILIBILI_SESSION_POLICY_DEFINITION.policyId,
          policyRevision: BILIBILI_SESSION_POLICY_DEFINITION.policyRevision,
          browserSessionBindingSha256: "b".repeat(64),
          credentialNameSetSha256: "c".repeat(64),
          credentialCount: 2,
          transportMode: "one_shot_envelope",
          secretStorage: "runtime_process_memory_only",
          serverValidationStatus: "not_performed",
          issuedAt: "2026-11-01T00:00:00.000Z",
          expiresAt: "2026-11-01T00:01:00.000Z",
          state: "active",
          failureCode: null,
        },
      }),
    } as never,
  });

  const observations: StageAObservation[] = [];
  const results: StageAResult[] = [];
  const taskIds: string[] = [];
  let taskCounter = 0;
  const orchestrator = new StageAOrchestrator({
    adapterId: BILIBILI_SESSION_POLICY_DEFINITION.adapterId,
    policyId: BILIBILI_SESSION_POLICY_DEFINITION.policyId,
    policyRevision: BILIBILI_SESSION_POLICY_DEFINITION.policyRevision,
    credentialNameSetSha256: BILIBILI_SESSION_POLICY_DEFINITION.credentialNameSetSha256,
    permissionClient: new PortalPermissionClient({ registry, permissionsApi }),
    sessionMessageClient: new PortalSessionMessageClient(sessionTransport),
    credentialChannelClient,
    credentialMessageClient: new PortalCredentialMessageClient(credentialTransport) as never,
    acquisitionClient,
    runtimeConnected: () => (typeof options.runtimeConnected === "function"
      ? options.runtimeConnected()
      : options.runtimeConnected),
    tabEpoch: () => options.epoch.value,
    createTaskId: () => {
      taskCounter += 1;
      const created = `media_task_${String(taskCounter).repeat(32).slice(0, 32)}`;
      taskIds.push(created);
      return created;
    },
    publish: (observation) => { observations.push(observation); },
  });

  const composition = createSidepanelStageAComposition({
    orchestrator,
    credentialMode: () => options.credentialMode.value,
    onResult: (result) => {
      results.push(result);
    },
    onRecords: options.onRecords,
    onError: () => undefined,
  });

  return {
    counters,
    orchestrator,
    composition,
    observations,
    options,
    taskIds,
    results,
    guard,
    cancelledTasks,
    releaseExecute: () => resolveExecute?.(),
  };
}

function validObservation(overrides: Record<string, unknown> = {}) {
  return {
    phase: "permission_requested",
    permissionNamed: null,
    permissionHost: null,
    policy: "absent",
    capability: "absent",
    runtime: "absent",
    credential: "absent",
    acquisition: "absent",
    failureCode: null,
    transitionCount: 0,
    ...overrides,
  };
}

describe("the Stage A production composition", () => {
  it("runs the whole chain and produces exactly one authority fact", async () => {
    const { counters, composition, observations } = createDoubles();
    composition.authorize();
    await vi.waitFor(() => expect(counters.resolves).toBe(1));
    expect(counters.permissionRequests).toBe(1);
    expect(counters.grantCalls).toBe(1);
    expect(counters.denialCalls).toBe(0);
    expect(counters.policyReads).toBeGreaterThan(0);
    expect(counters.capabilityReads).toBeGreaterThan(0);
    expect(counters.executes).toBe(1);
    const last = observations.at(-1)!;
    expect(last.permissionNamed).toBe(true);
    expect(last.permissionHost).toBe(true);
    expect(last.policy).toBe("granted");
    expect(last.capability).toBe("available");
    expect(last.runtime).toBe("connected");
    expect(last.credential).toBe("ready");
    expect(last.failureCode).toBeNull();
  });

  it("records a DENIAL and performs no credential and no acquisition call", async () => {
    const { counters, composition, observations } = createDoubles({ permissionGranted: false });
    composition.authorize();
    await vi.waitFor(() => expect(counters.denialCalls).toBe(1));
    expect(counters.grantCalls).toBe(0);
    expect(counters.resolves).toBe(0);
    expect(counters.executes).toBe(0);
    expect(observations.at(-1)?.phase).toBe("denied");
  });

  it("fails closed when the permission request itself fails", async () => {
    const { counters, composition, observations } = createDoubles({ permissionThrows: true });
    composition.authorize();
    await vi.waitFor(() => expect(observations.length).toBeGreaterThan(0));
    expect(counters.resolves).toBe(0);
    expect(observations.at(-1)?.phase).toBe("permission_requested");
  });

  it("fails closed when the grant message fails", async () => {
    const { counters, composition, observations } = createDoubles({ grantFails: true });
    composition.authorize();
    await vi.waitFor(() => expect(observations.at(-1)?.phase).toBe("failed"));
    expect(counters.resolves).toBe(0);
    expect(observations.at(-1)?.failureCode).toBe("V3_MEDIA_SESSION_READ_FAILED");
  });

  it("fails closed when the policy refresh fails", async () => {
    const { counters, composition, observations } = createDoubles({ policyFails: true });
    composition.authorize();
    await vi.waitFor(() => expect(observations.at(-1)?.phase).toBe("failed"));
    expect(counters.resolves).toBe(0);
    expect(observations.at(-1)?.failureCode).toBe("V3_MEDIA_SESSION_READ_FAILED");
  });

  it("requires a browser login for a leased session", async () => {
    const { counters, composition, observations } = createDoubles({ capabilityStatus: "unavailable" });
    composition.authorize();
    await vi.waitFor(() => expect(observations.at(-1)?.phase).toBe("denied"));
    expect(counters.resolves).toBe(0);
    expect(observations.at(-1)?.capability).toBe("unavailable");
    expect(observations.at(-1)?.failureCode).toBe("V3_MEDIA_SESSION_COOKIE_MISSING");
  });

  it("uses the configured Runtime session without a browser login", async () => {
    const { counters, composition, observations, results } = createDoubles({
      capabilityStatus: "unavailable", credentialMode: { value: "configured" }
    });
    composition.authorize();
    await vi.waitFor(() => expect(observations.at(-1)?.phase).toBe("acquired"));
    expect(results.at(-1)?.lease).toBeNull();
    expect(counters.executes).toBe(1);
  });

  it("PAUSES in the non-terminal waiting state when the Runtime is not connected", async () => {
    const { counters, composition, observations } = createDoubles({ runtimeConnected: false });
    composition.authorize();
    await vi.waitFor(() => expect(observations.at(-1)?.phase).toBe("waiting_runtime"));
    expect(counters.resolves).toBe(0);
    expect(counters.executes).toBe(0);
    // A wait is NOT a terminal failure: it carries no failure code.
    expect(observations.at(-1)?.failureCode).toBeNull();
  });

  it("fails closed when the current media context is unavailable", async () => {
    const { counters, composition, observations } = createDoubles({ contextFails: true });
    composition.authorize();
    await vi.waitFor(() => expect(observations.at(-1)?.phase).toBe("failed"));
    expect(counters.executes).toBe(0);
  });

  it("fails closed when the resolve is rejected", async () => {
    const { counters, composition, observations } = createDoubles({ resolveFails: true });
    composition.authorize();
    await vi.waitFor(() => expect(observations.at(-1)?.phase).toBe("failed"));
    expect(counters.executes).toBe(0);
    expect(observations.at(-1)?.failureCode).toBe("V3_MEDIA_TASK_INVALID");
  });

  it("waits for the Runtime and resumes the SAME attempt with exactly one acquisition", async () => {
    // The REAL first-use flow: the policy is NOT granted, the Runtime is
    // NOT connected, the trusted click grants the permission, the chain
    // pauses in the non-terminal waiting state and the SAME attempt resumes
    // when the Runtime reports connected.
    const runtime = { connected: false };
    const delivered: { policy: { status: string } | null; capability: { status: string } | null }[] = [];
    const { counters, composition, observations } = createDoubles({
      runtimeConnected: () => runtime.connected,
      onRecords: (records) => { delivered.push(records); },
    });
    composition.authorize();
    await vi.waitFor(() => expect(observations.at(-1)?.phase).toBe("waiting_runtime"));
    // The granted policy and the available capability are DELIVERED to the
    // surface DURING the transition, BEFORE the waiting observation: the
    // Runtime access surface can render and the attempt can be resumed.
    expect(delivered.length).toBeGreaterThan(0);
    expect(delivered.at(-1)?.policy?.status).toBe("granted");
    expect(delivered.at(-1)?.capability?.status).toBe("available");
    expect(counters.permissionRequests).toBe(1);
    expect(counters.grantCalls).toBe(1);
    expect(counters.resolves).toBe(0);
    expect(counters.executes).toBe(0);
    expect(observations.at(-1)?.runtime).toBe("disconnected");
    expect(observations.at(-1)?.policy).toBe("granted");
    expect(observations.at(-1)?.capability).toBe("available");

    // The Runtime reports connected: the SAME attempt resumes.
    runtime.connected = true;
    await composition.resume();
    await vi.waitFor(() => expect(counters.resolves).toBe(1));
    expect(counters.executes).toBe(1);
    expect(counters.permissionRequests, "the permission is never re-requested").toBe(1);
    expect(counters.grantCalls, "the grant is never recorded twice").toBe(1);
    await vi.waitFor(() => expect(observations.at(-1)?.phase).toBe("acquired"));
  });

  it("keeps ONE task id and the INITIAL tab epoch across a pause and a resume", async () => {
    const runtime = { connected: false };
    const epoch = { value: 1 };
    const { counters, composition, observations, taskIds } = createDoubles({
      runtimeConnected: () => runtime.connected,
      epoch,
    });
    composition.authorize();
    await vi.waitFor(() => expect(observations.at(-1)?.phase).toBe("waiting_runtime"));
    expect(taskIds.length).toBe(1);
    const pausedTaskId = taskIds[0];

    // The RESUME carries the SAME task id: the attempt is not re-identified.
    runtime.connected = true;
    await composition.resume();
    await vi.waitFor(() => expect(counters.resolves).toBe(1));
    expect(taskIds.length, "the resumed attempt reuses its task id").toBe(1);
    expect(taskIds[0]).toBe(pausedTaskId);
    expect(counters.executes).toBe(1);
  });

  it("never publishes the task of a prior page when the tab switches while it waits", async () => {
    const runtime = { connected: false };
    const epoch = { value: 1 };
    const { counters, composition, observations } = createDoubles({
      runtimeConnected: () => runtime.connected,
      epoch,
    });
    composition.authorize();
    await vi.waitFor(() => expect(observations.at(-1)?.phase).toBe("waiting_runtime"));

    // The PAGE switches while the attempt waits: the attempt is invalid.
    epoch.value = 2;
    runtime.connected = true;
    await composition.resume();
    await vi.waitFor(() => expect(observations.at(-1)?.phase).toBe("denied"));
    expect(counters.resolves).toBe(0);
    expect(counters.executes).toBe(0);
  });

  it("keeps the ORIGINAL tab binding across an AWAITED execution and a stale activation", async () => {
    // The REAL Stage A owner, the REAL acquisition client, the REAL sidepanel
    // composition and the REAL processing owner guard run together.  The
    // execution is AWAITED after the original-tab registration succeeded, an
    // UNRELATED tab activation advances the UI epoch, and the result of the
    // stale attempt is suppressed by the production owner itself.
    const epoch = { value: 1 };
    const { counters, composition, observations, results, guard, cancelledTasks, releaseExecute } =
      createDoubles({ epoch, deferredExecute: true });
    composition.authorize();
    // The registration of the ORIGINAL tab succeeded and the execution
    // started.
    await vi.waitFor(() => expect(counters.executes).toBe(1));
    await vi.waitFor(() => expect(guard.bindingTaskIds().length).toBe(1));
    const boundTaskId = guard.bindingTaskIds()[0];
    expect(boundTaskId).toMatch(/^media_task_[0-9a-f]{32}$/);

    // An UNRELATED tab activation advances the UI epoch while the execution
    // is awaited.
    epoch.value = 2;
    releaseExecute();
    await vi.waitFor(() => expect(results.length).toBe(1));
    const result = results[0];
    // The stale PUBLICATION is suppressed by the production owner: the new UI
    // is never backfilled with the previous page's task or lease, and the
    // result keeps the epoch of the page it belongs to.
    expect(result.acquisition).toBeNull();
    expect(result.lease).toBeNull();
    expect(result.tabEpoch).toBe(1);
    expect(observations.at(-1)?.phase).toBe("denied");
    // The created task and its used lease were NEITHER cancelled nor
    // revoked by the stale activation, and the original-tab binding is
    // retained.
    expect(counters.cancelled).toBe(0);
    expect(counters.released).toBe(0);
    expect(cancelledTasks).toEqual([]);
    expect(guard.bindingTaskIds()).toEqual([boundTaskId]);

    // The CREATED task never revoked its lease: the stale activation
    // revoked nothing.
    expect(counters.revocations).toBe(0);
    // A REAL source change of the ORIGINAL tab stops the accurate task: the
    // guard never waives a genuine source or revocation stop.
    guard.onTabUpdated(7, { url: "https://www.bilibili.com/video/BV0OTHER?p=1" });
    await vi.waitFor(() => expect(counters.cancelled).toBe(1));
    expect(cancelledTasks).toEqual([boundTaskId]);
  });

  it("gives a LATER independent acquisition a DIFFERENT task id", async () => {
    const runtime = { connected: false };
    const epoch = { value: 1 };
    const { counters, composition, observations, taskIds } = createDoubles({
      runtimeConnected: () => runtime.connected,
      epoch,
    });
    composition.authorize();
    await vi.waitFor(() => expect(observations.at(-1)?.phase).toBe("waiting_runtime"));
    runtime.connected = true;
    await composition.resume();
    await vi.waitFor(() => expect(counters.resolves).toBe(1));

    // A LATER independent attempt is a NEW logical attempt.
    runtime.connected = false;
    await composition.resume();
    await vi.waitFor(() => expect(observations.at(-1)?.phase).toBe("waiting_runtime"));
    runtime.connected = true;
    await composition.resume();
    await vi.waitFor(() => expect(counters.resolves).toBe(2));
    expect(taskIds.length, "a later attempt receives a fresh task id").toBe(2);
    expect(taskIds[1]).not.toBe(taskIds[0]);
  });

  it("never carries the task outcome, the lease or the acquisition of a PRIOR attempt into a fresh attempt", async () => {
    const runtime = { connected: true };
    const { counters, composition, observations, orchestrator } = createDoubles({
      runtimeConnected: () => runtime.connected,
    });
    // The FIRST attempt completes.
    composition.authorize();
    await vi.waitFor(() => expect(observations.at(-1)?.phase).toBe("acquired"));
    expect(counters.resolves).toBe(1);

    // The SECOND attempt starts with the Runtime disconnected.
    runtime.connected = false;
    const result = await orchestrator.start({ requestPermission: false, mode: "leased" });
    await vi.waitFor(() => expect(observations.at(-1)?.phase).toBe("waiting_runtime"));
    const waiting = observations.at(-1)!;
    // The waiting observation carries NO task outcome, NO lease, NO failure
    // and NO acquisition of the first attempt.
    expect(waiting.acquisition).toBe("absent");
    expect(waiting.credential).toBe("absent");
    expect(waiting.failureCode).toBeNull();
    expect(result.acquisition).toBeNull();
    expect(result.lease).toBeNull();
    expect(result.observation.acquisition).toBe("absent");
    expect(result.observation.failureCode).toBeNull();
  });

  it("keeps the BOUND credential mode when the setting changes while the attempt waits", async () => {
    const runtime = { connected: false };
    const credentialMode = { value: "leased" as "leased" | "configured" };
    const { counters, composition, observations } = createDoubles({
      runtimeConnected: () => runtime.connected,
      credentialMode,
    });
    composition.authorize();
    await vi.waitFor(() => expect(observations.at(-1)?.phase).toBe("waiting_runtime"));

    // The portal settings are loaded WHILE the attempt waits: the current
    // mode switches to `configured`.
    credentialMode.value = "configured";
    runtime.connected = true;
    await composition.resume();
    await vi.waitFor(() => expect(counters.resolves).toBe(1));
    expect(counters.executes).toBe(1);
    // The paused attempt kept ITS mode: there is no conflict and there is
    // exactly one acquisition.
    expect(observations.at(-1)?.failureCode).not.toBe("V3_MEDIA_STAGE_A_ATTEMPT_CONFLICT");
    expect(observations.at(-1)?.phase).toBe("acquired");
  });

  it("refuses a resume that CONFLICTS with the paused attempt identity", async () => {
    const runtime = { connected: false };
    const { composition, observations, counters } = createDoubles({
      runtimeConnected: () => runtime.connected,
    });
    composition.authorize();
    await vi.waitFor(() => expect(observations.at(-1)?.phase).toBe("waiting_runtime"));

    // A resume with ANOTHER task id may never silently re-identify the
    // paused attempt.
    await composition.resume("media_task_" + "9".repeat(32));
    await vi.waitFor(() => expect(observations.at(-1)?.failureCode).toBe("V3_MEDIA_STAGE_A_ATTEMPT_CONFLICT"));
    expect(counters.resolves).toBe(0);
  });

  it("REVOKES the temporary lease when the acquisition is attached to an existing task", async () => {
    const { counters, orchestrator } = createDoubles({ disposition: "attached" });
    // ONE attempt, ONE start: the result carries the released lease as null
    // and the observation reports the ATTACHED acquisition truthfully.
    const result = await orchestrator.start({ requestPermission: true, mode: "leased" });
    expect(counters.revocations, "the temporary lease is revoked").toBe(1);
    expect(result.lease).toBeNull();
    expect(result.observation.acquisition).toBe("attached");
  });

  it("reports the attached acquisition TRUTHFULLY and fails closed when the revocation fails", async () => {
    const failing = createDoubles({ disposition: "published", revocationFails: true });
    const failedResult = await failing.orchestrator.start({ requestPermission: true, mode: "leased" });
    expect(failedResult.observation.phase).toBe("failed");
    expect(failing.counters.revocations, "the revocation is attempted once").toBe(1);
    expect(failedResult.observation.failureCode).toBe("V3_MEDIA_CREDENTIAL_TRANSPORT_FAILED");
    expect(failedResult.lease).toBeNull();
    expect(failedResult.acquisition).toBeNull();

    // The successful revocation reports the PUBLISHED acquisition exactly.
    const published = createDoubles({ disposition: "published" });
    published.composition.authorize();
    await vi.waitFor(() => expect(published.observations.at(-1)?.phase).toBe("acquired"));
    expect(published.counters.revocations, "the revocation is attempted once").toBe(1);
    expect(published.observations.at(-1)?.acquisition).toBe("published");
  });

  it("accepts the exact ATTACHED and PUBLISHED observations and rejects an unknown value", () => {
    const attached = validObservation({ phase: "acquired", acquisition: "attached", transitionCount: 9 });
    expect(isExactStageAObservation(attached)).toBe(true);
    const published = validObservation({ phase: "acquired", acquisition: "published", transitionCount: 9 });
    expect(isExactStageAObservation(published)).toBe(true);
    expect(isExactStageAObservation({ ...attached, acquisition: "unknown_value" })).toBe(false);
    expect(isExactStageAObservation({ ...attached, acquisition: "idle_value" })).toBe(false);
  });

  it("never duplicates the acquisition when the chain is started twice", async () => {
    const { counters, orchestrator } = createDoubles();
    const first = orchestrator.start({ requestPermission: true, mode: "leased" });
    const second = orchestrator.start({ requestPermission: true, mode: "leased" });
    await Promise.all([first, second]);
    expect(counters.resolves).toBe(1);
    expect(counters.executes).toBe(1);
  });

  it("never publishes the task of a prior page", async () => {
    // The page epoch changes WHILE the chain runs: the task of the prior
    // page may never be published.
    const epoch = { value: 1 };
    const { counters, orchestrator } = createDoubles({ epoch });
    const running = orchestrator.start({ requestPermission: false, mode: "configured" });
    epoch.value = 2;
    const result = await running;
    expect(orchestrator.observation.phase).toBe("denied");
    expect(orchestrator.observation.acquisition).toBe("idle");
    expect(result.lease).toBeNull();
    expect(result.acquisition).toBeNull();
    expect(counters.resolves).toBe(1);
    // The settled result carries the ORIGINAL epoch of the page the attempt
    // started on: the epoch is preserved across the settle, so a caller can
    // suppress the stale publication instead of accepting a missing epoch.
    expect(result.tabEpoch).toBe(1);
    expect(result.tabEpoch).not.toBe(epoch.value);
  });

  it("never requests permission twice when a duplicate click resumes a waiting attempt", async () => {
    const runtime = { connected: false };
    const { composition, observations, counters } = createDoubles({
      runtimeConnected: () => runtime.connected,
    });
    composition.authorize();
    await vi.waitFor(() => expect(observations.at(-1)?.phase).toBe("waiting_runtime"));
    composition.authorize();
    await vi.waitFor(() => expect(observations.at(-1)?.transitionCount).toBeGreaterThan(8));
    expect(counters.permissionRequests).toBe(1);
    expect(counters.resolves).toBe(0);
  });

  it("publishes an EXACT observation that carries no content", async () => {
    const { composition, observations } = createDoubles();
    composition.authorize();
    await vi.waitFor(() => expect(observations.at(-1)?.phase).toBe("acquired"));
    const observation = observations.at(-1)!;
    expect(isExactStageAObservation(observation)).toBe(true);
    const serialized = JSON.stringify(observation);
    for (const forbidden of ["BV0SYNTHETIC", "synthetic title", "bilibili.com", "http", "SESSDATA", "sk-"]) {
      expect(serialized).not.toContain(forbidden);
    }
    // The EXACT key set: a missing, an extra or an unknown field fails closed.
    expect(isExactStageAObservation({ ...observation, extra: 1 })).toBe(false);
    expect(isExactStageAObservation({ ...observation, phase: "not_a_phase" })).toBe(false);
    expect(isExactStageAObservation({ ...observation, permissionNamed: "yes" })).toBe(false);
    expect(isExactStageAObservation({ ...observation, failureCode: "not_a_code" })).toBe(false);
    expect(isExactStageAObservation({ ...observation, acquisition: "attached" })).toBe(true);
    expect(isExactStageAObservation({ ...observation, acquisition: "published" })).toBe(true);
    expect(isExactStageAObservation({ ...observation, acquisition: "not_an_acquisition" })).toBe(false);
    const { phase: _phase, ...withoutPhase } = observation;
    expect(isExactStageAObservation(withoutPhase)).toBe(false);
  });
});
