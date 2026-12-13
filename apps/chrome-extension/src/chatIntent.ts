import type { ChatIntent } from "./runtimeClient";

/**
 * The intent classification and the context decision of the ordinary Chat
 * input.
 *
 * This module is the SINGLE source for the normal input chain, the quick
 * actions and the e2e bridges: there is exactly ONE way to classify a
 * message. The Runtime stays the authority for the capability boundary, but
 * the client must never send an explicit capability intent for a question
 * about the page the session already bound. The topic of a bound page
 * (新闻/天气) is not a request for live data.
 */

/** The intents that ask for a live external capability. */
export const DEFERRED_CHAT_INTENTS: readonly ChatIntent[] = [
  "weather_lookup",
  "web_search",
  "realtime_news",
  "deep_research",
  "slide_generation",
  "code_task"
];

/** The intents that read the page bound to the session. */
export const PAGE_CONTEXT_CHAT_INTENTS: readonly ChatIntent[] = [
  "page_qa",
  "summarize_page",
  "mindmap_page",
  "explain_selection"
];

/**
 * The message markers that ask about the bound page. They mirror the
 * Runtime markers of the same name; the additional 文章 keeps the previous
 * client behaviour for a plain article reference.
 */
export const PAGE_GROUNDING_MARKERS: readonly string[] = [
  "只依据本页",
  "只根据本页",
  "根据本页",
  "根据当前",
  "当前页面",
  "这个页面",
  "本页",
  "这页",
  "这篇",
  "这篇文章",
  "当前内容",
  "上面内容",
  "这段",
  "页面里",
  "文章"
];

/** The message markers that ask for live external data. */
export const LIVE_CAPABILITY_MARKERS: readonly string[] = [
  "实时",
  "联网",
  "上网",
  "搜索",
  "搜一下",
  "搜下",
  "查一下",
  "查查",
  "帮我查",
  "帮我搜",
  "帮我找",
  "查询",
  "获取",
  "拉取",
  "google",
  "web search"
];

/**
 * The real external capability requests. They are matched BEFORE the topic
 * intents: a topic word of the bound page (新闻/天气) must never mask a
 * real capability request (PPT/代码/研究/搜索). The order and the tokens
 * are the ones of the Runtime owner
 * (navia_runtime.runtime_profile.scan_deferred_intent).
 */
const CAPABILITY_INTENT_PATTERNS: readonly (readonly [ChatIntent, RegExp])[] = [
  ["web_search", /搜索|search|查一下|google|联网/],
  ["deep_research", /deep research|深度研究|深入研究/],
  ["slide_generation", /ppt|幻灯片|演示文稿/],
  ["code_task", /code task|代码任务|改代码|写代码/]
];

/** The intents that describe a TOPIC the bound page can also be about. */
const TOPIC_INTENT_PATTERNS: readonly (readonly [ChatIntent, RegExp])[] = [
  ["weather_lookup", /天气|weather|气温/],
  ["realtime_news", /新闻|news|资讯|实时/]
];

/** The intents that consume the bound page. */
const PRODUCT_INTENT_PATTERNS: readonly (readonly [ChatIntent, RegExp])[] = [
  ["mindmap_page", /mindmap|mermaid|思维导图|脑图/],
  ["summarize_page", /总结|summary|summarize/],
  ["explain_selection", /解释选区|解释选中|selection|selected text/]
];

const REWRITE_PATTERN = /改写|rewrite|润色/;

/** The page markers that trigger the page capture, as before. */
const PAGE_CONTEXT_MARKERS: readonly string[] = [
  "当前页面",
  "这个页面",
  "这页",
  "这篇",
  "这篇文章",
  "这段",
  "上面内容"
];

function normalize(message: string): string {
  return message.trim().toLowerCase();
}

function containsAny(message: string, markers: readonly string[]): boolean {
  return markers.some((marker) => message.includes(marker));
}

function matchIntent(
  patterns: readonly (readonly [ChatIntent, RegExp])[],
  message: string
): ChatIntent | null {
  for (const [intent, pattern] of patterns) {
    if (pattern.test(message)) return intent;
  }
  return null;
}

/**
 * The message asks about the page the session bound and asks for NO live
 * external data.
 */
export function isPageGrounded(message: string): boolean {
  const normalized = normalize(message);
  if (containsAny(normalized, LIVE_CAPABILITY_MARKERS)) return false;
  return containsAny(normalized, PAGE_GROUNDING_MARKERS);
}

/**
 * The intent of an ordinary Chat message.
 *
 * A real capability request wins over any page topic, a question about the
 * bound page stays a page question even when the page talks about 新闻 or
 * 天气, and a topic word without a page question is still a request for
 * live data.
 */
export function detectChatIntent(message: string): ChatIntent {
  const normalized = normalize(message);
  const capability = matchIntent(CAPABILITY_INTENT_PATTERNS, normalized);
  if (capability) return capability;
  if (isPageGrounded(normalized)) {
    const product = matchIntent(PRODUCT_INTENT_PATTERNS, normalized);
    // The page markers of a grounded message are a page question.
    return product ?? "page_qa";
  }
  const topic = matchIntent(TOPIC_INTENT_PATTERNS, normalized);
  if (topic) return topic;
  const product = matchIntent(PRODUCT_INTENT_PATTERNS, normalized);
  if (product) return product;
  if (containsAny(normalized, PAGE_GROUNDING_MARKERS)) return "page_qa";
  if (REWRITE_PATTERN.test(normalized)) return "rewrite";
  return "general_chat";
}

/** The intent asks for a live external capability. */
export function isDeferredIntent(intent: ChatIntent): boolean {
  return DEFERRED_CHAT_INTENTS.includes(intent);
}

/** The turn has to read the page bound to the session. */
export function intentRequiresPageContext(intent: ChatIntent, message: string): boolean {
  if (PAGE_CONTEXT_CHAT_INTENTS.includes(intent)) return true;
  return containsAny(normalize(message), PAGE_CONTEXT_MARKERS);
}
