"""Pure argument-cue helpers for comprehension prompts (UX007).

Deterministic, offline, side-effect free: no I/O, no network, no generation,
no factual claims. Only fixed Chinese cue labels are derived from surface
markers of a text; nothing is inferred about truth.
"""

from __future__ import annotations

import re
from typing import Any

#: Hard bounds of the two helpers.
MAX_ARGUMENT_SIGNALS = 4
MAX_EVIDENCE_FOCUS = 6
MAX_ITEM_CUES = 4

#: Scan bound per text, so one pathological row cannot dominate the pass.
_SCAN_LIMIT = 20_000

#: The FIXED cue vocabulary, in priority order. Every label is a surface
#: signal, never a judgement about the content.
CUE_LABELS: tuple[str, ...] = (
    "明确否定",
    "竞争性主张",
    "归属主张",
    "条件或限制",
    "因果机制",
    "相关表述",
    "比较或单位",
    "个案举例",
    "视觉冲突",
)

_NEGATION = re.compile(r"(并非|不是|没有|并未|未曾|无法|不能|不得|禁止|否认|不成立|不存在|排除|未提及|缺乏)")
_COMPETING = re.compile(r"(但是|然而|不过|相反|反之|与此不同|另一种|另一派|争议|分歧|矛盾|不一致|各执一词)")
_ATTRIBUTED = re.compile(
    r"(表示|认为|称|指出|强调|声称|宣称|主张|据[^，。；]{1,10}(?:说|称|报道|透露|介绍)"
    r"|数据显示|研究(?:显示|表明|认为)|专家|教授|发言人|负责人|作者|网友|评论区)"
)
_CONDITION = re.compile(
    r"(如果|若|除非|前提|只有|只要|否则|取决于|仅限|只在|仅在|限制|条件|必须|上限|下限|最多|最少|截至|以内)"
)
_CAUSAL = re.compile(r"(因为|所以|因此|因而|导致|引起|造成|由于|使得|之所以|机制|原理|从而)")
_CORRELATION = re.compile(r"(相关|关联|伴随|同步|成正比|同时出现|同时发生|巧合|碰巧)")
_COMPARISON = re.compile(
    r"(相比|相较|比起|高于|低于|超出|多于|少于|增加|减少|增长|下降|翻倍|倍增|最(?:高|低|多|少|大|小))"
    r"|(\d+(?:\.\d+)?\s*(?:%|％|倍|元|美元|万|亿|公斤|千克|克|米|公里|秒|分钟|小时|天|年|次))"
)
_CASE = re.compile(r"(例如|比如|譬如|举例|案例|个案|以[^，。；]{1,12}为例|举个例子)")
_VISUAL = re.compile(r"(画面|字幕|OCR|截图|图表|屏幕|标注|视觉|镜头)")
_VISUAL_CONFLICT = re.compile(r"(冲突|不一致|矛盾|不符|相反|对不上|互相作证)")


def _scannable(value: Any) -> str:
    """The bounded text of one untrusted value, or an empty string."""

    if not isinstance(value, str):
        return ""
    return value[:_SCAN_LIMIT]


def _cue_set(text: str) -> set[str]:
    """The cue labels of one bounded text. Never returns a claim."""

    if not text:
        return set()
    found: set[str] = set()
    if _NEGATION.search(text):
        found.add("明确否定")
    if _COMPETING.search(text):
        found.add("竞争性主张")
    if _ATTRIBUTED.search(text):
        found.add("归属主张")
    if _CONDITION.search(text):
        found.add("条件或限制")
    if _CAUSAL.search(text):
        found.add("因果机制")
    if _CORRELATION.search(text):
        found.add("相关表述")
    if _COMPARISON.search(text):
        found.add("比较或单位")
    if _CASE.search(text):
        found.add("个案举例")
    if _VISUAL.search(text) and _VISUAL_CONFLICT.search(text):
        found.add("视觉冲突")
    return found


def _ordered(cues: set[str], limit: int) -> list[str]:
    """Cue labels in the FIXED priority order, deduplicated and bounded."""

    return [label for label in CUE_LABELS if label in cues][:limit]


def argument_signals(text: str) -> list[str]:
    """At most MAX_ARGUMENT_SIGNALS fixed cue labels of one text.

    Returns [] for malformed or empty input. The labels are surface cues
    for prompt guidance only; they assert nothing about the content.
    """

    return _ordered(_cue_set(_scannable(text)), MAX_ARGUMENT_SIGNALS)


def evidence_focus(evidence: list[dict]) -> list[dict]:
    """At most MAX_EVIDENCE_FOCUS salient evidence hints, verbatim ids.

    Each hint carries ONLY ``evidenceId`` and ``cues``. Priority follows
    CUE_LABELS: explicit negation, competing claims, attributed claims,
    conditions/limits, causal mechanism vs correlation, comparison and
    units, cases, visual conflict. Rows without a cue, without a usable
    string id, or malformed rows are dropped; ids are never rewritten.
    """

    if not isinstance(evidence, (list, tuple)):
        return []
    ranked: list[tuple[int, int, int, str, list[str]]] = []
    for index, item in enumerate(evidence):
        if not isinstance(item, dict):
            continue
        evidence_id = item.get("evidenceId")
        if not isinstance(evidence_id, str) or not evidence_id:
            continue
        cues = _ordered(_cue_set(_scannable(item.get("text"))), MAX_ITEM_CUES)
        if not cues:
            continue
        rank = CUE_LABELS.index(cues[0])
        ranked.append((rank, -len(cues), index, evidence_id, cues))
    ranked.sort(key=lambda row: row[:3])
    return [
        {"evidenceId": evidence_id, "cues": cues}
        for _, _, _, evidence_id, cues in ranked[:MAX_EVIDENCE_FOCUS]
    ]


def original_anchors(evidence: list[dict]) -> list[dict]:
    """Revisit complete source sentences across the timeline in the existing merge call."""
    anchors = []
    # Reserve two places per time band so a dense introduction cannot crowd out a correction.
    for band in range(3):
        group = evidence[band * len(evidence) // 3:(band + 1) * len(evidence) // 3]
        by_id = {item["evidenceId"]: item for item in group}
        for hint in evidence_focus(group):
            item = by_id[hint["evidenceId"]]
            for sentence in re.split(r"(?<=[。！？!?])|\n", item["text"]):
                if len(sentence) <= 220 and hint["cues"][0] in argument_signals(sentence):
                    anchors.append({"evidenceId": hint["evidenceId"], "kind": item["kind"],
                                    "excerpt": sentence, "cues": argument_signals(sentence)})
                    break
            if len(anchors) >= 2 * (band + 1):
                break
    return anchors
