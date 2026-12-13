"""GC-B6X: bounded, honest resolution of a disclosed evidence conflict."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import httpx
import pytest

from semantic_head_fixtures import (
    semantic_head_path,
)

from synthesis_provider_fixtures import observed_synthesis_double

from navia_runtime.modules.media_companion.comprehension import MediaComprehensionService
from navia_runtime.modules.media_companion.comprehension.synthesis import (
    GroundedSynthesisReceipt,
    MiniMaxGroundedSynthesisProvider,
)
from navia_runtime.modules.media_companion.product_materializer import MediaProductMaterializer
from navia_runtime.modules.media_companion.task_store import MediaTaskStore, MediaTaskStoreError


TASK = "media_task_" + "6" * 32
SOURCE = "portal:bilibili:BV1CONFLICT:1:p1"
PROVIDER = {
    "id": "minimax-cn-openai-vision",
    "model": "MiniMax-M3",
    "baseUrl": "https://provider.invalid",
    "apiKey": "test-only-secret",
    "adapterKind": "minimax_chat_completions",
}


class _Projection:
    def get(self, task_id: str) -> dict[str, Any]:
        return {
            "taskId": task_id,
            "sourceIdentity": SOURCE,
            "state": "succeeded",
            "terminal": True,
            "segments": [{
                "segmentId": f"seg_{index}",
                "startMs": index * 10_000,
                "endMs": index * 10_000 + 9_000,
                "text": f"第 {index + 1} 段派生文本，包含可核验事实与适用范围。",
            } for index in range(36)],
        }


def _build(tmp_path: Path) -> tuple[MediaTaskStore, Path, dict[str, Any]]:
    store = MediaTaskStore(tmp_path / "runtime.sqlite3")
    private = tmp_path / "private"
    task = MediaProductMaterializer(store, _Projection(), private).materialize(TASK)
    return store, private, task


def _candidate(
    evidence: list[dict[str, Any]], *, conflict: bool, brief_coverage: bool = True,
) -> dict[str, Any]:
    ids = [item["evidenceId"] for item in evidence]
    return {
        "brief": {
            "text": "视频完整说明问题背景、分析方法以及最终适用边界。",
            "evidenceIds": (
                [ids[0], ids[len(ids) // 2], ids[-1]]
                if brief_coverage else [ids[0]]
            ),
        },
        "claims": [
            {"text": "开篇界定了需要讨论的核心问题。", "evidenceIds": [ids[0]]},
            {"text": "中段给出了可核验的分析方法依据。", "evidenceIds": [ids[len(ids) // 2]]},
            {"text": "结尾形成有条件的整体结论。", "evidenceIds": [ids[-1]]},
        ],
        "chapters": [
            {"title": "问题背景与范围", "thesis": "开篇界定问题背景和讨论范围。", "evidenceIds": [ids[0]], "relationToPrevious": "opening"},
            {"title": "分析方法与依据", "thesis": "中段使用直接证据推进分析。", "evidenceIds": [ids[len(ids) // 2]], "relationToPrevious": "continuation"},
            {"title": "结论及适用边界", "thesis": "结尾汇总结论并说明适用条件。", "evidenceIds": [ids[-1]], "relationToPrevious": "conclusion"},
        ],
        "unresolvedEvidenceConflict": conflict,
    }


def _extras(suffix: str) -> dict[str, Any]:
    return {
        "endpointClass": "minimax_chat_completions",
        "structureMode": "openai_chat_object",
        "attemptId": f"attempt-conflict-{suffix}",
        "latencyMs": 10,
        "requestSha256": suffix * 64,
        "responseSha256": suffix * 64,
        "finishReason": "stop",
    }


def _service_provider(*, resolution: str, calls: dict[str, int]):
    @observed_synthesis_double(provider_id='minimax-cn-openai-vision', model_id='MiniMax-M3')
    class Provider:
        def b5_provider_receipt_extras(self):
            return _extras("2" if calls["resolve"] else "1")

        def synthesize_v2(self, *, title, evidence, style):
            calls["initial"] += 1
            return _candidate(evidence, conflict=True), GroundedSynthesisReceipt(
                "minimax-cn-openai-vision", "MiniMax-M3", "1" * 64, 1, {},
            )

        def resolve_conflict_v2(self, *, title, evidence, candidate, style):
            calls["resolve"] += 1
            if resolution == "refuse":
                raise MediaTaskStoreError(
                    "V352_SYNTHESIS_RESPONSE_INVALID", "test refusal", status=502,
                )
            return _candidate(evidence, conflict=resolution != "complete"), GroundedSynthesisReceipt(
                "minimax-cn-openai-vision", "MiniMax-M3", "2" * 64, 2, {},
            )

        def current_grounded_receipt(self):
            count = 2 if calls["resolve"] else 1
            return GroundedSynthesisReceipt(
                "minimax-cn-openai-vision", "MiniMax-M3", str(count) * 64, count, {},
            )

    return Provider


def test_service_accepts_only_a_validator_complete_conflict_resolution(tmp_path: Path) -> None:
    store, private, task = _build(tmp_path)
    calls = {"initial": 0, "resolve": 0}
    service = MediaComprehensionService(
        store, private,
        synthesis_provider_factory=_service_provider(resolution="complete", calls=calls),
    )
    projection = service.synthesize(TASK, task["revision"], True, "structured")
    assert calls == {"initial": 1, "resolve": 1}
    assert projection["quality"]["status"] == "complete"
    stored = json.loads(semantic_head_path(store, private, TASK).read_text())
    assert stored["quality"]["failureCodes"] == []
    assert stored["receipt"]["requestCount"] == 2
    assert stored["receipt"]["attemptId"] == "attempt-conflict-2"


def test_service_preserves_the_original_limited_result_when_conflict_persists(tmp_path: Path) -> None:
    store, private, task = _build(tmp_path)
    calls = {"initial": 0, "resolve": 0}
    service = MediaComprehensionService(
        store, private,
        synthesis_provider_factory=_service_provider(resolution="limited", calls=calls),
    )
    projection = service.synthesize(TASK, task["revision"], True, "structured")
    assert calls == {"initial": 1, "resolve": 1}
    assert projection["quality"]["status"] == "limited"
    stored = json.loads(semantic_head_path(store, private, TASK).read_text())
    assert stored["quality"]["failureCodes"] == ["V3510B_EVIDENCE_CONFLICT_UNRESOLVED"]
    assert stored["receipt"]["requestCount"] == 2
    assert stored["receipt"]["attemptId"] == "attempt-conflict-2"
    assert stored["brief"]["text"] == "视频完整说明问题背景、分析方法以及最终适用边界。"


def test_service_preserves_the_original_limited_result_when_resolution_refuses(tmp_path: Path) -> None:
    store, private, task = _build(tmp_path)
    calls = {"initial": 0, "resolve": 0}
    service = MediaComprehensionService(
        store, private,
        synthesis_provider_factory=_service_provider(resolution="refuse", calls=calls),
    )
    projection = service.synthesize(TASK, task["revision"], True, "structured")
    assert calls == {"initial": 1, "resolve": 1}
    assert projection["quality"]["status"] == "limited"
    stored = json.loads(semantic_head_path(store, private, TASK).read_text())
    assert stored["receipt"]["requestCount"] == 2
    assert stored["receipt"]["attemptId"] == "attempt-conflict-2"


def test_service_resolves_conflict_then_composes_the_remaining_brief_coverage(tmp_path: Path) -> None:
    store, private, task = _build(tmp_path)
    calls = {"initial": 0, "resolve": 0}

    @observed_synthesis_double(provider_id='minimax-cn-openai-vision', model_id='MiniMax-M3')
    class Provider:
        def b5_provider_receipt_extras(self):
            return _extras("2" if calls["resolve"] else "1")

        def synthesize_v2(self, *, title, evidence, style):
            calls["initial"] += 1
            return _candidate(evidence, conflict=True, brief_coverage=False), GroundedSynthesisReceipt(
                "minimax-cn-openai-vision", "MiniMax-M3", "1" * 64, 1, {},
            )

        def resolve_conflict_v2(self, *, title, evidence, candidate, style):
            calls["resolve"] += 1
            return _candidate(evidence, conflict=False, brief_coverage=False), GroundedSynthesisReceipt(
                "minimax-cn-openai-vision", "MiniMax-M3", "2" * 64, 2, {},
            )

    service = MediaComprehensionService(
        store, private, synthesis_provider_factory=Provider,
    )
    projection = service.synthesize(TASK, task["revision"], True, "structured")
    assert calls == {"initial": 1, "resolve": 1}
    assert projection["quality"]["status"] == "complete"
    stored = json.loads(semantic_head_path(store, private, TASK).read_text())
    assert stored["quality"]["failureCodes"] == []
    assert stored["brief"]["origin"] == "deterministic_claim_composer"
    assert stored["receipt"]["requestCount"] == 2


def test_real_adapter_conflict_request_is_bounded_and_carries_the_full_contract() -> None:
    evidence = [{
        "evidenceId": f"mtr_{index + 1:032d}",
        "kind": "transcript",
        "timestampStartMs": index * 10_000,
        "timestampEndMs": index * 10_000 + 9_000,
        "text": f"第 {index + 1} 段派生文本，包含可核验事实与适用范围。",
    } for index in range(12)]
    original = _candidate(evidence, conflict=True)
    resolved = _candidate(evidence, conflict=False)
    payloads: list[dict[str, Any]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        envelope = json.loads(request.content.decode("utf-8"))
        payload = json.loads(envelope["messages"][-1]["content"])
        payloads.append(payload)
        return httpx.Response(200, json={
            "choices": [{"message": {"content": json.dumps(resolved, ensure_ascii=False)}, "finish_reason": "stop"}],
            "usage": {"prompt_tokens": 1, "completion_tokens": 1},
        })

    provider = MiniMaxGroundedSynthesisProvider(
        dict(PROVIDER),
        client_factory=lambda: httpx.Client(transport=httpx.MockTransport(handler)),
    )
    value, receipt = provider.resolve_conflict_v2(
        title="离线标题", evidence=evidence, candidate=original, style="structured",
    )
    assert value == resolved
    assert receipt.request_count == 1
    assert provider.request_bound == 8
    assert payloads[0]["task"] == "resolve_grounded_comprehension_v2_evidence_conflict"
    assert list(payloads[0]).count("candidateContract") == 1
    assert payloads[0]["groundedContext"]["unresolvedEvidenceConflict"] is True
    assert all(set(item) == {"evidenceId", "kind", "startMs", "endMs", "text"} for item in payloads[0]["evidence"])
    serialized = json.dumps(payloads[0], ensure_ascii=False)
    assert "Cookie" in serialized  # only the prohibition sentence
    assert "/tmp/" not in serialized


def test_conflict_resolution_shares_the_unchanged_eight_request_budget() -> None:
    evidence = [{
        "evidenceId": f"mtr_{index + 1:032d}",
        "kind": "transcript",
        "timestampStartMs": index * 10_000,
        "timestampEndMs": index * 10_000 + 9_000,
        "text": f"第 {index + 1} 段派生文本，包含可核验事实与适用范围。",
    } for index in range(12)]
    original = _candidate(evidence, conflict=True)
    resolved = _candidate(evidence, conflict=False)
    calls = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal calls
        calls += 1
        return httpx.Response(200, json={
            "choices": [{"message": {"content": json.dumps(resolved, ensure_ascii=False)}, "finish_reason": "stop"}],
        })

    provider = MiniMaxGroundedSynthesisProvider(
        dict(PROVIDER),
        client_factory=lambda: httpx.Client(transport=httpx.MockTransport(handler)),
    )
    provider._requests.extend([b""] * 7)
    value, receipt = provider.resolve_conflict_v2(
        title="离线标题", evidence=evidence, candidate=original, style="structured",
    )
    assert value == resolved
    assert receipt.request_count == 8
    assert calls == 1
    with pytest.raises(MediaTaskStoreError) as caught:
        provider.resolve_conflict_v2(
            title="离线标题", evidence=evidence, candidate=original, style="structured",
        )
    assert caught.value.code == "V352_SYNTHESIS_RESPONSE_INVALID"
    assert calls == 1
    assert len(provider._requests) == 8

