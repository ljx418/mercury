import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MediaJumpbackController } from "../product/MediaJumpbackController";
import { displaySeekTargetSha256, type MediaDisplayBinding } from "../product/mediaDisplayTarget";
import { getMediaDisplayWorkspace, type MediaDisplayWorkspace } from "../../../runtimeClient";

vi.mock("../../../runtimeClient", () => ({ getMediaDisplayWorkspace: vi.fn() }));

const SOURCE = "portal:bilibili:BV1ZpYd66ELP:41828944992:p1";
const TOKEN = "a".repeat(32);
const OBSERVATION = { observeSeek: true, seekToken: TOKEN };

const BINDING: MediaDisplayBinding = {
  taskId: "media_task_" + "1".repeat(32),
  taskRevision: 1,
  sourceIdentity: SOURCE,
  sourceBindingId: "00000000-0000-4000-8000-0000000000aa",
  sourceMediaSha256: "1".repeat(64),
  dependencyGeneration: "depgen_" + "c".repeat(64),
  semanticGenerationId: "00000000-0000-4000-8000-0000000000bb",
  evidenceCatalogSha256: "6".repeat(64),
  derivativeSha256: "2".repeat(64),
  providerReceiptSha256: "3".repeat(64),
  authorityEpoch: 1
};

const IDENTITY = {
  binding: BINDING,
  displayGenerationId: "11111111-2222-4333-8444-555555555555",
  manifestSha256: "8".repeat(64),
  chapterId: "chapter_" + "2".repeat(16),
  frameId: "00000000-0000-4000-8000-0000000000aa"
};

function currentWorkspace(identity = IDENTITY): MediaDisplayWorkspace {
  return {
    schemaVersion: "navia-media-workspace/v2",
    semanticState: "current",
    binding: structuredClone(identity.binding),
    semanticProjection: {},
    display: {
      state: "committed",
      operationId: "00000000-0000-4000-8000-0000000000bb",
      generationId: identity.displayGenerationId,
      manifestSha256: identity.manifestSha256,
    },
  };
}

function stubDisplayPortal(onMessage?: (type: string) => void) {
  stubPortal((message) => {
    onMessage?.(message.type);
    if (message.type === "navia.media.collectPageContext") return { ok: true, value: {
      mediaId: "BV1ZpYd66ELP", playbackUnitId: "41828944992", part: { index: 1 }, durationSeconds: 792,
    } };
    return playbackReply(message);
  });
}

function playbackReply(message: { type: string }, currentTimeSeconds = 0.7) {
  return { ok: true, value: {
    currentTimeSeconds, durationSeconds: 792, paused: true, observedAt: "2026-10-08T00:00:00Z",
    ...(message.type === "navia.media.seek" ? { seekToken: TOKEN } : {}),
  } };
}

function stubPortal(sendMessage: (message: { type: string }) => unknown) {
  vi.stubGlobal("chrome", {
    tabs: {
      query: vi.fn(async () => [{ id: 7, url: "https://www.bilibili.com/video/BV1ZpYd66ELP" }]),
      sendMessage: vi.fn(async (_tabId: number, message: { type: string }) => sendMessage(message))
    }
  });
}

beforeEach(() => {
  vi.mocked(getMediaDisplayWorkspace).mockReset();
  vi.mocked(getMediaDisplayWorkspace).mockImplementation(async () => currentWorkspace());
});
afterEach(() => vi.unstubAllGlobals());

describe("MediaJumpbackController", () => {
  it("validates identity, seeks through the portal bridge, and independently reads back", async () => {
    const sendMessage = vi.fn(async (_tabId: number, message: { type: string }) => {
      if (message.type === "navia.media.collectPageContext") return { ok: true, value: {
        mediaId: "BV1ZpYd66ELP", playbackUnitId: "41828944992", part: { index: 1 }, durationSeconds: 792,
      } };
      if (message.type === "navia.media.seek") return playbackReply(message, 30);
      return { ok: true, value: { currentTimeSeconds: 30.12, durationSeconds: 792, paused: false, observedAt: "2026-10-08T00:00:01Z" } };
    });
    vi.stubGlobal("chrome", { tabs: { query: vi.fn(async () => [{ id: 7, url: "https://www.bilibili.com/video/BV1ZpYd66ELP" }]), sendMessage } });

    const receipt = await new MediaJumpbackController().seek(SOURCE, 30_000, "outline");

    expect(receipt).toMatchObject({ outcome: "located", requestedMs: 30_000, observedMs: 30_120, deltaMs: 120, pageIdentityMatched: true });
    expect(sendMessage).toHaveBeenCalledTimes(3);
    expect(sendMessage).toHaveBeenNthCalledWith(2, 7, { type: "navia.media.seek", seconds: 30, expectedSourceIdentity: SOURCE });
    expect(sendMessage).toHaveBeenNthCalledWith(3, 7, { type: "navia.media.readPlayback", expectedSourceIdentity: SOURCE, ...OBSERVATION });
    expect(JSON.stringify(receipt)).not.toContain(TOKEN);
    expect(getMediaDisplayWorkspace).not.toHaveBeenCalled();
  });

  it("observes delayed player settlement without issuing a second seek", async () => {
    const samples = [0.7, 12, 30.12];
    const sendMessage = vi.fn(async (_tabId: number, message: { type: string }) => {
      if (message.type === "navia.media.collectPageContext") return { ok: true, value: {
        mediaId: "BV1ZpYd66ELP", playbackUnitId: "41828944992", part: { index: 1 }, durationSeconds: 792,
      } };
      if (message.type === "navia.media.seek") return playbackReply(message);
      expect(message).toMatchObject(OBSERVATION);
      const currentTimeSeconds = samples.shift() ?? 30.12;
      return { ok: true, value: {
        currentTimeSeconds, durationSeconds: 792, paused: true,
        observedAt: `2026-10-08T00:00:0${3 - samples.length}Z`,
      } };
    });
    vi.stubGlobal("chrome", { tabs: { query: vi.fn(async () => [{ id: 7,
      url: "https://www.bilibili.com/video/BV1ZpYd66ELP" }]), sendMessage } });

    const receipt = await new MediaJumpbackController().seek(SOURCE, 30_000, "outline");

    expect(receipt).toMatchObject({ outcome: "located", requestedMs: 30_000,
      observedMs: 30_120, deltaMs: 120, pageIdentityMatched: true });
    expect(sendMessage.mock.calls.filter(([, message]) => message.type === "navia.media.seek")).toHaveLength(1);
    expect(sendMessage.mock.calls.filter(([, message]) => message.type === "navia.media.readPlayback")).toHaveLength(3);
  });

  it("keeps the frozen tolerance and returns fallback after the bounded observation window", async () => {
    const sendMessage = vi.fn(async (_tabId: number, message: { type: string }) => {
      if (message.type === "navia.media.collectPageContext") return { ok: true, value: {
        mediaId: "BV1ZpYd66ELP", playbackUnitId: "41828944992", part: { index: 1 }, durationSeconds: 792,
      } };
      return playbackReply(message, 1);
    });
    vi.stubGlobal("chrome", { tabs: { query: vi.fn(async () => [{ id: 7,
      url: "https://www.bilibili.com/video/BV1ZpYd66ELP" }]), sendMessage } });

    const receipt = await new MediaJumpbackController().seek(SOURCE, 30_000, "outline");

    expect(receipt).toMatchObject({ outcome: "fallback", requestedMs: 30_000,
      observedMs: 1_000, deltaMs: 29_000, failureCode: "V3_MEDIA_SEEK_DELTA_EXCEEDED" });
    expect(sendMessage.mock.calls.filter(([, message]) => message.type === "navia.media.seek")).toHaveLength(1);
  });

  it("bounds a hung playback read and cannot accept a located sample after the deadline", async () => {
    const sendMessage = vi.fn(async (_tabId: number, message: { type: string }) => {
      if (message.type === "navia.media.collectPageContext") return { ok: true, value: {
        mediaId: "BV1ZpYd66ELP", playbackUnitId: "41828944992", part: { index: 1 }, durationSeconds: 792,
      } };
      if (message.type === "navia.media.seek") return playbackReply(message);
      return new Promise(resolve => setTimeout(() => resolve({ ok: true, value: {
        currentTimeSeconds: 30.12, durationSeconds: 792, paused: true, observedAt: "2026-10-08T00:00:04Z",
      } }), 3_200));
    });
    vi.stubGlobal("chrome", { tabs: { query: vi.fn(async () => [{ id: 7,
      url: "https://www.bilibili.com/video/BV1ZpYd66ELP" }]), sendMessage } });

    const receipt = await new MediaJumpbackController().seek(SOURCE, 30_000, "outline");

    expect(receipt).toMatchObject({ outcome: "blocked", pageIdentityMatched: true,
      failureCode: "V3_MEDIA_PLAYBACK_UNAVAILABLE" });
    expect(sendMessage.mock.calls.filter(([, message]) => message.type === "navia.media.seek")).toHaveLength(1);
    expect(sendMessage.mock.calls.filter(([, message]) => message.type === "navia.media.readPlayback")).toHaveLength(1);
  });

  it("returns fallback from the last on-time sample when the next playback read hangs", async () => {
    let reads = 0;
    const sendMessage = vi.fn(async (_tabId: number, message: { type: string }) => {
      if (message.type === "navia.media.collectPageContext") return { ok: true, value: {
        mediaId: "BV1ZpYd66ELP", playbackUnitId: "41828944992", part: { index: 1 }, durationSeconds: 792,
      } };
      if (message.type === "navia.media.seek") return playbackReply(message);
      reads += 1;
      if (reads === 1) return { ok: true, value: {
        currentTimeSeconds: 12, durationSeconds: 792, paused: true, observedAt: "2026-10-08T00:00:01Z",
      } };
      return new Promise(resolve => setTimeout(() => resolve({ ok: true, value: {
        currentTimeSeconds: 30.12, durationSeconds: 792, paused: true, observedAt: "2026-10-08T00:00:04Z",
      } }), 3_200));
    });
    vi.stubGlobal("chrome", { tabs: { query: vi.fn(async () => [{ id: 7,
      url: "https://www.bilibili.com/video/BV1ZpYd66ELP" }]), sendMessage } });

    const receipt = await new MediaJumpbackController().seek(SOURCE, 30_000, "outline");

    expect(receipt).toMatchObject({ outcome: "fallback", requestedMs: 30_000,
      observedMs: 12_000, deltaMs: 18_000, observedAt: "2026-10-08T00:00:01Z",
      failureCode: "V3_MEDIA_SEEK_DELTA_EXCEEDED" });
    expect(sendMessage.mock.calls.filter(([, message]) => message.type === "navia.media.seek")).toHaveLength(1);
    expect(sendMessage.mock.calls.filter(([, message]) => message.type === "navia.media.readPlayback")).toHaveLength(2);
  });

  it("blocks a proven continuity refusal at the deadline even with a prior sample", async () => {
    const now = vi.spyOn(Date, "now").mockReturnValue(10_000);
    let reads = 0;
    stubPortal((message) => {
      if (message.type === "navia.media.collectPageContext") return { ok: true, value: {
        mediaId: "BV1ZpYd66ELP", playbackUnitId: "41828944992", part: { index: 1 }, durationSeconds: 792,
      } };
      if (message.type === "navia.media.seek" || ++reads === 1) return playbackReply(message);
      now.mockReturnValue(13_000);
      return { ok: false, failureCode: "V3_MEDIA_PLAYBACK_UNAVAILABLE" };
    });
    try {
      const receipt = await new MediaJumpbackController().seek(SOURCE, 30_000, "outline");
      expect(receipt).toMatchObject({ outcome: "blocked", failureCode: "V3_MEDIA_PLAYBACK_UNAVAILABLE" });
      expect(reads).toBe(2);
      expect(chrome.tabs.sendMessage).toHaveBeenCalledTimes(4);
    } finally {
      now.mockRestore();
    }
  });

  it("blocks a different playback unit before sending seek", async () => {
    const sendMessage = vi.fn(async () => ({ ok: true, value: {
      mediaId: "BV1ZpYd66ELP", playbackUnitId: "different", part: { index: 1 }, durationSeconds: 792,
    } }));
    vi.stubGlobal("chrome", { tabs: { query: vi.fn(async () => [{ id: 7, url: "https://www.bilibili.com/video/BV1ZpYd66ELP" }]), sendMessage } });

    const receipt = await new MediaJumpbackController().seek(SOURCE, 30_000, "evidence_drawer");

    expect(receipt.outcome).toBe("blocked");
    expect(receipt.pageIdentityMatched).toBe(false);
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });
});

describe("the exact display seek", () => {
  it("sends a legal sub-millisecond target with source guards on both v2 player messages", async () => {
    stubDisplayPortal();
    const target = { numerator: "2499", denominator: "2500" };
    const receipt = await new MediaJumpbackController().seekToDisplayTarget(
      SOURCE, target, { startMs: 0, endMs: 1000 }, "frame", IDENTITY
    );
    expect(receipt).toMatchObject({ targetBound: true, commandAccepted: true, observedTimeAvailable: true });
    expect(receipt.targetSha256).toBe(await displaySeekTargetSha256({ ...IDENTITY, seekTarget: target }));
    expect(chrome.tabs.sendMessage).toHaveBeenNthCalledWith(2, 7, {
      type: "navia.media.seek", seconds: 0.9996, expectedSourceIdentity: SOURCE,
    });
    expect(chrome.tabs.sendMessage).toHaveBeenNthCalledWith(3, 7, {
      type: "navia.media.readPlayback", expectedSourceIdentity: SOURCE, ...OBSERVATION,
    });
    expect(JSON.stringify(receipt)).not.toContain(TOKEN);
  });

  it.each([undefined, "not-a-token"])("blocks both commands when their acknowledgement token is %s", async (seekToken) => {
    stubPortal((message) => {
      if (message.type === "navia.media.collectPageContext") return { ok: true, value: {
        mediaId: "BV1ZpYd66ELP", playbackUnitId: "41828944992", part: { index: 1 }, durationSeconds: 792,
      } };
      return { ok: true, value: { ...playbackReply(message).value, seekToken } };
    });
    const controller = new MediaJumpbackController();
    expect(await controller.seek(SOURCE, 700, "chapter")).toMatchObject({
      outcome: "blocked", failureCode: "V3_MEDIA_PLAYBACK_UNAVAILABLE",
    });
    const receipt = await controller.seekToDisplayTarget(
      SOURCE, { numerator: "7", denominator: "10" }, { startMs: 0, endMs: 1000 }, "frame", IDENTITY
    );
    expect(receipt).toMatchObject({
      commandAccepted: false, observedTimeAvailable: false, failureCode: "V3_MEDIA_PLAYBACK_UNAVAILABLE",
    });
    expect(chrome.tabs.sendMessage).toHaveBeenCalledTimes(4);
    expect(chrome.tabs.sendMessage).not.toHaveBeenCalledWith(7, expect.objectContaining({ type: "navia.media.readPlayback" }));
  });

  it.each(["navia.media.seek", "navia.media.readPlayback"])("refuses a source change detected by the %s receiver", async (refusedType) => {
    stubPortal((message) => {
      if (message.type === "navia.media.collectPageContext") return { ok: true, value: {
        mediaId: "BV1ZpYd66ELP", playbackUnitId: "41828944992", part: { index: 1 }, durationSeconds: 792,
      } };
      expect(message).toHaveProperty("expectedSourceIdentity", SOURCE);
      if (message.type === refusedType) return { ok: false, failureCode: "V3_MEDIA_PAGE_IDENTITY_INCOMPLETE" };
      return playbackReply(message);
    });
    const receipt = await new MediaJumpbackController().seekToDisplayTarget(
      SOURCE, { numerator: "7", denominator: "10" }, { startMs: 0, endMs: 1000 }, "frame", IDENTITY
    );
    expect(receipt).toMatchObject({
      targetBound: false, commandAccepted: refusedType === "navia.media.readPlayback", observedTimeAvailable: false,
      observedMs: null, failureCode: "V3_MEDIA_PAGE_IDENTITY_INCOMPLETE",
    });
    expect(receipt).not.toHaveProperty("framePresented");
  });

  it("uses the production workspace reader after portal lookup and again after observation", async () => {
    const order: string[] = [];
    stubDisplayPortal((type) => order.push(type));
    vi.mocked(getMediaDisplayWorkspace).mockImplementation(async (taskId) => {
      expect(taskId).toBe(BINDING.taskId);
      order.push("workspace");
      return currentWorkspace();
    });
    const receipt = await new MediaJumpbackController().seekToDisplayTarget(
      SOURCE, { numerator: "7", denominator: "10" }, { startMs: 0, endMs: 1000 }, "frame", IDENTITY
    );
    expect(receipt).toMatchObject({ targetBound: true, commandAccepted: true, observedTimeAvailable: true });
    expect(order).toEqual([
      "navia.media.collectPageContext", "workspace", "navia.media.seek", "navia.media.readPlayback", "workspace",
    ]);
    expect(getMediaDisplayWorkspace).toHaveBeenCalledTimes(2);
    expect(receipt).not.toHaveProperty("framePresented");
  });

  const headChanges: Array<[string, (workspace: MediaDisplayWorkspace) => MediaDisplayWorkspace | null]> = [
    ["absent workspace", () => null],
    ["missing binding", (workspace) => ({ ...workspace, binding: null })],
    ["legacy semantic head", (workspace) => ({ ...workspace, semanticState: "legacy_readonly" })],
    ["unpublished semantic head", (workspace) => ({ ...workspace, semanticState: "before_publication" })],
    ["wrong schema family", (workspace) => ({ ...workspace, schemaVersion: "old" } as unknown as MediaDisplayWorkspace)],
    ["missing display", (workspace) => ({ ...workspace, display: undefined } as unknown as MediaDisplayWorkspace)],
    ["replaced display generation", (workspace) => ({
      ...workspace, display: { ...workspace.display, generationId: "22222222-2222-4222-8222-222222222222" },
    })],
    ["replaced display manifest", (workspace) => ({
      ...workspace, display: { ...workspace.display, manifestSha256: "9".repeat(64) },
    })],
    ["missing display generation", (workspace) => ({ ...workspace, display: { ...workspace.display, generationId: null } })],
    ["missing display manifest", (workspace) => ({ ...workspace, display: { ...workspace.display, manifestSha256: null } })],
  ];
  for (const state of ["not_requested", "pending", "unavailable", "failed", "cancelled"] as const) {
    headChanges.push([`display ${state}`, (workspace) => ({ ...workspace, display: { ...workspace.display, state } })]);
  }
  for (const field of Object.keys(BINDING) as Array<keyof MediaDisplayBinding>) {
    headChanges.push([`replaced binding ${field}`, (workspace) => {
      const value = workspace.binding![field];
      const replacement = typeof value === "number" ? value + 1
        : field === "taskId" ? `media_task_${"2".repeat(32)}`
        : field === "sourceIdentity" ? SOURCE.replace("41828944992", "999")
        : field === "dependencyGeneration" ? `depgen_${"9".repeat(64)}`
        : field === "sourceBindingId" || field === "semanticGenerationId" ? "22222222-2222-4222-8222-222222222222"
        : "9".repeat(64);
      return { ...workspace, binding: {
        ...workspace.binding!, [field]: replacement,
      } };
    }]);
    headChanges.push([`missing binding ${field}`, (workspace) => {
      const binding: Partial<MediaDisplayBinding> = { ...workspace.binding! };
      delete binding[field];
      return { ...workspace, binding: binding as MediaDisplayBinding };
    }]);
  }

  describe.each(["before command", "after observation"] as const)("current workspace %s", (phase) => {
    it.each(headChanges)("refuses %s without mutating the detached UI identity", async (_name, replace) => {
      let head: MediaDisplayWorkspace | null = currentWorkspace();
      const oldHead = head;
      const identity = structuredClone(IDENTITY);
      const oldIdentity = structuredClone(identity);
      stubDisplayPortal((type) => {
        if (type === (phase === "before command" ? "navia.media.collectPageContext" : "navia.media.readPlayback")) {
          head = replace(currentWorkspace());
        }
      });
      const readWorkspace = vi.fn(async () => head === null ? null : structuredClone(head));
      const receipt = await new MediaJumpbackController(readWorkspace).seekToDisplayTarget(
        SOURCE, { numerator: "7", denominator: "10" }, { startMs: 0, endMs: 1000 }, "frame", identity
      );
      expect(identity).toEqual(oldIdentity);
      expect(oldHead).toEqual(currentWorkspace());
      expect(receipt).toMatchObject({
        targetBound: false, commandAccepted: phase === "after observation", observedTimeAvailable: false,
        observedMs: null, failureCode: "V3_MEDIA_PAGE_IDENTITY_INCOMPLETE",
      });
      expect(readWorkspace).toHaveBeenCalledTimes(phase === "before command" ? 1 : 2);
      const sent = vi.mocked(chrome.tabs.sendMessage).mock.calls.map((call) => call[1] as { type: string });
      expect(sent.filter((message) => message.type === "navia.media.seek")).toHaveLength(phase === "before command" ? 0 : 1);
    });

    it("fails closed when the authoritative reader refuses", async () => {
      stubDisplayPortal();
      let reads = 0;
      const readWorkspace = vi.fn(async () => {
        reads += 1;
        if (reads === (phase === "before command" ? 1 : 2)) throw new Error("Runtime refused current workspace");
        return currentWorkspace();
      });
      const receipt = await new MediaJumpbackController(readWorkspace).seekToDisplayTarget(
        SOURCE, { numerator: "7", denominator: "10" }, { startMs: 0, endMs: 1000 }, "frame", IDENTITY
      );
      expect(receipt).toMatchObject({
        targetBound: false, commandAccepted: phase === "after observation", observedTimeAvailable: false,
        observedMs: null, failureCode: "V3_MEDIA_PAGE_IDENTITY_INCOMPLETE",
      });
    });
  });

  it.each(["current", "replaced", "refused"] as const)("rechecks a %s head even when the playback observation fails", async (headState) => {
    stubPortal((message) => {
      if (message.type === "navia.media.collectPageContext") return { ok: true, value: {
        mediaId: "BV1ZpYd66ELP", playbackUnitId: "41828944992", part: { index: 1 }, durationSeconds: 792,
      } };
      if (message.type === "navia.media.readPlayback") return { ok: false, failureCode: "V3_MEDIA_PLAYBACK_UNAVAILABLE" };
      return playbackReply(message);
    });
    let reads = 0;
    const readWorkspace = vi.fn(async () => {
      reads += 1;
      if (reads === 2 && headState === "refused") throw new Error("Runtime refused workspace");
      return reads === 2 && headState === "replaced" ? null : currentWorkspace();
    });
    const receipt = await new MediaJumpbackController(readWorkspace).seekToDisplayTarget(
      SOURCE, { numerator: "7", denominator: "10" }, { startMs: 0, endMs: 1000 }, "frame", IDENTITY
    );
    expect(readWorkspace).toHaveBeenCalledTimes(2);
    expect(receipt).toMatchObject({
      commandAccepted: true, targetBound: headState === "current", observedTimeAvailable: false, observedMs: null,
      failureCode: headState === "current" ? "V3_MEDIA_PLAYBACK_UNAVAILABLE" : "V3_MEDIA_PAGE_IDENTITY_INCOMPLETE",
    });
  });

  it("refuses a binding for another source before looking up or commanding a player", async () => {
    stubPortal(() => { throw new Error("the bridge must not be entered"); });
    const receipt = await new MediaJumpbackController().seekToDisplayTarget(
      SOURCE, { numerator: "7", denominator: "10" }, { startMs: 0, endMs: 1000 }, "frame",
      { ...IDENTITY, binding: { ...BINDING, sourceIdentity: SOURCE.replace("41828944992", "999") } }
    );
    expect(receipt).toMatchObject({ targetBound: false, commandAccepted: false, observedTimeAvailable: false });
    expect(chrome.tabs.query).not.toHaveBeenCalled();
    expect(chrome.tabs.sendMessage).not.toHaveBeenCalled();
  });

  it("refuses an epoch changed during asynchronous source lookup before commanding the player", async () => {
    const identity = { ...IDENTITY, binding: { ...BINDING } };
    stubPortal((message) => {
      if (message.type !== "navia.media.collectPageContext") throw new Error("no player command is allowed");
      identity.binding.authorityEpoch += 1;
      return { ok: true, value: {
        mediaId: "BV1ZpYd66ELP", playbackUnitId: "41828944992", part: { index: 1 }, durationSeconds: 792,
      } };
    });
    const receipt = await new MediaJumpbackController().seekToDisplayTarget(
      SOURCE, { numerator: "7", denominator: "10" }, { startMs: 0, endMs: 1000 }, "frame", identity
    );
    expect(receipt).toMatchObject({ targetBound: false, commandAccepted: false, observedTimeAvailable: false });
    expect(chrome.tabs.sendMessage).toHaveBeenCalledTimes(1);
  });

  it("retains the command fact without promoting a switched epoch to an observation", async () => {
    const identity = { ...IDENTITY, binding: { ...BINDING } };
    const target = { numerator: "7", denominator: "10" };
    const digest = await displaySeekTargetSha256({ ...identity, seekTarget: target });
    stubPortal((message) => {
      if (message.type === "navia.media.collectPageContext") return { ok: true, value: {
        mediaId: "BV1ZpYd66ELP", playbackUnitId: "41828944992", part: { index: 1 }, durationSeconds: 792,
      } };
      if (message.type === "navia.media.readPlayback") identity.binding.authorityEpoch += 1;
      return playbackReply(message);
    });
    const receipt = await new MediaJumpbackController().seekToDisplayTarget(
      SOURCE, target, { startMs: 0, endMs: 1000 }, "frame", identity
    );
    expect(receipt).toMatchObject({
      targetSha256: digest, targetBound: false, commandAccepted: true, observedTimeAvailable: false,
      failureCode: "V3_MEDIA_PAGE_IDENTITY_INCOMPLETE",
    });
  });

  it.each([0, 1])("sends the exact target at epoch %i and reports the three facts apart", async (authorityEpoch) => {
    const identity = { ...IDENTITY, binding: { ...BINDING, authorityEpoch } };
    const seen: number[] = [];
    stubPortal((message) => {
      if (message.type === "navia.media.collectPageContext") return { ok: true, value: {
        mediaId: "BV1ZpYd66ELP", playbackUnitId: "41828944992", part: { index: 1 }, durationSeconds: 792,
      } };
      if (message.type === "navia.media.seek") {
        const payload = message as unknown as { seconds: number };
        seen.push(payload.seconds);
        return playbackReply(message, 30);
      }
      return { ok: true, value: { currentTimeSeconds: 30.001, durationSeconds: 792, paused: false, observedAt: "2026-10-08T00:00:01Z" } };
    });

    const receipt = await new MediaJumpbackController(async () => currentWorkspace(identity)).seekToDisplayTarget(
      SOURCE,
      { numerator: "3", denominator: "2" },
      { startMs: 0, endMs: 2000 },
      "frame",
      identity
    );

    expect(seen).toEqual([1.5]);
    expect(receipt.targetBound).toBe(true);
    expect(receipt.commandAccepted).toBe(true);
    expect(receipt.observedTimeAvailable).toBe(true);
    expect(receipt.observedMs).toBe(30001);
    expect(receipt.targetSha256).toBe(
      await displaySeekTargetSha256({ ...identity, seekTarget: { numerator: "3", denominator: "2" } })
    );
  });

  it("reports a refused command as NOT accepted", async () => {
    stubPortal((message) => {
      if (message.type === "navia.media.collectPageContext") return { ok: true, value: {
        mediaId: "BV1ZpYd66ELP", playbackUnitId: "41828944992", part: { index: 1 }, durationSeconds: 792,
      } };
      if (message.type === "navia.media.seek") return { ok: false, failureCode: "V3_MEDIA_PLAYBACK_UNAVAILABLE" };
      return { ok: true, value: { currentTimeSeconds: 30, durationSeconds: 792, paused: false, observedAt: "2026-10-08T00:00:00Z" } };
    });

    const receipt = await new MediaJumpbackController().seekToDisplayTarget(
      SOURCE,
      { numerator: "3", denominator: "2" },
      { startMs: 0, endMs: 2000 },
      "frame",
      IDENTITY
    );

    expect(receipt.commandAccepted).toBe(false);
    expect(receipt.observedTimeAvailable).toBe(false);
    expect(receipt.failureCode).toBe("V3_MEDIA_PLAYBACK_UNAVAILABLE");
  });

  it("refuses a target whose SENT double leaves the chapter window", async () => {
    const seen: number[] = [];
    stubPortal((message) => {
      if (message.type === "navia.media.collectPageContext") return { ok: true, value: {
        mediaId: "BV1ZpYd66ELP", playbackUnitId: "41828944992", part: { index: 1 }, durationSeconds: 792,
      } };
      if (message.type === "navia.media.seek") {
        seen.push((message as unknown as { seconds: number }).seconds);
        return { ok: true, value: { currentTimeSeconds: 1, durationSeconds: 792, paused: false, observedAt: "2026-10-08T00:00:00Z" } };
      }
      return { ok: true, value: { currentTimeSeconds: 1, durationSeconds: 792, paused: false, observedAt: "2026-10-08T00:00:01Z" } };
    });

    // (2^60 - 1) / 2^60 seconds is inside [0, 1000) as an exact rational,
    // but the double that is sent is exactly 1 second.
    const receipt = await new MediaJumpbackController().seekToDisplayTarget(
      SOURCE,
      { numerator: (2n ** 60n - 1n).toString(), denominator: (2n ** 60n).toString() },
      { startMs: 0, endMs: 1000 },
      "frame",
      IDENTITY
    );

    expect(receipt.failureCode).toBe("V3_MEDIA_DISPLAY_TARGET_OUT_OF_WINDOW");
    expect(receipt.commandAccepted).toBe(false);
    expect(seen).toEqual([]);
  });

  it("refuses a target that is outside the chapter window", async () => {
    stubPortal((message) => {
      if (message.type === "navia.media.collectPageContext") return { ok: true, value: {
        mediaId: "BV1ZpYd66ELP", playbackUnitId: "41828944992", part: { index: 1 }, durationSeconds: 792,
      } };
      return { ok: true, value: { currentTimeSeconds: 1, durationSeconds: 792, paused: false, observedAt: "2026-10-08T00:00:00Z" } };
    });

    const receipt = await new MediaJumpbackController().seekToDisplayTarget(
      SOURCE,
      { numerator: "5", denominator: "2" },
      { startMs: 0, endMs: 2000 },
      "frame",
      IDENTITY
    );

    expect(receipt.failureCode).toBe("V3_MEDIA_DISPLAY_TARGET_OUT_OF_WINDOW");
  });
});
