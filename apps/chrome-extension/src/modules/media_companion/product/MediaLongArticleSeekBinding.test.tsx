// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  type createPageContextMessageHandler,
  initializeContentBridge,
  isMediaSeekToken,
  MEDIA_COLLECT_CONTEXT_MESSAGE_TYPE,
  MEDIA_READ_PLAYBACK_MESSAGE_TYPE,
  MEDIA_SEEK_MESSAGE_TYPE,
} from "../../../contentBridge";
import type { MediaOutlineTask } from "../../../runtimeClient";
import { SemanticOutlineView, type MediaComprehensionViewProjection } from "./ComprehensionViews";
import { MediaJumpbackController } from "./MediaJumpbackController";

const bvid = "BV1TestPart1";
const cid = "101";
const href = `https://www.bilibili.com/video/${bvid}`;
const sourceIdentity = `portal:bilibili:${bvid}:${cid}:p1`;
const tabId = 7;
const requestedMs = 12_500;
const durationSeconds = 60;
const beforeSeekSeconds = 1;
const collect = { type: MEDIA_COLLECT_CONTEXT_MESSAGE_TYPE };
const seek = { type: MEDIA_SEEK_MESSAGE_TYPE, seconds: requestedMs / 1000, expectedSourceIdentity: sourceIdentity };
const read = { type: MEDIA_READ_PLAYBACK_MESSAGE_TYPE, expectedSourceIdentity: sourceIdentity };
const observe = (seekToken: unknown) => ({ ...read, observeSeek: true, seekToken });

const task: MediaOutlineTask = {
  taskId: `media_task_${"1".repeat(32)}`,
  sourceIdentity,
  state: "ready",
  revision: 3,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  knowledgeImportStatus: "deferred_to_v4",
  terminalFailureCode: null,
  currentOutlineId: "outline_fixture",
};
const outlineId = "outline_fixture";
const chapterId = "chapter_fixture";
const displayIdentity = {
  binding: {
    taskId: task.taskId, taskRevision: task.revision, sourceIdentity, sourceBindingId: "source-fixture",
    sourceMediaSha256: "1".repeat(64), dependencyGeneration: "dependency-fixture", semanticGenerationId: "semantic-fixture",
    evidenceCatalogSha256: "2".repeat(64), derivativeSha256: "3".repeat(64), providerReceiptSha256: "4".repeat(64), authorityEpoch: 0,
  },
  displayGenerationId: "display-fixture", manifestSha256: "5".repeat(64), chapterId, frameId: "frame-fixture",
};
const projection: MediaComprehensionViewProjection = {
  schemaVersion: "navia-semantic-projection/v1",
  task: { taskId: task.taskId, taskRevision: task.revision, sourceIdentity, mediaDurationMs: durationSeconds * 1000, outlineId },
  authorization: { groundedTextCloudStatus: "disabled", providerId: null, modelId: null, outboundDerivedTextSha256: null, rawMediaUploadCount: 0 },
  evidenceCatalog: [],
  outline: {
    outlineId, taskId: task.taskId, taskRevision: task.revision,
    title: "Synthetic outline", summary: "Synthetic summary", contentSha256: "1".repeat(64),
    chapters: [{
      chapterId, parentChapterId: null, depth: 1, order: 0, startMs: requestedMs, endMs: 30_000,
      title: "Synthetic chapter", thesis: "Synthetic thesis", keyPoints: [], evidenceIds: [], representativeFrameEvidenceId: null,
    }],
  },
  timeline: { projectionId: "timeline_fixture", outlineId, chapterIds: [chapterId], moments: [], contentSha256: "2".repeat(64) },
  mindmap: { projectionId: "mindmap_fixture", outlineId, nodes: [], contentSha256: "3".repeat(64) },
};

function appendPlayer(parent: HTMLElement, duration = durationSeconds) {
  const video = parent.ownerDocument.createElement("video");
  let position = beforeSeekSeconds;
  const write = vi.fn((seconds: number) => { position = seconds; });
  Object.defineProperties(video, {
    duration: { get: () => duration },
    currentTime: { get: () => position, set: write },
    paused: { value: true },
  });
  parent.append(video);
  return {
    video, write,
    setDuration: (seconds: number) => { duration = seconds; },
    advance: (seconds: number) => { position += seconds; },
  };
}

type Receiver = ReturnType<typeof createPageContextMessageHandler>;
type BridgeResponse = Parameters<Parameters<Receiver>[2]>[0];
type BridgeMessage = { type: string; seekToken?: unknown };

function commandToken(response: BridgeResponse): string {
  const token = response.ok && "value" in response && "seekToken" in response.value ? response.value.seekToken : null;
  if (!isMediaSeekToken(token)) throw new Error("Missing fixture command token");
  return token;
}

function installPortal(options: { anchor?: boolean; leadingDuration?: number; secondInAnchor?: boolean; duration?: number } = {}) {
  const portal = document.implementation.createHTMLDocument("Synthetic Bilibili fixture");
  const state = portal.createElement("script");
  const setPlaybackUnit = (playbackUnit: string) => { state.textContent = `window.__INITIAL_STATE__ = ${JSON.stringify({
    videoData: {
      bvid, cid: playbackUnit, title: "Synthetic part", owner: { name: "Synthetic author" }, duration: durationSeconds,
      pages: [{ page: 1, cid: playbackUnit, duration: durationSeconds }],
    },
  })};`; };
  setPlaybackUnit(cid);
  portal.head.append(state);

  const leading = options.leadingDuration === undefined ? null : appendPlayer(portal.body, options.leadingDuration);
  let playerParent = portal.body;
  if (options.anchor !== false) {
    const playerRoot = portal.createElement("div");
    playerRoot.id = "bilibili-player";
    playerParent = portal.createElement("div");
    playerParent.className = "bpx-player-video-wrap";
    playerRoot.append(playerParent);
    portal.body.append(playerRoot);
  }
  const main = appendPlayer(playerParent, options.duration);
  const second = options.secondInAnchor ? appendPlayer(playerParent) : null;

  let receiver: Receiver | undefined;
  let beforeDelivery: ((message: BridgeMessage) => void) | undefined;
  const replies: BridgeResponse[] = [];
  const sendMessage = vi.fn((id: number, message: BridgeMessage) => new Promise<BridgeResponse>((resolve, reject) => {
    if (id !== tabId || !receiver) return reject(new Error("Unexpected fixture tab or missing content receiver"));
    beforeDelivery?.(message);
    const handled = receiver(message, { tab: { id, url: href } } as chrome.runtime.MessageSender, (response) => {
      replies.push(response);
      resolve(response);
    });
    if (!handled) reject(new Error(`Unhandled fixture request: ${message.type}`));
  }));
  vi.stubGlobal("chrome", {
    tabs: { query: async () => [{ id: tabId, url: href }], sendMessage },
    runtime: { onMessage: { addListener: (listener: Receiver) => { receiver = listener; } } },
  });
  initializeContentBridge(portal, href, { mode: "bridge_only" });

  return {
    main, leading, second, replies, sendMessage,
    changePlaybackUnit: () => setPlaybackUnit("102"),
    before: (type: string, action: (message: BridgeMessage) => void) => {
      beforeDelivery = (message) => { if (message.type === type) action(message); };
    },
  };
}

function expectUntouched(player: ReturnType<typeof appendPlayer> | null) {
  if (!player) throw new Error("Expected a fixture video");
  expect(player.write).not.toHaveBeenCalled();
  expect(player.video.currentTime).toBe(beforeSeekSeconds);
}

describe("knowledge long-article chapter seek binding", () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
  });

  afterEach(async () => {
    try {
      await act(async () => root.unmount());
    } finally {
      host.remove();
      vi.unstubAllGlobals();
    }
  });

  async function clickChapterSeek() {
    await act(async () => root.render(<SemanticOutlineView task={task} projection={projection} />));
    const layout = Array.from(host.querySelectorAll("button")).find((button) => button.textContent === "知识长文");
    if (!layout) throw new Error("Missing knowledge long-article layout control");
    await act(async () => layout.click());
    const button = host.querySelector<HTMLButtonElement>("[data-outline-layout='article'] button[data-seek-origin='chapter']");
    if (!button) throw new Error("Missing knowledge long-article chapter seek control");
    expect(button.textContent).toBe("回到原片核对");
    expect(button.dataset.seekMs).toBe(String(requestedMs));
    const control = button.parentElement!;
    expect(control.querySelector("[data-seek-outcome]")).toBeNull();
    const clickedAt = Date.now();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      await act(async () => {
        button.click();
        await vi.advanceTimersByTimeAsync(100);
      });
    } finally {
      vi.useRealTimers();
    }
    expect(button.disabled).toBe(false);
    const receipt = control.querySelector<HTMLElement>("[role='status'][data-seek-outcome]");
    if (!receipt) throw new Error("Missing receipt for the clicked chapter control");
    expect(receipt.dataset.seekRequestedMs).toBe(String(requestedMs));
    expect(Date.parse(receipt.dataset.seekObservedAt ?? "")).toBeGreaterThanOrEqual(clickedAt);
    return receipt;
  }

  function expectBlocked(receipt: HTMLElement, failureCode: string) {
    expect(receipt.dataset.seekOutcome).toBe("blocked");
    expect(receipt.dataset.seekFailureCode).toBe(failureCode);
    expect(["tab_binding", "target_validation", "command", "observation"]).toContain(receipt.dataset.seekFailurePhase);
    expect(receipt.textContent).toContain(failureCode);
  }

  it.each([
    { label: "a single unanchored video", anchor: false, leadingDuration: undefined, advanceSeconds: 0 },
    { label: "a writable leading video", anchor: true, leadingDuration: durationSeconds, advanceSeconds: 0.25 },
    { label: "an unready leading video", anchor: true, leadingDuration: Number.NaN, advanceSeconds: 0 },
    { label: "a short leading video", anchor: true, leadingDuration: 2, advanceSeconds: 0 },
  ])("locates the bound player with $label", async ({ anchor, leadingDuration, advanceSeconds }) => {
    const portal = installPortal({ anchor, leadingDuration });
    // One case advances the player between the command ack and independent readback.
    portal.before(read.type, () => portal.main.advance(advanceSeconds));
    const receipt = await clickChapterSeek();
    const observedMs = requestedMs + advanceSeconds * 1000;

    const token = commandToken(portal.replies[1]);
    expect(portal.sendMessage.mock.calls).toEqual([[tabId, collect], [tabId, seek], [tabId, observe(token)]]);
    expect(receipt.outerHTML).not.toContain(token);
    expect(portal.replies[2]).not.toHaveProperty("value.seekToken");
    expect(portal.replies).toMatchObject([
      { ok: true, adapterId: "bilibili", value: { mediaId: bvid, playbackUnitId: cid, part: { index: 1 }, durationSeconds } },
      { ok: true, value: { currentTimeSeconds: seek.seconds } },
      { ok: true, value: { currentTimeSeconds: observedMs / 1000, observedAt: receipt.dataset.seekObservedAt } },
    ]);
    expect(portal.main.write).toHaveBeenCalledExactlyOnceWith(seek.seconds);
    expect(portal.main.video.currentTime).toBe(observedMs / 1000);
    if (portal.leading) expectUntouched(portal.leading);
    expect(receipt.dataset).toMatchObject({
      seekOutcome: "located", seekObservedMs: String(observedMs), seekDeltaMs: String(observedMs - requestedMs),
    });
  });

  it.each([
    { label: "two unanchored videos", anchor: false, leadingDuration: durationSeconds },
    { label: "two videos inside the player root", anchor: true, secondInAnchor: true },
  ])("blocks ambiguous binding with $label without writing either video", async ({ anchor, leadingDuration, secondInAnchor }) => {
    const portal = installPortal({ anchor, leadingDuration, secondInAnchor });
    expectBlocked(await clickChapterSeek(), "V3_MEDIA_PLAYBACK_UNAVAILABLE");
    expect(portal.sendMessage.mock.calls).toEqual([[tabId, collect], [tabId, seek]]);
    expect(portal.replies).toMatchObject([{ ok: true }, { ok: false, failureCode: "V3_MEDIA_PLAYBACK_UNAVAILABLE" }]);
    expectUntouched(portal.main);
    expectUntouched(portal.leading ?? portal.second);
  });

  it("rejects a stale playback unit at the receiver after collecting the intended source", async () => {
    const portal = installPortal({ leadingDuration: durationSeconds });
    portal.before(seek.type, portal.changePlaybackUnit);
    expectBlocked(await clickChapterSeek(), "V3_MEDIA_PAGE_IDENTITY_INCOMPLETE");
    expect(portal.sendMessage.mock.calls).toEqual([[tabId, collect], [tabId, seek]]);
    expect(portal.replies).toMatchObject([
      { ok: true, value: { playbackUnitId: cid, part: { index: 1 } } },
      { ok: false, failureCode: "V3_MEDIA_PAGE_IDENTITY_INCOMPLETE" },
    ]);
    expectUntouched(portal.main);
    expectUntouched(portal.leading);
  });

  it("blocks an out-of-range chapter against the bound player's collected duration", async () => {
    const portal = installPortal({ duration: 10, leadingDuration: durationSeconds });
    expectBlocked(await clickChapterSeek(), "V3_MEDIA_SEEK_INVALID");
    expect(portal.sendMessage.mock.calls).toEqual([[tabId, collect]]);
    expect(portal.replies).toMatchObject([{ ok: true, value: { durationSeconds: 10 } }]);
    expectUntouched(portal.main);
    expectUntouched(portal.leading);
  });

  it("refuses the command if the player's range shrinks after collection", async () => {
    const portal = installPortal({ leadingDuration: durationSeconds });
    portal.before(seek.type, () => portal.main.setDuration(10));
    expectBlocked(await clickChapterSeek(), "V3_MEDIA_SEEK_INVALID");
    expect(portal.sendMessage.mock.calls).toEqual([[tabId, collect], [tabId, seek]]);
    expect(portal.replies).toMatchObject([
      { ok: true, value: { durationSeconds } },
      { ok: false, failureCode: "V3_MEDIA_SEEK_INVALID" },
    ]);
    expectUntouched(portal.main);
    expectUntouched(portal.leading);
  });

  it.each([
    { label: "the bound video becomes unavailable", code: "V3_MEDIA_PLAYBACK_UNAVAILABLE", change: (portal: ReturnType<typeof installPortal>) => portal.main.setDuration(Number.NaN) },
    { label: "the playback unit changes", code: "V3_MEDIA_PAGE_IDENTITY_INCOMPLETE", change: (portal: ReturnType<typeof installPortal>) => portal.changePlaybackUnit() },
  ])("does not locate an accepted seek when $label before readback", async ({ code, change }) => {
    const portal = installPortal({ leadingDuration: durationSeconds });
    portal.before(read.type, () => change(portal));
    expectBlocked(await clickChapterSeek(), code);
    expect(portal.sendMessage.mock.calls).toEqual([[tabId, collect], [tabId, seek], [tabId, observe(commandToken(portal.replies[1]))]]);
    expect(portal.replies).toMatchObject([
      { ok: true },
      { ok: true, value: { currentTimeSeconds: seek.seconds } },
      { ok: false, failureCode: code },
    ]);
    expect(portal.main.write).toHaveBeenCalledExactlyOnceWith(seek.seconds);
    expectUntouched(portal.leading);
  });

  it.each([0, 1])("blocks a same-part remount at the target after %i good polling samples", async (priorSamples) => {
    const portal = installPortal();
    const remount = vi.fn(() => {
      const parent = portal.main.video.parentElement!;
      portal.main.video.remove();
      const replacement = appendPlayer(parent);
      replacement.advance(seek.seconds - beforeSeekSeconds);
      return replacement;
    });
    let reads = 0;
    portal.before(read.type, () => {
      if (reads++ < priorSamples) portal.main.advance(beforeSeekSeconds - seek.seconds);
      else remount();
    });
    const receipt = await clickChapterSeek();

    const token = commandToken(portal.replies[1]);
    expect(portal.sendMessage.mock.calls).toEqual([
      [tabId, collect], [tabId, seek], ...Array.from({ length: priorSamples + 1 }, () => [tabId, observe(token)]),
    ]);
    expect(portal.replies[1]).toMatchObject({ ok: true, value: { currentTimeSeconds: seek.seconds } });
    if (priorSamples) expect(portal.replies[2]).toMatchObject({ ok: true, value: { currentTimeSeconds: beforeSeekSeconds } });
    expect(portal.main.write).toHaveBeenCalledExactlyOnceWith(seek.seconds);
    expect(remount).toHaveBeenCalledTimes(1);
    const replacement = remount.mock.results[0].value!;
    expect(replacement.video.currentTime).toBe(seek.seconds);
    expect(replacement.write).not.toHaveBeenCalled();
    expectBlocked(receipt, "V3_MEDIA_PLAYBACK_UNAVAILABLE");
    const parent = replacement.video.parentElement!;
    replacement.video.remove();
    parent.append(portal.main.video);
    portal.before(read.type, () => {});
    expect(await portal.sendMessage(tabId, observe(token))).toMatchObject({ ok: false, failureCode: "V3_MEDIA_PLAYBACK_UNAVAILABLE" });
    expect(portal.main.write).toHaveBeenCalledExactlyOnceWith(seek.seconds);
  });

  it("does not locate the first command when a second command seeks to exactly the same target", async () => {
    const portal = installPortal();
    let second: Promise<BridgeResponse> | undefined;
    portal.before(read.type, () => {
      if (!second) second = portal.sendMessage(tabId, seek);
    });
    expectBlocked(await clickChapterSeek(), "V3_MEDIA_PLAYBACK_UNAVAILABLE");
    const oldToken = commandToken(portal.replies[1]);
    const newToken = commandToken((await second)!);
    expect(newToken).not.toBe(oldToken);
    expect(portal.sendMessage.mock.calls).toEqual([
      [tabId, collect], [tabId, seek], [tabId, observe(oldToken)], [tabId, seek],
    ]);
    expect(portal.main.write.mock.calls).toEqual([[seek.seconds], [seek.seconds]]);
    expect(await portal.sendMessage(tabId, observe(newToken))).toMatchObject({ ok: true, value: { currentTimeSeconds: seek.seconds } });
  });

  it.each([false, true])("reports exact display readback only on the written player (remount=%s)", async (remount) => {
    const portal = installPortal();
    const controller = new MediaJumpbackController(async () => ({
      schemaVersion: "navia-media-workspace/v2", semanticState: "current", binding: displayIdentity.binding,
      semanticProjection: {}, display: {
        state: "committed", operationId: "display-op", generationId: displayIdentity.displayGenerationId,
        manifestSha256: displayIdentity.manifestSha256,
      },
    }));
    const replace = vi.fn(() => {
      const parent = portal.main.video.parentElement!;
      portal.main.video.remove();
      const replacement = appendPlayer(parent);
      replacement.advance(seek.seconds - beforeSeekSeconds);
      return replacement;
    });
    if (remount) portal.before(read.type, replace);
    const receipt = await controller.seekToDisplayTarget(sourceIdentity, { numerator: "25", denominator: "2" },
      { startMs: requestedMs, endMs: 30_000 }, "frame", displayIdentity);
    const token = commandToken(portal.replies[1]);
    expect(portal.sendMessage.mock.calls).toEqual([[tabId, collect], [tabId, seek], [tabId, observe(token)]]);
    expect(portal.main.write).toHaveBeenCalledExactlyOnceWith(seek.seconds);
    expect(receipt).toMatchObject({
      targetBound: true, commandAccepted: true, observedTimeAvailable: !remount, observedMs: remount ? null : requestedMs,
      failureCode: remount ? "V3_MEDIA_PLAYBACK_UNAVAILABLE" : null,
    });
    expect(JSON.stringify(receipt)).not.toContain(token);
    if (remount) {
      const replacement = replace.mock.results[0].value!;
      expect(replacement.video.currentTime).toBe(seek.seconds);
      expect(replacement.write).not.toHaveBeenCalled();
    }
  });
});
