import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { detectChatIntent, intentRequiresPageContext, isDeferredIntent } from "./chatIntent";

/**
 * The page topic question of the W7 defect. It is NOT reworded: the product
 * must not send an explicit capability intent for a question about the page
 * the session already bound.
 */
const GROUNDED_NEWS_QUESTION = "根据当前新闻，旅行者一号达到了什么里程碑？只依据本页回答。";

describe("the ordinary Chat intent classification", () => {
  it("keeps a question about the bound page a page question", () => {
    expect(detectChatIntent(GROUNDED_NEWS_QUESTION)).toBe("page_qa");
    expect(detectChatIntent("本页提到的天气是什么？")).toBe("page_qa");
    expect(detectChatIntent("只依据本页，旅行者一号达到了什么里程碑？")).toBe("page_qa");
    expect(isDeferredIntent(detectChatIntent(GROUNDED_NEWS_QUESTION))).toBe(false);
  });

  it("reads the page for a page question", () => {
    expect(intentRequiresPageContext(detectChatIntent(GROUNDED_NEWS_QUESTION), GROUNDED_NEWS_QUESTION)).toBe(true);
  });

  it("never lets a page topic mask a real capability request", () => {
    expect(detectChatIntent("根据当前新闻，帮我生成PPT")).toBe("slide_generation");
    expect(detectChatIntent("只依据本页新闻，帮我改代码")).toBe("code_task");
    expect(isDeferredIntent(detectChatIntent("根据当前新闻，帮我生成PPT"))).toBe(true);
    expect(isDeferredIntent(detectChatIntent("只依据本页新闻，帮我改代码"))).toBe(true);
  });

  it("keeps every external capability request refused", () => {
    const requests: [string, string][] = [
      ["帮我联网搜索最新新闻", "web_search"],
      ["根据当前页面，请实时查询北京天气", "weather_lookup"],
      ["只依据本页，帮我生成PPT演示文稿", "slide_generation"],
      ["只依据本页，帮我写代码", "code_task"],
      ["只依据本页，帮我做一次深度研究", "deep_research"]
    ];
    for (const [message, expected] of requests) {
      expect(detectChatIntent(message)).toBe(expected);
      expect(isDeferredIntent(detectChatIntent(message))).toBe(true);
    }
  });

  it("keeps a topic word without a page question a live request", () => {
    expect(detectChatIntent("今天北京天气怎么样？")).toBe("weather_lookup");
    expect(detectChatIntent("最新新闻有什么")).toBe("realtime_news");
    // No page question: the ordinary chat does not read a page for it.
    expect(intentRequiresPageContext(detectChatIntent("今天北京天气怎么样？"), "今天北京天气怎么样？")).toBe(false);
  });

  it("keeps the unrelated product intents", () => {
    expect(detectChatIntent("总结当前页面")).toBe("summarize_page");
    expect(detectChatIntent("生成当前页面的思维导图")).toBe("mindmap_page");
    expect(detectChatIntent("解释选中内容")).toBe("explain_selection");
    expect(detectChatIntent("这个页面的核心目标是什么？")).toBe("page_qa");
    expect(detectChatIntent("改写")).toBe("rewrite");
    expect(detectChatIntent("你好")).toBe("general_chat");
  });
});

describe("the one classification source", () => {
  const mainPath = [
    resolve(process.cwd(), "entrypoints/sidepanel/main.tsx"),
    resolve(process.cwd(), "apps/chrome-extension/entrypoints/sidepanel/main.tsx")
  ].find((candidate) => existsSync(candidate));
  expect(mainPath).toBeDefined();
  const mainSource = readFileSync(mainPath as string, "utf8");

  it("is consumed by the real sendChat and the bridges", () => {
    expect(mainSource).toContain('from "../../src/chatIntent"');
    // No second classifier and no forced intent in the side panel.
    expect(mainSource).not.toMatch(/function detectChatIntent/);
    expect(mainSource).not.toMatch(/function isDeferredIntent/);
    expect(mainSource).not.toMatch(/function intentRequiresPageContext/);
    expect(mainSource).not.toMatch(/sendChat\?\.\([^)]*,\s*"page_qa"/);
    expect(mainSource).not.toMatch(/sendChat\?\.\([^)]*,\s*"summarize_page"/);
    expect(mainSource).not.toMatch(/sendChat\?\.\([^)]*,\s*"mindmap_page"/);
    expect(mainSource).not.toMatch(/sendChat\([^)]*,\s*"page_qa"/);
    expect(mainSource).not.toMatch(/sendChat\([^)]*,\s*"summarize_page"/);
    expect(mainSource).not.toMatch(/sendChat\([^)]*,\s*"mindmap_page"/);
    expect(mainSource).toMatch(/const intent = detectChatIntent\(trimmed\)/);
    // The page capture decision uses the SAME shared helper.
    expect(mainSource).toMatch(/intentRequiresPageContext\(intent, trimmed\)/);
  });
});
