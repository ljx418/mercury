import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { FrameFilmstrip, type FrameFilmstripProjection } from "./FrameFilmstrip";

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
    key("Escape");
    expect(el.querySelector("[role=dialog]")).toBeNull();
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});
