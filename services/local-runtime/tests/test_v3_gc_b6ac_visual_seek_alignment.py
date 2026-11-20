"""GC-B6AD — the GC-B6AC Python regressions, corrected to the separation.

GC-B6AC added a PRODUCT-side predicate: every chapter had to cite a frame
whose timestamp lies inside that chapter's derived interval, and the Provider
request stated the same rule as a candidate contract sentence. That predicate
was neither a PRD requirement nor needed by the screenshot/seek alignment
oracle: the CAPTURE layer selects the representative PNG-backed frame by
AVAILABILITY inside the chapter window and never by citation.

This file therefore keeps the GC-B6AC intent where it belongs — the display
side, exercised by the Node capture/bundle tests — and asserts the RESTORED
product semantics here: a visual catalogue does not constrain the semantic
citations of a candidate, and every other frozen rule stays fatal.

Nothing here starts a Chrome, reads a Cookie, calls a Provider, downloads
media or runs a real BVID.
"""

from __future__ import annotations

import pytest

from navia_runtime.modules.media_companion.comprehension import quality
from navia_runtime.modules.media_companion.comprehension.diagnostics import (
    candidate_contract_requirements,
)
from navia_runtime.modules.media_companion.comprehension.quality import (
    validate_grounded_comprehension,
)
from navia_runtime.modules.media_companion.comprehension.synthesis import (
    MiniMaxGroundedSynthesisProvider,
)
from navia_runtime.modules.media_companion.task_store import MediaTaskStoreError

TASK_ID = "media_task_0123456789abcdef0123456789abcdef"


def item(index: int, start: int, kind: str) -> dict:
    return {
        "evidenceId": f"mtr_{index:032d}",
        "kind": kind,
        "timestampStartMs": start,
        "timestampEndMs": start + 100,
        "text": f"第 {index} 条直接证据包含足够的可核验语义内容。",
    }


def visual_evidence() -> list[dict]:
    """A catalogue that DOES contain frames; the frames are NOT cited."""
    return [
        item(1, 0, "transcript"),
        item(2, 100, "frame"),
        item(3, 1_000, "frame"),
        item(4, 2_000, "transcript"),
    ]


def text_only_evidence() -> list[dict]:
    """A catalogue without any frame."""
    return [
        item(1, 0, "transcript"),
        item(2, 2_000, "transcript"),
    ]


def candidate_for(evidence: list[dict]) -> dict:
    """A semantically valid candidate that cites NO frame."""
    first = evidence[0]["evidenceId"]
    last = evidence[-1]["evidenceId"]
    return {
        "brief": {
            "text": "视频完整说明了开场背景、中段论证以及最终结论和适用边界。",
            "evidenceIds": [first, last],
        },
        "claims": [
            {"text": "第一条核心表达具有直接证据支持。", "evidenceIds": [first]},
            {"text": "第二条核心表达说明最终结论边界。", "evidenceIds": [last]},
        ],
        "chapters": [
            {
                "title": "开场背景说明",
                "thesis": "第一章说明问题背景和初始论证。",
                "evidenceIds": [first],
                "relationToPrevious": "opening",
            },
            {
                "title": "结论边界说明",
                "thesis": "第二章给出结论并说明适用边界。",
                "evidenceIds": [last],
                "relationToPrevious": "conclusion",
            },
        ],
        "unresolvedEvidenceConflict": False,
    }


def validate(value: dict, evidence: list[dict]) -> dict:
    return validate_grounded_comprehension(
        value,
        evidence,
        task_id=TASK_ID,
        task_revision=7,
        source_identity="portal:bilibili:BV1v58B6GEan:unit:p1",
        evidence_catalog_sha256="a" * 64,
        media_duration_ms=max(item["timestampEndMs"] for item in evidence),
        receipt={
            "providerId": "provider",
            "modelId": "model",
            "outboundDerivedTextSha256": "b" * 64,
            "requestCount": 1,
            "usage": {},
            "rawMediaUploadCount": 0,
        },
    )


def test_a_visual_catalogue_does_not_constrain_the_semantic_citations() -> None:
    """The available frames are DISPLAY material; they are not a citation duty."""
    evidence = visual_evidence()
    derivative = validate(candidate_for(evidence), evidence)
    assert derivative["quality"]["status"] == "complete"
    assert derivative["quality"]["failureCodes"] == []
    # The published citations are EXACTLY the Provider's own citations.
    assert [chapter["evidenceIds"] for chapter in derivative["chapters"]] == [
        [evidence[0]["evidenceId"]],
        [evidence[-1]["evidenceId"]],
    ]


def test_the_pre_enforcement_and_the_independent_validator_agree() -> None:
    """The adapter pre-validator and the independent validator agree again."""
    evidence = visual_evidence()
    assert MiniMaxGroundedSynthesisProvider._stage_b_temporal_candidate_valid(
        candidate_for(evidence), evidence
    ) is True
    validate(candidate_for(evidence), evidence)


def test_text_only_candidate_remains_supported() -> None:
    evidence = text_only_evidence()
    derivative = validate(candidate_for(evidence), evidence)
    assert derivative["quality"]["status"] == "complete"


def test_the_candidate_contract_no_longer_states_a_frame_citation_rule() -> None:
    """The Provider request states no frame-citation duty any more."""
    visual = candidate_contract_requirements(evidence=visual_evidence())
    text = candidate_contract_requirements(evidence=text_only_evidence())
    assert all("frame" not in line for line in visual["requirements"])
    assert all("frame" not in line for line in text["requirements"])


def test_the_product_side_frame_predicate_is_gone() -> None:
    """The removed owner is gone: availability is not a product acceptance rule."""
    assert not hasattr(quality, "chapters_have_visual_frame_coverage")


def test_a_genuine_temporal_error_is_still_fatal() -> None:
    """The separation does not weaken the frozen temporal contract."""
    evidence = visual_evidence()
    value = candidate_for(evidence)
    # The SECOND chapter repeats the FIRST anchor: the anchors no longer
    # increase strictly.
    value["chapters"][1]["evidenceIds"] = [evidence[0]["evidenceId"]]
    assert MiniMaxGroundedSynthesisProvider._stage_b_temporal_candidate_valid(
        value, evidence
    ) is False
    with pytest.raises(MediaTaskStoreError) as raised:
        validate(value, evidence)
    assert raised.value.code == "V3510B_CHAPTER_TIME_INVALID"
