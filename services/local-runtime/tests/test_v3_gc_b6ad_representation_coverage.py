"""GC-B6AD — the semantic / display separation of the Stage B product.

GC-B6AC added a PRODUCT-side acceptance restriction: every chapter had to
cite a frame whose timestamp lies inside that chapter's derived interval. The
restriction was neither a PRD requirement nor needed by the screenshot/seek
alignment oracle, it was not satisfiable for a legal part of the input space
and it broke the six-source denominator of the child-06 run.

GC-B6AD removes that restriction ONLY. The frozen semantic rules (shape, id
membership, text ranges, first/last anchors, temporal coverage, balance,
conflict and brief/claim quality) stay fatal, and the CAPTURE gate stays
strict: a chapter without a real in-window PNG-backed frame, or with a
screenshot that does not equal its seek target, is still refused.

Nothing here starts a Chrome, reads a Cookie, calls a Provider, downloads
media or runs a real BVID: the adapter is the REAL production adapter and
only its HTTP transport is faked.
"""

from __future__ import annotations

import json
from typing import Any

import httpx
import pytest

from navia_runtime.modules.media_companion.comprehension.quality import (
    validate_grounded_comprehension,
)
from navia_runtime.modules.media_companion.comprehension.synthesis import (
    MiniMaxGroundedSynthesisProvider,
)
from navia_runtime.modules.media_companion.task_store import MediaTaskStoreError

PROVIDER = {
    "id": "minimax-cn-openai-vision",
    "model": "MiniMax-M3",
    "baseUrl": "https://provider.invalid",
    "apiKey": "test-only-secret",
    "adapterKind": "minimax_chat_completions",
}

CHUNK_BODY = {"summary": "分块概括", "sections": []}

TASK_ID = "media_task_" + "1" * 32


def item(index: int, start: int, end: int, kind: str) -> dict[str, Any]:
    return {
        "evidenceId": f"mtr_{index:032d}",
        "kind": kind,
        "timestampStartMs": start,
        "timestampEndMs": end,
        "text": f"第 {index} 段派生字幕文本，包含可核验的事实陈述与时间范围说明。",
    }


def visual_catalog() -> list[dict[str, Any]]:
    """A realistic catalogue: transcripts, frames, OCR and vision captions.

    The frame of the FIRST visual group shares its timestamp with the OCR and
    the vision caption of the SAME frame. There are TWO frames and the
    catalogue holds far more evidence items than frames.
    """
    return [
        item(1, 0, 900, "transcript"),
        item(2, 1_000, 1_001, "frame"),
        item(3, 1_000, 1_001, "ocr_block"),
        item(4, 1_000, 1_001, "vision_caption"),
        item(5, 2_000, 2_900, "transcript"),
        item(6, 3_000, 3_001, "frame"),
        item(7, 3_000, 3_001, "ocr_block"),
        item(8, 3_000, 3_001, "vision_caption"),
        item(9, 4_000, 4_900, "transcript"),
        item(10, 5_000, 5_900, "transcript"),
    ]


def ids(evidence: list[dict[str, Any]]) -> list[str]:
    return [record["evidenceId"] for record in evidence]


def transcripts(evidence: list[dict[str, Any]]) -> list[str]:
    return [record["evidenceId"] for record in evidence if record["kind"] == "transcript"]


def semantic_candidate(evidence: list[dict[str, Any]]) -> dict[str, Any]:
    """A semantically valid candidate that cites NO frame at all.

    The brief, the region coverage, the boundary evidence, the strictly
    increasing anchors and the balance rules are satisfied independently, so a
    different defect can never mask the tested path.
    """
    spoken = transcripts(evidence)
    first = spoken[0]
    middle = spoken[len(spoken) // 3]
    last = spoken[-1]
    return {
        "brief": {
            "text": "这段离线用例概括了视频的开场背景、中段的方法论证以及最后的结论与适用边界。",
            "evidenceIds": [first, middle, last],
        },
        "claims": [
            {"text": "第一条可核验的核心表达概括了开场背景与直接证据。", "evidenceIds": [first]},
            {"text": "第二条可核验的核心表达说明了最终结论与适用边界。", "evidenceIds": [last]},
        ],
        "chapters": [
            {
                "title": "开场背景与问题陈述",
                "thesis": "第一章说明视频的背景以及它要处理的核心问题。",
                "evidenceIds": [first],
                "relationToPrevious": "opening",
            },
            {
                "title": "中段方法与论证过程",
                "thesis": "第二章展开视频的方法、论证过程与其中的关键步骤。",
                "evidenceIds": [middle],
                "relationToPrevious": "continuation",
            },
            {
                "title": "结论与适用边界",
                "thesis": "第三章给出视频的结论并说明它的适用边界与限制。",
                "evidenceIds": [last],
                "relationToPrevious": "conclusion",
            },
        ],
        "unresolvedEvidenceConflict": False,
    }


def validate(candidate_value: dict[str, Any], evidence: list[dict[str, Any]]) -> dict[str, Any]:
    """The UNCHANGED independent V2.1 validator."""
    ordered = sorted(evidence, key=lambda record: (
        record["timestampStartMs"],
        record["timestampEndMs"],
        record["evidenceId"],
    ))
    return validate_grounded_comprehension(
        candidate_value,
        ordered,
        task_id=TASK_ID,
        task_revision=1,
        source_identity="portal:bilibili:BV1TEST00001:1:p1",
        evidence_catalog_sha256="0" * 64,
        media_duration_ms=max(record["timestampEndMs"] for record in ordered),
        receipt={
            "providerId": "minimax-cn-openai-vision",
            "modelId": "MiniMax-M3",
            "outboundDerivedTextSha256": "1" * 64,
            "requestCount": 1,
        },
        schema_version="v3-media-grounded-comprehension/v2.1",
    )


def candidate_requests(requests: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """The candidate requests only: the chunk extraction is a different task."""
    return [
        request for request in requests
        if request.get("task") != "extract_grounded_chapter_candidates"
    ]


def fake_provider(bodies: list[Any]) -> tuple[MiniMaxGroundedSynthesisProvider, list[dict[str, Any]]]:
    """The REAL adapter with a fake HTTP transport."""
    remaining = list(bodies)
    requests: list[dict[str, Any]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        envelope = json.loads(request.content.decode("utf-8"))
        payload = json.loads(envelope["messages"][-1]["content"])
        requests.append(payload)
        if payload.get("task") == "extract_grounded_chapter_candidates":
            body: Any = CHUNK_BODY
        else:
            body = remaining.pop(0) if remaining else {"summary": "no more bodies"}
        if isinstance(body, Exception):
            raise body
        return httpx.Response(
            200,
            json={
                "choices": [
                    {"message": {"content": json.dumps(body, ensure_ascii=False)}, "finish_reason": "stop"}
                ],
                "usage": {"prompt_tokens": 10, "completion_tokens": 20},
            },
        )

    provider = MiniMaxGroundedSynthesisProvider(
        dict(PROVIDER),
        client_factory=lambda: httpx.Client(transport=httpx.MockTransport(handler)),
    )
    return provider, requests


# ---------------------------------------------------------------------------
# B6AD-1 — an available frame is DISPLAY material, not a citation duty.
# ---------------------------------------------------------------------------


def test_b6ad1_an_available_uncited_frame_does_not_block_the_validation() -> None:
    evidence = visual_catalog()
    frames = [record for record in evidence if record["kind"] == "frame"]
    assert len(frames) == 2
    derivative = validate(semantic_candidate(evidence), evidence)
    assert derivative["quality"]["status"] == "complete"
    assert derivative["quality"]["failureCodes"] == []


def test_b6ad1_the_published_derivative_keeps_the_provider_citations() -> None:
    evidence = visual_catalog()
    value = semantic_candidate(evidence)
    derivative = validate(value, evidence)
    assert [chapter["evidenceIds"] for chapter in derivative["chapters"]] == [
        chapter["evidenceIds"] for chapter in value["chapters"]
    ]
    # No frame id was ever added to a chapter.
    frame_ids = {record["evidenceId"] for record in evidence if record["kind"] == "frame"}
    assert all(
        not frame_ids.intersection(chapter["evidenceIds"])
        for chapter in derivative["chapters"]
    )


# ---------------------------------------------------------------------------
# B6AD-2 — a sparse catalogue: chapters may exceed the frame count.
# ---------------------------------------------------------------------------


def test_b6ad2_chapters_beyond_the_frame_count_are_not_rejected() -> None:
    evidence = visual_catalog()
    frame_count = sum(1 for record in evidence if record["kind"] == "frame")
    chapter_count = len(semantic_candidate(evidence)["chapters"])
    assert chapter_count > frame_count
    derivative = validate(semantic_candidate(evidence), evidence)
    assert derivative["quality"]["status"] == "complete"


def test_b6ad2_a_sparse_catalogue_without_any_frame_remains_supported() -> None:
    evidence = [record for record in visual_catalog() if record["kind"] != "frame"]
    derivative = validate(semantic_candidate(evidence), evidence)
    assert derivative["quality"]["status"] == "complete"


# ---------------------------------------------------------------------------
# B6AD-3 — the genuine temporal defects stay fatal.
# ---------------------------------------------------------------------------


def test_b6ad3_non_increasing_anchors_are_still_refused() -> None:
    evidence = visual_catalog()
    value = semantic_candidate(evidence)
    value["chapters"][1]["evidenceIds"] = [ids(evidence)[0]]
    assert MiniMaxGroundedSynthesisProvider._stage_b_temporal_candidate_valid(
        value, evidence
    ) is False
    with pytest.raises(MediaTaskStoreError) as raised:
        validate(value, evidence)
    assert raised.value.code == "V3510B_CHAPTER_TIME_INVALID"


def test_b6ad3_an_absent_boundary_evidence_is_still_refused() -> None:
    evidence = visual_catalog()
    value = semantic_candidate(evidence)
    # The LAST chapter no longer cites the latest evidence of the catalogue.
    value["chapters"][2]["evidenceIds"] = [ids(evidence)[8]]
    assert MiniMaxGroundedSynthesisProvider._stage_b_temporal_candidate_valid(
        value, evidence
    ) is False


# ---------------------------------------------------------------------------
# B6AD-4 — the frozen id and shape rules stay fatal.
# ---------------------------------------------------------------------------


def test_b6ad4_an_unknown_evidence_id_remains_fatal() -> None:
    evidence = visual_catalog()
    value = semantic_candidate(evidence)
    value["chapters"][0]["evidenceIds"] = ["mtr_" + "f" * 32]
    with pytest.raises(MediaTaskStoreError) as raised:
        validate(value, evidence)
    assert raised.value.code == "V3510B_EVIDENCE_UNCLOSED"


def test_b6ad4_an_empty_evidence_id_array_remains_fatal() -> None:
    evidence = visual_catalog()
    value = semantic_candidate(evidence)
    value["chapters"][0]["evidenceIds"] = []
    with pytest.raises(MediaTaskStoreError) as raised:
        validate(value, evidence)
    assert raised.value.code == "V3510B_EVIDENCE_UNCLOSED"


def test_b6ad4_an_invalid_candidate_shape_remains_fatal() -> None:
    evidence = visual_catalog()
    value = semantic_candidate(evidence)
    value.pop("unresolvedEvidenceConflict")
    with pytest.raises(MediaTaskStoreError) as raised:
        validate(value, evidence)
    assert raised.value.code == "V3510B_PROVIDER_RESPONSE_INVALID"


# ---------------------------------------------------------------------------
# B6AD-5 — text-only, instantaneous frames and the last frame.
# ---------------------------------------------------------------------------


def test_b6ad5_a_text_only_catalogue_remains_supported() -> None:
    evidence = [record for record in visual_catalog() if record["kind"] == "transcript"]
    derivative = validate(semantic_candidate(evidence), evidence)
    assert derivative["quality"]["status"] == "complete"


def test_b6ad5_an_instantaneous_frame_alone_fails_the_interval_overlap() -> None:
    """The pre-existing interval rule is unchanged; it is NOT the frame rule.

    A frame of zero duration does not intersect a chapter interval on its
    own, and another cited interval satisfies the same rule.
    """
    evidence = [
        item(1, 0, 900, "transcript"),
        item(2, 1_000, 1_000, "frame"),
        item(3, 2_000, 2_900, "transcript"),
        item(4, 4_000, 4_900, "transcript"),
        item(5, 5_000, 5_900, "transcript"),
    ]
    value = semantic_candidate(evidence)
    value["chapters"][1]["evidenceIds"] = [ids(evidence)[1]]
    with pytest.raises(MediaTaskStoreError) as raised:
        validate(value, evidence)
    assert raised.value.code == "V3510B_CHAPTER_TIME_INVALID"

    # The SAME instantaneous frame together with another cited interval.
    value["chapters"][1]["evidenceIds"] = [ids(evidence)[1], ids(evidence)[2]]
    derivative = validate(value, evidence)
    assert derivative["quality"]["status"] == "complete"


def test_b6ad5_a_frame_that_ends_at_the_span_end_is_accepted() -> None:
    """The start and the end of a frame stay distinct facts."""
    evidence = [
        item(1, 0, 900, "transcript"),
        item(2, 2_000, 2_900, "transcript"),
        item(3, 5_000, 5_900, "frame"),
    ]
    frame = evidence[-1]
    assert frame["timestampStartMs"] != frame["timestampEndMs"]
    value = {
        "brief": {
            "text": "这段离线用例概括了视频的开场背景、中段的论证过程以及最后的结论边界。",
            "evidenceIds": [ids(evidence)[0], ids(evidence)[1]],
        },
        "claims": [
            {"text": "第一条可核验的核心表达概括了开场背景与直接证据。", "evidenceIds": [ids(evidence)[0]]},
            {"text": "第二条可核验的核心表达说明了最终结论与适用边界。", "evidenceIds": [ids(evidence)[1]]},
        ],
        "chapters": [
            {
                "title": "开场背景与问题陈述",
                "thesis": "第一章说明视频的背景以及它要处理的核心问题。",
                "evidenceIds": [ids(evidence)[0]],
                "relationToPrevious": "opening",
            },
            {
                "title": "中段论证与画面结论",
                "thesis": "第二章展开视频的论证过程并以画面证据收束结论。",
                "evidenceIds": [ids(evidence)[1], ids(evidence)[2]],
                "relationToPrevious": "continuation",
            },
        ],
        "unresolvedEvidenceConflict": False,
    }
    derivative = validate(value, evidence)
    assert derivative["quality"]["status"] == "complete"


# ---------------------------------------------------------------------------
# B6AD-6 — an OCR and a frame at the same timestamp.
# ---------------------------------------------------------------------------


def test_b6ad6_an_ocr_and_a_frame_at_the_same_timestamp_need_not_be_cited_together() -> None:
    evidence = visual_catalog()
    ocr = next(record for record in evidence if record["kind"] == "ocr_block")
    frame = next(record for record in evidence if record["kind"] == "frame")
    assert ocr["timestampStartMs"] == frame["timestampStartMs"]
    value = semantic_candidate(evidence)
    # The chapter cites the OCR of the frame, not the frame itself.
    value["chapters"][1]["evidenceIds"] = [ocr["evidenceId"], transcripts(evidence)[1]]
    derivative = validate(value, evidence)
    assert derivative["quality"]["status"] == "complete"
    assert frame["evidenceId"] not in derivative["chapters"][1]["evidenceIds"]


# ---------------------------------------------------------------------------
# B6AD-7 — the PRODUCTION loops: no regeneration for a missing citation.
# ---------------------------------------------------------------------------


def test_b6ad7_the_initial_route_does_not_regenerate_for_a_frame_citation() -> None:
    evidence = visual_catalog()
    body = semantic_candidate(evidence)
    provider, requests = fake_provider([body])
    candidate, _receipt = provider.synthesize_v2(
        title="离线回归用例",
        evidence=evidence,
        style="structured",
    )
    assert len(candidate_requests(requests)) == 1
    assert candidate == body


def test_b6ad7_the_repair_route_does_not_regenerate_for_a_frame_citation() -> None:
    evidence = visual_catalog()
    body = semantic_candidate(evidence)
    provider, requests = fake_provider([body])
    candidate, _receipt = provider.repair_v2(
        title="离线回归用例",
        evidence=evidence,
        candidate=body,
        failure_code="V3510B_BRIEF_COVERAGE_INSUFFICIENT",
        style="structured",
    )
    assert len(candidate_requests(requests)) == 1
    assert candidate == body


def test_b6ad7_the_enforcement_owner_never_rewrites_the_candidate() -> None:
    evidence = visual_catalog()
    body = semantic_candidate(evidence)
    provider, _requests = fake_provider([body])
    candidate, _receipt = provider.synthesize_v2(
        title="离线回归用例",
        evidence=evidence,
        style="structured",
    )
    assert candidate is not body
    assert candidate == body
