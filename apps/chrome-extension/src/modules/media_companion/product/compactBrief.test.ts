import { describe, expect, it } from "vitest";

import { compactBrief } from "./compactBrief";
import demo from "../../../../../../integrations/dsh/demo.json";

describe("compactBrief", () => {
  it("preserves the public demo and numeric qualifiers", () => {
    expect(compactBrief(demo.brief.summary)).toBe(demo.brief.summary);
    expect(compactBrief("额度约为3.5万元。")).toBe("额度约为3.5万元。");
  });
  it("returns an empty string for empty or blank input", () => {
    expect(compactBrief("")).toBe("");
    expect(compactBrief("   \n\t  ")).toBe("");
  });

  it("returns an empty string when the input only carries headings", () => {
    expect(compactBrief("# 视频摘要\n一、背景介绍\n二、结论")).toBe("");
  });

  it("skips markdown and numbered headings and keeps the first real sentence", () => {
    const summary = [
      "# 视频摘要",
      "一、背景介绍",
      "本视频讲解了量子计算的基本原理与现状。",
      "二、结论",
      "未来可能需要更多实验。"
    ].join("\n");

    const brief = compactBrief(summary);

    expect(brief).toBe("本视频讲解了量子计算的基本原理与现状。");
    expect(brief).not.toContain("#");
    expect(brief).not.toContain("背景介绍");
  });

  it("removes timestamps and leading ASR fillers", () => {
    const summary =
      "[00:01:23] 嗯，那个，我们今天讲一下量子计算的基础概念。呃，然后呢，第二部分讲应用。";

    const brief = compactBrief(summary);

    expect(brief).toBe("我们今天讲一下量子计算的基础概念。");
    expect(brief).not.toContain("00:01:23");
    expect(brief).not.toContain("嗯");
    expect(brief).not.toContain("那个");
    expect(brief).not.toContain("呃");
  });

  it("removes subtitle cue scaffolding", () => {
    const summary = [
      "1",
      "00:00:01,000 --> 00:00:04,000",
      "嗯，今天我们聊聊浏览器扩展的性能优化。",
      "2",
      "00:00:04,000 --> 00:00:08,000",
      "重点是减少不必要的重排。"
    ].join("\n");

    expect(compactBrief(summary)).toBe("今天我们聊聊浏览器扩展的性能优化。");
  });

  it("preserves qualifications and units exactly as written", () => {
    const summary = "该方案在 30 分钟内可将能耗降低约 15%，但尚未在量产环境验证。";

    const brief = compactBrief(summary);

    expect(brief).toBe(summary);
    expect(brief).toContain("30 分钟");
    expect(brief).toContain("约 15%");
    expect(brief).toContain("尚未");
  });

  it("keeps a bracketed remark that is not a sound tag", () => {
    const summary = "该结论（详见附录）仍需进一步验证。";
    expect(compactBrief(summary)).toBe(summary);
  });

  it("prefers the first meaningful sentence over a short opener", () => {
    const summary =
      "今天天气不错。这个视频详细讲解了如何使用 Rust 编写异步爬虫，并对比了 tokio 与 async-std 的性能差异。";

    expect(compactBrief(summary)).toBe(
      "这个视频详细讲解了如何使用 Rust 编写异步爬虫，并对比了 tokio 与 async-std 的性能差异。"
    );
  });

  it("caps a long sentence at about 100 characters with one ellipsis", () => {
    const summary =
      "在本次实验中，研究团队对若干关键指标进行了系统性观测与记录，结果显示在持续 120 分钟的运行过程中，系统整体能耗下降约 18%，同时响应延迟保持在 250 毫秒以内，尚未出现明显异常，后续仍需更多样本验证。";

    const brief = compactBrief(summary);

    expect(brief.length).toBeLessThanOrEqual(100);
    expect(brief.endsWith("…")).toBe(true);
    expect(brief).not.toContain("\n");
    expect(brief).not.toMatch(/\d$/);
  });

  it("drops a number with its unit whole instead of splitting it", () => {
    const summary = "甲".repeat(96) + "30分钟，其余内容略。";

    const brief = compactBrief(summary);

    expect(brief.length).toBeLessThanOrEqual(100);
    expect(brief.endsWith("…")).toBe(true);
    expect(brief).not.toContain("30");
    expect(brief).not.toContain("分");
  });

  it("never invents text that is absent from the input", () => {
    const summary =
      "【要点】\n嗯，这个视频在 2024 年对比了两种方案：方案甲成本约 5000 元，但维护复杂；方案乙成本不超过 3000 元，尚未在生产环境验证。";

    const brief = compactBrief(summary);

    expect(brief.length).toBeGreaterThan(0);
    for (const char of brief.replace(/…/g, "").replace(/\s/g, "")) {
      expect(summary.includes(char)).toBe(true);
    }
    expect(brief).not.toContain("\n");
  });
});
