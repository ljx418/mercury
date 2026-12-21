import { describe, expect, it } from "vitest";
import { evidenceContext } from "./evidenceContext";

describe("evidenceContext stance", () => {
  it("keeps a plain statement neutral", () => {
    expect(evidenceContext("去年该市产值12.5%，税收3.2亿元。").stance).toBe("neutral");
  });
  it("detects a denial-plus-fabrication rebuttal", () => {
    expect(evidenceContext("没有任何媒体报道过这项说法，纯属谣言。").stance).toBe("rebuttal");
  });

  it("detects a not-this-but-that rebuttal", () => {
    expect(evidenceContext("这不是一次意外，而是长期管理缺失。").stance).toBe("rebuttal");
  });

  it("does not turn plain negation into a rebuttal", () => {
    expect(evidenceContext("该市没有增长3.5%，也没有出现任何问题。").stance).toBe("neutral");
  });

  it("marks reported speech as attributed", () => {
    expect(evidenceContext("据当地通报称，2023年该区投入1.5亿元。").stance).toBe("attributed");
  });

  it("treats official confirmation as attributed, bare approval as neutral", () => {
    expect(evidenceContext("官方证实该项目已获批准。").stance).toBe("attributed");
    expect(evidenceContext("该项目已获批准。").stance).toBe("neutral");
  });

  it("marks rhetorical questions", () => {
    expect(evidenceContext("难道这笔3.4亿元的资金不该公开吗？").stance).toBe("question");
  });

  it("marks hedged statements as uncertain", () => {
    expect(evidenceContext("预计明年产量可能达到9.8%。").stance).toBe("uncertain");
  });

  it("returns an empty neutral context for blank input", () => {
    expect(evidenceContext("")).toEqual({ stance: "neutral", data: [], entities: [] });
  });
});

describe("evidenceContext data", () => {
  it("keeps decimals, percent and 亿元 without merging mentions", () => {
    const text = "去年该市产值12.5%，税收3.2亿元。";
    const result = evidenceContext(text);
    expect(result.data).toEqual([
      { value: "12.5", unit: "%", period: "", comparison: "", sentence: text },
      { value: "3.2", unit: "亿元", period: "", comparison: "", sentence: text },
    ]);
  });

  it("reads a time range as period and the preceding qualifier as comparison", () => {
    const text = "2020年至2023年产量增长8.6%。";
    expect(evidenceContext(text).data).toEqual([
      { value: "8.6", unit: "%", period: "2020年至2023年", comparison: "增长", sentence: text },
    ]);
  });

  it("keeps an explicit negation inside the comparison excerpt", () => {
    const text = "该市没有增长3.5%，也没有出现任何问题。";
    expect(evidenceContext(text).data[0].comparison).toBe("没有增长");
  });

  it("uses a single year as period when no range is present", () => {
    const text = "据当地通报称，2023年该区投入1.5亿元。";
    expect(evidenceContext(text).data).toEqual([
      { value: "1.5", unit: "亿元", period: "2023年", comparison: "", sentence: text },
    ]);
  });

  it("does not infer a comparison or period that the sentence lacks", () => {
    const text = "难道这笔3.4亿元的资金不该公开吗？";
    expect(evidenceContext(text).data[0]).toMatchObject({
      value: "3.4",
      unit: "亿元",
      period: "",
      comparison: "",
      sentence: text,
    });
  });

  it("still extracts data from a rebutted sentence and keeps the original sentence", () => {
    const text = "有人说增长20%，但没有任何机构报道过这一数字。";
    const result = evidenceContext(text);
    expect(result.stance).toBe("rebuttal");
    expect(result.data).toEqual([
      { value: "20", unit: "%", period: "", comparison: "增长", sentence: text },
    ]);
  });

  it("ignores ordinals and time expressions", () => {
    expect(evidenceContext("第3名在12个月内完成。").data).toEqual([]);
  });
});

describe("evidenceContext entities", () => {
  it("keeps similarly named places distinct and unmerged", () => {
    const text = "通报显示，洪江市与洪江区的口径不同，洪江市未被合并统计。";
    expect(evidenceContext(text).entities).toEqual(["洪江市", "洪江区"]);
  });

  it("drops generic references instead of guessing a place", () => {
    expect(evidenceContext("该市与某区均未公布数据。").entities).toEqual([]);
  });
});
  it("preserves signed amounts, grouping and currency", () => {
    expect(evidenceContext("差额为-1,200.5万元人民币。").data[0]).toMatchObject({ value:"-1,200.5", unit:"万元人民币" });
  });
