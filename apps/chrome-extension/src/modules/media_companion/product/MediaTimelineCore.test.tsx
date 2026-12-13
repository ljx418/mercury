import { act } from "react";
import { createRoot } from "react-dom/client";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  chapterIdAtElapsed,
  clampElapsedMs,
  elapsedVideoTimeAxisLabel,
  elapsedVideoTimeAxisLabels,
  formatElapsedVideoTime,
  nextTimelineCursorMs,
  timelineZoomBounds,
} from "./mediaTimelineState";
import { ComprehensionSeekButton, FrameThumbnail, InteractiveTimelineView } from "./ComprehensionViews";
import {
  MEDIA_COLLECT_CONTEXT_MESSAGE_TYPE,
  MEDIA_READ_PLAYBACK_MESSAGE_TYPE,
  MEDIA_SEEK_MESSAGE_TYPE,
} from "../../../contentBridge";
import type { MediaComprehensionProjection, MediaOutlineTask } from "../../../runtimeClient";

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const taskId = `media_task_${"5".repeat(32)}`;
const otherTaskId = `media_task_${"6".repeat(32)}`;
const chapterId = `chapter_${"a".repeat(16)}`;
const frameEvidenceId = `mev_${"b".repeat(32)}`;
const sourceIdentity = "portal:bilibili:BV1TEST:1:1";
const seekToken = "c".repeat(32);

const downloadThumbnail = vi.fn(async (_task: string, _evidence: string) => new Blob(["frame"], { type: "image/png" }));

vi.mock("../../../runtimeClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../runtimeClient")>()),
  downloadMediaEvidenceThumbnail: (task: string, evidence: string) => downloadThumbnail(task, evidence),
}));

/**
 * The REAL moment object of the INSTALLED timeline library.
 *
 * The library converts a Date into its own moment object BEFORE it calls a
 * label formatter, so the configured callbacks are exercised with the real
 * argument of the installed library and never with a Date only.
 */
function installedMoment(): (epochMs: number) => { valueOf(): number } {
  const require = createRequire(import.meta.url);
  const real = fs.realpathSync(require.resolve("vis-timeline"));
  const visRequire = createRequire(path.join(real, "index.js"));
  return visRequire("moment") as (epochMs: number) => { valueOf(): number };
}

/**
 * The DOUBLED portal boundary of the timeline.
 */
function installPortal(options: { pendingSeek?: { release: (value: unknown) => void } | null } = {}) {
  const sent: Array<{ type: string; expectedSourceIdentity?: string }> = [];
  (globalThis as unknown as { chrome: unknown }).chrome = {
    tabs: {
      query: async () => [{ id: 3, url: "https://www.bilibili.com/video/BV1TEST" }],
      sendMessage: async (_tabId: number, message: { type: string; expectedSourceIdentity?: string }) => {
        sent.push(message);
        if (message.type === MEDIA_COLLECT_CONTEXT_MESSAGE_TYPE) {
          return { ok: true, value: { mediaId: "BV1TEST", playbackUnitId: "1", part: { index: 1 }, durationSeconds: 600 } };
        }
        if (message.type === MEDIA_SEEK_MESSAGE_TYPE && options.pendingSeek) {
          return new Promise((resolve) => { options.pendingSeek!.release = resolve; });
        }
        if (message.type === MEDIA_READ_PLAYBACK_MESSAGE_TYPE) {
          return { ok: true, value: { currentTimeSeconds: 5, observedAt: "2026-11-22T00:00:00Z" } };
        }
        return { ok: true, value: { seekToken } };
      },
    },
  };
  return sent;
}

function taskFor(id: string): MediaOutlineTask {
  return {
    taskId: id, sourceIdentity, state: "ready", revision: 3,
    createdAt: "2026-11-21T00:00:00Z", updatedAt: "2026-11-21T00:01:00Z",
    knowledgeImportStatus: "deferred_to_v4", terminalFailureCode: null, currentOutlineId: "outline_core",
    projections: {
      schemaVersion: "v3-media-outline-taskstore/v2",
      task: { taskId: id, sourceIdentity, state: "ready", revision: 3, knowledgeImportStatus: "deferred_to_v4" },
      evidenceCatalog: [],
      outline: { outlineId: "outline_core", taskId: id, taskRevision: 3, title: "旧投影", summary: "旧投影", sections: [], contentSha256: "a".repeat(64) },
      timeline: [], mindmap: { projectionId: "mindmap_core", outlineId: "outline_core", taskId: id, contentSha256: "b".repeat(64), nodes: [] }, terminalFailureCode: null,
    },
  };
}

const task = taskFor(taskId);
const otherTask = taskFor(otherTaskId);

const projection: MediaComprehensionProjection = {
  schemaVersion: "v3-media-workspace-comprehension-projection/v1",
  task: { taskId, taskRevision: 3, sourceIdentity, mediaDurationMs: 3_600_000, outlineId: "outline_semantic" },
  authorization: { groundedTextCloudStatus: "disabled", providerId: null, modelId: null, outboundDerivedTextSha256: null, rawMediaUploadCount: 0 },
  evidenceCatalog: [{
    evidenceId: frameEvidenceId, taskId, kind: "frame", timestampStartMs: 3_600_000, timestampEndMs: 3_600_000,
    contentSha256: "c".repeat(64), relativeArtifactRef: "evidence/frame.json", thumbnailAvailable: true, excerpt: "",
  }],
  outline: {
    outlineId: "outline_semantic", taskId, taskRevision: 3, title: "真实章节大纲", summary: "摘要。", contentSha256: "d".repeat(64),
    chapters: [{ chapterId, parentChapterId: null, depth: 1, order: 0, startMs: 0, endMs: 3_600_000, title: "第一章", thesis: "论点", keyPoints: ["关键点"], evidenceIds: [frameEvidenceId], representativeFrameEvidenceId: null }],
  },
  timeline: {
    projectionId: "timeline_semantic", outlineId: "outline_semantic", contentSha256: "e".repeat(64), chapterIds: [chapterId],
    moments: [{ momentId: "moment_core00001", chapterId, timestampMs: 0, kind: "chapter", title: "第一章", evidenceIds: [frameEvidenceId], frameEvidenceId: null }],
  },
  mindmap: { projectionId: "mindmap_semantic", outlineId: "outline_semantic", contentSha256: "f".repeat(64), nodes: [] },
};

describe("the elapsed video time of the timeline", () => {
  it("formats zero, minutes and more than one hour as elapsed video time", () => {
    expect(formatElapsedVideoTime(0)).toBe("0:00");
    expect(formatElapsedVideoTime(1_999)).toBe("0:01");
    expect(formatElapsedVideoTime(90_000)).toBe("1:30");
    expect(formatElapsedVideoTime(3_599_999)).toBe("59:59");
    expect(formatElapsedVideoTime(3_600_000)).toBe("1:00:00");
    expect(formatElapsedVideoTime(3_660_000)).toBe("1:01:00");
    expect(formatElapsedVideoTime(-5_000)).toBe("0:00");
    expect(formatElapsedVideoTime(Number.NaN)).toBe("0:00");
  });

  it("formats the configured axis labels with the real moment object of the installed library", () => {
    const moment = installedMoment();
    const origin = Date.UTC(2020, 0, 1);
    const labels = elapsedVideoTimeAxisLabels(origin);
    // The installed library hands a moment object to the formatter and a
    // moment has no getTime: the numeric epoch is the real interface.
    expect(typeof (moment(origin) as unknown as { getTime?: unknown }).getTime).toBe("undefined");
    expect(labels.minorLabels(moment(origin))).toBe("0:00");
    expect(labels.minorLabels(moment(origin + 90_000))).toBe("1:30");
    expect(labels.minorLabels(moment(origin + 3_600_000))).toBe("1:00:00");
    expect(labels.majorLabels(moment(origin))).toBe("0:00");
    expect(labels.majorLabels(moment(origin + 90_000))).toBe("1:30");
    expect(labels.majorLabels(moment(origin + 3_600_000))).toBe("1:00:00");
    expect(elapsedVideoTimeAxisLabel(moment(origin + 90_000), origin)).toBe("1:30");
  });

  it("bounds the zoom window by the duration of the video", () => {
    expect(timelineZoomBounds(90_000)).toEqual({ zoomMin: 15_000, zoomMax: 90_000 });
    expect(timelineZoomBounds(5_000)).toEqual({ zoomMin: 5_000, zoomMax: 5_000 });
    expect(timelineZoomBounds(0)).toEqual({ zoomMin: 1_000, zoomMax: 1_000 });
  });

  it("keeps every keyboard target inside the duration", () => {
    expect(nextTimelineCursorMs(null, "ArrowRight", 90_000)).toBe(5_000);
    expect(nextTimelineCursorMs(1_000, "ArrowLeft", 90_000)).toBe(0);
    expect(nextTimelineCursorMs(88_000, "ArrowRight", 90_000)).toBe(90_000);
    expect(nextTimelineCursorMs(5_000, "Home", 90_000)).toBe(0);
    expect(nextTimelineCursorMs(5_000, "End", 90_000)).toBe(90_000);
    expect(nextTimelineCursorMs(5_000, "PageDown", 90_000)).toBeNull();
    expect(clampElapsedMs(500, 90_000)).toBe(500);
    expect(clampElapsedMs(500_000, 90_000)).toBe(90_000);
    expect(chapterIdAtElapsed(projection.outline.chapters, 1_000)).toBe(chapterId);
    expect(chapterIdAtElapsed(projection.outline.chapters, 9_000_000)).toBeNull();
  });
});

describe("the media timeline of the current task", () => {
  beforeEach(() => {
    globalThis.URL.createObjectURL = vi.fn(() => "blob:synthetic-frame");
    globalThis.URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    document.body.replaceChildren();
    vi.clearAllMocks();
    delete (globalThis as unknown as { chrome?: unknown }).chrome;
  });

  it("inspects a position with the keyboard without claiming an observed playback", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(<InteractiveTimelineView task={task} projection={projection} />);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const region = host.querySelector<HTMLElement>(".media-vis-timeline")!;
    const output = host.querySelector<HTMLElement>(".media-timeline-toolbar output")!;
    expect(output.textContent).toContain("未读取播放位置");
    await act(async () => {
      region.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    // The INSPECTED position is the user's own and it is never presented as
    // an observed playback.
    expect(output.textContent).toContain("检查位置 0:05");
    expect(output.textContent).not.toContain("播放位置");
    await act(async () => {
      region.dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(output.textContent).toContain("检查位置 1:00:00");
    await act(async () => root.unmount());
  });

  it("activates the inspected position with the source identity of the current task", async () => {
    const sent = installPortal();
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(<InteractiveTimelineView task={task} projection={projection} />);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const region = host.querySelector<HTMLElement>(".media-vis-timeline")!;
    await act(async () => {
      region.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 0));
      region.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 0));
      await new Promise((resolve) => setTimeout(resolve, 250));
    });
    const seek = sent.find((message) => message.type === MEDIA_SEEK_MESSAGE_TYPE);
    expect(seek?.expectedSourceIdentity).toBe(sourceIdentity);
    expect(sent).toContainEqual({ type: MEDIA_READ_PLAYBACK_MESSAGE_TYPE, expectedSourceIdentity: sourceIdentity, observeSeek: true, seekToken });
    await act(async () => root.unmount());
  });

  it("clears the inspected position when the task changes", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(<InteractiveTimelineView task={task} projection={projection} />);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const region = host.querySelector<HTMLElement>(".media-vis-timeline")!;
    const output = host.querySelector<HTMLElement>(".media-timeline-toolbar output")!;
    await act(async () => {
      region.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(output.textContent).toContain("检查位置 0:05");
    await act(async () => {
      root.render(<InteractiveTimelineView task={otherTask} projection={projection} />);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(output.textContent).toContain("未读取播放位置");
    await act(async () => root.unmount());
  });

  it("drops the receipt of a seek that was started before the task changed", async () => {
    const pendingSeek: { release: (value: unknown) => void } | null = { release: () => undefined };
    installPortal({ pendingSeek });
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(<ComprehensionSeekButton task={task} timestampMs={1_000} origin="chapter" label="跳到 0:01" />);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const button = host.querySelector<HTMLButtonElement>(".media-seek-control button")!;
    await act(async () => {
      button.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(button.disabled).toBe(true);
    // The TASK changed while the seek was in flight.
    await act(async () => {
      root.render(<ComprehensionSeekButton task={otherTask} timestampMs={1_000} origin="chapter" label="跳到 0:01" />);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await act(async () => {
      pendingSeek.release({ ok: true, value: { seekToken, currentTimeSeconds: 1, observedAt: "2026-11-22T00:00:00Z" } });
      await new Promise((resolve) => setTimeout(resolve, 0));
      await new Promise((resolve) => setTimeout(resolve, 250));
    });
    // The receipt of the PREVIOUS identity is never shown in the new task.
    expect(host.querySelector("[data-seek-outcome]")).toBeNull();
    expect(host.querySelector<HTMLButtonElement>(".media-seek-control button")!.disabled).toBe(false);
    await act(async () => root.unmount());
  });

  it("does not rebuild the timeline when a thumbnail arrives", async () => {
    let release: ((value: Blob) => void) | undefined;
    downloadThumbnail.mockImplementationOnce(() => new Promise<Blob>((resolve) => { release = resolve; }));
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(<InteractiveTimelineView task={task} projection={projection} />);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const region = host.querySelector<HTMLElement>(".media-vis-timeline")!;
    // The TIMELINE is really INITIALIZED: a null child would make the
    // comparison below prove nothing.
    expect(region.firstElementChild).not.toBeNull();
    expect(region.querySelector(".vis-panel")).not.toBeNull();
    const before = region.firstElementChild;
    await act(async () => {
      release?.(new Blob(["frame"], { type: "image/png" }));
      await new Promise((resolve) => setTimeout(resolve, 0));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(region.firstElementChild).toBe(before);
    await act(async () => root.unmount());
  });

  it("clears the stale image when the evidence identity changes", async () => {
    let release: ((value: Blob) => void) | undefined;
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(<FrameThumbnail taskId={taskId} evidenceId={frameEvidenceId} alt="视频证据 1:00:00" />);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(host.querySelector("img")).not.toBeNull();
    downloadThumbnail.mockImplementationOnce(() => new Promise<Blob>((resolve) => { release = resolve; }));
    await act(async () => {
      root.render(<FrameThumbnail taskId={taskId} evidenceId={`mev_${"c".repeat(32)}`} alt="视频证据 1:00:00" />);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(host.querySelector("img")).toBeNull();
    expect(host.querySelector(".media-frame-placeholder")?.getAttribute("data-frame-state")).toBe("loading");
    await act(async () => {
      release?.(new Blob(["frame"], { type: "image/png" }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(host.querySelector("img")).not.toBeNull();
    await act(async () => root.unmount());
  });
});
