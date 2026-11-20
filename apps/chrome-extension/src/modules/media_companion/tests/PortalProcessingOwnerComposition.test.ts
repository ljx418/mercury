import { describe, expect, it } from "vitest";
import { MediaAcquisitionClient, mediaSourceIdentity } from "../acquisition";
import { createPortalProcessingOwnerClient } from "../createPortalProcessingOwnerClient";
import { MEDIA_PROCESSING_OWNER_MESSAGE_TYPE, PortalProcessingOwnerGuard } from "../PortalProcessingOwnerGuard";
import type { MediaPageContext } from "../contracts";
import type { PortalCredentialLease } from "../session";

const TASK_ID = `media_task_${"1".repeat(32)}`;
const TAB_URL = "https://www.bilibili.com/video/BV11owned?p=1";

const context: MediaPageContext = {
  platform: "bilibili",
  adapterId: "bilibili",
  adapterRevision: 1,
  canonicalUrl: TAB_URL,
  mediaId: "BV11owned",
  playbackUnitId: "41828944992",
  part: { id: "1", index: 1, count: 1, label: null },
  title: "owned page",
  author: "author",
  durationSeconds: 30,
  currentTimeSeconds: 0,
  transcriptAvailability: "unavailable",
  observedAt: "2026-11-08T00:00:00Z"
};

const lease = {
  schemaVersion: "portal-credential-lease/v1",
  leaseId: "pcl_" + "1".repeat(32),
  envelopeId: "pce_" + "2".repeat(32),
  taskId: TASK_ID,
  adapterId: "bilibili",
  policyId: "bilibili-media-consent/v1",
  policyRevision: 2,
  browserSessionBindingSha256: "4".repeat(64),
  credentialNameSetSha256: "5".repeat(64),
  credentialCount: 1,
  transportMode: "one_shot_envelope",
  secretStorage: "runtime_process_memory_only",
  serverValidationStatus: "not_performed",
  issuedAt: "2026-11-08T00:00:00Z",
  expiresAt: "2026-11-08T00:01:00Z",
  state: "active",
  failureCode: null
} as PortalCredentialLease;

function resolved(disposition: "created" | "attached") {
  return {
    disposition,
    authoritativeTaskId: TASK_ID,
    task: {
      schemaVersion: "media-acquisition-task/v1" as const,
      taskId: TASK_ID,
      sourceIdentity: mediaSourceIdentity(context),
      adapterId: "bilibili",
      mediaId: context.mediaId,
      playbackUnitId: context.playbackUnitId,
      partId: "1",
      state: "created" as const,
      consentPolicyId: lease.policyId,
      consentPolicyRevision: 2,
      failureCode: null
    },
    policyProvenance: "verified_current" as const
  };
}

type ClientHarness = {
  client: MediaAcquisitionClient;
  calls: string[];
  cancelled: string[];
  released: string[];
  executed: boolean;
};

function executed() {
  return {
    task: resolved("created").task,
    outcome: "input_acquired" as const,
    input: null,
    failures: []
  };
}

describe("the processing owner composition", () => {
  it("registers a newly created task BEFORE it executes", async () => {
    const order: string[] = [];
    const client = new MediaAcquisitionClient({
      async collectCurrentContext() {
        return context;
      },
      async resolve() {
        order.push("resolve");
        return resolved("created");
      },
      async execute() {
        order.push("execute");
        return executed();
      },
      async recordPublicSubtitleFailure() {
        throw new Error("not used");
      },
      async registerProcessingOwner(input) {
        order.push(`register:${input.taskId}:${input.tabId}`);
        expect(input.sourceIdentity).toBe(mediaSourceIdentity(context));
        return true;
      },
      async currentTabId() {
        return 7;
      }
    });
    const result = await client.start(lease, { policyId: lease.policyId, policyRevision: 2 });
    expect(result.disposition).toBe("created");
    expect(order).toEqual(["resolve", `register:${TASK_ID}:7`, "execute"]);
  });

  it("never executes a task whose lifetime registration was refused", async () => {
    let executed_ = false;
    const client = new MediaAcquisitionClient({
      async collectCurrentContext() {
        return context;
      },
      async resolve() {
        return resolved("created");
      },
      async execute() {
        executed_ = true;
        return executed();
      },
      async recordPublicSubtitleFailure() {
        throw new Error("not used");
      },
      async registerProcessingOwner() {
        return false;
      },
      async currentTabId() {
        return 7;
      }
    });
    await expect(
      client.start(lease, { policyId: lease.policyId, policyRevision: 2 })
    ).rejects.toThrow("V3_MEDIA_PROCESSING_OWNER_REFUSED");
    expect(executed_).toBe(false);
  });

  it("does not register an attached or published task", async () => {
    let registered = false;
    const client = new MediaAcquisitionClient({
      async collectCurrentContext() {
        return context;
      },
      async resolve() {
        return resolved("attached");
      },
      async execute() {
        throw new Error("an attached task must not execute");
      },
      async recordPublicSubtitleFailure() {
        throw new Error("not used");
      },
      async registerProcessingOwner() {
        registered = true;
        return true;
      },
      async currentTabId() {
        return 7;
      }
    });
    const result = await client.start(lease, { policyId: lease.policyId, policyRevision: 2 });
    expect(result.disposition).toBe("attached");
    expect(registered).toBe(false);
  });

  it("refuses to register without an actual tab", async () => {
    const client = new MediaAcquisitionClient({
      async collectCurrentContext() {
        return context;
      },
      async resolve() {
        return resolved("created");
      },
      async execute() {
        throw new Error("not used");
      },
      async recordPublicSubtitleFailure() {
        throw new Error("not used");
      },
      async registerProcessingOwner() {
        return true;
      },
      async currentTabId() {
        return null;
      }
    });
    await expect(
      client.start(lease, { policyId: lease.policyId, policyRevision: 2 })
    ).rejects.toThrow("V3_MEDIA_PROCESSING_OWNER_IDENTITY_INCOMPLETE");
  });

  it("speaks the frozen lifetime message to the Background owner", async () => {
    const messages: unknown[] = [];
    const client = createPortalProcessingOwnerClient(async (message) => {
      messages.push(message);
      return { ok: true };
    });
    await expect(client.register({
      taskId: TASK_ID,
      sourceIdentity: "portal:bilibili:BV11owned:41828944992:p1",
      tabId: 7
    })).resolves.toBe(true);
    await expect(client.complete(TASK_ID)).resolves.toBe(true);
    expect(messages).toEqual([
      {
        type: MEDIA_PROCESSING_OWNER_MESSAGE_TYPE,
        command: "register",
        taskId: TASK_ID,
        sourceIdentity: "portal:bilibili:BV11owned:41828944992:p1",
        tabId: 7
      },
      {
        type: MEDIA_PROCESSING_OWNER_MESSAGE_TYPE,
        command: "complete",
        taskId: TASK_ID
      }
    ]);
  });

  it("cancels the task THIS attempt created and releases its unused lease", async () => {
    const cancelled: string[] = [];
    const released: string[] = [];
    let didExecute = false;
    const client = new MediaAcquisitionClient({
      async collectCurrentContext() {
        return context;
      },
      async resolve() {
        return resolved("created");
      },
      async execute() {
        didExecute = true;
        return executed();
      },
      async recordPublicSubtitleFailure() {
        throw new Error("not used");
      },
      async registerProcessingOwner() {
        return false;
      },
      async currentTabId() {
        return 7;
      },
      async cancelCreatedTask(taskId) {
        cancelled.push(taskId);
        return { ok: true };
      },
      async releaseUnusedLease(leaseId) {
        released.push(leaseId);
        return { ok: true };
      }
    });
    await expect(
      client.start(lease, { policyId: lease.policyId, policyRevision: 2 })
    ).rejects.toThrow("V3_MEDIA_PROCESSING_OWNER_REFUSED");
    expect(didExecute).toBe(false);
    // The created task is cancelled through the existing projection
    // cancellation owner and its UNUSED lease is released.
    expect(cancelled).toEqual([TASK_ID]);
    expect(released).toEqual([lease.leaseId]);
  });

  it("never registers, cancels or releases an ATTACHED task", async () => {
    const cancelled: string[] = [];
    const released: string[] = [];
    let registered = false;
    const client = new MediaAcquisitionClient({
      async collectCurrentContext() {
        return context;
      },
      async resolve() {
        return resolved("attached");
      },
      async execute() {
        throw new Error("an attached task must not execute");
      },
      async recordPublicSubtitleFailure() {
        throw new Error("not used");
      },
      async registerProcessingOwner() {
        registered = true;
        return false;
      },
      async currentTabId() {
        return 7;
      },
      async cancelCreatedTask(taskId) {
        cancelled.push(taskId);
        return { ok: true };
      },
      async releaseUnusedLease(leaseId) {
        released.push(leaseId);
        return { ok: true };
      }
    });
    const result = await client.start(lease, { policyId: lease.policyId, policyRevision: 2 });
    // An attached task belongs to an EXISTING task: it is never registered,
    // never cancelled and its lease is never released here.
    expect(result.disposition).toBe("attached");
    expect(registered).toBe(false);
    expect(cancelled).toEqual([]);
    expect(released).toEqual([]);
  });

  it("makes a failed cleanup VISIBLE", async () => {
    const client = new MediaAcquisitionClient({
      async collectCurrentContext() {
        return context;
      },
      async resolve() {
        return resolved("created");
      },
      async execute() {
        throw new Error("not used");
      },
      async recordPublicSubtitleFailure() {
        throw new Error("not used");
      },
      async registerProcessingOwner() {
        return false;
      },
      async currentTabId() {
        return 7;
      },
      async cancelCreatedTask() {
        throw new Error("the projection cancellation failed");
      },
      async releaseUnusedLease() {
        throw new Error("the lease release failed");
      }
    });
    await expect(
      client.start(lease, { policyId: lease.policyId, policyRevision: 2 })
    ).rejects.toThrow("V3_MEDIA_PROCESSING_OWNER_CLEANUP_FAILED");
  });

  it("makes a RESOLVED false release visible", async () => {
    // An EXPLICIT false is not a throw: the release REFUSED and the
    // cancellation SUCCEEDED.  The refusal is still a visible cleanup
    // failure, and the preceding cancel throw never masks this branch.
    const cancelled: string[] = [];
    const released: string[] = [];
    let didExecute = false;
    const client = new MediaAcquisitionClient({
      async collectCurrentContext() {
        return context;
      },
      async resolve() {
        return resolved("created");
      },
      async execute() {
        didExecute = true;
        return executed();
      },
      async recordPublicSubtitleFailure() {
        throw new Error("not used");
      },
      async registerProcessingOwner() {
        return false;
      },
      async currentTabId() {
        return 7;
      },
      async cancelCreatedTask(taskId) {
        cancelled.push(taskId);
        return { ok: true };
      },
      async releaseUnusedLease(leaseId) {
        released.push(leaseId);
        return false;
      }
    });
    await expect(
      client.start(lease, { policyId: lease.policyId, policyRevision: 2 })
    ).rejects.toThrow("V3_MEDIA_PROCESSING_OWNER_CLEANUP_FAILED");
    // The EXACT created task was cancelled and the EXACT unused lease was
    // released, and the task NEVER executed.
    expect(cancelled).toEqual([TASK_ID]);
    expect(released).toEqual([lease.leaseId]);
    expect(didExecute).toBe(false);
  });

  it("reports a refused registration to the caller", async () => {
    const client = createPortalProcessingOwnerClient(async () => ({ ok: false }));
    await expect(client.register({
      taskId: TASK_ID,
      sourceIdentity: "portal:bilibili:BV11owned:41828944992:p1",
      tabId: 7
    })).resolves.toBe(false);
  });

  it("keeps a created task bound to its ORIGINAL tab when the user switches away", async () => {
    // The AWAIT-EXECUTE window: the task is created and registered with the
    // ORIGINAL tab, and the user activates another tab before the execution
    // returns.  The created task survives: its consumed authority is not
    // revoked by a UI staleness that the guard itself ignores.
    const registered: { taskId: string; tabId: number }[] = [];
    let tabId = 7;
    const client = new MediaAcquisitionClient({
      async collectCurrentContext() {
        return context;
      },
      async resolve() {
        return resolved("created");
      },
      async execute() {
        // The user switched to another tab while the execution was awaited.
        tabId = 9;
        return executed();
      },
      async recordPublicSubtitleFailure() {
        throw new Error("not used");
      },
      async registerProcessingOwner(input) {
        registered.push({ taskId: input.taskId, tabId: input.tabId });
        return true;
      },
      async currentTabId() {
        return tabId;
      }
    });
    const result = await client.start(lease, { policyId: lease.policyId, policyRevision: 2 });
    expect(result.disposition).toBe("created");
    // The registration used the ORIGINAL tab of the page context.
    expect(registered).toEqual([{ taskId: TASK_ID, tabId: 7 }]);
  });

  it("cancels the local work through the authenticated owner when the tab closes", async () => {
    const cancelled: string[] = [];
    const guard = new PortalProcessingOwnerGuard({
      async resolveTab(tabId) {
        return { id: tabId, url: TAB_URL };
      },
      async verifyRuntimeTask(taskId) {
        return taskId === TASK_ID;
      },
      async cancelTask(taskId) {
        cancelled.push(taskId);
        return { ok: true };
      },
      async verifyTerminalEvidence() {
        return true;
      },
      tabEventEpoch() {
        return 0;
      }
    });
    await expect(guard.register({
      taskId: TASK_ID,
      sourceIdentity: "portal:bilibili:BV11owned:41828944992:p1",
      tabId: 7
    })).resolves.toBe(true);
    guard.onTabRemoved(7);
    expect(cancelled).toEqual([TASK_ID]);
  });
});
