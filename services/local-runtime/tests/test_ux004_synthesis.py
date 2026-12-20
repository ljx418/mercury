"""UX004-C: deterministic qualifier-preserving bounding of grounded synthesis.

Before/after comparison against the legacy blind tail cut. No Provider call,
no network, no model, no budget change: every case is a pure function check.
"""
from __future__ import annotations

import pathlib
import sys

RUNTIME_ROOT = pathlib.Path(__file__).resolve().parents[1]
if str(RUNTIME_ROOT) not in sys.path:
    sys.path.insert(0, str(RUNTIME_ROOT))

from navia_runtime.modules.media_companion.comprehension import synthesis  # noqa: E402
from navia_runtime.modules.media_companion.comprehension.synthesis import (  # noqa: E402
    bounded_qualifier_text,
    qualifier_bearing,
    select_key_points,
    validate_synthesis,
)


def _legacy_cut(value: str, limit: int) -> str:
    """The BEFORE behaviour: a blind tail cut."""

    return " ".join(str(value or "").split())[:limit]


def test_bounded_text_keeps_the_data_unit_the_tail_cut_dropped() -> None:
    head = "实验在受控环境下重复了多次。"
    tail = "命中率上限为 87%，且只在预热完成后成立。"
    text = head + "实验人员逐项记录了缓存命中率的变化并整理了全部原始记录。" + tail
    before = _legacy_cut(text, 40)
    after = bounded_qualifier_text(text, 40)
    assert "87%" not in before
    assert after == head + "…" + tail
    assert len(after) <= 40


def test_bounded_text_keeps_time_causal_and_visual_qualifiers() -> None:
    head = "流程分为三步。"
    tail = "画面与字幕不一致。因为采样有限，结论仅在 3 分钟内成立。"
    text = head + "演示者逐项介绍流程并详细说明记录方式。" * 3 + tail
    limit = 44
    before = _legacy_cut(text, limit)
    after = bounded_qualifier_text(text, limit)
    assert "画面" not in before and "字幕" not in before
    assert after == head + "…" + tail
    assert qualifier_bearing(after)
    assert len(after) <= limit


def test_bounded_text_never_rewrites_and_is_deterministic() -> None:
    text = "第一条普通说明。第二条普通说明。第三条普通说明。前提是样本量不少于 30 个，否则结论不成立。"
    first = bounded_qualifier_text(text, 34)
    second = bounded_qualifier_text(text, 34)
    assert first == second
    assert len(first) <= 34 < len(text)
    assert first.endswith("前提是样本量不少于 30 个，否则结论不成立。")
    # every clause of the output is a verbatim clause of the input
    assert all(clause in text for clause in first.split("…") if clause)


def test_bounded_text_marks_each_gap_once_in_original_order() -> None:
    filler = "这里是可以省略的背景材料。" * 4
    text = filler.join(["摘要。", "仅在预热后成立。", "画面显示 87%。", ""])
    expected = "摘要。…仅在预热后成立。…画面显示 87%。…"
    assert bounded_qualifier_text(text, len(expected)) == expected
    assert bounded_qualifier_text(text, 0) == ""


def test_bounded_text_returns_fitting_text_unchanged() -> None:
    assert bounded_qualifier_text(" 短文本 保留  ", 100) == "短文本 保留"


def test_bounded_text_falls_back_to_cut_without_clauses() -> None:
    text = "无句读的连续长文本" * 30
    after = bounded_qualifier_text(text, 20)
    assert after == _legacy_cut(text, 20)


def test_key_point_selection_prefers_qualifiers_over_the_tail() -> None:
    points = [
        "普通要点一：概述背景。",
        "普通要点二：概述过程。",
        "普通要点三：概述结果。",
        "普通要点四：概述影响。",
        "普通要点五：概述范围。",
        "限制条件：仅在 12 帧每秒且画面清晰时成立。",
    ]
    before = points[:5]
    after = select_key_points(points, 5)
    assert "12 帧每秒" not in " ".join(before)
    assert "12 帧每秒" in " ".join(after)
    assert len(after) == 5
    # the kept points keep their original relative order
    assert [points.index(item) for item in after] == sorted(points.index(item) for item in after)
    # trimming only removes claims: no point is created or rewritten
    assert all(item in points for item in after)


def test_key_point_selection_keeps_short_lists_unchanged() -> None:
    points = ["要点一。", "要点二。"]
    assert select_key_points(points, 5) == points


def _evidence() -> list[dict[str, object]]:
    return [
        {"evidenceId": "mev_1", "kind": "caption", "timestampStartMs": 0, "timestampEndMs": 1000},
        {"evidenceId": "mev_2", "kind": "ocr", "timestampStartMs": 1000, "timestampEndMs": 2000},
    ]


def test_validate_synthesis_keeps_qualifier_point_and_note() -> None:
    note = "字幕与画面一致。" + "补充说明。" * 110 + "画面与字幕冲突时以字幕为准。"
    candidate = {
        "summary": "一段足够长的摘要，用于满足既有长度合同，覆盖主题、展开与结论。",
        "chapters": [
            {
                "title": "第一章概述",
                "thesis": "第一章的结论，内容足够长以满足既有合同。",
                "keyPoints": [
                    "普通要点一：概述背景。",
                    "普通要点二：概述过程。",
                    "普通要点三：概述结果。",
                    "普通要点四：概述影响。",
                    "普通要点五：概述范围。",
                    "限制条件：仅在采样间隔不超过 200 毫秒时成立。",
                ],
                "evidenceIds": ["mev_1"],
                "evidenceNote": note,
                "relationToPrevious": "opening",
            },
            {
                "title": "第二章分析",
                "thesis": "第二章的结论，内容足够长以满足既有合同。",
                "keyPoints": ["要点一：说明。", "要点二：说明。"],
                "evidenceIds": ["mev_2"],
                "evidenceNote": "",
                "relationToPrevious": "continuation",
            },
        ],
    }
    validated = validate_synthesis(candidate, _evidence())
    chapter = validated["chapters"][0]
    assert len(chapter["keyPoints"]) == 5
    assert any("200 毫秒" in point for point in chapter["keyPoints"])
    assert len(chapter["evidenceNote"]) <= 500
    assert chapter["evidenceNote"].endswith("…画面与字幕冲突时以字幕为准。")
    assert _legacy_cut(note, 500).find("画面与字幕冲突") == -1


def test_module_contract_unchanged() -> None:
    # fields, budgets, capacity and request bounds are untouched
    assert synthesis._MAX_CHUNK_CHARS == 18_000
    assert synthesis._MAX_EVIDENCE_ITEMS == 240
    assert synthesis._STAGE_B_MAX_REQUESTS == 8
    assert synthesis.MAX_PROVIDER_RESPONSE_BYTES == 65536
