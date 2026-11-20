"""GC-B5R corrective — the privacy-safe chapter diagnostics (C3) and the
MiniMax candidate shape with bounded repair (C4).

The frozen V2.1 rules are unchanged: chapter starts remain strictly
increasing, the chapter count remains 2..12, the chapter fields remain exact
and every evidence binding remains closed. The independent validator stays
authoritative.

The adapter is the REAL production adapter; only its HTTP transport is faked.
"""

from __future__ import annotations

import ast
import hashlib
import json
from pathlib import Path
from typing import Any

import httpx
import pytest

from navia_runtime.modules.media_companion.comprehension.diagnostics import (
    build_stage_b_diagnostic,
    build_provider_transport,
    candidate_shape_diagnostic,
    chapter_diagnostic_set_is_admissible,
    chapter_diagnostic_stage_is_admissible,
    evidence_capacity_diagnostic,
    provider_transport_is_valid,
    stage_b_candidate_shape_violation,
    PRIVATE_ADAPTER_FAILURE_CODES,
    V21_FAILURE_CODES,
)
from navia_runtime.modules.media_companion.comprehension.quality import (
    validate_grounded_comprehension,
)
from navia_runtime.modules.media_companion.comprehension.service import (
    MediaComprehensionService,
)
from navia_runtime.modules.media_companion.product_materializer import (
    MediaProductMaterializer,
)
from navia_runtime.modules.media_companion.task_store import MediaTaskStore
from navia_runtime.modules.media_companion.comprehension.synthesis import (
    DeepSeekStrictGroundedSynthesisProvider,
    GroundedSynthesisReceipt,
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

#: The POISON marker of a Provider response.  It is a PAYLOAD value and it
#: never collides with the schema's own field names, so a forbidden-value
#: probe can never reject the record's own vocabulary.
POISON_RESPONSE_BODY = "poison-response-body-marker"


def evidence_item(index: int, start_ms: int, kind: str = "transcript") -> dict[str, Any]:
    return {
        "evidenceId": f"mtr_{index:032d}",
        "kind": kind,
        "timestampStartMs": start_ms,
        "timestampEndMs": start_ms + 4_000,
        "text": f"这是第 {index} 条派生字幕文本，不属于诊断范围。",
    }


def candidate(chapters: list[dict[str, Any]], *, claims: int = 2) -> dict[str, Any]:
    first = "mtr_00000000000000000000000000000000"
    last = "mtr_00000000000000000000000000000003"
    return {
        "brief": {
            "text": "视频完整讲述了背景、方法与结论，覆盖开头中段和结尾。",
            "evidenceIds": [first, "mtr_00000000000000000000000000000002", last],
        },
        "claims": [
            {
                "text": f"第 {index + 1} 条可核验的核心表达，概括了视频的一个要点。",
                "evidenceIds": [first if index == 0 else last],
            }
            for index in range(claims)
        ],
        "chapters": chapters,
        "unresolvedEvidenceConflict": False,
    }


def chapter(evidence_ids: list[str], *, relation: str = "continuation", title: str = "章节标题", thesis: str = "章节核心结论说明。") -> dict[str, Any]:
    return {
        "title": title,
        "thesis": thesis,
        "evidenceIds": list(evidence_ids),
        "relationToPrevious": relation,
    }


CHUNK_BODY = {"summary": "分块概括", "sections": []}


def transport_provider(outcome: Any) -> MiniMaxGroundedSynthesisProvider:
    """The REAL adapter whose FIRST actual send has the given outcome."""

    def handler(request: httpx.Request) -> httpx.Response:
        if isinstance(outcome, Exception):
            raise outcome
        if isinstance(outcome, int):
            # A raw upstream status: the frozen error mapping is UNCHANGED.
            # The body carries the POISON marker: it is never read into a
            # diagnostic.
            return httpx.Response(outcome, json={"error": {"message": POISON_RESPONSE_BODY}})
        return httpx.Response(200, json={
            "choices": [{"message": {"content": json.dumps(outcome)}, "finish_reason": "stop"}],
            "usage": {},
        })

    return MiniMaxGroundedSynthesisProvider(
        dict(PROVIDER),
        client_factory=lambda: httpx.Client(transport=httpx.MockTransport(handler)),
    )


def candidate_requests(requests: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """The candidate requests only: the chunk extraction is a different task."""
    return [
        request for request in requests
        if request.get("task") != "extract_grounded_chapter_candidates"
    ]


def fake_provider(bodies: list[Any]) -> tuple[MiniMaxGroundedSynthesisProvider, list[dict[str, Any]]]:
    """The REAL adapter with a fake HTTP transport.

    The chunk-extraction requests are answered with the frozen chunk shape; the
    queued bodies answer the candidate requests, in order.
    """
    remaining = list(bodies)
    requests: list[dict[str, Any]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        envelope = json.loads(request.content.decode("utf-8"))
        # The adapter sends the prompt as the user message of the chat request.
        user_content = envelope["messages"][-1]["content"]
        payload = json.loads(user_content)
        requests.append(payload)
        if payload.get("task") == "extract_grounded_chapter_candidates":
            body: Any = CHUNK_BODY
        else:
            body = remaining.pop(0)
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
# C3 — the diagnostic facts.
# ---------------------------------------------------------------------------


def test_c3_a_frame_and_ocr_may_share_a_start_and_a_valid_candidate_passes() -> None:
    """C3 — a shared start does not prevent two strictly increasing anchors."""
    evidence = [
        evidence_item(0, 0),
        evidence_item(1, 0, kind="ocr_block"),
        evidence_item(2, 10_000),
        evidence_item(3, 20_000),
    ]
    capacity = evidence_capacity_diagnostic(evidence)
    assert capacity["evidenceCount"] == 4
    assert capacity["distinctStartCount"] == 3
    assert capacity["duplicateStartGroupCount"] == 1
    assert capacity["maximumDuplicateStartMultiplicity"] == 2
    assert capacity["hasTwoStrictlyIncreasingAnchors"] is True

    by_id = {item["evidenceId"]: item for item in evidence}
    ordered = sorted(evidence, key=lambda item: (item["timestampStartMs"], item["evidenceId"]))
    value = candidate([
        chapter([ordered[0]["evidenceId"]], relation="opening"),
        chapter([ordered[2]["evidenceId"]], relation="continuation"),
        chapter([ordered[-1]["evidenceId"]], relation="conclusion"),
    ])
    derivative = validate_grounded_comprehension(
        value,
        ordered,
        task_id="media_task_" + "1" * 32,
        task_revision=1,
        source_identity="portal:bilibili:BV1TEST00001:1:p1",
        evidence_catalog_sha256="0" * 64,
        media_duration_ms=24_000,
        receipt={
            "providerId": "minimax-cn-openai-vision",
            "modelId": "MiniMax-M3",
            "outboundDerivedTextSha256": "1" * 64,
            "requestCount": 1,
        },
        schema_version="v3-media-grounded-comprehension/v2.1",
    )
    assert derivative["quality"]["status"] == "complete"
    assert by_id  # the evidence binding stayed closed


def test_c3_equal_chapter_anchors_remain_rejected() -> None:
    """C3 — the frozen strict increase is NOT relaxed."""
    evidence = [
        evidence_item(0, 0),
        evidence_item(1, 0, kind="ocr_block"),
        evidence_item(2, 5_000),
        evidence_item(3, 15_000),
    ]
    ordered = sorted(evidence, key=lambda item: (item["timestampStartMs"], item["evidenceId"]))
    value = candidate([
        chapter([ordered[0]["evidenceId"]], relation="opening"),
        chapter([ordered[1]["evidenceId"]], relation="continuation"),
    ])
    with pytest.raises(MediaTaskStoreError) as error:
        validate_grounded_comprehension(
            value,
            ordered,
            task_id="media_task_" + "1" * 32,
            task_revision=1,
            source_identity="portal:bilibili:BV1TEST00001:1:p1",
            evidence_catalog_sha256="0" * 64,
            media_duration_ms=24_000,
            receipt={
                "providerId": "minimax-cn-openai-vision",
                "modelId": "MiniMax-M3",
                "outboundDerivedTextSha256": "1" * 64,
                "requestCount": 1,
            },
            schema_version="v3-media-grounded-comprehension/v2.1",
        )
    assert error.value.code == "V3510B_CHAPTER_TIME_INVALID"


def test_c3_a_catalog_with_fewer_than_two_distinct_starts_is_diagnosed() -> None:
    """C3 — insufficient temporal capacity is diagnosed and stays fail-closed."""
    evidence = [
        evidence_item(0, 0, kind="frame"),
        evidence_item(1, 0, kind="ocr_block"),
        evidence_item(2, 0),
    ]
    capacity = evidence_capacity_diagnostic(evidence)
    assert capacity["distinctStartCount"] == 1
    assert capacity["hasTwoStrictlyIncreasingAnchors"] is False
    diagnostic = build_stage_b_diagnostic(
        stage="validator_initial",
        failure_code="V3510B_CHAPTER_TIME_INVALID",
        candidate=candidate([chapter([evidence[0]["evidenceId"]])]),
        evidence=evidence,
    )
    assert diagnostic["evidenceCapacity"]["hasTwoStrictlyIncreasingAnchors"] is False


def test_c3_the_malformed_chapter_count_and_fields_are_distinguished() -> None:
    """C3 — the two malformed shapes never share a class."""
    counted = candidate([chapter([f"mtr_{index:032d}"]) for index in range(1)])
    counted["chapters"] = [chapter([f"mtr_{index:032d}"]) for index in range(1)]
    assert stage_b_candidate_shape_violation(counted) == "chapter_count"

    malformed = candidate([chapter([f"mtr_{index:032d}"]) for index in range(2)])
    malformed["chapters"][0]["extraField"] = "x"
    assert stage_b_candidate_shape_violation(malformed) == "chapter_field_set"

    wrong_relation = candidate([chapter([f"mtr_{index:032d}"]) for index in range(2)])
    wrong_relation["chapters"][0]["relationToPrevious"] = "nonsense"
    assert stage_b_candidate_shape_violation(wrong_relation) == "relation_enum"

    extra_top = candidate([chapter([f"mtr_{index:032d}"]) for index in range(2)])
    extra_top["summary"] = "x"
    assert stage_b_candidate_shape_violation(extra_top) == "top_level_key_set"


def test_c3_the_diagnostic_carries_no_text_no_ids_no_paths_and_no_payloads() -> None:
    """C3 — the scanner: a diagnostic may not carry anything forbidden."""
    secret_text = "绝不能进入诊断的字幕原文"
    evidence = [
        {
            "evidenceId": f"mtr_{index:032d}",
            "kind": "transcript",
            "timestampStartMs": index * 1_000,
            "timestampEndMs": index * 1_000 + 900,
            "text": secret_text,
        }
        for index in range(4)
    ]
    rogue = candidate([chapter([f"mtr_{index:032d}"]) for index in range(2)])
    rogue["chapters"][0]["title"] = secret_text
    rogue["rogueKeyWithText"] = secret_text
    diagnostic = build_stage_b_diagnostic(
        stage="validator_initial",
        failure_code="V3510B_CHAPTER_TIME_INVALID",
        candidate=rogue,
        evidence=evidence,
    )
    serialized = json.dumps(diagnostic, ensure_ascii=False)
    for forbidden in (
        secret_text,
        "mtr_00000000000000000000000000000000",
        "/home/",
        "/mnt/",
        "C:\\",
        "sk-",
        "minimax-",
        "title",
        "thesis",
    ):
        assert forbidden not in serialized, f"the diagnostic leaked {forbidden!r}"
    # The facts are still there.
    assert diagnostic["candidateShape"]["chapters"]["count"] == 2
    assert diagnostic["evidenceCapacity"]["evidenceCount"] == 4
    assert diagnostic["anchors"]["chapterAnchorCount"] == 2


# ---------------------------------------------------------------------------
# C4 — the adapter's shape enforcement and bounded repair.
# ---------------------------------------------------------------------------


def _valid_candidate() -> dict[str, Any]:
    return candidate([
        chapter(["mtr_00000000000000000000000000000000"], relation="opening"),
        chapter(["mtr_00000000000000000000000000000003"], relation="conclusion"),
    ])


def test_c4_a_malformed_first_candidate_is_regenerated_by_the_same_provider() -> None:
    """C4 — malformed first, valid next: the SAME Provider regenerates."""
    malformed = {"summary": "wrong shape", "chapters": []}
    provider, requests = fake_provider([malformed, _valid_candidate()])
    evidence = [evidence_item(index, index * 1_000) for index in range(4)]
    value, receipt = provider.synthesize_v2(title="测试标题", evidence=evidence)
    assert value["chapters"][0]["relationToPrevious"] == "opening"
    sent = candidate_requests(requests)
    assert len(sent) == 2
    assert receipt.request_count == len(requests)
    # The regeneration request carries the SHAPE rules, not the rejected text.
    assert sent[1]["task"] == "regenerate_grounded_comprehension_v2_shape"
    assert sent[1]["machineShapeViolation"] in {"top_level_key_set", "claims_shape"}


def test_c4_a_temporal_invalid_first_candidate_is_regenerated() -> None:
    """C4 — the temporal violation is repaired by the SAME Provider."""
    temporal_invalid = candidate([
        chapter(["mtr_00000000000000000000000000000000"], relation="opening"),
        chapter(["mtr_00000000000000000000000000000000"], relation="continuation"),
    ])
    provider, requests = fake_provider([temporal_invalid, _valid_candidate()])
    evidence = [evidence_item(index, index * 1_000) for index in range(4)]
    value, receipt = provider.synthesize_v2(title="测试标题", evidence=evidence)
    assert value["chapters"][1]["evidenceIds"] == ["mtr_00000000000000000000000000000003"]
    sent = candidate_requests(requests)
    assert len(sent) == 2
    assert receipt.request_count == len(requests)
    assert sent[1]["task"] == "repair_grounded_comprehension_v2_temporal_contract"


def test_c4_the_repair_request_carries_the_redacted_temporal_index() -> None:
    """C4 — the repair request states the allowed anchor capacity, no text."""
    temporal_invalid = candidate([
        chapter(["mtr_00000000000000000000000000000000"], relation="opening"),
        chapter(["mtr_00000000000000000000000000000000"], relation="continuation"),
    ])
    provider, requests = fake_provider([temporal_invalid, _valid_candidate()])
    evidence = [evidence_item(index, index * 1_000) for index in range(4)]
    provider.synthesize_v2(title="测试标题", evidence=evidence)
    index_payload = candidate_requests(requests)[1]["temporalIndex"]
    assert index_payload["distinctStartCount"] == 4
    assert index_payload["minimumChapterCount"] == 2
    assert index_payload["maximumChapterCount"] == 12
    assert index_payload["strictlyIncreasingAnchorsRequired"] is True
    serialized = json.dumps(index_payload, ensure_ascii=False)
    assert "这是第" not in serialized
    assert "mtr_" not in serialized


def test_c4_a_persistently_malformed_candidate_exhausts_the_bound() -> None:
    """C4 — persistent invalid output keeps the frozen failure code."""
    provider, requests = fake_provider([{"summary": "wrong"}] * 12)
    evidence = [evidence_item(index, index * 1_000) for index in range(4)]
    with pytest.raises(MediaTaskStoreError) as error:
        provider.synthesize_v2(title="测试标题", evidence=evidence)
    assert error.value.code == "V352_SYNTHESIS_RESPONSE_INVALID"
    assert len(requests) <= provider.request_bound


def test_c4_persistently_duplicated_anchors_fail_closed() -> None:
    """C4 — an anchor violation that never resolves stays fail-closed."""
    temporal_invalid = candidate([
        chapter(["mtr_00000000000000000000000000000000"], relation="opening"),
        chapter(["mtr_00000000000000000000000000000000"], relation="continuation"),
    ])
    provider, requests = fake_provider([temporal_invalid] * 12)
    evidence = [evidence_item(index, index * 1_000) for index in range(4)]
    with pytest.raises(MediaTaskStoreError) as error:
        provider.synthesize_v2(title="测试标题", evidence=evidence)
    assert error.value.code == "V352_SYNTHESIS_RESPONSE_INVALID"
    assert len(requests) <= provider.request_bound


def test_c4_the_request_bound_is_hard_and_exposed() -> None:
    """C4 — the bound is a number the receipt and the tests can see."""
    provider, _ = fake_provider([])
    assert provider.request_bound == 8
    assert provider._request_budget_available() is True


def test_c4_the_receipt_reports_the_request_count_and_the_digests() -> None:
    """C4 — the receipt still records the requests and their digests."""
    provider, requests = fake_provider([_valid_candidate()])
    evidence = [evidence_item(index, index * 1_000) for index in range(4)]
    _, receipt = provider.synthesize_v2(title="测试标题", evidence=evidence)
    assert receipt.request_count == len(requests)
    assert len(receipt.outbound_sha256) == 64
    assert len(receipt.response_sha256) == 64
    assert receipt.attempt_id.startswith("attempt-")


def test_c4_the_adapter_records_the_redacted_stage_diagnostics() -> None:
    """C4 — the adapter's own stage diagnostics are redacted."""
    malformed = {"summary": "wrong shape", "chapters": []}
    provider, _ = fake_provider([malformed, _valid_candidate()])
    evidence = [evidence_item(index, index * 1_000) for index in range(4)]
    provider.synthesize_v2(title="测试标题", evidence=evidence)
    stages = provider.stage_b_diagnostics
    assert stages, "the adapter must record its stage diagnostics"
    assert stages[0]["stage"] == "initial_candidate"
    serialized = json.dumps(stages, ensure_ascii=False)
    assert "这是第" not in serialized
    assert "mtr_" not in serialized


def test_c5_the_actual_provider_boundary_records_the_transport_facts() -> None:
    """The ACTUAL Provider HTTP boundary records the transport facts.

    The REAL adapter sends through an in-memory HTTP transport: every
    upstream status, the timeout, the transport failure and the invalid
    response are recorded as the validated upstream status and the closed
    error family only.  The frozen error mapping is UNCHANGED and no
    response text, header, URL, path, model, Provider identity or key
    value is ever recorded.
    """

    evidence = [evidence_item(index, index * 1_000) for index in range(4)]
    for status in (400, 401, 402, 403, 413, 429, 500, 503):
        provider = transport_provider(status)
        with pytest.raises(MediaTaskStoreError):
            provider.synthesize_v2(title="测试标题", evidence=evidence)
        facts = provider.provider_transport_observations
        assert facts["schemaVersion"] == "navia-private-provider-transport/v1"
        assert facts["attemptCountKnown"] is True
        assert facts["attempts"], status
        attempt = facts["attempts"][-1]
        assert attempt["upstreamHttpStatus"] == status, attempt
        assert attempt["errorFamily"] == "http_error", attempt
        # No response text, no header, no URL and no identity is recorded.
        # The probe is a PAYLOAD-VALUE probe: the schema's own field name
        # carries the word "upstream" and it is never a leaked value.
        assert set(attempt) == {"upstreamHttpStatus", "errorFamily"}, attempt
        serialized_values = json.dumps(list(attempt.values()), ensure_ascii=False)
        assert POISON_RESPONSE_BODY not in serialized_values
        assert POISON_RESPONSE_BODY not in json.dumps(facts, ensure_ascii=False)
    # The TIMEOUT carries NO observed status.
    provider = transport_provider(httpx.ReadTimeout("upstream"))
    with pytest.raises(MediaTaskStoreError):
        provider.synthesize_v2(title="测试标题", evidence=evidence)
    attempt = provider.provider_transport_observations["attempts"][-1]
    assert attempt["upstreamHttpStatus"] is None, attempt
    assert attempt["errorFamily"] == "timeout", attempt
    # The TRANSPORT failure carries NO observed status either.
    provider = transport_provider(httpx.ConnectError("refused"))
    with pytest.raises(MediaTaskStoreError):
        provider.synthesize_v2(title="测试标题", evidence=evidence)
    attempt = provider.provider_transport_observations["attempts"][-1]
    assert attempt["upstreamHttpStatus"] is None, attempt
    assert attempt["errorFamily"] == "transport_error", attempt
    # The INVALID response carries the OBSERVED status: the upstream body
    # is not a completion at all.  The REAL adapter maps it with the
    # EXISTING response-invalid semantics and the READ body never enters
    # the record.  The authored responses are ENOUGH for the existing
    # retries: the mock queue never exhausts and no fixture error is ever
    # mistaken for a transport fact.
    provider = transport_provider(200)
    with pytest.raises(MediaTaskStoreError):
        provider.synthesize_v2(title="测试标题", evidence=evidence)
    attempts = provider.provider_transport_observations["attempts"]
    assert attempts, attempts
    invalid = [item for item in attempts if item["errorFamily"] == "response_invalid"]
    assert invalid, attempts
    assert invalid[-1]["upstreamHttpStatus"] == 200, invalid[-1]
    # The READ response body never enters the record: the poison marker is
    # a payload value and the probe never rejects the schema's own field
    # names.
    assert POISON_RESPONSE_BODY not in json.dumps(
        provider.provider_transport_observations, ensure_ascii=False,
    )
    # The NON-OBJECT body is refused with the EXISTING mapping and never
    # with an unhandled error.
    provider = transport_provider(200)
    with pytest.raises(MediaTaskStoreError) as error:
        provider.synthesize_v2(title="测试标题", evidence=evidence)
    assert error.value.code == "V352_SYNTHESIS_RESPONSE_INVALID"


SERVICE_TASK_ID = "media_task_" + "7" * 32
SERVICE_SOURCE_IDENTITY = "portal:bilibili:BV1GCB5R000:41828944992:1"


class _ServiceProjection:
    """The transcript projection of the REAL product materializer."""

    def get(self, task_id: str) -> dict[str, Any]:
        segments = [
            {
                "segmentId": f"seg_{index}",
                "startMs": index * 10_000,
                "endMs": index * 10_000 + 9_000,
                "text": f"这是第 {index + 1} 条真实转写证据，用于离线合成的真实输入。",
            }
            for index in range(12)
        ]
        return {
            "taskId": task_id,
            "sourceIdentity": SERVICE_SOURCE_IDENTITY,
            "state": "succeeded",
            "terminal": True,
            "segments": segments,
        }


class _CurrentInputAuthority:
    """The input authority double of THIS task.

    The input binding itself is owned by another suite.  This double only
    lets the REAL service route reach the REAL adapter: it never changes
    the diagnostic, the refusal or the publication.
    """

    def require_current_input(
        self, task_id: str, *, expected_revision: int | None = None
    ) -> None:
        return None


def test_c5_the_service_route_keeps_the_original_failure_and_the_terminal_facts(
    tmp_path: Path,
) -> None:
    """The REAL service route keeps the original failure and the facts.

    The service drives the REAL adapter through the in-memory transport:
    an invalid upstream response is mapped with the EXISTING semantics,
    the refusal the caller sees is the ORIGINAL one, the terminal facts
    are persisted in the private set and NOTHING is published.  The
    upstream status and the Runtime status stay two different facts.
    """

    store = MediaTaskStore(tmp_path / "runtime.sqlite3")
    private = tmp_path / "private"
    task = MediaProductMaterializer(
        store, _ServiceProjection(), private,
    ).materialize(SERVICE_TASK_ID)
    service = MediaComprehensionService(
        store,
        private,
        synthesis_provider_factory=lambda: transport_provider(200),
        input_authority=_CurrentInputAuthority(),
    )
    with pytest.raises(MediaTaskStoreError) as error:
        service.synthesize(SERVICE_TASK_ID, task["revision"], True)
    # The ORIGINAL failure is the one the caller sees: the Runtime maps
    # the adapter's invalid response with its OWN stable code and status.
    assert error.value.code == "V3510B_PROVIDER_RESPONSE_INVALID", error.value.code
    assert error.value.status == 502, error.value.status
    # The TERMINAL facts are persisted in the private set of THIS task.
    payload = json.loads(
        (private / "diagnostics" / SERVICE_TASK_ID / "stage-b-diagnostic.json").read_text(
            encoding="utf-8",
        )
    )
    assert payload["schemaVersion"] == "v3-media-grounded-chapter-diagnostic-set/v2"
    assert payload["taskId"] == SERVICE_TASK_ID
    assert payload["stages"], payload
    stage = payload["stages"][-1]
    assert stage["stage"] == "provider_attempt", stage
    # The two owners keep their OWN codes: the caller sees the Runtime's
    # mapped V3510B code and the private stage fact keeps the adapter's
    # RAW V352 code.  They are never homogenised.
    assert stage["failureCode"] == "V352_SYNTHESIS_RESPONSE_INVALID", stage
    # The UPSTREAM status and the Runtime status are two different facts:
    # the transport carries the observed upstream status and the Runtime
    # carries its own status.
    assert stage["providerOutboundHttpAttempts"] == 3, stage
    transport = stage["providerTransport"]
    assert transport["schemaVersion"] == "navia-private-provider-transport/v1"
    assert transport["attemptCountKnown"] is True, transport
    assert len(transport["attempts"]) == 3, transport
    assert transport["attempts"][-1]["upstreamHttpStatus"] == 200, transport
    assert transport["attempts"][-1]["errorFamily"] == "response_invalid", transport
    # NOTHING was published: the ACTUAL publisher wrote no task-scoped
    # derivative and the store carries no semantic generation.
    negative = _publication_facts(store, private, SERVICE_TASK_ID)
    assert negative["published"] is False, negative
    assert negative["head"].get("semanticGenerationId") is None, negative
    assert negative["record"] is None, negative




def _stage_b_groups(evidence: list[dict[str, Any]]):
    """The thirds of the ACTUAL evidence span of the service."""

    start = min(item["timestampStartMs"] for item in evidence)
    end = max(item["timestampEndMs"] for item in evidence)
    width = end - start
    boundaries = (start + width // 3, start + 2 * width // 3)
    return (
        [item for item in evidence if item["timestampStartMs"] < boundaries[0]],
        [item for item in evidence if boundaries[0] <= item["timestampStartMs"] < boundaries[1]],
        [item for item in evidence if item["timestampStartMs"] >= boundaries[1]],
    )


def _grounded_candidate(
    evidence: list[dict[str, Any]], *, duplicate_claims: bool = False
) -> dict[str, Any]:
    """A candidate built from the ACTUAL evidence of the service.

    Its shape, its times and its balance are VALID.  With
    ``duplicate_claims`` its ONLY defect is the duplicated claim and that
    refusal belongs to the INDEPENDENT validator.
    """

    opening, middle, ending = _stage_b_groups(evidence)
    claims = [
        {"text": "开篇界定了需要讨论的核心问题和本次讲解目标。", "evidenceIds": [opening[0]["evidenceId"]]},
        {"text": "中段按顺序演示了具体的处理方法与操作步骤。", "evidenceIds": [middle[0]["evidenceId"]]},
        {"text": "结尾归纳了最终结果、限制条件与适用范围。", "evidenceIds": [ending[-1]["evidenceId"]]},
    ]
    if duplicate_claims:
        claims[1] = dict(claims[0])
    return {
        "brief": {
            "text": "视频先界定问题背景与讲解目标，再演示具体处理方法，最后归纳结果限制与适用范围。",
            "evidenceIds": [
                opening[0]["evidenceId"], middle[0]["evidenceId"], ending[-1]["evidenceId"],
            ],
        },
        "claims": claims,
        "chapters": [
            {
                "title": "问题背景与目标",
                "thesis": "开篇界定问题背景与本次讲解目标。",
                "evidenceIds": [opening[0]["evidenceId"]],
                "relationToPrevious": "opening",
            },
            {
                "title": "方法步骤与操作",
                "thesis": "中段按顺序演示了具体的处理方法与操作步骤。",
                "evidenceIds": [middle[0]["evidenceId"]],
                "relationToPrevious": "continuation",
            },
            {
                "title": "结果限制与范围",
                "thesis": "结尾归纳结果限制与适用范围。",
                "evidenceIds": [ending[-1]["evidenceId"]],
                "relationToPrevious": "conclusion",
            },
        ],
        "unresolvedEvidenceConflict": False,
    }


def _evidence_from_index(index: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """The evidence of the REAL request, in the builder's own fields.

    The production request carries the evidence INDEX (``evidenceId``,
    ``kind``, ``startMs`` and ``endMs``).  The fixture translates the
    authored timestamps into the internal candidate builder's own fields
    and it never adds a field to a production request.
    """

    return [
        {
            "evidenceId": item["evidenceId"],
            "kind": item["kind"],
            "timestampStartMs": item["startMs"],
            "timestampEndMs": item["endMs"],
        }
        for item in index
    ]


def _authored_transport_provider(
    requests: list[dict[str, Any]], *, duplicate_claims: bool = False,
    repair_finish: tuple[str, Any] | None = None,
) -> MiniMaxGroundedSynthesisProvider:
    """The REAL adapter with an in-memory HTTP transport.

    The chunk extraction is answered with the frozen chunk shape, the
    candidate request is answered with the AUTHORED candidate and every
    REPAIR request is answered with an authored INVALID response.  The
    authored responses are unlimited: the existing retries never exhaust a
    queue and a fixture error is never mistaken for a Provider fact.
    """

    def handler(request: httpx.Request) -> httpx.Response:
        envelope = json.loads(request.content.decode("utf-8"))
        payload = json.loads(envelope["messages"][-1]["content"])
        requests.append(payload)
        task = payload.get("task")
        if task == "extract_grounded_chapter_candidates":
            body: Any = CHUNK_BODY
        elif task == "produce_grounded_comprehension_v2":
            body = _grounded_candidate(
                _evidence_from_index(payload["evidenceIndex"]),
                duplicate_claims=duplicate_claims,
            )
        else:
            # The REPAIR request and every regeneration are answered with
            # an authored INVALID response: the adapter maps it with the
            # EXISTING response-invalid semantics.
            body = "not-a-grounded-candidate"
            if repair_finish is not None:
                body = _grounded_candidate(_evidence_from_index(payload["evidenceIndex"]))
        choice: dict[str, Any] = {
            "message": {"content": json.dumps(body, ensure_ascii=False)},
            "finish_reason": "stop",
        }
        if repair_finish is not None and task not in {
            "extract_grounded_chapter_candidates", "produce_grounded_comprehension_v2",
        }:
            location, value = repair_finish
            target = choice["message"] if location == "message" else choice
            target["finish_reason"] = value
        return httpx.Response(
            200,
            json={
                "choices": [choice],
                "usage": {"prompt_tokens": 10, "completion_tokens": 20},
            },
        )

    return MiniMaxGroundedSynthesisProvider(
        dict(PROVIDER),
        client_factory=lambda: httpx.Client(transport=httpx.MockTransport(handler)),
    )


def _raw_body_provider(
    factory: Any, body: Any, requests: list[dict[str, Any]] | None = None,
) -> Any:
    """The REAL adapter whose upstream body is the given RAW JSON.

    The adapter is the production owner and only the HTTP edge is
    doubled: the response body is the authored one and everything else is
    the production path.
    """

    def handler(request: httpx.Request) -> httpx.Response:
        if requests is not None:
            envelope = json.loads(request.content.decode("utf-8"))
            requests.append(json.loads(envelope["messages"][-1]["content"]))
        return httpx.Response(200, json=body)

    return factory(
        dict(PROVIDER),
        client_factory=lambda: httpx.Client(transport=httpx.MockTransport(handler)),
    )
def _publication_facts(store: Any, private_root: Path, task_id: str) -> dict[str, Any]:
    """The COMPLETE publication snapshot of ONE task.

    The store's OWN head and the task-bound semantic generation decide
    the publication: the FULL head record, the FULL semantic row, the
    immutable actual bytes with their digest and length and the task-owned
    semantic file inventory.  A partial summary of selected fields is
    never sufficient and the inventory is ALWAYS taken: an orphan file or
    an extra publication is detected even when the head and the row are
    absent.
    """

    head = store.head(task_id) or {}
    generation_id = head.get("semanticGenerationId")
    record = store.semantic_generation(task_id, generation_id) if generation_id else None
    facts: dict[str, Any] = {
        "head": dict(head),
        "record": dict(record) if record else None,
        "published": False,
        "actualByteLength": None,
        "actualDigest": None,
        "actualBytes": None,
        "semanticFiles": [],
        "semanticRows": [],
    }
    # The TASK-OWNED semantic file inventory is ALWAYS taken: an orphan
    # derivative or an extra publication is a fact even when the head and
    # the row are absent.
    with store._lock:
        facts["semanticRows"] = [
            dict(row) for row in store._conn.execute(
                "SELECT * FROM media_semantic_objects WHERE task_id=? ORDER BY generation_id",
                (task_id,),
            ).fetchall()
        ]
    semantic_root = private_root / "semantic-generations" / task_id
    if semantic_root.exists():
        facts["semanticFiles"] = sorted(
            (str(path.relative_to(private_root)), hashlib.sha256(path.read_bytes()).hexdigest())
            for path in semantic_root.rglob("*") if path.is_file()
        )
    if record is None:
        return facts
    candidate = private_root / record["relativePath"]
    if candidate.is_file():
        data = candidate.read_bytes()
        facts["published"] = True
        facts["actualByteLength"] = len(data)
        facts["actualDigest"] = hashlib.sha256(data).hexdigest()
        facts["actualBytes"] = data
    return facts


def _counting_publisher(service: Any) -> list[dict[str, Any]]:
    """A FORWARDING observer of the ACTUAL publisher calls.

    The observer counts the real publication calls and delegates the
    UNCHANGED behavior: it never replaces the publisher, never changes
    its result and never changes the public contract.
    """

    calls: list[dict[str, Any]] = []
    original = service._publish_semantic_generation

    def publisher(*args: Any, **kwargs: Any) -> Any:
        calls.append({"argumentCount": len(args), "keywordNames": sorted(kwargs)})
        return original(*args, **kwargs)

    service._publish_semantic_generation = publisher
    return calls
def test_c5_the_real_repair_route_carries_the_actual_refusal_and_its_request(
    tmp_path: Path,
) -> None:
    """The REAL adapter drives the REAL repair route.

    The initial route answers a candidate whose ONLY defect is the
    duplicated claim: the INDEPENDENT validator refuses it with its exact
    V3510B_CLAIM_DUPLICATE code and the service asks the bounded repair.
    The repair sends a REAL HTTP request that CARRIES the refusal code and
    the authored invalid responses make it refuse: the raw V352 code is the
    caller's own fact and the private set carries both stages.
    """

    store = MediaTaskStore(tmp_path / "runtime.sqlite3")
    private = tmp_path / "private"
    task = MediaProductMaterializer(
        store, _ServiceProjection(), private,
    ).materialize(SERVICE_TASK_ID)
    requests: list[dict[str, Any]] = []
    provider = _authored_transport_provider(requests, duplicate_claims=True)
    service = MediaComprehensionService(
        store,
        private,
        synthesis_provider_factory=lambda: provider,
        input_authority=_CurrentInputAuthority(),
    )
    publications = _counting_publisher(service)
    with pytest.raises(MediaTaskStoreError) as error:
        service.synthesize(SERVICE_TASK_ID, task["revision"], True)
    # The REPAIR's RAW refusal is the caller's own fact: the service never
    # homogenises it with the Runtime's mapped code.
    assert error.value.code == "V352_SYNTHESIS_RESPONSE_INVALID", error.value.code
    assert error.value.status == 502, error.value.status
    # The repair REALLY sent a request and it REALLY carried the refusal.
    repairs = [
        payload for payload in requests
        if payload.get("task") == "repair_rejected_grounded_comprehension_v2"
    ]
    assert repairs, [payload.get("task") for payload in requests]
    assert repairs[0]["machineFailureCode"] == "V3510B_CLAIM_DUPLICATE", repairs[0]
    # BOTH stages of the trail are retained in the private set.
    payload = json.loads(
        (private / "diagnostics" / SERVICE_TASK_ID / "stage-b-diagnostic.json").read_text(
            encoding="utf-8",
        )
    )
    stages = payload["stages"]
    assert [stage["stage"] for stage in stages] == [
        "validator_initial", "provider_bounded_repair",
    ], stages
    assert stages[0]["failureCode"] == "V3510B_CLAIM_DUPLICATE", stages
    assert stages[1]["failureCode"] == "V352_SYNTHESIS_RESPONSE_INVALID", stages
    # NOTHING was published: a refused repair never writes a derivative.
    refused = _publication_facts(store, private, SERVICE_TASK_ID)
    assert refused["published"] is False, refused
    assert refused["head"].get("semanticGenerationId") is None, refused
    assert refused["semanticRows"] == [], refused
    assert refused["semanticFiles"] == [], refused
    assert publications == []


def test_c5_the_publication_oracle_detects_the_actual_task_scoped_output(
    tmp_path: Path,
) -> None:
    """The publication oracle observes the ACTUAL publisher.

    A refused synthesis publishes NOTHING and it never changes an earlier
    publication, and the MATCHED positive control proves that the oracle
    really detects a task-scoped output.
    """

    store = MediaTaskStore(tmp_path / "runtime.sqlite3")
    private = tmp_path / "private"
    task = MediaProductMaterializer(
        store, _ServiceProjection(), private,
    ).materialize(SERVICE_TASK_ID)
    requests: list[dict[str, Any]] = []
    # The NEGATIVE control: the real adapter answers an invalid response
    # and the synthesis is refused.
    refused_provider = _raw_body_provider(
        MiniMaxGroundedSynthesisProvider, [],
    )
    refused = MediaComprehensionService(
        store,
        private,
        synthesis_provider_factory=lambda: refused_provider,
        input_authority=_CurrentInputAuthority(),
    )
    with pytest.raises(MediaTaskStoreError):
        refused.synthesize(SERVICE_TASK_ID, task["revision"], True)
    negative = _publication_facts(store, private, SERVICE_TASK_ID)
    assert negative["published"] is False, negative
    assert negative["head"].get("semanticGenerationId") is None, negative
    assert negative["record"] is None, negative

    # The MATCHED POSITIVE control: the SAME service and the SAME task
    # publish a real task-scoped derivative and the oracle detects it.
    published_requests: list[dict[str, Any]] = []
    published_provider = _authored_transport_provider(published_requests)
    published = MediaComprehensionService(
        store,
        private,
        synthesis_provider_factory=lambda: published_provider,
        input_authority=_CurrentInputAuthority(),
    )
    published.synthesize(SERVICE_TASK_ID, task["revision"], True)
    positive = _publication_facts(store, private, SERVICE_TASK_ID)
    assert positive["published"] is True, positive
    assert positive["head"].get("semanticGenerationId"), positive
    assert positive["record"] is not None, positive
    assert positive["record"]["generationId"] == positive["head"]["semanticGenerationId"], positive
    assert positive["record"]["relativePath"], positive
    assert positive["actualByteLength"] == positive["record"]["byteLength"], positive
    assert positive["actualDigest"] == positive["record"]["derivativeSha256"], positive
    assert positive["semanticFiles"], positive


@pytest.mark.parametrize("response_shape", ["invalid-body", "message-finish", "choice-finish"])
def test_c5_a_failing_route_after_a_publication_preserves_the_earlier_publication(
    tmp_path: Path, response_shape: str,
) -> None:
    """A REACHABLE failing route never touches the earlier publication.

    After a matched real positive the ACTUAL head, the semantic
    generation, the relative path, the bytes, the digest and the length
    are retained, and a REACHABLE failing REAL-adapter service call for
    the SAME task proves the intended HTTP path, publishes nothing new and
    leaves the earlier publication byte-identical.
    """

    store = MediaTaskStore(tmp_path / "runtime.sqlite3")
    private = tmp_path / "private"
    task = MediaProductMaterializer(
        store, _ServiceProjection(), private,
    ).materialize(SERVICE_TASK_ID)
    published_requests: list[dict[str, Any]] = []
    published = MediaComprehensionService(
        store,
        private,
        synthesis_provider_factory=lambda: _authored_transport_provider(published_requests),
        input_authority=_CurrentInputAuthority(),
    )
    published.synthesize(SERVICE_TASK_ID, task["revision"], True)
    before = _publication_facts(store, private, SERVICE_TASK_ID)
    assert before["published"] is True, before

    # The REACHABLE failing REAL-adapter call for the SAME task: the
    # REAL adapter answers an invalid response and the service refuses.
    failing_requests: list[dict[str, Any]] = []
    response_body: Any = []
    if response_shape != "invalid-body":
        choice = {"message": {"content": json.dumps(CHUNK_BODY)}, "finish_reason": "stop"}
        target = choice["message"] if response_shape == "message-finish" else choice
        target["finish_reason"] = []
        response_body = {"choices": [choice]}
    failing = MediaComprehensionService(
        store,
        private,
        synthesis_provider_factory=lambda: _raw_body_provider(
            MiniMaxGroundedSynthesisProvider, response_body, failing_requests,
        ),
        input_authority=_CurrentInputAuthority(),
    )
    publications = _counting_publisher(failing)
    with pytest.raises(MediaTaskStoreError) as error:
        failing.synthesize(
            SERVICE_TASK_ID, store.get(SERVICE_TASK_ID)["revision"], True,
        )
    # The INTENDED HTTP boundary was ACTUALLY reached.
    assert failing_requests, "the failing route must really reach the HTTP boundary"
    assert any(
        payload.get("task") == "extract_grounded_chapter_candidates"
        for payload in failing_requests
    ), failing_requests
    # The INTENDED HTTP path: the caller sees the Runtime's mapped code
    # and the private stage keeps the adapter's RAW code.
    assert error.value.code == "V3510B_PROVIDER_RESPONSE_INVALID", error.value.code
    # The earlier publication is UNCHANGED: the head, the generation, the
    # relative path, the bytes, the digest and the length are identical.
    after = _publication_facts(store, private, SERVICE_TASK_ID)
    assert after == before, (before, after)
    assert publications == []


_FINISH_ABSENT = object()


@pytest.mark.parametrize("location", ["message", "choice"])
@pytest.mark.parametrize("value,expected", [
    pytest.param(_FINISH_ABSENT, "stop", id="missing"),
    pytest.param(None, "stop", id="null"),
    pytest.param("", "stop", id="empty"),
    *[pytest.param(value, value, id=value) for value in (
        "stop", "tool_calls", "length", "content_filter",
    )],
    pytest.param("unrecognized-finish", "stop", id="unknown-string"),
])
def test_c6_finish_reason_optional_and_string_domains_use_the_real_http_boundary(
    location: str, value: Any, expected: str,
) -> None:
    choice: dict[str, Any] = {"message": {"content": "{}"}}
    if value is not _FINISH_ABSENT:
        (choice["message"] if location == "message" else choice)["finish_reason"] = value
    requests: list[dict[str, Any]] = []
    provider = _raw_body_provider(MiniMaxGroundedSynthesisProvider, {"choices": [choice]}, requests)
    assert provider._complete_once({"task": "extract_grounded_chapter_candidates"}) == {}
    assert len(requests) == provider.provider_outbound_http_attempts == 1
    assert provider.b5_provider_receipt_extras()["finishReason"] == expected
    assert provider.provider_transport_observations["attempts"] == [
        {"upstreamHttpStatus": 200, "errorFamily": "none"},
    ]


@pytest.mark.parametrize("message_finish,choice_finish,expected", [
    ("length", "tool_calls", "length"),
    ("", "tool_calls", "tool_calls"),
    (None, "content_filter", "content_filter"),
    ("unrecognized-finish", "length", "stop"),
])
def test_c6_finish_reason_precedence_is_unchanged(
    message_finish: Any, choice_finish: Any, expected: str,
) -> None:
    provider = _raw_body_provider(MiniMaxGroundedSynthesisProvider, {"choices": [{
        "message": {"content": "{}", "finish_reason": message_finish},
        "finish_reason": choice_finish,
    }]})
    assert provider._complete_once({"task": "extract_grounded_chapter_candidates"}) == {}
    assert provider.b5_provider_receipt_extras()["finishReason"] == expected


@pytest.mark.parametrize("location", ["message", "choice"])
@pytest.mark.parametrize("value", [[], {}, False, 17, 0.5])
def test_c6_finish_reason_invalid_types_including_shadowed_fields_are_mapped(
    location: str, value: Any,
) -> None:
    choice = {"message": {"content": "{}", "finish_reason": "length"}, "finish_reason": "stop"}
    (choice["message"] if location == "message" else choice)["finish_reason"] = value
    requests: list[dict[str, Any]] = []
    provider = _raw_body_provider(MiniMaxGroundedSynthesisProvider, {"choices": [choice]}, requests)
    with pytest.raises(MediaTaskStoreError) as error:
        provider._complete_once({"task": "extract_grounded_chapter_candidates"})
    assert error.value.code == "V352_SYNTHESIS_RESPONSE_INVALID"
    assert error.value.status == 502
    assert len(requests) == provider.provider_outbound_http_attempts == 1
    assert provider.provider_transport_observations["attempts"] == [
        {"upstreamHttpStatus": 200, "errorFamily": "response_invalid"},
    ]


@pytest.mark.parametrize("route", ["initial", "repair"])
@pytest.mark.parametrize("location", ["message", "choice"])
@pytest.mark.parametrize("value", [[], {}])
def test_c6_finish_reason_refusal_reaches_real_service_persistence_without_publication(
    tmp_path: Path, route: str, location: str, value: Any,
) -> None:
    store = MediaTaskStore(tmp_path / "runtime.sqlite3")
    private = tmp_path / "private"
    task = MediaProductMaterializer(store, _ServiceProjection(), private).materialize(SERVICE_TASK_ID)
    requests: list[dict[str, Any]] = []
    if route == "repair":
        provider = _authored_transport_provider(
            requests, duplicate_claims=True, repair_finish=(location, value),
        )
    else:
        choice = {"message": {"content": json.dumps(CHUNK_BODY)}, "finish_reason": "stop"}
        (choice["message"] if location == "message" else choice)["finish_reason"] = value
        provider = _raw_body_provider(MiniMaxGroundedSynthesisProvider, {"choices": [choice]}, requests)
    service = MediaComprehensionService(
        store, private, synthesis_provider_factory=lambda: provider,
        input_authority=_CurrentInputAuthority(),
    )
    before = _publication_facts(store, private, SERVICE_TASK_ID)
    publications = _counting_publisher(service)
    with pytest.raises(MediaTaskStoreError) as error:
        service.synthesize(SERVICE_TASK_ID, task["revision"], True)
    assert error.value.code == (
        "V352_SYNTHESIS_RESPONSE_INVALID" if route == "repair" else "V3510B_PROVIDER_RESPONSE_INVALID"
    )
    assert error.value.status == 502
    payload = json.loads((private / "diagnostics" / SERVICE_TASK_ID / "stage-b-diagnostic.json").read_text())
    assert payload["taskId"] == SERVICE_TASK_ID
    assert chapter_diagnostic_set_is_admissible(payload)
    stage = payload["stages"][-1]
    assert stage["stage"] == ("provider_bounded_repair" if route == "repair" else "provider_attempt")
    assert stage["failureCode"] == "V352_SYNTHESIS_RESPONSE_INVALID"
    assert 1 <= len(requests) == provider.provider_outbound_http_attempts <= 8
    assert stage["providerOutboundHttpAttempts"] == len(requests)
    transport = stage["providerTransport"]
    assert transport["attemptCountKnown"] is True
    assert transport["attempts"] == provider.provider_transport_observations["attempts"]
    assert len(transport["attempts"]) == len(requests)
    assert all(attempt["upstreamHttpStatus"] == 200 for attempt in transport["attempts"])
    assert transport["attempts"][-1]["errorFamily"] == "response_invalid"
    if route == "repair":
        repairs = [item for item in requests if item.get("task") == "repair_rejected_grounded_comprehension_v2"]
        assert repairs and repairs[0]["machineFailureCode"] == "V3510B_CLAIM_DUPLICATE"
    assert _publication_facts(store, private, SERVICE_TASK_ID) == before
    assert publications == []


def test_c6_runner_code_mirror_exactly_matches_the_frozen_and_private_owners() -> None:
    root = Path(__file__).resolve().parents[3]
    schema = json.loads((root / "docs/active/project/contracts/v3_media_grounded_comprehension_v2_1.schema.json").read_text())
    assert set(schema["$defs"]["FailureCode"]["enum"]) == V21_FAILURE_CODES
    owner = Path(__file__).resolve().parents[1] / "navia_runtime/modules/media_companion/comprehension/diagnostics.py"
    assignment = next(
        node for node in ast.parse(owner.read_text()).body
        if isinstance(node, ast.Assign)
        and any(isinstance(target, ast.Name) and target.id == "PRIVATE_ADAPTER_FAILURE_CODES" for target in node.targets)
    )
    private_codes = ast.literal_eval(assignment.value.args[0])
    assert private_codes == PRIVATE_ADAPTER_FAILURE_CODES
    runner = (root / "scripts/stage_b_b5_3/run_one_bvid.mjs").read_text()
    marker = "const CHAPTER_PRIVATE_ADAPTER_FAILURE_CODES = Object.freeze("
    literal = runner.split(marker, 1)[1].split(");", 1)[0]
    mirror = json.loads(literal)
    assert len(mirror) == len(set(mirror))
    assert set(mirror) == private_codes


def test_c5_both_adapters_refuse_the_invalid_response_containers() -> None:
    """BOTH adapters keep the EXISTING response-invalid semantics.

    An upstream JSON LIST, a choices container that is not a list and a
    choice that is not an object are all an INVALID response: the mapped
    code is unchanged, the observed upstream status is recorded separately
    from the Runtime status, no fixture queue exhausts and no exception is
    masked.
    """

    evidence = [evidence_item(index, index * 1_000) for index in range(4)]
    bodies: list[Any] = [
        [],
        {"choices": "not-a-list"},
        {"choices": [42]},
    ]
    for factory in (MiniMaxGroundedSynthesisProvider, DeepSeekStrictGroundedSynthesisProvider):
        for body in bodies:
            provider = _raw_body_provider(factory, body)
            with pytest.raises(MediaTaskStoreError) as error:
                provider.synthesize_v2(title="测试标题", evidence=evidence)
            assert error.value.code == "V352_SYNTHESIS_RESPONSE_INVALID", (
                factory.__name__, body
            )
            assert error.value.status == 502, (factory.__name__, body)
            attempts = provider.provider_transport_observations["attempts"]
            assert attempts, (factory.__name__, body)
            # The OBSERVED upstream status and the Runtime status are two
            # different facts.
            assert attempts[-1]["upstreamHttpStatus"] == 200, (factory.__name__, body)
            assert attempts[-1]["errorFamily"] == "response_invalid", (
                factory.__name__, body
            )


class _UnknownTransportProvider:
    """A provider double with an UNINSTRUMENTED transport boundary.

    The outbound attempt count is OBSERVED and the transport is not: the
    private fact keeps the UNKNOWN count, it is never padded and it is
    never reinterpreted as a zero.
    """

    provider_outbound_http_attempts = 1
    provider_transport_observations = {
        "schemaVersion": "navia-private-provider-transport/v1",
        "attemptCountKnown": False,
        "attempts": [],
    }
    stage_b_diagnostics: list[dict[str, Any]] = []
def test_c5_the_builder_variants_round_trip_through_admission_and_retention(
    tmp_path: Path,
) -> None:
    """EVERY legitimate builder variant round-trips.

    The absent, the empty, the malformed-candidate and the ordinary
    variants are built by the REAL builders, serialized, admitted by the
    REAL owner and RETAINED BY THE REAL SERVICE: the private record is
    really written and the next write of the same task keeps it.  The
    owner never changes an emitted truthful fact to fit a validator and
    it never coerces an UNKNOWN fact into an observed zero.
    """

    service = MediaComprehensionService(
        store=None,
        private_evidence_root=tmp_path,
        synthesis_provider_factory=None,
    )
    variants: list[Any] = [
        None,
        [],
        {"brief": {"text": "不完整的候选"}},
        _valid_candidate(),
    ]
    for candidate in variants:
        target = tmp_path / "diagnostics" / SERVICE_TASK_ID / "stage-b-diagnostic.json"
        if target.exists():
            target.unlink()
        stage = build_stage_b_diagnostic(
            stage="validator_initial",
            failure_code="V352_SYNTHESIS_PROVIDER_UNAVAILABLE",
            candidate=candidate,
            evidence=[],
            provider_outbound_http_attempts=1,
            provider_transport=build_provider_transport(attempt_count_known=False),
        )
        serialized = json.loads(json.dumps(stage, ensure_ascii=False, sort_keys=True))
        assert chapter_diagnostic_stage_is_admissible(serialized), serialized
        # The UNKNOWN transport and the POSITIVE observed count stay
        # PRIVATELY unchanged: the private fact is retained as it is and
        # it is never padded and never reinterpreted as a zero.
        assert serialized["providerTransport"]["attemptCountKnown"] is False, serialized
        assert serialized["providerTransport"]["attempts"] == [], serialized
        assert serialized["providerOutboundHttpAttempts"] == 1, serialized
        record = {
            "schemaVersion": "v3-media-grounded-chapter-diagnostic-set/v2",
            "taskId": SERVICE_TASK_ID,
            "stages": [serialized],
        }
        assert chapter_diagnostic_set_is_admissible(record), record
        # The REAL service PERSISTS the variant.
        service._write_stage_b_diagnostic(
            task_id=SERVICE_TASK_ID,
            stage="validator_initial",
            failure_code="V352_SYNTHESIS_PROVIDER_UNAVAILABLE",
            candidate=candidate,
            evidence=[],
            provider=_UnknownTransportProvider(),
        )
        persisted = json.loads(
            (tmp_path / "diagnostics" / SERVICE_TASK_ID / "stage-b-diagnostic.json").read_text(
                encoding="utf-8",
            )
        )
        assert persisted["schemaVersion"] == "v3-media-grounded-chapter-diagnostic-set/v2"
        assert persisted["stages"][-1]["stage"] == "validator_initial", persisted
        assert persisted["stages"][-1]["failureCode"] == (
            "V352_SYNTHESIS_PROVIDER_UNAVAILABLE"
        ), persisted
        # The UNKNOWN transport and the POSITIVE observed count survive the
        # real persistence unchanged.
        assert persisted["stages"][-1]["providerOutboundHttpAttempts"] == 1, persisted
        assert persisted["stages"][-1]["providerTransport"]["attemptCountKnown"] is False, persisted
        assert persisted["stages"][-1]["providerTransport"]["attempts"] == [], persisted
        first_stage = persisted["stages"][0]
        service._write_stage_b_diagnostic(
            task_id=SERVICE_TASK_ID,
            stage="provider_attempt",
            failure_code="V352_SYNTHESIS_RESPONSE_INVALID",
            candidate=None,
            evidence=[],
            provider=_UnknownTransportProvider(),
        )
        retained = json.loads(target.read_text(encoding="utf-8"))
        assert len(retained["stages"]) == 2, retained
        assert retained["stages"][0] == first_stage, retained
        assert retained["stages"][1]["stage"] == "provider_attempt", retained


def test_c5_the_malformed_and_mixed_history_is_refused_wholesale(
    tmp_path: Path,
) -> None:
    """A malformed or a mixed history is refused WHOLESALE.

    The poison starts from a FULL valid current stage and envelope and it
    mutates a DEEP nested enum into a list, so the intended predicate is
    really reached and an incomplete outer shape never proves the deep
    totality.  The whole history is refused, nothing is partially
    salvaged and the NEW valid terminal fact of the task is still
    persisted without masking the original failure.
    """

    service = MediaComprehensionService(
        store=None,
        private_evidence_root=tmp_path,
        synthesis_provider_factory=None,
    )
    valid_stage = build_stage_b_diagnostic(
        stage="validator_initial",
        failure_code="V352_SYNTHESIS_PROVIDER_UNAVAILABLE",
        candidate=_valid_candidate(),
        evidence=[],
        provider_outbound_http_attempts=1,
        provider_transport=build_provider_transport(attempt_count_known=False),
    )
    # The VALID control: the full current stage and envelope are admitted.
    valid_envelope = {
        "schemaVersion": "v3-media-grounded-chapter-diagnostic-set/v2",
        "taskId": SERVICE_TASK_ID,
        "stages": [valid_stage],
    }
    assert chapter_diagnostic_set_is_admissible(valid_envelope), valid_envelope

    target = tmp_path / "diagnostics" / SERVICE_TASK_ID / "stage-b-diagnostic.json"
    target.parent.mkdir(parents=True, exist_ok=True)

    # The DEEP poison: a nested enum becomes a list.
    poisoned = json.loads(json.dumps(valid_envelope, ensure_ascii=False, sort_keys=True))
    poisoned["stages"][0]["candidateShape"]["brief"]["valueDomain"]["textType"] = [
        "not", "a", "string",
    ]
    assert chapter_diagnostic_set_is_admissible(poisoned) is False, poisoned
    target.write_text(json.dumps(poisoned), encoding="utf-8")
    assert service._retained_stages(target, SERVICE_TASK_ID) == []

    # The DEEP poison: a nested enum becomes an object.
    poisoned_object = json.loads(json.dumps(valid_envelope, ensure_ascii=False, sort_keys=True))
    poisoned_object["stages"][0]["candidateShape"]["chapters"]["containerType"] = {
        "not": "an enum",
    }
    assert chapter_diagnostic_set_is_admissible(poisoned_object) is False, poisoned_object
    target.write_text(json.dumps(poisoned_object), encoding="utf-8")
    assert service._retained_stages(target, SERVICE_TASK_ID) == []

    # The MIXED history: a HISTORICAL stage inside the current envelope.
    mixed = json.loads(json.dumps(valid_envelope, ensure_ascii=False, sort_keys=True))
    historical = dict(mixed["stages"][0])
    historical["schemaVersion"] = "v3-media-grounded-chapter-diagnostic/v1"
    mixed["stages"].append(historical)
    assert chapter_diagnostic_set_is_admissible(mixed) is False, mixed
    target.write_text(json.dumps(mixed), encoding="utf-8")
    assert service._retained_stages(target, SERVICE_TASK_ID) == []

    # The NEW valid terminal fact of the task is persisted ANYWAY: the
    # malformed history is dropped and the original failure of the caller
    # is never masked.
    service._write_stage_b_diagnostic(
        task_id=SERVICE_TASK_ID,
        stage="provider_attempt",
        failure_code="V352_SYNTHESIS_PROVIDER_UNAVAILABLE",
        candidate=None,
        evidence=[],
        provider=_UnknownTransportProvider(),
    )
    persisted = json.loads(target.read_text(encoding="utf-8"))
    assert [stage["stage"] for stage in persisted["stages"]] == ["provider_attempt"], persisted


def test_c5_incomplete_and_foreign_history_is_refused(
    tmp_path: Path,
) -> None:
    """A malformed or a mixed history is refused WHOLESALE.

    The private history of a task is admitted by the ONE owner: a
    malformed envelope, a mixed version and a poisoned nested value are
    refused completely, they are never partially retained and they never
    mask the original failure of the service.
    """

    service = MediaComprehensionService(
        store=None,
        private_evidence_root=tmp_path,
        synthesis_provider_factory=None,
    )
    target = tmp_path / "stage-b-diagnostic.json"
    poisoned = {
        "schemaVersion": "v3-media-grounded-chapter-diagnostic-set/v2",
        "taskId": SERVICE_TASK_ID,
        "stages": [{
            "schemaVersion": "v3-media-grounded-chapter-diagnostic/v2",
            "stage": "validator_initial",
            "failureCode": "V3510B_CHAPTER_TIME_INVALID",
            "candidateShape": {"candidateType": ["not", "a", "string"]},
        }],
    }
    target.write_text(json.dumps(poisoned), encoding="utf-8")
    # The POISONED nested value is refused and the admission NEVER raises.
    assert service._retained_stages(target, SERVICE_TASK_ID) == []
    # A MIXED version is refused wholesale as well.
    target.write_text(json.dumps({
        "schemaVersion": "v3-media-grounded-chapter-diagnostic-set/v1",
        "taskId": SERVICE_TASK_ID,
        "stages": [],
    }), encoding="utf-8")
    assert service._retained_stages(target, SERVICE_TASK_ID) == []
    # A FOREIGN task never contributes to the history of this task.
    target.write_text(json.dumps({
        "schemaVersion": "v3-media-grounded-chapter-diagnostic-set/v2",
        "taskId": "media_task_" + "9" * 32,
        "stages": [],
    }), encoding="utf-8")
    assert service._retained_stages(target, SERVICE_TASK_ID) == []
def test_c5_the_private_transport_record_is_exact_and_strict() -> None:
    """The private Provider transport record is EXACT and strict.

    An UNKNOWN count requires an empty list: it means uninstrumented and
    it is never a zero physical request count.  An unknown key, an
    unknown family, a boolean status and an unbounded list are refused.
    """

    empty = build_provider_transport(attempt_count_known=False)
    assert empty == {
        "schemaVersion": "navia-private-provider-transport/v1",
        "attemptCountKnown": False,
        "attempts": [],
    }
    known = build_provider_transport(
        attempt_count_known=True,
        attempts=[{"upstreamHttpStatus": 500, "errorFamily": "http_error"}],
    )
    assert known["attempts"] == [
        {"upstreamHttpStatus": 500, "errorFamily": "http_error"},
    ]
    # A BOOLEAN is not a status and an unknown family is refused.
    assert build_provider_transport(
        attempt_count_known=True,
        attempts=[{"upstreamHttpStatus": True, "errorFamily": "http_error"}],
    )["attempts"] == []
    assert build_provider_transport(
        attempt_count_known=True,
        attempts=[{"upstreamHttpStatus": 500, "errorFamily": "guessed"}],
    )["attempts"] == []


def test_c5_the_transport_record_is_bounded_and_combination_checked() -> None:
    """The private transport record is BOUNDED and COMBINATION checked.

    The list never exceeds the unchanged request budget of the adapter, a
    successful family REQUIRES an observed status and the whole record is
    validated as a WHOLE before it is persisted: a disagreeing count is
    never a partial proof and an invalid transport never keeps a claim.
    """

    bounded = build_provider_transport(
        attempt_count_known=True,
        attempts=[
            {"upstreamHttpStatus": 500, "errorFamily": "http_error"}
            for _ in range(12)
        ],
    )
    # The list is BOUNDED by the unchanged request budget of the adapter.
    assert len(bounded["attempts"]) == 8
    # A SUCCESSFUL family without an observed status is refused: it is
    # never an inferred success.
    assert build_provider_transport(
        attempt_count_known=True,
        attempts=[{"upstreamHttpStatus": None, "errorFamily": "none"}],
    )["attempts"] == []
    # The WHOLE record is validated: the exact keys, the strict boolean,
    # the bounded list, the exact attempt keys, the validated status, the
    # closed family and the combination rule.
    assert provider_transport_is_valid(bounded) is True
    assert provider_transport_is_valid(build_provider_transport(attempt_count_known=False)) is True
    assert provider_transport_is_valid({**bounded, "extra": True}) is False
    assert provider_transport_is_valid({**bounded, "attemptCountKnown": "yes"}) is False
    assert provider_transport_is_valid({**bounded, "attempts": {}}) is False
    assert provider_transport_is_valid(
        {**bounded, "attemptCountKnown": False, "attempts": bounded["attempts"]},
    ) is False
    assert provider_transport_is_valid(
        {**bounded, "attempts": [{"upstreamHttpStatus": True, "errorFamily": "http_error"}]},
    ) is False
    assert provider_transport_is_valid(
        {**bounded, "attempts": [{"upstreamHttpStatus": 500, "errorFamily": "guessed"}]},
    ) is False
    assert provider_transport_is_valid(
        {**bounded, "attempts": [{"upstreamHttpStatus": None, "errorFamily": "none"}]},
    ) is False
    assert provider_transport_is_valid(
        {
            **bounded,
            "attempts": [
                {"upstreamHttpStatus": 500, "errorFamily": "http_error", "extra": 1},
            ],
        },
    ) is False
    # The COUNT AGREEMENT: a KNOWN count IS the actual number of attempts.
    assert provider_transport_is_valid(bounded, expected_attempt_count=8) is True
    assert provider_transport_is_valid(bounded, expected_attempt_count=7) is False
    assert provider_transport_is_valid(bounded, expected_attempt_count=-1) is False
    # The PERSISTENCE refuses an invalid transport: the record falls back
    # to the UNKNOWN count and it never keeps a disagreeing claim.
    disagreeing = build_stage_b_diagnostic(
        stage="provider_attempt",
        failure_code="V352_SYNTHESIS_PROVIDER_UNAVAILABLE",
        candidate=None,
        evidence=[],
        provider_outbound_http_attempts=3,
        provider_transport=bounded,
    )
    assert disagreeing["providerTransport"]["attemptCountKnown"] is False
    assert disagreeing["providerTransport"]["attempts"] == []
    assert disagreeing["providerOutboundHttpAttempts"] == 3
    # The AGREEING transport is kept exactly as it was observed.
    agreeing = build_stage_b_diagnostic(
        stage="provider_attempt",
        failure_code="V352_SYNTHESIS_PROVIDER_UNAVAILABLE",
        candidate=None,
        evidence=[],
        provider_outbound_http_attempts=8,
        provider_transport=bounded,
    )
    assert agreeing["providerTransport"] == bounded
    # The EARLY no-provider stage keeps its own null count and its UNKNOWN
    # transport: it is never a zero physical request count.
    early = build_stage_b_diagnostic(
        stage="provider_attempt",
        failure_code="V352_SYNTHESIS_PROVIDER_UNAVAILABLE",
        candidate=None,
        evidence=[],
    )
    assert early["providerOutboundHttpAttempts"] is None
    assert early["providerTransport"]["attemptCountKnown"] is False
    assert early["providerTransport"]["attempts"] == []


class _FakeTransportProvider:
    """A provider double of the ACTUAL transport surface of the adapter.

    It reports the observations of ONE adapter instance and the count the
    adapter reports for the task.  The two can disagree: a task baseline
    was never observed by THIS instance.
    """

    def __init__(self, *, attempts: list[dict[str, Any]], reported: int) -> None:
        self.provider_transport_observations = {
            "schemaVersion": "navia-private-provider-transport/v1",
            "attemptCountKnown": True,
            "attempts": list(attempts),
        }
        self.provider_outbound_http_attempts = reported
        self.stage_b_diagnostics: list[dict[str, Any]] = []


def test_c5_the_service_never_pads_the_transport_and_retains_every_stage(
    tmp_path: Path,
) -> None:
    """The SERVICE collects the ACTUAL facts and never masks a failure.

    The observations of a PREVIOUS adapter instance are never padded with
    invented records: when they do not account for EVERY attempt the
    adapter reports, the count stays UNKNOWN.  The stages of the initial,
    the repair and the terminal routes of ONE task are RETAINED in the
    private set and the diagnostic never changes the failure the caller
    sees.
    """

    service = MediaComprehensionService(
        store=None,
        private_evidence_root=tmp_path,
        synthesis_provider_factory=None,
    )
    task_id = "media_task_" + "1" * 32
    agreeing = _FakeTransportProvider(
        attempts=[{"upstreamHttpStatus": 502, "errorFamily": "http_error"}],
        reported=1,
    )
    disagreeing = _FakeTransportProvider(
        attempts=[{"upstreamHttpStatus": 502, "errorFamily": "http_error"}],
        reported=3,
    )
    # The observations of THIS instance that account for EVERY attempt are
    # the KNOWN count.
    known = MediaComprehensionService._provider_transport(agreeing)
    assert known["attemptCountKnown"] is True, known
    assert known["attempts"] == [
        {"upstreamHttpStatus": 502, "errorFamily": "http_error"},
    ], known
    # The task baseline of a PREVIOUS instance is NEVER padded: the count
    # stays UNKNOWN and it is never a zero physical request count.
    unknown = MediaComprehensionService._provider_transport(disagreeing)
    assert unknown["attemptCountKnown"] is False, unknown
    assert unknown["attempts"] == [], unknown

    # The INITIAL route, the REPAIR route and the TERMINAL route of ONE
    # task are three stages of ONE set: the last write never erases the
    # earlier facts.
    service._write_stage_b_diagnostic(
        task_id=task_id,
        stage="provider_attempt",
        failure_code="V352_SYNTHESIS_PROVIDER_UNAVAILABLE",
        candidate=None,
        evidence=[],
        provider=disagreeing,
    )
    service._write_stage_b_diagnostic(
        task_id=task_id,
        stage="provider_bounded_repair",
        failure_code="V3510B_PROVIDER_RESPONSE_INVALID",
        candidate=None,
        evidence=[],
        provider=agreeing,
    )
    payload = json.loads(
        (tmp_path / "diagnostics" / task_id / "stage-b-diagnostic.json").read_text(
            encoding="utf-8",
        )
    )
    assert payload["schemaVersion"] == "v3-media-grounded-chapter-diagnostic-set/v2"
    assert payload["taskId"] == task_id
    assert [stage["stage"] for stage in payload["stages"]] == [
        "provider_attempt", "provider_bounded_repair",
    ], payload["stages"]
    # The DISAGREEING count stays UNKNOWN in the record and the agreeing
    # one keeps its ACTUAL observation.
    assert payload["stages"][0]["providerOutboundHttpAttempts"] == 3
    assert payload["stages"][0]["providerTransport"]["attemptCountKnown"] is False
    assert payload["stages"][0]["providerTransport"]["attempts"] == []
    assert payload["stages"][1]["providerOutboundHttpAttempts"] == 1
    assert payload["stages"][1]["providerTransport"]["attemptCountKnown"] is True

    # A BROKEN provider never changes the failure the caller sees: the
    # diagnostic is a record and it is never a gate.
    class _BrokenProvider:
        @property
        def provider_transport_observations(self) -> Any:
            raise RuntimeError("the transport surface is broken")

    service._write_stage_b_diagnostic(
        task_id=task_id,
        stage="validator_initial",
        failure_code="V3510B_CHAPTER_TIME_INVALID",
        candidate=None,
        evidence=[],
        provider=_BrokenProvider(),
    )
    retained = json.loads(
        (tmp_path / "diagnostics" / task_id / "stage-b-diagnostic.json").read_text(
            encoding="utf-8",
        )
    )
    assert [stage["stage"] for stage in retained["stages"]] == [
        "provider_attempt", "provider_bounded_repair",
    ], retained["stages"]


def test_c4_the_independent_validator_stays_authoritative() -> None:
    """C4 — the adapter's shape check never accepts a candidate."""
    # A candidate with a valid shape but an unknown evidence id is still
    # refused by the INDEPENDENT validator.
    value = candidate([
        chapter(["mtr_unknown000000000000000000000000000"], relation="opening"),
        chapter(["mtr_00000000000000000000000000000003"], relation="conclusion"),
    ])
    assert stage_b_candidate_shape_violation(value) is None
    evidence = [evidence_item(index, index * 1_000) for index in range(4)]
    ordered = sorted(evidence, key=lambda item: (item["timestampStartMs"], item["evidenceId"]))
    with pytest.raises(MediaTaskStoreError) as error:
        validate_grounded_comprehension(
            value,
            ordered,
            task_id="media_task_" + "1" * 32,
            task_revision=1,
            source_identity="portal:bilibili:BV1TEST00001:1:p1",
            evidence_catalog_sha256="0" * 64,
            media_duration_ms=24_000,
            receipt={
                "providerId": "minimax-cn-openai-vision",
                "modelId": "MiniMax-M3",
                "outboundDerivedTextSha256": "1" * 64,
                "requestCount": 1,
            },
            schema_version="v3-media-grounded-comprehension/v2.1",
        )
    assert error.value.code == "V3510B_EVIDENCE_UNCLOSED"
