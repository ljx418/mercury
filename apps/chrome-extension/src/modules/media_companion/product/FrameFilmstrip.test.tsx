import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { FrameFilmstrip, subtitleAt, type FrameFilmstripProjection } from "./FrameFilmstrip";

it("uses only aligned subtitles and follows the inspected frame through zoom, keys and seek", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const el = document.createElement("div");
  const root = createRoot(el);
  const seek = vi.fn();
  const evidence = { taskId: "one", contentSha256: "a".repeat(64), relativeArtifactRef: "local", thumbnailAvailable: false, excerpt: "" };
  const projection: FrameFilmstripProjection = {
    task: { mediaDurationMs: 120000 },
    outline: { chapters: [{ chapterId: "c", startMs: 0, endMs: 120000, title: "示例", parentChapterId: null,
      depth: 0, order: 0, thesis: "示例", keyPoints: [], evidenceIds: ["a","b","t"], representativeFrameEvidenceId: "a" }] },
    timeline: { moments: [] },
    evidenceCatalog: [
      { ...evidence, kind: "transcript", evidenceId: "t", timestampStartMs: 0, timestampEndMs: 2000, excerpt: "第一秒字幕" },
      { ...evidence, kind: "frame", timestampStartMs: 1000, timestampEndMs: 1000, evidenceId: "a", thumbnailAvailable: true },
      { ...evidence, kind: "frame", timestampStartMs: 90000, timestampEndMs: 90000, evidenceId: "b" }
    ]
  };
  try {
    act(() => root.render(<FrameFilmstrip taskId="one" projection={projection}
      thumbnailUrls={new Map([["a", "blob:fixture"]])} onSeekToVideo={seek} />));
    act(() => el.querySelector<HTMLButtonElement>("figure button")!.click());
    const viewer = el.querySelector<HTMLElement>("[role=dialog]")!;
    const key = (value: string) => act(() => {
      viewer.dispatchEvent(new KeyboardEvent("keydown", { key: value, bubbles: true }));
    });
    expect(viewer.textContent).toContain("第一秒字幕");
    key("+");
    expect(viewer.querySelector("img")?.style.transform).toContain("scale(1.5)");
    key("ArrowRight");
    expect(viewer.textContent).toContain("画面缺失");
    expect(viewer.textContent).toContain("无字幕");
    key("Enter");
    expect(seek).toHaveBeenCalledWith(90000, "frame");
    expect(el.querySelector("[role=dialog]")).toBeNull();
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});

it("keeps keyboard focus and seek bound to the displayed evidence as the catalog changes", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const el = document.body.appendChild(document.createElement("div"));
  const root = createRoot(el);
  const seek = vi.fn();
  const inspect = vi.fn();
  const frame = (evidenceId: string, ms: number) => ({
    taskId: "one", contentSha256: "a".repeat(64), relativeArtifactRef: "local",
    kind: "frame" as const, evidenceId, timestampStartMs: ms, timestampEndMs: ms,
    thumbnailAvailable: false, excerpt: "",
  });
  const a = frame("a", 1000);
  const b = frame("b", 8000);
  const render = (frames: FrameFilmstripProjection["evidenceCatalog"], cursorMs = 1000) => {
    const projection: FrameFilmstripProjection = {
      task: { mediaDurationMs: 10000 }, outline: { chapters: [] }, evidenceCatalog: frames,
      timeline: { moments: [{ momentId: "m", chapterId: "c", timestampMs: 8000,
        kind: "frame", title: "第二段证据", frameEvidenceId: "b" }] },
    };
    act(() => root.render(<FrameFilmstrip taskId="one" projection={projection} cursorMs={cursorMs}
      thumbnailUrls={new Map()} onInspect={inspect} onSeekToVideo={seek} />));
  };
  const press = (key: string, shiftKey = false) => act(() => {
    document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key, shiftKey, bubbles: true, cancelable: true }));
  });
  const dialog = () => el.querySelector<HTMLElement>("[role=dialog]");
  try {
    render([a, b]);
    const first = el.querySelector<HTMLButtonElement>(".media-filmstrip-frame")!;
    const second = el.querySelector<HTMLButtonElement>('[data-filmstrip-cell="frame-b"] .media-filmstrip-frame')!;
    first.focus();
    press("ArrowRight");
    expect(document.activeElement).toBe(second);
    expect(second.getAttribute("aria-current")).toBe("time");
    expect(inspect).toHaveBeenLastCalledWith(8000);
    act(() => second.click());
    expect(document.activeElement).toBe(dialog());
    press("Tab", true);
    expect(document.activeElement).toBe(dialog()!.querySelector("footer button:last-child"));
    press("ArrowLeft");
    press("Escape");
    expect(document.activeElement).toBe(first);
    expect(seek).not.toHaveBeenCalled();
    press("End");
    act(() => second.click());
    render([a, frame("inserted", 3000), b]);
    expect(dialog()?.textContent).toContain("第二段证据");
    press("Enter");
    expect(seek).toHaveBeenCalledExactlyOnceWith(8000, "frame");
    expect(document.activeElement).toBe(second);
    render([a, b], 8000);
    render([a, b], 1000);
    expect(first.getAttribute("aria-current")).toBe("time");
    act(() => first.click());
    render([b]);
    expect(dialog()).toBeNull();
    expect(seek).toHaveBeenCalledTimes(1);
  } finally {
    act(() => root.unmount());
    el.remove();
    vi.unstubAllGlobals();
  }
});

it("uses the new caption at a shared endpoint and keeps the full excerpt", () => {
  const transcript = { taskId: "one", contentSha256: "a".repeat(64), relativeArtifactRef: "local",
    thumbnailAvailable: false, kind: "transcript" as const };
  const excerpt = "合成字幕".repeat(30);
  const items = [
    { ...transcript, evidenceId: "before", timestampStartMs: 0, timestampEndMs: 1000, excerpt: "上一句" },
    { ...transcript, evidenceId: "after", timestampStartMs: 1000, timestampEndMs: 2000, excerpt },
  ];
  expect(subtitleAt(items, 1000)).toBe(excerpt);
  expect(subtitleAt(items, 2001)).toBe("");
});
