from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Literal


RuntimeProfile = Literal["chat", "agent"]
ContextStrategyType = Literal["model_only", "page_context", "session_context"]

CHAT_INTENTS = {"general_chat", "page_qa", "summarize_page", "mindmap_page", "explain_selection", "rewrite", "translate", "unknown"}
PAGE_CONTEXT_INTENTS = {"page_qa", "summarize_page", "mindmap_page", "explain_selection"}
DEFERRED_INTENTS = {"weather_lookup", "web_search", "realtime_news", "deep_research", "slide_generation", "code_task"}
DEFERRED_MESSAGE = "这个能力会在后续版本开放。当前我可以先帮你做页面总结、问答或 Mindmap。"


@dataclass(frozen=True)
class ContextStrategy:
    type: ContextStrategyType
    sources: list[str]


@dataclass(frozen=True)
class ProfileResolution:
    profile: RuntimeProfile
    core_provider: str | None
    llm_provider_id: str | None
    model: str | None
    tool_policy: dict[str, Any]
    enabled: bool
    fallback_reason: str | None = None


def default_profiles(core_provider: str | None = None, llm_provider_id: str | None = None, model: str | None = None) -> dict[str, dict[str, Any]]:
    chat_core = core_provider or "piagent"
    base_policy = {"mode": "disabled", "allowedTools": []}
    return {
        "chat": {
            "profile": "chat",
            "coreProvider": chat_core,
            "llmProviderId": llm_provider_id,
            "model": model,
            "toolPolicy": base_policy,
            "enabled": True,
        },
        "agent": {
            "profile": "agent",
            "coreProvider": "piagent",
            "llmProviderId": llm_provider_id,
            "model": model,
            "toolPolicy": base_policy,
            "enabled": False,
        },
    }


def normalize_profile(value: Any) -> RuntimeProfile:
    return "agent" if value == "agent" else "chat"


# The topic of a page that is ALREADY bound to the session is not a request
# for a live external capability. These are the MESSAGE level markers that
# the user asks about the bound page.
PAGE_GROUNDING_MARKERS = ("只依据本页", "只根据本页", "根据本页", "根据当前", "当前页面", "这个页面",
                          "本页", "这页", "这篇", "这篇文章", "当前内容", "上面内容", "这段", "页面里")
# The intents that request a REAL external capability. They are scanned
# BEFORE the topic intents: a topic word of the bound page (新闻/天气) must
# never mask a real capability request (PPT/代码/研究/搜索).
CAPABILITY_INTENT_TOKENS = (
    ("web_search", ("搜索", "search", "查一下", "google", "联网")),
    ("deep_research", ("deep research", "深度研究", "深入研究")),
    ("slide_generation", ("ppt", "幻灯片", "演示文稿")),
    ("code_task", ("code task", "代码任务", "改代码", "写代码")),
)
# The intents that describe a TOPIC the bound page can also be about.
TOPIC_INTENT_TOKENS = (
    ("weather_lookup", ("天气", "weather", "气温")),
    ("realtime_news", ("新闻", "news", "资讯", "实时")),
)
# Only the topic intents may be released by a grounded page question. Every
# other deferred intent IS a request for an external capability, whatever the
# bound page says.
PAGE_TOPIC_DEFERRED_INTENTS = frozenset(intent for intent, _ in TOPIC_INTENT_TOKENS)
# An explicit request for a live external capability. It vetoes the page
# grounding, so an arbitrary caller intent can never release it.
LIVE_CAPABILITY_REQUEST_MARKERS = ("实时", "联网", "上网", "搜索", "搜一下", "搜下",
                                   "查一下", "查查", "帮我查", "帮我搜", "帮我找",
                                   "查询", "获取", "拉取", "google", "web search")


def detect_deferred_intent(
    message: str,
    intent_hint: str | None = None,
    *,
    intent: str | None = None,
    has_active_page: bool = False,
) -> str | None:
    """Decide whether this turn asks for a live external capability.

    The decision needs the ACTUAL context of the turn: the page that the
    Runtime session bound, and the resolved task intent. Without them a
    topic word of the bound page is indistinguishable from a request for
    live data, and the conservative answer stays a refusal.
    """
    if intent_hint in DEFERRED_INTENTS:
        return intent_hint
    if intent in DEFERRED_INTENTS:
        return intent
    lowered = message.lower()
    scanned = scan_deferred_intent(lowered)
    if scanned is None:
        return None
    if has_active_page and is_grounded_page_question(lowered, intent, scanned):
        return None
    return scanned


def scan_deferred_intent(lowered: str) -> str | None:
    for intent, tokens in CAPABILITY_INTENT_TOKENS + TOPIC_INTENT_TOKENS:
        if any(token in lowered for token in tokens):
            return intent
    return None


def is_grounded_page_question(lowered: str, intent: str | None, deferred: str | None = None) -> bool:
    """A question about the page that is already bound to the session.

    It needs the resolved context intent OR the message level grounding
    evidence, and NO explicit request for a live external capability.

    Only the deferred intents that describe a TOPIC of the bound page can be
    released. A request to generate a slide, to write code, to search or to
    research stays an external capability whatever the page says, and a
    page question that ALSO asks for live data keeps the refusal.
    """
    if deferred is not None and deferred not in PAGE_TOPIC_DEFERRED_INTENTS:
        return False
    if any(marker in lowered for marker in LIVE_CAPABILITY_REQUEST_MARKERS):
        return False
    if intent is not None and resolve_context_strategy(intent, lowered).type == "page_context":
        return True
    return any(marker in lowered for marker in PAGE_GROUNDING_MARKERS)


def resolve_context_strategy(intent: str, message: str) -> ContextStrategy:
    if intent in PAGE_CONTEXT_INTENTS:
        return ContextStrategy("page_context", ["active_page"])
    lowered = message.lower()
    if any(token in lowered for token in ["当前页面", "这个页面", "这页", "这篇", "这篇文章", "这段", "上面内容"]):
        return ContextStrategy("page_context", ["active_page"])
    if intent in {"rewrite", "translate"} and any(token in lowered for token in ["这段", "选中", "当前页面"]):
        return ContextStrategy("page_context", ["active_page"])
    return ContextStrategy("model_only", [])


def resolve_profile(settings: dict[str, Any], body: dict[str, Any]) -> ProfileResolution:
    requested_profile = normalize_profile(body.get("profile") or settings.get("defaultProfile"))
    profiles = settings.get("profiles") if isinstance(settings.get("profiles"), dict) else default_profiles(
        settings.get("coreProvider"),
        settings.get("defaultProviderId"),
        settings.get("defaultModel"),
    )
    profile_config = profiles.get(requested_profile) if isinstance(profiles.get(requested_profile), dict) else {}
    return ProfileResolution(
        profile=requested_profile,
        core_provider=body.get("coreProvider") or profile_config.get("coreProvider") or settings.get("coreProvider"),
        llm_provider_id=body.get("llmProviderId") or profile_config.get("llmProviderId") or settings.get("defaultProviderId"),
        model=body.get("model") or profile_config.get("model") or settings.get("defaultModel"),
        tool_policy=profile_config.get("toolPolicy") if isinstance(profile_config.get("toolPolicy"), dict) else {"mode": "disabled", "allowedTools": []},
        enabled=bool(profile_config.get("enabled", requested_profile == "chat")),
    )
