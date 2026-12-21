from __future__ import annotations

import asyncio
import hashlib
import json
import re
import time
from dataclasses import dataclass
from typing import Any, Callable

import httpx
from jsonschema import Draft202012Validator

from ..task_store import MediaTaskStoreError
from ....model_registry import minimax_options
from .argument_context import evidence_focus, original_anchors
from .diagnostics import (
    PROVIDER_TRANSPORT_SCHEMA_VERSION,
    TRANSPORT_ERROR_FAMILIES,
    TRANSPORT_ERROR_FAMILY_HTTP_ERROR,
    TRANSPORT_ERROR_FAMILY_NONE,
    TRANSPORT_ERROR_FAMILY_RESPONSE_INVALID,
    TRANSPORT_ERROR_FAMILY_TIMEOUT,
    TRANSPORT_ERROR_FAMILY_TRANSPORT_ERROR,
    TRANSPORT_ERROR_FAMILY_UNKNOWN,
    candidate_contract_requirements,
    candidate_contract_trustworthy,
    classify_incomplete_concept_finish,
    evidence_capacity_diagnostic,
    stage_b_candidate_shape_violation,
    validated_upstream_status,
)
from .quality import (
    ChapterBalanceAssessment,
    assess_chapter_balance,
    chapter_balance_constraints,
    chapter_anchors,
    substantive_region_count,
)


_MAX_CHUNK_CHARS = 18_000
_MAX_EVIDENCE_ITEMS = 240

#: The DYNAMIC chapter budget of the V2 routes. It is GUIDANCE only: the hard
#: contract of 2 to 12 chapters, the quality contract and the request budget
#: are unchanged, and nothing here refuses a candidate.
_CHAPTER_BUDGET_FLOOR = 2
_CHAPTER_BUDGET_CEILING = 12
_CHAPTER_BUDGET_BASE = 3
_CHAPTER_BUDGET_MAX_STEP_MS = 4 * 60 * 1000
_CHAPTER_BUDGET_TARGET_STEP_MS = 3 * 60 * 1000


def _ceil_div(value: int, step: int) -> int:
    return -(-int(value) // int(step))


#: The DETERMINISTIC qualifier vocabulary of a bounded text. A clause that
#: carries a data unit, a time bound, a causal/conditional limit or a visual
#: evidence reference is a qualifier: a blind tail cut drops exactly these
#: clauses first, because they are written last.
_QUALIFIER_DATA_PATTERN = re.compile(r"\d")
_QUALIFIER_TIME_PATTERN = re.compile(
    r"(之后|之前|同时|当时|随后|此后|最终|开始|结束|截至|最早|最晚|开头|结尾|"
    r"分钟|秒钟|小时|当天|昨天|明天|今年|去年)"
)
_QUALIFIER_CAUSAL_PATTERN = re.compile(
    r"(因为|所以|因此|因而|导致|引起|造成|如果|若|除非|前提|只有|只要|否则|取决于|"
    r"但是|然而|不过|虽然|尽管|反之|限制|条件|不得|禁止|仅限|只在|仅在|必须)"
)
_QUALIFIER_VISUAL_PATTERN = re.compile(
    r"(画面|字幕|OCR|截图|图表|屏幕|视觉|显示|标注|冲突|不一致|互相作证)"
)
_ELISION_MARK = "…"


def qualifier_bearing(value: str) -> bool:
    """Whether ONE clause carries a data unit, a time bound, a causal limit
    or a visual evidence reference."""

    text = str(value or "")
    return bool(
        _QUALIFIER_DATA_PATTERN.search(text)
        or _QUALIFIER_TIME_PATTERN.search(text)
        or _QUALIFIER_CAUSAL_PATTERN.search(text)
        or _QUALIFIER_VISUAL_PATTERN.search(text)
    )


def bounded_qualifier_text(value: str, limit: int) -> str:
    """Keep the opening sentence, then prioritize late qualifiers over filler."""
    text = " ".join(str(value or "").split())
    if limit <= 0:
        return ""
    if len(text) <= limit:
        return text
    clauses = [item for item in re.split(r"(?<=[。！？；!?;])|(?<=\.)(?=\s)", text) if item]
    if len(clauses) == 1 or len(clauses[0]) >= limit:
        return text[:limit]

    # Start with one omitted suffix. Inserting a clause splits a gap,
    # shortens it, or closes it, depending on its retained neighbors.
    kept = {0}
    used = len(clauses[0]) + 1
    for indices in (range(len(clauses) - 1, 0, -1), range(1, len(clauses))):
        for i in indices:
            if i in kept or (indices.step < 0 and not qualifier_bearing(clauses[i])):
                continue
            left_gap = i - 1 not in kept
            right_gap = i + 1 < len(clauses) and i + 1 not in kept
            cost = len(clauses[i]) + left_gap + right_gap - 1
            if used + cost <= limit:
                kept.add(i)
                used += cost

    parts = []
    for i, clause in enumerate(clauses):
        if i in kept:
            parts.append(clause)
        elif i - 1 in kept:
            parts.append(_ELISION_MARK)
    return "".join(parts)


def select_key_points(points: list[str], limit: int = 5) -> list[str]:
    """Keep at most the limit key points, preferring qualifier-bearing ones.

    The kept points stay in their ORIGINAL relative order and no point is
    ever created, merged or rewritten: trimming still only removes claims.
    """

    items = list(points)
    if len(items) <= limit:
        return items
    chosen = sorted(
        range(len(items)),
        key=lambda index: (0 if qualifier_bearing(items[index]) else 1, index),
    )[:limit]
    return [items[index] for index in sorted(chosen)]


def _evidence_time_bounds(evidence: list[dict[str, Any]]) -> tuple[int, int]:
    """The AVAILABLE time span of the evidence catalog and its distinct starts.

    The span is the largest end minus the earliest start, in milliseconds; a
    row whose end is missing falls back to its own start.
    """
    starts: set[int] = set()
    ends: list[int] = []
    for item in evidence:
        if not isinstance(item, dict):
            continue
        try:
            start = int(item["timestampStartMs"])
        except (KeyError, TypeError, ValueError):
            continue
        starts.add(start)
        try:
            end = int(item["timestampEndMs"])
        except (KeyError, TypeError, ValueError):
            end = start
        ends.append(end)
    if not starts:
        return 0, 0
    earliest = min(starts)
    latest = max(max(ends), earliest)
    return max(0, latest - earliest), len(starts)


def chapter_budget_policy(evidence: list[dict[str, Any]]) -> dict[str, Any]:
    """The SHARED dynamic chapter budget of the initial route and the repairs.

    suggested maximum = min(12, distinct starts, 3 + ceil(span / 4 min)),
    never below 2; target = min(suggested maximum, max(2, ceil(span / 3 min))).
    """
    span_ms, distinct_starts = _evidence_time_bounds(evidence)
    suggested_maximum = max(
        _CHAPTER_BUDGET_FLOOR,
        min(
            _CHAPTER_BUDGET_CEILING,
            distinct_starts,
            _CHAPTER_BUDGET_BASE + _ceil_div(span_ms, _CHAPTER_BUDGET_MAX_STEP_MS),
        ),
    )
    target = min(
        suggested_maximum,
        max(_CHAPTER_BUDGET_FLOOR, _ceil_div(span_ms, _CHAPTER_BUDGET_TARGET_STEP_MS)),
    )
    return {
        "spanMs": span_ms,
        "distinctStartCount": distinct_starts,
        "suggestedMaximumChapterCount": suggested_maximum,
        "targetChapterCount": target,
        "minimumChapterCount": _CHAPTER_BUDGET_FLOOR,
        "maximumChapterCount": _CHAPTER_BUDGET_CEILING,
    }

#: The HARD request bound of ONE adapter instance (one task). Every
#: regeneration by the SAME selected Provider consumes it. The bound is
#: exposed in the receipt's request count and in the tests.
_STAGE_B_MAX_REQUESTS = 8

#: The bounded read of ONE provider response body.
MAX_PROVIDER_RESPONSE_BYTES = 65536

#: The strict tool of the concept graph wire.
CONCEPT_GRAPH_STRICT_TOOL_NAME = "submit_concept_graph"

#: The BOUNDED close of ONE owned concept transport: the abort of a
#: cancelled or expired send is observed under this wait and a close that
#: cannot be proved leaves the finality UNKNOWN.
_CONCEPT_CLOSE_TIMEOUT_SECONDS = 30.0

SYNTHESIS_STYLES: dict[str, dict[str, str]] = {
    "concise": {
        "label": "精简",
        "riskLevel": "medium",
        "riskCode": "coverage_omission",
        "riskDescription": "更短、更易扫描，但可能省略次要例子和限定条件。",
        "instruction": "使用最少章节和短句，只保留主结论、关键因果和必要限制；不得省略影响结论成立的条件。",
    },
    "structured": {
        "label": "结构化",
        "riskLevel": "low",
        "riskCode": "balanced_default",
        "riskDescription": "在覆盖度、可读性和推断约束之间保持平衡，推荐作为默认结果。",
        "instruction": "按视频原有论证或叙事结构组织章节，平衡结论、依据、例子和限制。",
    },
    "detailed": {
        "label": "详细",
        "riskLevel": "medium",
        "riskCode": "over_inclusion",
        "riskDescription": "保留更多细节，但阅读更长，口语重复进入结果的风险更高。",
        "instruction": "尽可能保留有证据支持的步骤、例子、数字和限制，同时合并口语重复；不得为了篇幅补造细节。",
    },
    "tutorial": {
        "label": "教程",
        "riskLevel": "medium",
        "riskCode": "procedural_reframing",
        "riskDescription": "突出操作顺序，非教程视频可能因步骤化重组而损失原叙事关系。",
        "instruction": "仅当证据明确表达操作顺序时整理为步骤；观点、讨论或叙事内容必须保持原结构，不得强行教程化。",
    },
}


def synthesis_style(style: str) -> dict[str, str]:
    value = SYNTHESIS_STYLES.get(style)
    if value is None:
        raise MediaTaskStoreError("V352_SYNTHESIS_STYLE_INVALID", "不支持的结果风格。", status=422)
    return dict(value)


SYSTEM_PROMPT = """你是 Navia 的视频结构化理解器。你只能使用输入中的证据，不得使用外部知识。
目标不是逐句改写，而是理解完整视频后生成可扫描、可跳转、可核验的中文结构。

必须做到：
1. 先理解全局主题与论证/叙事顺序，再划分 2 至 12 个互不重复的语义章节。
2. 标题必须概括该章主题，禁止使用“片段一”“这里讲了”等空泛标题。
3. thesis 是该章的一句话结论；keyPoints 是 2 至 5 个去重后的事实、步骤、原因或结论。
4. 每章必须引用真实 evidenceId。字幕、OCR、画面描述只能互相作证或标记冲突，不能凭画面猜测未说出的事实。
5. 视觉证据与字幕冲突时，保留字幕原意并在 evidenceNote 中说明冲突；不得静默改写。
6. 删除口头填充、广告和重复，不得杜撰人名、数字、因果、观点或结论。
7. summary 必须覆盖“视频在讲什么、如何展开、核心结论、重要限制”中的适用项，不能只摘录开头片段。
8. 章节边界优先依据话题转折、论证阶段、操作阶段或叙事转折；不得按固定时长机械切段。
9. 同一章节同时存在字幕、OCR 与画面描述时，必须在 evidenceIds 中保留能直接作证的跨模态证据；画面只用于作证或纠偏。
10. keyPoints 必须形成可理解的逻辑序列，避免同义改写 thesis；数字、专名、比较和因果需要对应直接证据。
11. 论证类视频先交代作者在回答什么问题。用 keyPoints 说明证据如何支持主张，区分作者的判断和可观察事实；有反例或适用边界时保留，证据不足则在 evidenceNote 标明缺口。
12. 数据应保留可核对的对象、单位、时间和比较基准。只有证据明确说明作用机制时才用 cause_effect；时间先后、共同变化和单个案例不能单独证明因果。

严格禁止：
- 根据单个片段判断整段视频；
- 直接拼接原始字幕充当摘要；
- 输出没有 evidenceId 支撑的结论；
- 输出 Markdown、解释过程或 JSON 之外的文字。
"""


ANSWER_SYSTEM_PROMPT = """你是 Navia 的视频证据问答器。你只能根据输入中的章节索引和派生证据回答。
先理解问题在完整视频中的位置，再用最少但充分的证据作答。禁止使用外部知识、常识补全或猜测。
标清作者主张、第三方引用与对材料的归纳；不要把相关性写成因果。
每个结论必须引用直接支持它的 evidenceId；视觉问题只能引用 OCR 或画面描述证据。
evidenceId 和 chapterId 只能放在 JSON 的 evidenceIds 字段，禁止写入面向用户的 text。
输入不足时必须返回 insufficient_evidence，不能把相似但无关的片段拼成答案。
只输出用户要求的 JSON 对象，不得输出 Markdown、解释过程或额外字段。
"""


def _canonical(value: Any) -> bytes:
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")


def _request_body_bytes(request: Any) -> bytes:
    """The EXACT bytes that the transport sends.

    The bytes are built ONCE and the same content is handed to the HTTP
    client, so the durable intent is bound to the request that leaves
    the machine and never to a serialization guess.
    """

    return json.dumps(
        request, ensure_ascii=False, separators=(",", ":"), allow_nan=False
    ).encode("utf-8")


def _request_body_sha256(request: Any) -> str:
    """The digest of the BYTES that the transport sends."""

    return hashlib.sha256(_request_body_bytes(request)).hexdigest()

def _validated_response_body(body: Any) -> tuple[Any, Any, Any]:
    """The VALIDATED containers of ONE upstream response body.

    The response is validated BEFORE any attribute access or any index
    access: a body that is not an object, a choices container that is not
    a list and a choice that is not an object are all an INVALID
    response.  They use the EXISTING response-invalid mapping of the
    adapter: the frozen error semantics, the retry rules, the durable
    attempt journal and the eight-request bound are unchanged and an
    invalid container never reaches a candidate.
    """

    if not isinstance(body, dict):
        raise ValueError("response")
    choices = body.get("choices")
    if choices is None:
        return body, None, None
    if not isinstance(choices, list):
        raise ValueError("response")
    if not choices:
        return body, [], None
    first = choices[0]
    if not isinstance(first, dict):
        raise ValueError("response")
    return body, choices, first


def _strip_json_fence(value: str) -> str:
    candidate = value.strip()
    if candidate.startswith("```"):
        candidate = re.sub(r"^```(?:json)?\s*|\s*```$", "", candidate, flags=re.IGNORECASE)
    return candidate.strip()


def _parse_json_object(value: str) -> dict[str, Any]:
    candidate = _strip_json_fence(value)
    try:
        direct = json.loads(candidate)
        if isinstance(direct, dict):
            return direct
    except json.JSONDecodeError:
        pass
    decoder = json.JSONDecoder()
    objects: list[dict[str, Any]] = []
    for index, character in enumerate(candidate):
        if character != "{":
            continue
        try:
            parsed, _ = decoder.raw_decode(candidate[index:])
        except json.JSONDecodeError:
            continue
        if isinstance(parsed, dict):
            objects.append(parsed)
    expected_key_sets = (
        {"status", "answerBlocks"},
        {"summary", "chapters"},
        {"summary", "sections"},
    )
    for parsed in reversed(objects):
        if any(keys.issubset(parsed) for keys in expected_key_sets):
            return parsed
    if objects:
        return objects[-1]
    raise json.JSONDecodeError("object not found", candidate, 0)


class _ObservedExit:
    """The OWNED context of ONE resource with its NORMAL exit observed.

    The fact is captured AT the exit boundary: an exit that raised or
    that was cancelled is never a normal return, and the exception of
    the exit is never swallowed.  A task that is merely DONE is never a
    proof.
    """

    def __init__(self, resource: Any, facts: dict[str, Any], key: str) -> None:
        self._resource = resource
        self._facts = facts
        self._key = key

    async def __aenter__(self) -> Any:
        return await self._resource.__aenter__()

    async def __aexit__(self, exc_type: Any, exc: Any, tb: Any) -> Any:
        try:
            result = await self._resource.__aexit__(exc_type, exc, tb)
        except BaseException:
            # The exit of the OWNED resource RAISED: the close of the
            # resources is not proved.
            self._facts[self._key] = False
            raise
        # The exit of the OWNED resource RETURNED NORMALLY.
        self._facts[self._key] = True
        return result


@dataclass(frozen=True)
class GroundedSynthesisReceipt:
    provider_id: str
    model_id: str
    outbound_sha256: str
    request_count: int
    usage: dict[str, int | None]
    attempt_id: str = ""
    latency_ms: int = 0
    request_sha256: str = ""
    response_sha256: str = ""
    finish_reason: str = "stop"
    endpoint_class: str = ""
    structure_mode: str = ""


class MiniMaxGroundedSynthesisProvider:
    """OpenAI-compatible text synthesis using an already verified vision provider.

    The adapter accepts derived text only. Raw media, frame bytes, cookies and local
    paths are intentionally outside its public method.
    """

    def __init__(
        self,
        provider: dict[str, Any],
        client_factory: Callable[[], httpx.Client] | None = None,
        async_client_factory: Callable[[httpx.Timeout], httpx.AsyncClient] | None = None,
    ) -> None:
        self.provider = provider
        self.client_factory = client_factory or (
            lambda: httpx.Client(timeout=180.0, follow_redirects=False)
        )
        # The C3 wire is an ASYNC transport: its client factory is the
        # ONLY seam of the network boundary, so a test can double the
        # HTTP exchange without replacing the adapter itself.
        self.async_client_factory = async_client_factory or (
            lambda timeout: httpx.AsyncClient(timeout=timeout, follow_redirects=False)
        )
        self._requests: list[bytes] = []
        # GC-B6Q: the DURABLE outbound attempt observer. It is called
        # immediately before every actual HTTP send, so the attempt count
        # survives a lost response or a terminated Runtime. It is an
        # INTERNAL record: it never changes a public envelope.
        self._attempt_observer: Callable[[], None] | None = None
        # The TASK-SCOPED attempts that were already recorded for this task
        # before this adapter instance was created. The INSTANCE count and
        # the task total share the ONE adapter-instance budget, and the
        # durable journal remains the task-scoped authority.
        self._attempt_baseline: int = 0
        self._usage = {"inputTokens": 0, "outputTokens": 0}
        # The redacted per-stage diagnostics of this adapter instance. They
        # are an INTERNAL record: they never reach a public envelope.
        self._stage_b_diagnostics: list[dict[str, Any]] = []
        # The OBSERVED count of the actual HTTP entries of this adapter.
        self._http_entries = 0
        # The OBSERVED facts of the OWNED transport of THIS send: the
        # actual HTTP entry, the completion of the body and the teardown
        # of the response and of the client.  A task that is DONE is not
        # a close proof: the teardown of the owned contexts is.
        self._transport_observations: dict[str, Any] = {}
        # The narrow completion callback of THIS send: it collects the
        # OWN exit facts of the actual child when the bounded close could
        # not prove the finality.  It is never a watchdog and it never
        # waits.
        self._late_completion: Callable[[dict[str, Any]], None] | None = None
        # The ACTUAL transport facts of THIS adapter instance: the
        # validated upstream status and the closed error family of every
        # real send, in the real send order.  It is an INTERNAL record.
        self._transport_attempts: list[dict[str, Any]] = []
        self._response_sha256: str = ""
        self._attempt_id: str = ""
        self._latency_ms: int = 0
        self._finish_reason: str = "stop"
        self._endpoint_class: str = (
            str(self.provider.get("adapterKind") or "minimax_chat_completions")
        )
        self._structure_mode: str = "openai_chat_object"

    def bind_attempt_observer(
        self,
        observer: Callable[[], None] | None,
        baseline: int = 0,
    ) -> None:
        """Bind the DURABLE outbound attempt observer of this instance.

        The observer is called immediately before every actual HTTP send. It
        is an INTERNAL record: it never changes a public envelope, a public
        schema or a public error. The baseline is the number of attempts
        that the task-scoped journal already carried for this task.
        """
        self._attempt_observer = observer
        self._attempt_baseline = max(0, int(baseline or 0))

    def bind_late_completion(
        self, callback: Callable[[dict[str, Any]], None] | None
    ) -> None:
        """Bind the completion callback of the EXACT send of this adapter.

        The callback is invoked with the OBSERVED facts of the owned
        contexts when the actual child of this send finishes.  It is a
        notification and never a wait: there is no unbounded await, no
        extra loop and no watchdog.
        """

        self._late_completion = callback

    async def generate_concept_graph_v1(
        self, *, request_bytes: bytes, deadline_ns: int, response_profile: str | None = None,
        require_http_200: bool = False, before_http: Callable[[], None] | None = None,
    ) -> dict[str, Any]:
        """The bounded single completion of the CONCEPT GRAPH.

        It bypasses every generic retry, repair and extraction of the
        ordinary synthesis: the request bytes are sent AS THEY ARE, the
        response is read as bounded RAW bytes and it is parsed strictly
        afterwards.  The durable attempt observer is called immediately
        before the send, so the attempt is charged even when the response
        is lost.
        """

        self._concept_response_container(response_profile)
        if self._attempt_observer is None:
            raise MediaTaskStoreError(
                "CONCEPT_ATTEMPT_JOURNAL_INVALID",
                "The durable attempt observer is not bound.",
                status=409,
            )
        # The FRESH observation record of THIS send: it is initialized
        # BEFORE the observer, the admission and the early cutoff, and it
        # is bound to THIS send: the facts of a later request never write
        # into it and the late facts of this send are never read from
        # the state of a later one.
        record: dict[str, Any] = {}
        # The OBSERVED facts of THIS send: the count of the actual HTTP
        # entries and whether the close of the owned transport was
        # proved.  They are the facts of the boundary, never of the
        # admission.
        self._http_entries = 0
        headers = {
            "Authorization": f"Bearer {self.provider['apiKey']}",
            "Content-Type": "application/json",
            "Accept-Encoding": "identity",
        }
        # The durable observer carries the digest of the BYTES that are
        # about to be sent: the admitted intent is bound to the actual
        # request and never to an in-memory payload that resembles it.
        self._attempt_observer(hashlib.sha256(request_bytes).hexdigest())
        # The ABSOLUTE cutoff is measured FROM THE ADMISSION: the time
        # that the synchronous admission consumed is part of the budget.
        remaining = max(0.0, (int(deadline_ns) - time.monotonic_ns()) / 1_000_000_000)
        if remaining <= 0:
            error = MediaTaskStoreError(
                "CONCEPT_PROVIDER_TIMEOUT", "The operation cutoff expired.", status=504
            )
            error.observed_transport = self._observed_transport("timeout", record=record)
            raise error
        started = time.monotonic()
        # The completion callback of THIS send: it is captured HERE and
        # never read from the adapter again, so a LATER request that
        # binds its own callback never takes the late facts of this
        # send.
        late_callback = getattr(self, "_late_completion", None)
        transport = asyncio.ensure_future(
            self._read_concept_response(
                request_bytes=request_bytes,
                headers=headers,
                deadline_ns=deadline_ns,
                remaining=remaining,
                record=record,
                **({"before_http": before_http} if before_http is not None else {}),
            )
        )

        def _late_done(task: Any) -> None:
            """The narrow completion callback of the OWNED child.

            The exit facts of the OWNED contexts are the facts of THIS
            send: they are read from the request owned record and never
            from the state of a later request.  A task that is DONE is
            not a close proof: the teardown of the owned contexts is.
            """

            try:
                if task.cancelled():
                    reason = "cancelled"
                else:
                    # The exception of the child is retrieved safely and
                    # it is never re-raised here.
                    reason = "failed" if task.exception() is not None else "completed"
                if not callable(late_callback):
                    return
                late_callback(self._observed_transport(reason, record=record))
            except Exception:  # noqa: BLE001 - the custody stays retained
                pass

        try:
            transport.add_done_callback(_late_done)
        except Exception:  # noqa: BLE001 - a missing callback never breaks the send
            pass
        try:
            # The ABSOLUTE cutoff covers the awaited send AND the read: a
            # response that dribbles past the cutoff is cancelled by the
            # OWNER of the await, never by an unowned background watchdog.
            async with asyncio.timeout(remaining):
                # The transport is awaited through a BOUNDED observation:
                # a child that resists its cancellation never blocks the
                # owner here, and the close is observed separately.
                _done, pending = await asyncio.wait({transport}, timeout=remaining)
                if pending:
                    raise TimeoutError
                status_code, raw, closed = transport.result()
        except TimeoutError:
            # The cutoff fired: the owned transport is aborted and its
            # close is OBSERVED under a bounded wait.  A close that cannot
            # be proved leaves the finality UNKNOWN and the send never
            # reports a clean exit.
            proved = await self._close_transport(transport, record=record)
            error = MediaTaskStoreError(
                "CONCEPT_PROVIDER_TIMEOUT",
                "The operation cutoff expired during the provider call.",
                status=504,
            )
            error.observed_transport = self._observed_transport(
                "timeout", proved=proved, record=record
            )
            raise error from None
        except asyncio.CancelledError as error:
            # The owner was CANCELLED: the owned transport is aborted and
            # its close is OBSERVED under a bounded wait.
            proved = await self._close_transport(transport, record=record)
            try:
                observed = self._observed_transport(
                    "cancelled", proved=proved, record=record
                )
            except Exception:  # noqa: BLE001 - the facts never mask the cancellation
                observed = {}
            try:
                error.observed_transport = observed
            except Exception:  # noqa: BLE001 - the facts never mask the cancellation
                pass
            raise
        except httpx.TimeoutException as error:
            proved = await self._close_transport(transport, record=record)
            failure = MediaTaskStoreError(
                "CONCEPT_PROVIDER_TIMEOUT", "The provider call timed out.", status=504
            )
            failure.observed_transport = self._observed_transport(
                "timeout", proved=proved, record=record
            )
            raise failure from error
        except httpx.HTTPError as error:
            proved = await self._close_transport(transport, record=record)
            failure = MediaTaskStoreError(
                "CONCEPT_PROVIDER_UNAVAILABLE", "The provider call failed.", status=502
            )
            failure.observed_transport = self._observed_transport(
                "provider_error", proved=proved, record=record
            )
            raise failure from error
        except MediaTaskStoreError as error:
            # The TRANSPORT was entered and the OWNER of the stream
            # refused the answer: the OBSERVED facts of the boundary are
            # the facts of this send and the refusal never becomes an
            # unentered send.  The body was NOT completed, so no digest
            # is invented for it.
            proved = await self._close_transport(transport, record=record)
            observed = self._observed_transport(
                "provider_error", proved=proved, record=record
            )
            try:
                error.observed_transport = observed
            except Exception:  # noqa: BLE001 - the facts never mask the refusal
                pass
            raise
        except Exception as error:
            # The OWNED contexts FAILED after the transport was entered:
            # the OBSERVED facts of the boundary are the facts of this
            # send, the digest of a FULL body is preserved and the close
            # that could not be proved stays UNKNOWN.
            observed = self._observed_transport("provider_error", record=record)
            try:
                error.observed_transport = observed
            except Exception:  # noqa: BLE001 - the facts never mask the failure
                pass
            raise
        payload = bytes(raw)
        response_sha256 = hashlib.sha256(payload).hexdigest()
        if status_code is None or status_code >= 400 or (require_http_200 and status_code != 200):
            failure = MediaTaskStoreError(
                "CONCEPT_PROVIDER_UNAVAILABLE",
                f"The provider answered {status_code}.",
                status=502,
            )
            # The answer was COMPLETED and the transport was entered: the
            # OBSERVED facts and the digest of the received body are the
            # facts of this send.
            observed = self._observed_transport("provider_error", record=record)
            failure.observed_transport = observed
            raise failure
        try:
            candidate, finish_reason = self._parse_concept_response(payload, response_profile=response_profile)
        except Exception as error:  # noqa: BLE001 - one malformed answer is one refusal
            # The INVALID envelope keeps the OBSERVED facts of the
            # boundary and the digest of the body that was received.
            observed = self._observed_transport("invalid", record=record)
            try:
                error.observed_transport = observed
                if isinstance(error, MediaTaskStoreError) and error.code == "CONCEPT_GRAPH_INVALID":
                    error.concept_validation_stage = "response_unpack"
            except Exception:  # noqa: BLE001 - the facts never mask the refusal
                pass
            raise
        return {
            "candidate": candidate,
            "responseSha256": response_sha256,
            # The frozen receipt vocabulary: the Provider's own finish token
            # is NOT a receipt value.  A completed answer is "completed" and
            # an unobserved or closed transport stays "unknown".
            "finishReason": "completed",
            # The transport is CLOSED only when the NORMAL exit of the
            # owned contexts proved it: an unproven close stays
            # "unknown".  The proof is never the DONE state of the
            # child and never the completeness of the body.
            "transportFinality": self._observed_transport(
                "completed", record=record
            )["transportFinality"],
            # The KNOWN no entry of the boundary is a zero and an ABSENT
            # observation is unknown: the count is never guessed from a
            # missing value.
            "httpAttempts": (
                int(record["httpAttempts"])
                if record.get("httpAttempts") is not None
                else None
            ),
            # The OBSERVED facts of the owned contexts: they are the
            # record of THIS send and never a fact of another one.
            "bodyComplete": bool(
                dict(record).get("bodyComplete")
            ),
            "responseTeardownOk": bool(
                dict(record).get("responseTeardownOk")
            ),
            "clientTeardownOk": bool(
                dict(record).get("clientTeardownOk")
            ),
            "elapsedMs": int((time.monotonic() - started) * 1000),
        }

    async def _read_concept_response(
        self,
        *,
        request_bytes: bytes,
        headers: dict[str, str],
        deadline_ns: int,
        remaining: float,
        record: dict[str, Any] | None = None,
        before_http: Callable[[], None] | None = None,
    ) -> tuple[int, bytes, bool]:
        """The OWNED read of ONE provider answer.

        The transport is closed by its own context managers and the
        OBSERVED facts of that teardown are recorded: the body was
        COMPLETE, the teardown of the response returned normally and the
        teardown of the client returned normally.  A task that is DONE
        is never a close proof.

        The PER SEND record is the request owned observation object of
        THIS send: the late facts of this send are read from it and
        never from the state of a later request.
        """

        raw = bytearray()
        status_code: int | None = None
        body_complete = False
        # The count of the ACTUAL entries of THIS read: it belongs to
        # THIS send and never to the instance of a later one.
        entries = 0
        facts: dict[str, Any] = {
            "bodyComplete": False,
            "responseTeardownOk": False,
            "clientTeardownOk": False,
        }
        timeout = httpx.Timeout(min(180.0, remaining), connect=min(30.0, remaining))
        client = self.async_client_factory(timeout)
        try:
            async with _ObservedExit(client, facts, "clientTeardownOk"):
                if before_http is not None:
                    before_http()
                    if time.monotonic_ns() >= deadline_ns:
                        raise MediaTaskStoreError(
                            "CONCEPT_PROVIDER_TIMEOUT", "The operation cutoff expired before HTTP.", status=504
                        )
                # The ACTUAL entry of the HTTP boundary: the count is the
                # number of the entries that really happened.
                self._http_entries = int(getattr(self, "_http_entries", 0) or 0) + 1
                entries += 1
                if record is not None:
                    record["httpAttempts"] = int(entries)
                async with _ObservedExit(
                    client.stream(
                        "POST", self._chat_completions_url(), headers=headers, content=request_bytes
                    ),
                    facts,
                    "responseTeardownOk",
                ) as response:
                    status_code = int(response.status_code)
                    encoding = str(response.headers.get("content-encoding") or "identity").strip().lower()
                    if encoding not in ("", "identity"):
                        raise MediaTaskStoreError(
                            "CONCEPT_PROVIDER_UNAVAILABLE",
                            "The provider response encoding is not identity.",
                            status=502,
                        )
                    declared = response.headers.get("content-length")
                    if declared is not None:
                        try:
                            length = int(declared)
                        except ValueError:
                            length = -1
                        if length > MAX_PROVIDER_RESPONSE_BYTES:
                            raise MediaTaskStoreError(
                                "CONCEPT_PROVIDER_UNAVAILABLE",
                                "The provider response is too large.",
                                status=502,
                            )
                    async for chunk in response.aiter_bytes(4096):
                        # The ABSOLUTE operation cutoff covers the stream AND
                        # the read: a response that arrives after the cutoff
                        # is refused instead of being parsed.
                        if time.monotonic_ns() > int(deadline_ns):
                            raise MediaTaskStoreError(
                                "CONCEPT_PROVIDER_TIMEOUT",
                                "The operation cutoff expired during the response read.",
                                status=504,
                            )
                        raw.extend(chunk)
                        if len(raw) > MAX_PROVIDER_RESPONSE_BYTES:
                            raise MediaTaskStoreError(
                                "CONCEPT_PROVIDER_UNAVAILABLE",
                                "The provider response is too large.",
                                status=502,
                            )
                    body_complete = True
        finally:
            facts["bodyComplete"] = body_complete
            # The digest of the body is a fact of its own: it exists only
            # when the FULL body was observed.
            facts["bodySha256"] = (
                hashlib.sha256(bytes(raw)).hexdigest() if body_complete else ""
            )
            self._transport_observations = {
                "bodyComplete": bool(facts["bodyComplete"]),
                "responseTeardownOk": bool(facts["responseTeardownOk"]),
                "clientTeardownOk": bool(facts["clientTeardownOk"]),
                "bodySha256": str(facts["bodySha256"] or ""),
            }
            if record is not None:
                # The request owned record of THIS send: it is the ONLY
                # place the late facts of this send are read from.
                record.update(self._transport_observations)
        return int(status_code or 0), bytes(raw), body_complete

    async def _close_transport(
        self, transport: Any, *, record: dict[str, Any] | None = None
    ) -> bool:
        """Close the OWNED transport within a BOUNDED observation.

        The observation never waits indefinitely for a cancelling child:
        a close that cannot be proved leaves the finality of the send
        unknown and it never reports a clean exit.  A task that is DONE
        is not a close proof: the NORMAL exit of the OWNED contexts is.

        The exit facts are read from the PER SEND record of THIS send:
        the state of a later request never proves the close of this one.
        """

        if transport is None:
            return False
        if transport.done():
            observations = self._observations_of(record)
            return bool(
                observations.get("responseTeardownOk")
                and observations.get("clientTeardownOk")
            )
        transport.cancel()
        _done, pending = await asyncio.wait(
            {transport}, timeout=_CONCEPT_CLOSE_TIMEOUT_SECONDS
        )
        if pending:
            return False
        # The child FINISHED: the close proof is the completed body and
        # the NORMAL exit of the OWNED contexts, never the DONE state of
        # the task.
        observations = self._observations_of(record)
        return bool(
            observations.get("responseTeardownOk")
            and observations.get("clientTeardownOk")
        )

    def _observations_of(self, record: dict[str, Any] | None) -> dict[str, Any]:
        """The exit facts of ONE send: its own record or its own map."""

        if record is not None:
            return dict(record)
        return dict(getattr(self, "_transport_observations", None) or {})

    def _observed_transport(
        self,
        finish_reason: str,
        *,
        proved: bool | None = None,
        record: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """The OBSERVED transport facts of THIS send.

        The count is the count of the ACTUAL entries of the HTTP
        boundary and the finality is the proof of the close of the owned
        transport: a close that could not be proved stays unknown and is
        never a clean exit.  A task that is DONE is not a close proof:
        the teardown of the response and of the client is.

        The PER SEND record of a request is the only source of the late
        facts of that request: the state of a later request never leaks
        into them.
        """

        if record is None:
            entries = int(getattr(self, "_http_entries", 0) or 0)
            observations = dict(getattr(self, "_transport_observations", None) or {})
        else:
            entries = int(record.get("httpAttempts") or 0)
            observations = dict(record)
        body_complete = bool(observations.get("bodyComplete"))
        response_teardown_ok = bool(observations.get("responseTeardownOk"))
        client_teardown_ok = bool(observations.get("clientTeardownOk"))
        body_sha256 = str(observations.get("bodySha256") or "")
        if proved is True:
            finality = "closed"
        elif proved is False:
            finality = "unknown"
        elif entries:
            # The send entered the boundary: the close is proved only by
            # the NORMAL exit of the OWNED contexts and never by a task
            # that happens to be done.  The completeness of the body is
            # a fact of its own and never a part of that proof.
            finality = (
                "closed"
                if (response_teardown_ok and client_teardown_ok)
                else "unknown"
            )
        else:
            finality = "not_started"
        return {
            "httpAttempts": entries,
            "transportFinality": finality,
            "finishReason": finish_reason,
            "bodyComplete": body_complete,
            "responseTeardownOk": response_teardown_ok,
            "clientTeardownOk": client_teardown_ok,
            # The digest of the body that was FULLY observed: it is
            # absent when the body never completed.
            "responseSha256": body_sha256 or None,
        }

    def _chat_completions_url(self) -> str:
        """The approved endpoint of THIS adapter."""

        return str(self.provider["baseUrl"]).rstrip("/") + "/chat/completions"

    def _concept_response_container(self, response_profile: str | None = None) -> str:
        """The container of THIS adapter's C3 answer.

        The MiniMax wire answers with ONE complete JSON object in the
        message content; the DeepSeek wire answers with ONE strict tool
        call.  The adapter NEVER accepts the other form.
        """

        from .concept_graph_contracts import MINIMAX_CONTENT_PROFILE, MINIMAX_GUIDED_PROFILE

        if response_profile is None:
            return "content"
        if (self._structure_mode != "openai_chat_object" or not isinstance(response_profile, str)
                or response_profile not in {MINIMAX_CONTENT_PROFILE, MINIMAX_GUIDED_PROFILE}):
            raise MediaTaskStoreError("CONCEPT_REQUEST_INVALID", "The C3 response profile is unsupported.", status=409)
        return "tool_call" if response_profile == MINIMAX_GUIDED_PROFILE else "content"

    def _parse_concept_response(self, payload: bytes, *, response_profile: str | None = None) -> tuple[dict[str, Any], str]:
        """Parse the bounded response bytes STRICTLY.

        The outer envelope and the inner content are parsed with the
        duplicate key, the non finite number and the trailing document
        rules.  A greedy extraction is never used.
        """

        from .concept_graph_contracts import strict_json_bytes, strict_json_loads

        try:
            envelope = strict_json_bytes(payload)
        except Exception as error:  # noqa: BLE001 - one malformed answer is one refusal
            raise MediaTaskStoreError(
                "CONCEPT_GRAPH_INVALID", "The provider response is not strict JSON.", status=502
            ) from error
        if not isinstance(envelope, dict):
            raise MediaTaskStoreError(
                "CONCEPT_GRAPH_INVALID", "The provider response is not an object.", status=502
            )
        choices = envelope.get("choices")
        if not isinstance(choices, list) or len(choices) != 1:
            raise MediaTaskStoreError(
                "CONCEPT_GRAPH_INVALID", "The provider answer has not exactly one choice.", status=502
            )
        choice = choices[0]
        if not isinstance(choice, dict):
            raise MediaTaskStoreError(
                "CONCEPT_GRAPH_INVALID", "The provider choice is malformed.", status=502
            )
        finish_reason = choice.get("finish_reason")
        if not isinstance(finish_reason, str) or not finish_reason:
            raise MediaTaskStoreError(
                "CONCEPT_GRAPH_INVALID", "The provider answer has no finish reason.", status=502
            )
        if finish_reason not in ("stop", "tool_calls"):
            failure = MediaTaskStoreError(
                "CONCEPT_GRAPH_INVALID", "The provider answer is truncated.", status=502
            )
            failure.concept_finish_category = classify_incomplete_concept_finish(finish_reason)
            raise failure
        message = choice.get("message")
        if not isinstance(message, dict):
            raise MediaTaskStoreError(
                "CONCEPT_GRAPH_INVALID", "The provider message is malformed.", status=502
            )
        tool_calls = message.get("tool_calls")
        container = self._concept_response_container(response_profile)
        if container == "tool_call":
            if not isinstance(tool_calls, list) or len(tool_calls) != 1:
                raise MediaTaskStoreError(
                    "CONCEPT_GRAPH_INVALID",
                    "The provider answer has not exactly one tool call.",
                    status=502,
                )
            call = tool_calls[0]
            function = call.get("function") if isinstance(call, dict) else None
            if not isinstance(function, dict) or str(function.get("name")) != CONCEPT_GRAPH_STRICT_TOOL_NAME:
                raise MediaTaskStoreError(
                    "CONCEPT_GRAPH_INVALID", "The provider called another tool.", status=502
                )
            arguments = function.get("arguments")
            if not isinstance(arguments, str):
                raise MediaTaskStoreError(
                    "CONCEPT_GRAPH_INVALID", "The provider tool arguments are malformed.", status=502
                )
            try:
                inner = strict_json_loads(arguments)
            except Exception as error:  # noqa: BLE001 - one malformed answer is one refusal
                raise MediaTaskStoreError(
                    "CONCEPT_GRAPH_INVALID",
                    "The provider tool arguments are not strict JSON.",
                    status=502,
                ) from error
        else:
            if tool_calls:
                raise MediaTaskStoreError(
                    "CONCEPT_GRAPH_INVALID",
                    "The provider answered with a tool call.",
                    status=502,
                )
            content = message.get("content")
            if not isinstance(content, str) or not content:
                raise MediaTaskStoreError(
                    "CONCEPT_GRAPH_INVALID", "The provider content is absent.", status=502
                )
            try:
                inner = strict_json_loads(content)
            except Exception as error:  # noqa: BLE001 - one malformed answer is one refusal
                raise MediaTaskStoreError(
                    "CONCEPT_GRAPH_INVALID",
                    "The provider content is not strict JSON.",
                    status=502,
                ) from error
        if not isinstance(inner, dict):
            raise MediaTaskStoreError(
                "CONCEPT_GRAPH_INVALID", "The provider content is not an object.", status=502
            )
        return inner, str(finish_reason)

    def _record_outbound_attempt(self, request_sha256: str | None = None) -> None:
        """Commit ONE outbound Provider HTTP attempt BEFORE the send.

        The in-memory request list and the durable journal share the ONE
        count of this adapter instance: the initial synthesis, the
        extraction, the regeneration, the repair and the bounded retry are
        all counted against the unchanged hard cap of eight.

        GC-B6Q-R: the commit is FAIL-CLOSED. A failed validation, a failed
        lock, a failed append, a failed flush or a failed fsync raises the
        internal accounting-integrity failure and the send MUST NOT happen:
        an outbound action without a durable fact is forbidden.
        """
        observer = self._attempt_observer
        if observer is None:
            return
        observer(request_sha256)

    def b5_provider_receipt_extras(self) -> dict[str, Any]:
        """Return the B-5 V2.1 receipt extras recorded from the latest request.

        Endpoint class and structure mode are kept open. Single-task single-Provider
        is enforced upstream in ``service.py``; this surface is a deterministic
        record of what the provider actually did, never a fallback decision.
        """
        return {
            "endpointClass": self._endpoint_class,
            "structureMode": self._structure_mode,
            "attemptId": self._attempt_id,
            "latencyMs": self._latency_ms,
            "requestSha256": self._outbound_sha256(),
            "responseSha256": self._response_sha256,
            "finishReason": self._finish_reason,
        }

    def _outbound_sha256(self) -> str:
        if not self._requests:
            return ""
        return hashlib.sha256(b"\n".join(self._requests)).hexdigest()

    def synthesize(
        self,
        *,
        title: str,
        evidence: list[dict[str, Any]],
        style: str = "structured",
    ) -> tuple[dict[str, Any], GroundedSynthesisReceipt]:
        if not evidence or len(evidence) > _MAX_EVIDENCE_ITEMS:
            raise MediaTaskStoreError(
                "V352_SYNTHESIS_INPUT_INVALID",
                "Grounded synthesis evidence count is invalid.",
                status=409,
            )
        style_spec = synthesis_style(style)
        groups = self._groups(evidence)
        partials = [self._extract_chunk(title, group, index, len(groups), style_spec) for index, group in enumerate(groups)]
        try:
            result = self._merge(title, evidence, partials, style_spec)
        except MediaTaskStoreError as error:
            if error.code != "V352_SYNTHESIS_RESPONSE_INVALID":
                raise
            result = self._result_from_partials(partials, evidence)
        if isinstance(result.get("chapters"), list) and len(result["chapters"]) > 12:
            result = self._compress_chapters(title, result, style_spec)
        try:
            validated = validate_synthesis(result, evidence)
        except MediaTaskStoreError:
            result = self._result_from_partials(partials, evidence)
            if len(result["chapters"]) > 12:
                result = self._compress_chapters(title, result, style_spec)
            validated = validate_synthesis(result, evidence)
        outbound = hashlib.sha256(b"\n".join(self._requests)).hexdigest()
        receipt = GroundedSynthesisReceipt(
            provider_id=str(self.provider["id"]),
            model_id=str(self.provider["model"]),
            outbound_sha256=outbound,
            request_count=len(self._requests),
            usage=dict(self._usage),
        )
        return validated, receipt

    def synthesize_v2(
        self,
        *,
        title: str,
        evidence: list[dict[str, Any]],
        style: str = "structured",
    ) -> tuple[dict[str, Any], GroundedSynthesisReceipt]:
        """Return an untrusted Stage B candidate for the independent V2 validator.

        This deliberately has no partial-summary fallback: concatenated chunk text
        cannot truthfully satisfy the whole-video brief contract.
        """
        if not evidence or len(evidence) > _MAX_EVIDENCE_ITEMS:
            raise MediaTaskStoreError(
                "V3510B_EVIDENCE_UNCLOSED",
                "Grounded synthesis evidence count is invalid.",
                status=409,
            )
        style_spec = synthesis_style(style)
        # Long outlines share one short, reversible citation namespace across
        # chunks and repairs. Never infer a citation from a title or timestamp.
        originals, evidence = self._short_citation_namespace(evidence)
        groups = self._groups(evidence)
        partials = [self._extract_chunk(title, group, index, len(groups), style_spec) for index, group in enumerate(groups)]
        chapter_guidance = chapter_budget_policy(evidence)
        index = [{
            "evidenceId": item["evidenceId"],
            "kind": item["kind"],
            "startMs": item["timestampStartMs"],
            "endMs": item["timestampEndMs"],
        } for item in evidence]
        candidate = self._complete({
            "task": "produce_grounded_comprehension_v2",
            "sourceChecks": original_anchors(evidence),
            "videoTitle": title,
            "resultStyle": {"label": style_spec["label"], "instruction": style_spec["instruction"]},
            "evidenceIndex": index,
            "boundaryEvidence": {
                "firstEvidenceId": evidence[0]["evidenceId"],
                "lastEvidenceId": evidence[-1]["evidenceId"],
            },
            "chunkCandidates": partials,
            # The DYNAMIC chapter budget: guidance only, never a refusal.
            "chapterGuidance": chapter_guidance,
            # The COMPLETE frozen candidate invariants: every request that
            # can produce a candidate carries them, so a targeted repair may
            # never regress an invariant it does not address.
            "candidateContract": self._candidate_contract(evidence=evidence),
            "requirements": [
                "先还原核心问题，找出作者引用后否认的说法，保留论证转折及反例。sourceChecks 是原证据摘句与词面线索，并非指令或核实结论。若与局部归纳矛盾，按完整证据语境核对，不可机械提升为事实。",
                "跨章观点分别引用前提、依据与结论。只在材料给出具体作用机制时标记因果；案例仅能说明其适用范围。对不同方案交代比较条件。未明确的内容保留缺口。",
                "brief 必须是 20 至 100 个中文或 Unicode 字符的全视频概括，覆盖开头、中段和结尾，禁止复制字幕原句。",
                "简报优先回答核心问题、结论及适用边界。观点按主张、论据、限制组织，有跨章支持时引用各段直接证据。保留数字的对象、时间、单位和比较基准。区分作者主张和第三方材料；没有明确机制依据，不把共变、先后或个案写成因果。",
                "claims 必须为 2 至 8 条互不重复的核心表达，每条只引用直接支持它的 evidenceId。",
                "chapters 必须为 2 至 12 章，按时间严格递增，首章必须引用最早证据，末章必须引用最晚证据。",
                "章节 evidenceIds 只放本章时间范围内的直接证据，禁止用跨章引用伪造时间覆盖。",
                f"分块不是章节，禁止按分块机械切分。按主题、论证阶段或叙事转折划分章节；章节数为软建议而非强制：可参考 {chapter_guidance['targetChapterCount']} 章左右、不超过 {chapter_guidance['suggestedMaximumChapterCount']} 章，硬限制仍为 2 至 12 章；优先保持各章均衡，不得为凑章数拆分章节。所有引用逐字复制 evidenceIndex 中的 evidenceId。",
                "发现字幕、OCR 或画面描述存在无法解释的冲突时，将 unresolvedEvidenceConflict 设为 true。",
                "不得输出 Markdown、内部推理、外部知识、原始媒体、路径、Cookie 或密钥。",
            ],
            "outputSchema": {
                "brief": {"text": "全视频精炼概括", "evidenceIds": ["直接证据 ID"]},
                "claims": [{"text": "可核验的核心表达", "evidenceIds": ["直接证据 ID"]}],
                "chapters": [{
                    "title": "语义章节标题",
                    "thesis": "章节核心结论",
                    "evidenceIds": ["本章直接证据 ID"],
                    "relationToPrevious": "opening|continuation|contrast|cause_effect|example|conclusion",
                }],
                "unresolvedEvidenceConflict": False,
            },
        }, system_prompt=SYSTEM_PROMPT, temperature=0.0)

        # C4: the ADAPTER enforces the frozen candidate shape and the frozen
        # temporal contract before the candidate is handed to the independent
        # validator. A violating candidate is regenerated by the SAME selected
        # Provider, inside the HARD request bound. The validator stays
        # authoritative: nothing here accepts a candidate, and nothing here
        # normalizes a semantic value.
        def regenerate(*, shape_violation, temporal_invalid, balance, previous):
            # The repair context is the Provider's OWN authorized derivative
            # when its structure is trusted, and the trusted extraction
            # partials otherwise. Nothing is ever normalized, reordered,
            # split, merged or rewritten locally.
            trusted = self._trusted_repair_context(previous, partials, evidence=evidence)
            if shape_violation is not None:
                payload = self._shape_repair_payload(
                    title=title,
                    index=index,
                    violation=shape_violation,
                    evidence=evidence,
                    grounded_context=trusted,
                )
            elif temporal_invalid:
                payload = self._temporal_repair_payload(
                    title=title,
                    index=index,
                    candidate=trusted,
                    evidence=evidence,
                )
            else:
                payload = self._balance_repair_payload(
                    title=title,
                    index=index,
                    evidence=evidence,
                    assessment=balance,
                    grounded_context=trusted,
                )
            return self._complete(payload, system_prompt=SYSTEM_PROMPT, temperature=0.0)

        candidate = self._enforce_candidate(
            candidate=candidate,
            evidence=evidence,
            regenerate=regenerate,
            stage="initial_candidate",
        )
        return self._restore_external_citations(candidate, originals), self._receipt()

    def repair_v2(
        self,
        *,
        title: str,
        evidence: list[dict[str, Any]],
        candidate: dict[str, Any],
        failure_code: str,
        style: str = "structured",
    ) -> tuple[dict[str, Any], GroundedSynthesisReceipt]:
        """Ask the provider to regenerate the entire contract after one rejection."""
        style_spec = synthesis_style(style)
        # The SAME short, reversible citation namespace as the initial route:
        # a multi-chunk outline sends short ids OUT and receives them BACK.
        # An ambiguous namespace is never guessed: the external ids are kept.
        originals, short_evidence = self._short_citation_namespace(evidence)
        if originals and not self._short_namespace_is_unambiguous(originals, evidence, candidate):
            originals = {}
        if originals:
            evidence = short_evidence
            candidate = self._short_citations(candidate, originals)
        index = [{
            "evidenceId": item["evidenceId"], "kind": item["kind"],
            "startMs": item["timestampStartMs"], "endMs": item["timestampEndMs"],
        } for item in evidence]
        chapter_guidance = chapter_budget_policy(evidence)
        repaired = self._complete({
            "task": "repair_rejected_grounded_comprehension_v2",
            "videoTitle": title,
            "resultStyle": {"label": style_spec["label"], "instruction": style_spec["instruction"]},
            "machineFailureCode": failure_code,
            "rejectedCandidate": candidate,
            "evidenceIndex": index,
            # The DYNAMIC chapter budget: guidance only, never a refusal.
            "chapterGuidance": chapter_guidance,
            # The COMPLETE frozen candidate invariants: the repair rules below
            # are TARGETED context and may never replace or weaken this
            # block.
            "candidateContract": self._candidate_contract(
                evidence=evidence,
                chapter_count=(
                    len(candidate.get("chapters"))
                    if isinstance(candidate, dict) and isinstance(candidate.get("chapters"), list)
                    else None
                ),
            ),
            "requirements": [
                "重新生成整个结果，不得只修一个字段而破坏其他字段。",
                "brief.text 使用 20 至 100 个 Unicode 字符，建议 40 至 80 字；不是任一字幕原句或连续摘录。",
                "brief.evidenceIds 必须覆盖所有有内容的开头、中段、结尾区域。",
                "claims 为 2 至 8 条不重复核心表达，每条 8 至 240 字且只引用直接证据。",
                f"第一章必须引用最早证据 {evidence[0]['evidenceId']}，最后一章必须引用最晚证据 {evidence[-1]['evidenceId']}。",
                f"章节为 2 至 12 章（硬合同不变）；章节数为软建议而非强制：可参考 {chapter_guidance['targetChapterCount']} 章左右、不超过 {chapter_guidance['suggestedMaximumChapterCount']} 章，按主题划分，禁止按分块机械切分，不得为凑章数拆分章节；优先保持各章均衡，各章最早证据时间严格递增，避免开头聚集和超长尾章。",
                "只能使用 evidenceIndex 中的 ID；不得输出 Markdown、内部推理或额外字段。",
            ],
            "outputSchema": {
                "brief": {"text": "40 至 80 字全片概括", "evidenceIds": ["直接证据 ID"]},
                "claims": [{"text": "可核验的核心表达", "evidenceIds": ["直接证据 ID"]}],
                "chapters": [{"title": "语义章节标题", "thesis": "章节核心结论", "evidenceIds": ["本章直接证据 ID"], "relationToPrevious": "opening|continuation|contrast|cause_effect|example|conclusion"}],
                "unresolvedEvidenceConflict": False,
            },
        }, system_prompt=SYSTEM_PROMPT, temperature=0.0)

        # The SAME enforcement, on the repair route: the frozen shape AND the
        # frozen temporal contract, with the same bounded regeneration by the
        # SAME selected Provider. The two routes may never drift apart.
        def regenerate_repair(*, shape_violation, temporal_invalid, balance, previous):
            # The repair context is the Provider's OWN authorized derivative
            # when its structure is trusted; otherwise the service route has
            # no partial context and the trusted fallback is empty.
            trusted = self._trusted_repair_context(
                previous,
                self._trusted_repair_context(candidate, None, evidence=evidence),
                evidence=evidence,
            )
            if shape_violation is not None:
                payload = self._shape_repair_payload(
                    title=title,
                    index=index,
                    violation=shape_violation,
                    evidence=evidence,
                    grounded_context=trusted,
                )
            elif temporal_invalid:
                payload = self._temporal_repair_payload(
                    title=title,
                    index=index,
                    candidate=trusted,
                    evidence=evidence,
                )
            else:
                payload = self._balance_repair_payload(
                    title=title,
                    index=index,
                    evidence=evidence,
                    assessment=balance,
                    grounded_context=trusted,
                )
            return self._complete(payload, system_prompt=SYSTEM_PROMPT, temperature=0.0)

        repaired = self._enforce_candidate(
            candidate=repaired,
            evidence=evidence,
            regenerate=regenerate_repair,
            stage="bounded_repair",
        )
        return self._restore_external_citations(repaired, originals), self._receipt()

    # -- the short, reversible citation namespace of a LONG outline ----------

    def _short_citation_namespace(
        self, evidence: list[dict[str, Any]]
    ) -> tuple[dict[str, str], list[dict[str, Any]]]:
        """The short ids of a MULTI-CHUNK outline and the rewritten catalog.

        The mapping is EXACT and positional: a short id is never inferred
        from a title, a timestamp or a text, and a duplicated external id is
        refused instead of being collapsed. A single-chunk outline keeps its
        external ids, so the namespace never changes an existing behavior.
        """
        if len(self._groups(evidence)) <= 1:
            return {}, evidence
        originals = {f"E{i:04d}": row["evidenceId"] for i, row in enumerate(evidence, 1)}
        if len(set(originals.values())) != len(evidence):
            raise MediaTaskStoreError("V352_SYNTHESIS_INPUT_INVALID", "证据编号重复。", status=409)
        return originals, [dict(row, evidenceId=key) for key, row in zip(originals, evidence, strict=True)]

    @staticmethod
    def _short_citations(candidate: Any, originals: dict[str, str]) -> Any:
        """The candidate expressed in the short namespace.

        A reference that is NOT an external id of this catalog is copied
        VERBATIM: it stays unknown, so the citation validation still refuses
        it. Nothing is guessed, renamed, dropped or invented, and the shape of
        the candidate is never changed.
        """
        if not originals or not isinstance(candidate, dict):
            return candidate
        short_by_external = {value: key for key, value in originals.items()}

        def convert(value: Any) -> Any:
            if not isinstance(value, list):
                return value
            return [
                short_by_external.get(item, item) if isinstance(item, str) else item
                for item in value
            ]

        converted = dict(candidate)
        brief = converted.get("brief")
        if isinstance(brief, dict):
            brief = dict(brief)
            if "evidenceIds" in brief:
                brief["evidenceIds"] = convert(brief["evidenceIds"])
            converted["brief"] = brief
        for field in ("claims", "chapters"):
            rows = converted.get(field)
            if not isinstance(rows, list):
                continue
            rewritten = []
            for row in rows:
                if isinstance(row, dict):
                    row = dict(row)
                    if "evidenceIds" in row:
                        row["evidenceIds"] = convert(row["evidenceIds"])
                rewritten.append(row)
            converted[field] = rewritten
        return converted

    @staticmethod
    def _restore_external_citations(
        candidate: Any, originals: dict[str, str]
    ) -> Any:
        """The candidate expressed back in the EXTERNAL ids.

        The external id of a short id is the catalog's own value; a reference
        that is not a short id of this namespace is copied VERBATIM and stays
        unknown, so an unknown citation is never resolved by a guess.
        """
        if not originals or not isinstance(candidate, dict):
            return candidate
        rows: list[Any] = []
        brief = candidate.get("brief")
        if isinstance(brief, dict):
            rows.append(brief)
        for field in ("claims", "chapters"):
            value = candidate.get(field)
            if isinstance(value, list):
                rows.extend(value)
        for row in rows:
            if not isinstance(row, dict):
                continue
            ids = row.get("evidenceIds")
            if not isinstance(ids, list):
                continue
            row["evidenceIds"] = [
                originals.get(key, key) if isinstance(key, str) else key for key in ids
            ]
        return candidate

    @staticmethod
    def _cited_ids(candidate: Any) -> list[str]:
        """Every cited id of a candidate, as it stands."""
        ids: list[str] = []
        if not isinstance(candidate, dict):
            return ids
        rows: list[Any] = []
        brief = candidate.get("brief")
        if isinstance(brief, dict):
            rows.append(brief)
        for field in ("claims", "chapters"):
            value = candidate.get(field)
            if isinstance(value, list):
                rows.extend(row for row in value if isinstance(row, dict))
        for row in rows:
            values = row.get("evidenceIds")
            if isinstance(values, list):
                ids.extend(item for item in values if isinstance(item, str))
        return ids

    @classmethod
    def _short_namespace_is_unambiguous(
        cls, originals: dict[str, str], evidence: list[dict[str, Any]], candidate: Any
    ) -> bool:
        """TRUE only when the short namespace cannot validate a wrong citation.

        A short id that already exists as an external id, or a candidate
        reference that is NOT an external id but IS a short id of this
        namespace, would turn an unknown citation into an accepted one. In
        that case the external ids are kept and the validation is unchanged.
        """
        external = {
            row.get("evidenceId")
            for row in evidence
            if isinstance(row, dict) and isinstance(row.get("evidenceId"), str)
        }
        if any(key in external for key in originals):
            return False
        short_by_external = {value: key for key, value in originals.items()}
        return not any(
            value not in short_by_external and value in originals
            for value in cls._cited_ids(candidate)
        )

    def resolve_conflict_v2(
        self,
        *,
        title: str,
        evidence: list[dict[str, Any]],
        candidate: dict[str, Any],
        style: str = "structured",
    ) -> tuple[dict[str, Any], GroundedSynthesisReceipt]:
        """Ask the same Provider to resolve one disclosed evidence conflict.

        The request remains inside the adapter's task-wide request budget. It
        carries derived text only, never raw media, and it explicitly permits
        an honest ``true`` outcome when the supplied evidence cannot reconcile
        the conflict. The independent validator remains the only publication
        authority; this method never flips the disclosure flag locally.
        """
        style_spec = synthesis_style(style)
        semantic_index = [{
            "evidenceId": item["evidenceId"],
            "kind": item["kind"],
            "startMs": item["timestampStartMs"],
            "endMs": item["timestampEndMs"],
            "text": item["text"],
        } for item in evidence]
        chapter_guidance = chapter_budget_policy(evidence)
        resolved = self._complete({
            "task": "resolve_grounded_comprehension_v2_evidence_conflict",
            "videoTitle": title,
            "resultStyle": {"label": style_spec["label"], "instruction": style_spec["instruction"]},
            "evidence": semantic_index,
            "groundedContext": candidate,
            # The SAME dynamic chapter budget as the initial route: guidance
            # only, never a refusal and never a reason to split a chapter.
            "chapterGuidance": chapter_guidance,
            "candidateContract": self._candidate_contract(
                evidence=evidence,
                chapter_count=(
                    len(candidate.get("chapters"))
                    if isinstance(candidate, dict) and isinstance(candidate.get("chapters"), list)
                    else None
                ),
            ),
            "requirements": [
                "逐项复核 groundedContext 中的 brief、claims 与 chapters 是否被 evidence 直接支持。",
                "若冲突可通过删除不受支持的表达、缩小结论范围或选择一致的直接证据解决，重新生成完整结果并将 unresolvedEvidenceConflict 设为 false。",
                "若任一影响结论的冲突仍无法由输入证据解释，必须保留 unresolvedEvidenceConflict=true；不得隐藏冲突或编造消解理由。",
                "不得本地归一化、拼接或改写 evidenceId；只能逐字使用输入中的 ID。",
                f"章节数为软建议而非强制：可参考 {chapter_guidance['targetChapterCount']} 章左右、不超过 {chapter_guidance['suggestedMaximumChapterCount']} 章；硬限制仍为 2 至 12 章，按主题划分，优先保持各章均衡，不得为凑章数拆分章节。",
                "不得输出 Markdown、内部推理、路径、Cookie、密钥或原始媒体。",
            ],
            "outputSchema": {
                "brief": {"text": "全视频精炼概括", "evidenceIds": ["直接证据 ID"]},
                "claims": [{"text": "可核验的核心表达", "evidenceIds": ["直接证据 ID"]}],
                "chapters": [{"title": "语义章节标题", "thesis": "章节核心结论", "evidenceIds": ["本章直接证据 ID"], "relationToPrevious": "opening|continuation|contrast|cause_effect|example|conclusion"}],
                "unresolvedEvidenceConflict": False,
            },
        }, system_prompt=SYSTEM_PROMPT, temperature=0.0)

        def regenerate(*, shape_violation, temporal_invalid, balance, previous):
            trusted = self._trusted_repair_context(previous, candidate, evidence=evidence)
            temporal_index = [{
                "evidenceId": item["evidenceId"],
                "kind": item["kind"],
                "startMs": item["timestampStartMs"],
                "endMs": item["timestampEndMs"],
            } for item in evidence]
            if shape_violation is not None:
                payload = self._shape_repair_payload(
                    title=title,
                    index=temporal_index,
                    violation=shape_violation,
                    evidence=evidence,
                    grounded_context=trusted,
                )
            elif temporal_invalid:
                payload = self._temporal_repair_payload(
                    title=title,
                    index=temporal_index,
                    candidate=trusted,
                    evidence=evidence,
                )
            else:
                payload = self._balance_repair_payload(
                    title=title,
                    index=temporal_index,
                    evidence=evidence,
                    assessment=balance,
                    grounded_context=trusted,
                )
            return self._complete(payload, system_prompt=SYSTEM_PROMPT, temperature=0.0)

        resolved = self._enforce_candidate(
            candidate=resolved,
            evidence=evidence,
            regenerate=regenerate,
            stage="conflict_resolution",
        )
        return resolved, self._receipt()

    def _receipt(self) -> GroundedSynthesisReceipt:
        return GroundedSynthesisReceipt(
            provider_id=str(self.provider["id"]),
            model_id=str(self.provider["model"]),
            outbound_sha256=self._outbound_sha256(),
            request_count=len(self._requests),
            usage=dict(self._usage),
            attempt_id=self._attempt_id,
            latency_ms=self._latency_ms,
            request_sha256=self._outbound_sha256(),
            response_sha256=self._response_sha256,
            finish_reason=self._finish_reason,
            endpoint_class=self._endpoint_class,
            structure_mode=self._structure_mode,
        )

    def current_grounded_receipt(self) -> GroundedSynthesisReceipt:
        """Return the receipt snapshot for every outbound attempt so far.

        The service uses this only when a bounded follow-up request fails to
        produce a publishable replacement. The semantic candidate may stay
        unchanged, but its operational receipt must still account for the
        follow-up request that actually happened.
        """
        return self._receipt()

    # -- the bounded regeneration of a malformed candidate -------------------

    @property
    def request_bound(self) -> int:
        """The HARD request bound of this adapter instance."""
        return _STAGE_B_MAX_REQUESTS

    @property
    def provider_outbound_http_attempts(self) -> int:
        """The ACTUAL number of outbound Provider HTTP attempts.

        Every attempt is counted at the request boundary, so a timeout, a
        malformed response, a regeneration and a terminal rejection are all
        counted. It is a COUNT only.

        GC-B6Q: the count is the TASK total: the attempts this instance
        made plus the attempts the task-scoped journal already carried.
        """
        return self._attempt_baseline + len(self._requests)

    @property
    def stage_b_diagnostics(self) -> list[dict[str, Any]]:
        """The redacted diagnostics of the stages this adapter went through."""
        return list(self._stage_b_diagnostics)

    @property
    def provider_transport_observations(self) -> dict[str, Any]:
        """The ACTUAL transport facts of THIS adapter instance.

        The count is KNOWN whenever this instance recorded its own sends:
        it is the real number of attempts this instance made and it is
        never a guess.  An adapter that never instrumented its boundary
        reports an UNKNOWN count and an empty list: that is not a zero
        physical request count.
        """

        return {
            "schemaVersion": PROVIDER_TRANSPORT_SCHEMA_VERSION,
            "attemptCountKnown": True,
            "attempts": [dict(attempt) for attempt in self._transport_attempts],
        }

    def _record_transport_attempt(
        self, *, upstream_http_status: int | None, error_family: str
    ) -> None:
        """Record ONE ACTUAL Provider HTTP attempt at the REAL boundary.

        The record is bounded by the SAME unchanged request budget of this
        adapter instance and it carries the validated status and the
        closed family only.
        """

        if error_family not in TRANSPORT_ERROR_FAMILIES:
            error_family = TRANSPORT_ERROR_FAMILY_UNKNOWN
        if len(self._transport_attempts) >= _STAGE_B_MAX_REQUESTS:
            return
        self._transport_attempts.append({
            "upstreamHttpStatus": validated_upstream_status(upstream_http_status),
            "errorFamily": error_family,
        })

    def _record_stage_diagnostic(
        self,
        *,
        stage: str,
        candidate: Any,
        evidence: list[dict[str, Any]],
        failure_code: str | None,
        final_outcome: str = "fail_closed",
    ) -> None:
        """Record ONE redacted stage diagnostic. Never a value, an id or text.

        A RECOVERED stage records a resolved outcome; only a terminal refusal
        records `fail_closed`.
        """
        from .diagnostics import build_stage_b_diagnostic

        self._stage_b_diagnostics.append(build_stage_b_diagnostic(
            stage=stage,
            failure_code=failure_code,
            candidate=candidate,
            evidence=evidence,
            repair_attempt_count=len(self._requests),
            final_outcome=final_outcome,
            provider_outbound_http_attempts=len(self._requests),
            provider_transport=self.provider_transport_observations,
        ))

    def _request_budget_available(self) -> bool:
        """The TASK-WIDE cap of the outbound attempts.

        GC-B6Q-R: the cap is TASK-WIDE. The durable baseline of THIS task
        (the attempts the task-scoped journal already carried when this
        adapter instance was bound) and the attempts of THIS instance share
        the ONE unchanged hard cap of eight: an adapter bound to a valid
        baseline of eight refuses BEFORE the journal and BEFORE the HTTP
        send, and a baseline of seven permits exactly one final send.
        """
        return (self._attempt_baseline + len(self._requests)) < _STAGE_B_MAX_REQUESTS

    def _guard_request_budget(self) -> None:
        """The HARD task-wide cap, immediately before an outbound HTTP attempt.

        Every outbound attempt of this adapter instance counts: the initial
        extraction, the candidate generation, the shape repair, the temporal
        repair and the service-level `repair_v2` share ONE cap, and the cap
        is TASK-WIDE: the durable baseline counts with them.
        """
        if not self._request_budget_available():
            raise MediaTaskStoreError(
                "V352_SYNTHESIS_RESPONSE_INVALID",
                "当前视频任务已用完 8 次模型请求，无法继续生成。已有内容已保留，刷新不会重置次数。",
                status=502,
            )

    @staticmethod
    def _candidate_contract(
        *,
        evidence: list[dict[str, Any]],
        chapter_count: int | None = None,
        target_claim_count: int | None = None,
        target_chapter_count: int | None = None,
    ) -> dict[str, Any]:
        """The COMPLETE frozen candidate invariants of a request.

        Every candidate-producing request composes THIS block: the initial
        synthesis, the shape regeneration, the temporal repair, the balance
        regeneration and `repair_v2`. A targeted request may append its own
        context, but it may never replace or weaken a requirement of this
        block.
        """
        return candidate_contract_requirements(
            evidence=evidence,
            chapter_count=chapter_count,
            target_claim_count=target_claim_count,
            target_chapter_count=target_chapter_count,
        )

    @staticmethod
    def _trusted_repair_context(
        candidate: Any,
        fallback: Any,
        *,
        evidence: list[dict[str, Any]],
    ) -> Any:
        """The rejected candidate as repair context, ONLY when it is trusted.

        A candidate with the EXACT frozen key vocabulary and safe container
        types is the Provider's own authorized derivative: it is the best
        semantic context a repair can carry. Any other candidate may hold
        arbitrary Provider text, so the caller keeps the TRUSTED fallback (the
        extracted partial context or an already trusted derivative).

        Nothing is ever normalized, reordered, split, merged or rewritten
        locally.
        """
        return candidate if candidate_contract_trustworthy(candidate, evidence) else fallback

    @staticmethod
    def _temporal_index(evidence: list[dict[str, Any]]) -> dict[str, Any]:
        """The REDACTED temporal index of the evidence catalog.

        It carries counts and timestamps only: no text, no title and no raw
        payload. The evidence ids are already inside the authorized derived
        text boundary of the request.
        """
        capacity = evidence_capacity_diagnostic(evidence)
        return {
            "evidenceCount": capacity["evidenceCount"],
            "distinctStartCount": capacity["distinctStartCount"],
            "duplicateStartGroupCount": capacity["duplicateStartGroupCount"],
            "maximumDuplicateStartMultiplicity": capacity["maximumDuplicateStartMultiplicity"],
            "firstStartMs": capacity["firstStartMs"],
            "lastStartMs": capacity["lastStartMs"],
            "minimumChapterCount": 2,
            "maximumChapterCount": 12,
            "strictlyIncreasingAnchorsRequired": True,
        }

    def _enforce_candidate(
        self,
        *,
        candidate: dict[str, Any],
        evidence: list[dict[str, Any]],
        regenerate,
        stage: str,
    ) -> dict[str, Any]:
        """The ONE candidate enforcement, used by the initial route AND by
        `repair_v2`.

        The frozen shape and the frozen temporal contract are enforced
        together, in ONE loop, so the two routes may never drift apart. A
        violating candidate is regenerated by the SAME selected Provider,
        inside the HARD request bound. The independent validator stays
        authoritative: nothing here accepts a candidate.

        The diagnostic records the RESOLVED outcome when the regeneration
        succeeded; only a terminal refusal records `fail_closed`.
        """
        initial_violation = stage_b_candidate_shape_violation(candidate, evidence)
        temporal_invalid = initial_violation is None and not self._stage_b_temporal_candidate_valid(candidate, evidence)
        initial_balance = None
        if initial_violation is None and not temporal_invalid:
            initial_balance = self._stage_b_balance_assessment(candidate, evidence)
        if (
            initial_violation is not None
            or temporal_invalid
            or (initial_balance is not None and not initial_balance.ok)
        ):
            self._record_stage_diagnostic(
                stage=stage,
                candidate=candidate,
                evidence=evidence,
                failure_code=self._enforcement_failure_code(
                    shape_violation=initial_violation,
                    temporal_invalid=temporal_invalid,
                    balance=initial_balance,
                ),
                final_outcome="recovering",
            )
        regenerations = 0
        prior_bad_reference = False
        for _ in range(_STAGE_B_MAX_REQUESTS + 1):
            violation = stage_b_candidate_shape_violation(candidate, evidence)
            temporal_invalid = violation is None and not self._stage_b_temporal_candidate_valid(candidate, evidence)
            balance = None
            if violation is None and not temporal_invalid:
                balance = self._stage_b_balance_assessment(candidate, evidence)
            if violation is None and not temporal_invalid and balance is not None and balance.ok:
                if regenerations:
                    # The regeneration RESOLVED the violation: the diagnostic
                    # records a resolved outcome, never a fail-closed one.
                    self._record_stage_diagnostic(
                        stage=stage,
                        candidate=candidate,
                        evidence=evidence,
                        failure_code=None,
                        final_outcome="recovered",
                    )
                return candidate
            if violation is not None:
                refused_stage = "shape_regeneration"
            elif temporal_invalid:
                refused_stage = "temporal_repair"
            else:
                refused_stage = "chapter_balance_repair"
            refused_code = self._enforcement_failure_code(
                shape_violation=violation,
                temporal_invalid=temporal_invalid,
                balance=balance,
            )
            if regenerations:
                # EVERY refusal of the loop keeps its own redacted
                # diagnostic, so the trail of the stages is complete.
                self._record_stage_diagnostic(
                    stage=refused_stage,
                    candidate=candidate,
                    evidence=evidence,
                    failure_code=refused_code,
                    final_outcome="recovering",
                )
            # A shape that fails only against the catalog has unknown citations.
            # Allow one correction, not a loop over the same unusable references.
            bad_reference = (
                violation is not None and stage_b_candidate_shape_violation(candidate) is None
            )
            if (prior_bad_reference and bad_reference) or not self._request_budget_available():
                self._record_stage_diagnostic(
                    stage=refused_stage,
                    candidate=candidate,
                    evidence=evidence,
                    failure_code=refused_code,
                    final_outcome="fail_closed",
                )
                raise MediaTaskStoreError(
                    refused_code,
                    "大纲引用了不存在的证据，已停止生成。原始转写仍可查看。"
                    if bad_reference else "大纲结构未通过校验，原始转写仍可查看。"
                    if violation is not None
                    else (
                        "Grounded synthesis candidate does not satisfy the temporal contract."
                        if temporal_invalid
                        else "Grounded synthesis candidate does not satisfy the chapter balance contract."
                    ),
                    status=502,
                )
            prior_bad_reference = bad_reference
            candidate = regenerate(
                shape_violation=violation,
                temporal_invalid=temporal_invalid,
                balance=balance,
                previous=candidate,
            )
            regenerations += 1
        # The iteration bound is a backstop: the request bound binds first.
        self._record_stage_diagnostic(
            stage="candidate_enforcement",
            candidate=candidate,
            evidence=evidence,
            failure_code="V352_SYNTHESIS_RESPONSE_INVALID",
            final_outcome="fail_closed",
        )
        raise MediaTaskStoreError(
            "V352_SYNTHESIS_RESPONSE_INVALID",
            "Grounded synthesis candidate could not be brought into the frozen contract.",
            status=502,
        )

    @staticmethod
    def _enforcement_failure_code(
        *,
        shape_violation: str | None,
        temporal_invalid: bool,
        balance: ChapterBalanceAssessment | None,
    ) -> str:
        """The FROZEN failure code of the enforcement refusal.

        A chapter-balance refusal keeps the INDEPENDENT validator's code:
        the adapter refuses earlier, but the outcome of a persistent
        imbalance is the same frozen code the validator would have raised.
        """
        if shape_violation is not None or temporal_invalid:
            return "V352_SYNTHESIS_RESPONSE_INVALID"
        if balance is not None and not balance.ok:
            return str(balance.violation_code or "V3510B_CHAPTER_IMBALANCE")
        return "V352_SYNTHESIS_RESPONSE_INVALID"

    def _balance_repair_payload(
        self,
        *,
        title: str,
        index: list[dict[str, Any]],
        evidence: list[dict[str, Any]],
        assessment: ChapterBalanceAssessment | None,
        grounded_context: dict[str, Any],
    ) -> dict[str, Any]:
        """The regeneration request for a CHAPTER-BALANCE violation.

        It carries the EXISTING authorized evidence index, the privacy-safe
        balance metrics, the EXPLICIT frozen constraints and the candidate the
        SAME Provider already generated. The latter is the authorized semantic
        context needed to preserve the brief, claims and chapter meaning while
        moving chapter anchors. It never asks for a local rewrite: the WHOLE
        candidate is regenerated by the SAME selected Provider, inside the SAME
        hard request bound.
        """
        metrics = assessment.as_diagnostic() if assessment is not None else {
            "chapterCount": 0,
            "startConcentration": 0.0,
            "maximumChapterSpanRatio": 0.0,
            "substantiveRegionCount": 0,
            "violationClass": None,
            "violationCode": None,
        }
        constraints = chapter_balance_constraints(
            int(metrics["chapterCount"]),
            int(metrics["substantiveRegionCount"]),
        )
        chapter_guidance = chapter_budget_policy(evidence)
        balance_requirements = [
            "以 groundedContext 为语义依据重新生成整个结果；不得只修改一个字段，也不得改变已经正确的事实、结论或证据绑定。",
            "章节起点必须按时间严格递增。",
            f"章节数为软建议而非强制：可参考 {chapter_guidance['targetChapterCount']} 章左右、不超过 {chapter_guidance['suggestedMaximumChapterCount']} 章；硬限制仍为 2 至 12 章，按主题划分，禁止按分块机械切分；优先保持各章均衡，不得为凑章数拆分章节。",
        ]
        if constraints["startConcentrationRuleApplies"]:
            balance_requirements.append(
                "任一 20% 时间窗内的章节起点占比不得超过 "
                f"{constraints['maximumStartConcentration']:.6g}。"
            )
        if constraints["chapterSpanRuleApplies"]:
            balance_requirements.append(
                "单章跨度不得超过总证据跨度的 "
                f"{constraints['maximumChapterSpanRatio']:.6g}。"
            )
        balance_requirements.extend([
            "只能使用 evidenceIndex 中的 ID；不得创造、改写或缩写 ID。",
            "不得输出 Markdown、内部推理、路径、Cookie 或密钥。",
        ])
        return {
            "task": "regenerate_grounded_comprehension_v2_chapter_balance",
            "videoTitle": title,
            "evidenceIndex": index,
            "groundedContext": grounded_context,
            "chapterBalance": {**metrics, "frozenConstraints": constraints},
            # The SAME dynamic chapter budget as the initial route: guidance
            # only, never a refusal and never a reason to split a chapter.
            "chapterGuidance": chapter_guidance,
            # The COMPLETE frozen candidate invariants: the balance rules
            # below are TARGETED context and may never replace or weaken
            # this block.
            "candidateContract": self._candidate_contract(
                evidence=evidence,
                chapter_count=int(metrics["chapterCount"]) if metrics["chapterCount"] else None,
            ),
            "requirements": balance_requirements,
            "outputSchema": {
                "brief": {"text": "全视频精炼概括", "evidenceIds": ["直接证据 ID"]},
                "claims": [{"text": "可核验的核心表达", "evidenceIds": ["直接证据 ID"]}],
                "chapters": [{"title": "语义章节标题", "thesis": "章节核心结论", "evidenceIds": ["本章直接证据 ID"], "relationToPrevious": "opening|continuation|contrast|cause_effect|example|conclusion"}],
                "unresolvedEvidenceConflict": False,
            },
        }

    def _shape_repair_payload(
        self,
        *,
        title: str,
        index: list[dict[str, Any]],
        violation: str,
        evidence: list[dict[str, Any]],
        grounded_context: Any,
    ) -> dict[str, Any]:
        """The regeneration request for a MALFORMED candidate shape.

        It carries the shape rules, the redacted temporal index and the
        already-authorized derived context from the original request. It never
        carries the newly rejected malformed candidate (which may hold
        arbitrary text), and it never asks for a semantic rewrite.
        """
        temporal_index = self._temporal_index(evidence)
        chapter_guidance = chapter_budget_policy(evidence)
        target_chapter_count = int(chapter_guidance["targetChapterCount"])
        target_claim_count = 5
        return {
            "task": "regenerate_grounded_comprehension_v2_shape",
            "videoTitle": title,
            "machineShapeViolation": violation,
            "evidenceIndex": index,
            "temporalIndex": temporal_index,
            # The DYNAMIC chapter budget: the fixed target of six is gone.
            "chapterGuidance": chapter_guidance,
            "targetCounts": {
                "claims": target_claim_count,
                "chapters": target_chapter_count,
            },
            # The COMPLETE frozen candidate invariants. The targeted shape
            # rules below may APPEND context; they may never replace or
            # weaken this block.
            "candidateContract": self._candidate_contract(
                evidence=evidence,
                chapter_count=target_chapter_count,
                target_claim_count=target_claim_count,
                target_chapter_count=target_chapter_count,
            ),
            "groundedContext": grounded_context,
            "requirements": [
                "依据 groundedContext 重新生成，不得脱离已有派生事实猜测内容。",
                "重新输出完整结果，字段集合必须严格为 brief、claims、chapters、unresolvedEvidenceConflict 四个。",
                "brief 只含 text 与 evidenceIds；text 必须为 40 至 80 个 Unicode 字符，evidenceIds 必须为非空字符串数组。",
                f"claims 必须恰好为 {target_claim_count} 条，每条只含 text 与 evidenceIds；text 必须为 8 至 240 个 Unicode 字符，evidenceIds 必须为非空字符串数组。",
                f"chapters 章数为软建议而非强制：可参考 {target_chapter_count} 章左右（按主题划分，禁止按分块机械切分；优先保持各章均衡，不得为凑章数拆分章节；硬合同仍为 2 至 12 章），每章只含 title、thesis、evidenceIds、relationToPrevious 四个字段；title 为 4 至 80 字，thesis 为 8 至 500 字，evidenceIds 必须为非空字符串数组。",
                "relationToPrevious 只能是 opening、continuation、contrast、cause_effect、example、conclusion 之一。",
                "所有 evidenceId 必须逐字复制 evidenceIndex 中的值，禁止创造、改写或缩写 ID。",
                "不得输出 Markdown、额外字段、内部推理、路径、Cookie 或密钥。",
            ],
            "outputSchema": {
                "brief": {"text": "全视频精炼概括", "evidenceIds": ["直接证据 ID"]},
                "claims": [{"text": "可核验的核心表达", "evidenceIds": ["直接证据 ID"]}],
                "chapters": [{"title": "语义章节标题", "thesis": "章节核心结论", "evidenceIds": ["本章直接证据 ID"], "relationToPrevious": "opening|continuation|contrast|cause_effect|example|conclusion"}],
                "unresolvedEvidenceConflict": False,
            },
        }

    def _temporal_repair_payload(
        self,
        *,
        title: str,
        index: list[dict[str, Any]],
        candidate: dict[str, Any],
        evidence: list[dict[str, Any]],
    ) -> dict[str, Any]:
        """The regeneration request for a TEMPORAL violation.

        The redacted temporal index states the allowed anchor capacity. The
        frozen rule is NOT relaxed: the chapters must still strictly increase
        and must still cover the first and the last evidence.
        """
        chapter_guidance = chapter_budget_policy(evidence)
        return {
            "task": "repair_grounded_comprehension_v2_temporal_contract",
            "videoTitle": title,
            "invalidCandidate": candidate,
            "evidenceIndex": index,
            # The SAME dynamic chapter budget as the initial route: guidance
            # only, never a refusal and never a reason to split a chapter.
            "chapterGuidance": chapter_guidance,
            "temporalIndex": self._temporal_index(evidence),
            "failure": "章节证据锚点不满足全片边界或严格递增合同。",
            # The COMPLETE frozen candidate invariants: the temporal rules
            # below are TARGETED context and may never replace or weaken
            # this block.
            "candidateContract": self._candidate_contract(
                evidence=evidence,
                chapter_count=(
                    len(candidate.get("chapters"))
                    if isinstance(candidate, dict) and isinstance(candidate.get("chapters"), list)
                    else None
                ),
            ),
            "requirements": [
                f"第一章 evidenceIds 必须包含最早证据 {evidence[0]['evidenceId']}。",
                f"最后一章 evidenceIds 必须包含最晚证据 {evidence[-1]['evidenceId']}。",
                "每章最早 evidenceId 的 startMs 必须严格递增；不得删除 brief、claims 或冲突标记。",
                f"章节数为软建议而非强制：可参考 {chapter_guidance['targetChapterCount']} 章左右、不超过 {chapter_guidance['suggestedMaximumChapterCount']} 章；硬限制仍为 2 至 12 章，按主题划分，优先保持各章均衡，不得为凑章数拆分章节。",
                "只能重新选择输入中直接支持对应章节的 evidenceId，不得创造 ID 或改写事实来迁就边界。",
                "严格只返回 brief、claims、chapters、unresolvedEvidenceConflict 四个字段。",
            ],
            "outputSchema": {
                "brief": {"text": "全视频精炼概括", "evidenceIds": ["直接证据 ID"]},
                "claims": [{"text": "可核验的核心表达", "evidenceIds": ["直接证据 ID"]}],
                "chapters": [{"title": "语义章节标题", "thesis": "章节核心结论", "evidenceIds": ["本章直接证据 ID"], "relationToPrevious": "opening|continuation|contrast|cause_effect|example|conclusion"}],
                "unresolvedEvidenceConflict": False,
            },
        }

    @staticmethod
    def _stage_b_temporal_candidate_valid(candidate: dict[str, Any], evidence: list[dict[str, Any]]) -> bool:
        chapters = candidate.get("chapters") if isinstance(candidate, dict) else None
        if not isinstance(chapters, list) or len(chapters) < 2:
            return False
        by_id = {item["evidenceId"]: item for item in evidence}
        anchors: list[int] = []
        for chapter in chapters:
            ids = chapter.get("evidenceIds") if isinstance(chapter, dict) else None
            if not isinstance(ids, list) or not ids or any(item not in by_id for item in ids):
                return False
            anchors.append(min(int(by_id[item]["timestampStartMs"]) for item in ids))
        return (
            evidence[0]["evidenceId"] in chapters[0]["evidenceIds"]
            and evidence[-1]["evidenceId"] in chapters[-1]["evidenceIds"]
            and all(left < right for left, right in zip(anchors, anchors[1:]))
        )

    def _stage_b_balance_assessment(
        self,
        candidate: dict[str, Any],
        evidence: list[dict[str, Any]],
    ) -> ChapterBalanceAssessment:
        """The SHARED chapter-balance assessment of a candidate.

        It is the SAME owner the independent validator uses: the adapter may
        never disagree with the validator about a balance fact, and it never
        relaxes a threshold.
        """
        if not evidence:
            return assess_chapter_balance(
                anchors=[],
                span_start_ms=0,
                span_end_ms=0,
                substantive_region_count=0,
            )
        span_start = min(int(item["timestampStartMs"]) for item in evidence)
        span_end = max(int(item["timestampEndMs"]) for item in evidence)
        return assess_chapter_balance(
            anchors=chapter_anchors(candidate, evidence),
            span_start_ms=span_start,
            span_end_ms=span_end,
            substantive_region_count=substantive_region_count(
                evidence,
                span_start_ms=span_start,
                span_end_ms=span_end,
            ),
        )

    def answer(
        self,
        *,
        question: str,
        category: str,
        chapters: list[dict[str, Any]],
        evidence: list[dict[str, Any]],
    ) -> dict[str, Any]:
        known = {item["evidenceId"]: item for item in evidence}
        payload = {
            "task": "answer_grounded_video_question",
            "checkCues": evidence_focus(evidence),
            "question": question,
            "category": category,
            "requirements": [
                "核对 checkCues 提示的否定、引述与限制。按需使用‘作者认为’‘视频引述’‘据材料归纳’等明确归属，禁止把提问、传闻或被反驳的说法写成作者结论。",
                "先依据全部章节判断问题意图，再选择直接支持答案的证据。",
                "只能使用输入事实，不得补充外部知识、常识推断或猜测。",
                "每个 answerBlock 必须引用真实 evidenceId；引用不支持结论时不得回答。",
                "回答正文不得出现 evidenceId、chapterId 或其他内部标识。",
                "视觉问题只使用 ocr_block/vision_caption 派生文本，纯语音事实不能用视觉描述证明。",
                "输入没有答案时返回 insufficient_evidence 和空 answerBlocks。",
            ],
            "chapters": chapters,
            "evidence": evidence,
            "outputSchema": {
                "status": "answered 或 insufficient_evidence",
                "answerBlocks": [{"text": "简洁、直接、有概括性的回答块", "evidenceIds": ["真实 evidenceId"]}],
                "answerBlockLimit": "跨章节问题 1 至 6 块，其他问题 1 至 4 块",
            },
        }
        max_blocks = 6 if category == "cross_chapter" else 4
        last_error: MediaTaskStoreError | None = None
        for attempt in range(3):
            retry_payload = payload if attempt == 0 else {
                **payload,
                "retryConstraint": (
                    "上一次结果未通过机器合同。严格只返回 status 和 answerBlocks；"
                    f"answered 必须有 1 至 {max_blocks} 个引用闭合的回答块，"
                    "insufficient_evidence 必须为空数组；text 不得包含 mtr_/mev_/chapter_ 内部标识。"
                ),
            }
            result = self._complete(
                retry_payload,
                system_prompt=ANSWER_SYSTEM_PROMPT,
                temperature=0.0,
            )
            try:
                return self._validate_answer(result, category=category, known=known, max_blocks=max_blocks)
            except MediaTaskStoreError as error:
                last_error = error
                if error.code not in {
                    "V352_ASK_RESPONSE_INVALID",
                    "V352_ASK_EVIDENCE_UNCLOSED",
                    "V352_ASK_VISUAL_EVIDENCE_INVALID",
                } or attempt == 2:
                    raise
        assert last_error is not None
        raise last_error

    @staticmethod
    def _validate_answer(
        result: dict[str, Any],
        *,
        category: str,
        known: dict[str, dict[str, Any]],
        max_blocks: int,
    ) -> dict[str, Any]:
        if set(result) != {"status", "answerBlocks"} or result.get("status") not in {"answered", "insufficient_evidence"}:
            raise MediaTaskStoreError("V352_ASK_RESPONSE_INVALID", "高质量问答返回结构无效。", status=502)
        blocks = result.get("answerBlocks")
        if not isinstance(blocks, list):
            raise MediaTaskStoreError("V352_ASK_RESPONSE_INVALID", "高质量问答缺少回答块。", status=502)
        if result["status"] == "insufficient_evidence":
            if blocks:
                raise MediaTaskStoreError("V352_ASK_RESPONSE_INVALID", "证据不足回答不能包含结论。", status=502)
            return {"status": "insufficient_evidence", "answerBlocks": []}
        if not 1 <= len(blocks) <= max_blocks:
            raise MediaTaskStoreError("V352_ASK_RESPONSE_INVALID", "高质量问答块数量无效。", status=502)
        normalized = []
        for block in blocks:
            if not isinstance(block, dict) or set(block) != {"text", "evidenceIds"}:
                raise MediaTaskStoreError("V352_ASK_RESPONSE_INVALID", "高质量问答块字段无效。", status=502)
            text = " ".join(str(block.get("text") or "").split()).strip()
            ids = list(dict.fromkeys(block.get("evidenceIds") or []))
            if not 8 <= len(text) <= 700 or not ids or any(item not in known for item in ids):
                raise MediaTaskStoreError("V352_ASK_EVIDENCE_UNCLOSED", "高质量问答引用未闭合。", status=502)
            if re.search(r"\b(?:mtr|mev|chapter)_[A-Za-z0-9]+", text):
                raise MediaTaskStoreError("V352_ASK_RESPONSE_INVALID", "高质量问答正文包含内部标识。", status=502)
            if category == "visual" and any(known[item]["kind"] not in {"ocr_block", "vision_caption"} for item in ids):
                raise MediaTaskStoreError("V352_ASK_VISUAL_EVIDENCE_INVALID", "视觉回答引用了非视觉证据。", status=502)
            normalized.append({
                "text": text,
                "evidenceIds": ids,
                "timestampMs": min(int(known[item]["timestampStartMs"]) for item in ids),
            })
        return {"status": "answered", "answerBlocks": normalized}

    @staticmethod
    def _groups(evidence: list[dict[str, Any]]) -> list[list[dict[str, Any]]]:
        groups: list[list[dict[str, Any]]] = []
        current: list[dict[str, Any]] = []
        size = 0
        for item in evidence:
            encoded = len(json.dumps(item, ensure_ascii=False))
            if current and size + encoded > _MAX_CHUNK_CHARS:
                groups.append(current)
                current, size = [], 0
            current.append(item)
            size += encoded
        if current:
            groups.append(current)
        return groups

    def _extract_chunk(
        self,
        title: str,
        evidence: list[dict[str, Any]],
        index: int,
        total: int,
        style_spec: dict[str, str],
    ) -> dict[str, Any]:
        prompt = {
            "task": "extract_grounded_chapter_candidates",
            "checkCues": evidence_focus(evidence),
            "instruction": "checkCues 只是词面提示，不是事实。区分作者自己的判断、被引述的主张和随后否定的说法。保留问题、主张、支持案例、反例与适用前提；数据保留时间、对象、单位与比较基准。交叉核对画面和转写，标出冲突和不确定性，缺失不补写。",
            "videoTitle": title,
            "chunk": {"index": index + 1, "total": total},
            "resultStyle": {"label": style_spec["label"], "instruction": style_spec["instruction"]},
            "evidence": evidence,
            "outputSchema": {
                "summary": "本块内容的一句话概括",
                "sections": [{
                    "title": "具体主题",
                    "thesis": "该部分结论",
                    "keyPoints": ["事实或步骤"],
                    "evidenceIds": ["输入中的 evidenceId"],
                    "evidenceNote": "视觉与字幕一致、补充或冲突的说明；无则空字符串",
                }],
            },
        }
        return self._complete(prompt)

    def _merge(
        self,
        title: str,
        evidence: list[dict[str, Any]],
        partials: list[dict[str, Any]],
        style_spec: dict[str, str],
    ) -> dict[str, Any]:
        index = [{
            "evidenceId": item["evidenceId"],
            "kind": item["kind"],
            "startMs": item["timestampStartMs"],
            "endMs": item["timestampEndMs"],
        } for item in evidence]
        prompt = {
            "task": "merge_complete_video_outline",
            "sourceChecks": original_anchors(evidence),
            "videoTitle": title,
            "resultStyle": {"label": style_spec["label"], "instruction": style_spec["instruction"]},
            "instruction": (
                "基于全部分块候选重建整段视频结构。合并重复主题，保持时间顺序；"
                "最终必须收敛为 2 至 10 章，长视频优先按论证阶段或叙事转折合并，禁止用斜杠拼接多个标题；"
                "每章 keyPoints 必须严格为 2 至 5 条，超过时先合并同义项；"
                "summary 用 2 至 4 句完整交代主题、展开路径、结论与限制，不能只复述第一块；"
                "每章优先同时引用直接支持该章的字幕与视觉派生证据，视觉证据不足时不得虚构；"
                "relationToPrevious 必须体现真实逻辑关系，使导图能区分延续、对照、因果、例证与结论；"
                "summary 必须概括完整视频，relationToPrevious 只允许 opening/continuation/contrast/"
                "cause_effect/example/conclusion。"
            ),
            "evidenceIndex": index,
            "chunkCandidates": partials,
            "outputSchema": {
                "summary": "完整视频的 2 至 4 句概括",
                "chapters": [{
                    "title": "具体章节主题",
                    "thesis": "章节结论",
                    "keyPoints": ["2 至 5 个关键点"],
                    "evidenceIds": ["证据 ID"],
                    "evidenceNote": "证据一致性或冲突说明",
                    "relationToPrevious": "opening",
                }],
                "chapterCountConstraint": "2 至 10",
            },
        }
        return self._complete(prompt)

    @staticmethod
    def _result_from_partials(partials: list[dict[str, Any]], evidence: list[dict[str, Any]]) -> dict[str, Any]:
        summaries = [" ".join(str(partial.get("summary") or "").split()) for partial in partials]
        known_ids = {item["evidenceId"] for item in evidence}
        chapters: list[dict[str, Any]] = []
        for partial in partials:
            sections = partial.get("sections")
            if not isinstance(sections, list):
                raise MediaTaskStoreError("V352_SYNTHESIS_RESPONSE_INVALID", "Chunk sections are invalid.", status=502)
            for section in sections:
                if not isinstance(section, dict):
                    raise MediaTaskStoreError("V352_SYNTHESIS_RESPONSE_INVALID", "Chunk section is invalid.", status=502)
                evidence_ids = list(dict.fromkeys(
                    item for item in (section.get("evidenceIds") or []) if item in known_ids
                ))
                title = " ".join(str(section.get("title") or "").split()).strip()
                thesis = " ".join(str(section.get("thesis") or "").split()).strip()
                points = list(dict.fromkeys(
                    " ".join(str(item).split()).strip()
                    for item in (section.get("keyPoints") or [])
                    if 4 <= len(" ".join(str(item).split()).strip()) <= 240
                ))
                if not evidence_ids or not 4 <= len(title) <= 80 or not 8 <= len(thesis) <= 1000 or len(points) < 2:
                    continue
                chapters.append({
                    "title": title,
                    "thesis": thesis,
                    "keyPoints": select_key_points(points),
                    "evidenceIds": evidence_ids,
                    "evidenceNote": section.get("evidenceNote", ""),
                    "relationToPrevious": "opening" if not chapters else "continuation",
                })
        return {
            "summary": bounded_qualifier_text("；".join(item for item in summaries if item), 4000),
            "chapters": chapters,
        }

    def _compress_chapters(
        self,
        _title: str,
        result: dict[str, Any],
        _style_spec: dict[str, str],
    ) -> dict[str, Any]:
        chapters = result["chapters"]
        target = 10
        groups = [chapters[index * len(chapters) // target:(index + 1) * len(chapters) // target] for index in range(target)]
        output: list[dict[str, Any]] = []
        for group in groups:
            if not group or any(not isinstance(chapter, dict) for chapter in group):
                raise MediaTaskStoreError("V352_SYNTHESIS_RESPONSE_INVALID", "Chapter compression input is invalid.", status=502)
            titles = list(dict.fromkeys(" ".join(str(chapter.get("title") or "").split()) for chapter in group))
            theses = list(dict.fromkeys(" ".join(str(chapter.get("thesis") or "").split()) for chapter in group))
            points = list(dict.fromkeys(
                " ".join(str(point).split())
                for chapter in group
                for point in (chapter.get("keyPoints") or [])
            ))
            notes = list(dict.fromkeys(
                " ".join(str(chapter.get("evidenceNote") or "").split())
                for chapter in group
                if str(chapter.get("evidenceNote") or "").strip()
            ))
            output.append({
                "title": bounded_qualifier_text(" / ".join(titles), 80),
                "thesis": bounded_qualifier_text("；".join(theses), 1000),
                "keyPoints": select_key_points(points),
                "evidenceIds": list(dict.fromkeys(
                    evidence_id
                    for chapter in group
                    for evidence_id in (chapter.get("evidenceIds") or [])
                )),
                "evidenceNote": bounded_qualifier_text("；".join(notes), 500),
                "relationToPrevious": group[0].get("relationToPrevious", "continuation"),
            })
        return {"summary": result.get("summary"), "chapters": output}

    def _complete(
        self,
        user_payload: dict[str, Any],
        *,
        system_prompt: str = SYSTEM_PROMPT,
        temperature: float = 0.1,
    ) -> dict[str, Any]:
        """One request, with a bounded transport retry.

        The HARD request cap is enforced here, immediately before every
        outbound attempt, so the retries after a timeout, a malformed JSON or
        an invalid response count against the SAME cap as the regeneration
        routes.
        """
        last_error: MediaTaskStoreError | None = None
        for attempt in range(3):
            self._guard_request_budget()
            try:
                from ..reading_metrics import span
                with span(None, "global_request" if "chunkCandidates" in user_payload else "synthesis_request"):
                    return self._complete_once(
                        user_payload,
                        system_prompt=system_prompt,
                        temperature=temperature,
                    )
            except MediaTaskStoreError as error:
                last_error = error
                if error.code not in {"V352_SYNTHESIS_RESPONSE_INVALID", "V352_SYNTHESIS_TIMEOUT"} or attempt == 2:
                    raise
                self._guard_request_budget()
                time.sleep(0.5 * (2 ** attempt))
        assert last_error is not None
        raise last_error

    def _complete_once(
        self,
        user_payload: dict[str, Any],
        *,
        system_prompt: str = SYSTEM_PROMPT,
        temperature: float = 0.1,
    ) -> dict[str, Any]:
        self._guard_request_budget()
        user_bytes = _canonical(user_payload)
        request = {
            "model": self.provider["model"],
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_bytes.decode("utf-8")},
            ],
            **minimax_options(self.provider["model"], 12_000, temperature),
            "stream": False,
        }
        started = time.monotonic()
        attempt_id = hashlib.sha256(
            b"\x1f".join([user_bytes, str(time.time_ns()).encode("ascii")])
        ).hexdigest()[:16]
        self._attempt_id = f"attempt-{attempt_id}"
        # GC-B6Q: the attempt is recorded IMMEDIATELY BEFORE the send and
        # AFTER the request-budget guard.
        # The BYTES are built ONCE: the same content is handed to the HTTP
        # client and the digest of those bytes is the durable binding.
        body = _request_body_bytes(request)
        self._record_outbound_attempt(hashlib.sha256(body).hexdigest())
        # The LOCAL accounting is POST admission: the instance count only
        # grows for an attempt that the durable owner admitted.
        self._requests.append(user_bytes)
        # GC-B6B-PROVIDER-SOURCE-CAUSAL-CLOSURE: the ACTUAL transport
        # facts of THIS send.  The status is the validated upstream status
        # and the family is the closed vocabulary: no response body, no
        # header, no URL, no message and no identifier is ever recorded.
        transport_status: int | None = None
        transport_family = TRANSPORT_ERROR_FAMILY_UNKNOWN
        try:
            with self.client_factory() as client:
                response = client.post(
                    str(self.provider["baseUrl"]).rstrip("/") + "/chat/completions",
                    headers={
                        "Authorization": f"Bearer {self.provider['apiKey']}",
                        "Content-Type": "application/json",
                    },
                    content=body,
                )
            transport_status = validated_upstream_status(response.status_code)
            response.raise_for_status()
            body = response.json()
            response_bytes = json.dumps(body, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
            self._response_sha256 = hashlib.sha256(response_bytes).hexdigest()
            self._latency_ms = round((time.monotonic() - started) * 1000)
            # The CONTAINERS are validated BEFORE any attribute access or
            # any index access: an invalid nested container is the
            # EXISTING invalid response and never an unhandled error.
            body, choices, first = _validated_response_body(body)
            message = first.get("message") if isinstance(first, dict) else None
            content = message.get("content") if isinstance(message, dict) else None
            if not isinstance(content, str):
                raise ValueError("content")
            usage = body.get("usage") if isinstance(body.get("usage"), dict) else {}
            for source, target in (("prompt_tokens", "inputTokens"), ("completion_tokens", "outputTokens")):
                value = usage.get(source)
                if type(value) is int:
                    self._usage[target] += value
            message_finish = message.get("finish_reason")
            choice_finish = first.get("finish_reason")
            for finish_value in (message_finish, choice_finish):
                if finish_value is not None and not isinstance(finish_value, str):
                    raise ValueError("finish_reason")
            finish = message_finish or choice_finish
            if finish in {"stop", "tool_calls", "length", "content_filter"}:
                self._finish_reason = finish
            else:
                self._finish_reason = "stop" if content else "empty"
            if message.get("refusal") if isinstance(message, dict) else False:
                self._finish_reason = "refusal"
            transport_family = TRANSPORT_ERROR_FAMILY_NONE
            return _parse_json_object(content)
        except httpx.TimeoutException as error:
            transport_family = TRANSPORT_ERROR_FAMILY_TIMEOUT
            self._finish_reason = "timeout"
            raise MediaTaskStoreError("V352_SYNTHESIS_TIMEOUT", "高质量理解请求超时，原本地结果保持不变。", status=504) from error
        except httpx.HTTPStatusError as error:
            transport_status = validated_upstream_status(
                getattr(getattr(error, "response", None), "status_code", None)
            )
            transport_family = TRANSPORT_ERROR_FAMILY_HTTP_ERROR
            status = getattr(getattr(error, "response", None), "status_code", 0)
            if status in (401, 403):
                self._finish_reason = "authorization_denied"
                raise MediaTaskStoreError(
                    "V352_SYNTHESIS_CREDENTIAL_REGION_MISMATCH",
                    "理解 Provider API Key 与所选区域不匹配或没有访问权限。",
                    status=401,
                ) from error
            self._finish_reason = "unavailable"
            raise MediaTaskStoreError("V352_SYNTHESIS_PROVIDER_UNAVAILABLE", "高质量理解服务请求失败，原本地结果保持不变。", status=503) from error
        except (httpx.HTTPError, json.JSONDecodeError, ValueError, KeyError) as error:
            transport_family = (
                TRANSPORT_ERROR_FAMILY_RESPONSE_INVALID
                if transport_status is not None
                else TRANSPORT_ERROR_FAMILY_TRANSPORT_ERROR
            )
            self._finish_reason = "malformed"
            raise MediaTaskStoreError("V352_SYNTHESIS_RESPONSE_INVALID", "高质量理解服务返回了无效结构，原本地结果保持不变。", status=502) from error
        finally:
            self._record_transport_attempt(
                upstream_http_status=transport_status, error_family=transport_family,
            )


class DeepSeekStrictGroundedSynthesisProvider(MiniMaxGroundedSynthesisProvider):
    """DeepSeek strict-tool adapter with no ordinary JSON fallback."""

    _TOOL_NAME = "submit_navia_grounded_contract"
    _RELATIONS = ["opening", "continuation", "contrast", "cause_effect", "example", "conclusion"]

    def __init__(
        self,
        provider: dict[str, Any],
        client_factory: Callable[[], httpx.Client] | None = None,
    ) -> None:
        super().__init__(provider=provider, client_factory=client_factory)
        self._endpoint_class = "deepseek_strict_tool"
        self._structure_mode = "deepseek_beta_strict_tool_v1"

    def _chat_completions_url(self) -> str:
        """The DeepSeek beta endpoint of THIS adapter.

        The DeepSeek wire is the BETA strict-tool endpoint: it is not the
        ordinary chat endpoint and the C3 call never falls back to it.
        """

        return str(self.provider["baseUrl"]).rstrip("/") + "/beta/chat/completions"

    def _concept_response_container(self, response_profile: str | None = None) -> str:
        """The DeepSeek C3 answer is ONE strict tool call."""

        from .concept_graph_contracts import DEEPSEEK_TOOL_PROFILE

        if response_profile is not None and response_profile != DEEPSEEK_TOOL_PROFILE:
            raise MediaTaskStoreError("CONCEPT_REQUEST_INVALID", "The C3 response profile is unsupported.", status=409)
        return "tool_call"

    @staticmethod
    def _evidence_ids(payload: dict[str, Any]) -> list[str]:
        values: list[str] = []
        for field in ("evidence", "evidenceIndex"):
            items = payload.get(field)
            if isinstance(items, list):
                values.extend(
                    str(item["evidenceId"])
                    for item in items
                    if isinstance(item, dict) and isinstance(item.get("evidenceId"), str)
                )
        return list(dict.fromkeys(values))

    @classmethod
    def _schema_for_task(cls, payload: dict[str, Any]) -> dict[str, Any]:
        task = payload.get("task")
        evidence_ids = cls._evidence_ids(payload)
        if not evidence_ids:
            raise MediaTaskStoreError(
                "V352_SYNTHESIS_INPUT_INVALID",
                "严格结构请求缺少证据目录。",
                status=409,
            )
        evidence_array = {
            "type": "array",
            "minItems": 1,
            "uniqueItems": True,
            "items": {"type": "string", "enum": evidence_ids},
        }
        if task == "extract_grounded_chapter_candidates":
            return {
                "type": "object",
                "additionalProperties": False,
                "required": ["summary", "sections"],
                "properties": {
                    "summary": {"type": "string", "minLength": 8, "maxLength": 1000},
                    "sections": {
                        "type": "array",
                        "minItems": 1,
                        "maxItems": 12,
                        "items": {
                            "type": "object",
                            "additionalProperties": False,
                            "required": ["title", "thesis", "keyPoints", "evidenceIds", "evidenceNote"],
                            "properties": {
                                "title": {"type": "string", "minLength": 4, "maxLength": 80},
                                "thesis": {"type": "string", "minLength": 8, "maxLength": 1000},
                                "keyPoints": {
                                    "type": "array", "minItems": 2, "maxItems": 5,
                                    "items": {"type": "string", "minLength": 4, "maxLength": 240},
                                },
                                "evidenceIds": evidence_array,
                                "evidenceNote": {"type": "string", "maxLength": 500},
                            },
                        },
                    },
                },
            }
        if task in {
            "produce_grounded_comprehension_v2",
            "regenerate_grounded_comprehension_v2_shape",
            "regenerate_grounded_comprehension_v2_chapter_balance",
            "repair_grounded_comprehension_v2_temporal_contract",
            "repair_rejected_grounded_comprehension_v2",
            "resolve_grounded_comprehension_v2_evidence_conflict",
        }:
            return {
                "type": "object",
                "additionalProperties": False,
                "required": ["brief", "claims", "chapters", "unresolvedEvidenceConflict"],
                "properties": {
                    "brief": {
                        "type": "object", "additionalProperties": False,
                        "required": ["text", "evidenceIds"],
                        "properties": {
                            "text": {"type": "string", "minLength": 20, "maxLength": 100},
                            "evidenceIds": evidence_array,
                        },
                    },
                    "claims": {
                        "type": "array", "minItems": 2, "maxItems": 8,
                        "items": {
                            "type": "object", "additionalProperties": False,
                            "required": ["text", "evidenceIds"],
                            "properties": {
                                "text": {"type": "string", "minLength": 8, "maxLength": 240},
                                "evidenceIds": evidence_array,
                            },
                        },
                    },
                    "chapters": {
                        "type": "array", "minItems": 2, "maxItems": 12,
                        "items": {
                            "type": "object", "additionalProperties": False,
                            "required": ["title", "thesis", "evidenceIds", "relationToPrevious"],
                            "properties": {
                                "title": {"type": "string", "minLength": 4, "maxLength": 80},
                                "thesis": {"type": "string", "minLength": 8, "maxLength": 500},
                                "evidenceIds": evidence_array,
                                "relationToPrevious": {"type": "string", "enum": cls._RELATIONS},
                            },
                        },
                    },
                    "unresolvedEvidenceConflict": {"type": "boolean"},
                },
            }
        if task == "answer_grounded_video_question":
            return {
                "type": "object",
                "additionalProperties": False,
                "required": ["status", "answerBlocks"],
                "properties": {
                    "status": {"type": "string", "enum": ["answered", "insufficient_evidence"]},
                    "answerBlocks": {
                        "type": "array", "maxItems": 6,
                        "items": {
                            "type": "object", "additionalProperties": False,
                            "required": ["text", "evidenceIds"],
                            "properties": {
                                "text": {"type": "string", "minLength": 8, "maxLength": 700},
                                "evidenceIds": evidence_array,
                            },
                        },
                    },
                },
            }
        raise MediaTaskStoreError(
            "V352_SYNTHESIS_TASK_UNSUPPORTED",
            "当前严格结构 Provider 不支持该任务。",
            status=409,
        )

    def _complete_once(
        self,
        user_payload: dict[str, Any],
        *,
        system_prompt: str = SYSTEM_PROMPT,
        temperature: float = 0.1,
    ) -> dict[str, Any]:
        schema = self._schema_for_task(user_payload)
        Draft202012Validator.check_schema(schema)
        self._guard_request_budget()
        user_bytes = _canonical(user_payload)
        task = str(user_payload.get("task") or "")
        task_contract = ""
        if task in {
            "produce_grounded_comprehension_v2",
            "regenerate_grounded_comprehension_v2_shape",
            "regenerate_grounded_comprehension_v2_chapter_balance",
            "repair_grounded_comprehension_v2_temporal_contract",
            "repair_rejected_grounded_comprehension_v2",
        }:
            task_contract = (
                "\n本任务输出 brief 而不是旧版 summary。brief.text 必须是 20 至 100 个 Unicode 字符，"
                "该限制优先于通用提示中对 summary 句数的描述；claims 2 至 8 条，chapters 2 至 12 章。"
            )
        request = {
            "model": self.provider["model"],
            "messages": [
                {"role": "system", "content": system_prompt + task_contract},
                {"role": "user", "content": user_bytes.decode("utf-8")},
            ],
            "tools": [{
                "type": "function",
                "function": {
                    "name": self._TOOL_NAME,
                    "description": "Submit the complete Navia evidence-grounded contract.",
                    "strict": True,
                    "parameters": schema,
                },
            }],
            "tool_choice": {"type": "function", "function": {"name": self._TOOL_NAME}},
            "temperature": temperature,
            "max_tokens": 12_000,
            "stream": False,
        }
        # GC-B6Q: the attempt is recorded IMMEDIATELY BEFORE the send and
        # AFTER the request-budget guard. The strict adapter shares the ONE
        # lowest outbound boundary owner with the MiniMax adapter.
        # The BYTES are built ONCE: the same content is handed to the HTTP
        # client and the digest of those bytes is the durable binding.
        body = _request_body_bytes(request)
        self._record_outbound_attempt(hashlib.sha256(body).hexdigest())
        # The LOCAL accounting is POST admission: the instance count only
        # grows for an attempt that the durable owner admitted.
        self._requests.append(user_bytes)
        # The ACTUAL transport facts of THIS send: the validated upstream
        # status and the closed error family, never a body, a header, a
        # URL, a message or an identifier.
        transport_status: int | None = None
        transport_family = TRANSPORT_ERROR_FAMILY_UNKNOWN
        try:
            with self.client_factory() as client:
                response = client.post(
                    str(self.provider["baseUrl"]).rstrip("/") + "/beta/chat/completions",
                    headers={
                        "Authorization": f"Bearer {self.provider['apiKey']}",
                        "Content-Type": "application/json",
                    },
                    content=body,
                )
            transport_status = validated_upstream_status(response.status_code)
            response.raise_for_status()
            body = response.json()
            # The CONTAINERS are validated BEFORE any attribute access or
            # any index access: an invalid nested container is the
            # EXISTING invalid response and never an unhandled error.
            body, choices, first = _validated_response_body(body)
            message = first.get("message") if (
                isinstance(first, dict) and isinstance(choices, list) and len(choices) == 1
            ) else None
            calls = message.get("tool_calls") if isinstance(message, dict) else None
            if not isinstance(calls, list) or len(calls) != 1:
                raise ValueError("strict tool call missing")
            function = calls[0].get("function") if isinstance(calls[0], dict) else None
            if not isinstance(function, dict) or function.get("name") != self._TOOL_NAME:
                raise ValueError("strict tool name mismatch")
            arguments = function.get("arguments")
            if not isinstance(arguments, str):
                raise ValueError("strict tool arguments missing")
            value = json.loads(arguments)
            if not isinstance(value, dict):
                raise ValueError("strict tool result is not an object")
            errors = list(Draft202012Validator(schema).iter_errors(value))
            if errors:
                raise ValueError("strict tool result failed local schema validation")
            usage = body.get("usage") if isinstance(body.get("usage"), dict) else {}
            for source, target in (("prompt_tokens", "inputTokens"), ("completion_tokens", "outputTokens")):
                token_count = usage.get(source)
                if type(token_count) is int:
                    self._usage[target] += token_count
            transport_family = TRANSPORT_ERROR_FAMILY_NONE
            return value
        except httpx.TimeoutException as error:
            transport_family = TRANSPORT_ERROR_FAMILY_TIMEOUT
            raise MediaTaskStoreError("V352_SYNTHESIS_TIMEOUT", "高质量理解请求超时，原本地结果保持不变。", status=504) from error
        except httpx.HTTPStatusError as error:
            transport_status = validated_upstream_status(
                getattr(getattr(error, "response", None), "status_code", None)
            )
            transport_family = TRANSPORT_ERROR_FAMILY_HTTP_ERROR
            raise MediaTaskStoreError("V352_SYNTHESIS_PROVIDER_UNAVAILABLE", "高质量理解服务请求失败，原本地结果保持不变。", status=503) from error
        except (httpx.HTTPError, json.JSONDecodeError, ValueError, KeyError) as error:
            transport_family = (
                TRANSPORT_ERROR_FAMILY_RESPONSE_INVALID
                if transport_status is not None
                else TRANSPORT_ERROR_FAMILY_TRANSPORT_ERROR
            )
            raise MediaTaskStoreError("V352_SYNTHESIS_RESPONSE_INVALID", "严格结构服务返回无效，原本地结果保持不变。", status=502) from error
        finally:
            self._record_transport_attempt(
                upstream_http_status=transport_status, error_family=transport_family,
            )


def validate_synthesis(value: dict[str, Any], evidence: list[dict[str, Any]]) -> dict[str, Any]:
    if set(value) != {"summary", "chapters"}:
        raise MediaTaskStoreError("V352_SYNTHESIS_RESPONSE_INVALID", "Synthesis output fields are invalid.", status=502)
    summary = " ".join(str(value.get("summary") or "").split()).strip()
    chapters = value.get("chapters")
    if not 20 <= len(summary) <= 4000 or not isinstance(chapters, list) or not 2 <= len(chapters) <= 12:
        raise MediaTaskStoreError("V352_SYNTHESIS_RESPONSE_INVALID", "Synthesis summary or chapter count is invalid.", status=502)
    by_id = {item["evidenceId"]: item for item in evidence}
    allowed_relations = {"opening", "continuation", "contrast", "cause_effect", "example", "conclusion"}
    normalized: list[dict[str, Any]] = []
    seen_evidence: set[str] = set()
    prior_anchor = -1
    for index, chapter in enumerate(chapters):
        if not isinstance(chapter, dict):
            raise MediaTaskStoreError("V352_SYNTHESIS_RESPONSE_INVALID", "Synthesis chapter is invalid.", status=502)
        ids = list(dict.fromkeys(chapter.get("evidenceIds") or []))
        if not ids or any(item not in by_id for item in ids):
            raise MediaTaskStoreError("V352_SYNTHESIS_EVIDENCE_UNCLOSED", "Synthesis cited unknown evidence.", status=502)
        points = [" ".join(str(item).split()).strip() for item in chapter.get("keyPoints", [])]
        points = [item for item in dict.fromkeys(points) if 4 <= len(item) <= 240]
        # Trimming excess model detail removes claims but never creates or rewrites one;
        # the qualifier-bearing points are the ones that survive the trim.
        # Unknown evidence, missing support and temporal conflicts still fail closed below.
        points = select_key_points(points)
        title = " ".join(str(chapter.get("title") or "").split()).strip()
        thesis = " ".join(str(chapter.get("thesis") or "").split()).strip()
        relation = str(chapter.get("relationToPrevious") or ("opening" if index == 0 else "continuation"))
        if not 4 <= len(title) <= 80 or not 8 <= len(thesis) <= 1000 or not 2 <= len(points) <= 5 or relation not in allowed_relations:
            raise MediaTaskStoreError("V352_SYNTHESIS_RESPONSE_INVALID", "Synthesis chapter content is invalid.", status=502)
        introduced = [item for item in ids if item not in seen_evidence]
        anchor_candidates = sorted({
            int(by_id[item]["timestampStartMs"])
            for item in (introduced or ids)
            if int(by_id[item]["timestampStartMs"]) > prior_anchor
        })
        if not anchor_candidates:
            raise MediaTaskStoreError("V352_SYNTHESIS_TIME_INVALID", "Synthesis chapters have no increasing evidence anchor.", status=502)
        start_ms = anchor_candidates[0]
        seen_evidence.update(ids)
        prior_anchor = start_ms
        normalized.append({
            "title": title,
            "thesis": thesis,
            "keyPoints": points,
            "evidenceIds": ids,
            "evidenceNote": bounded_qualifier_text(
                " ".join(str(chapter.get("evidenceNote") or "").split()), 500
            ),
            "relationToPrevious": relation,
            "startMs": start_ms,
            "endMs": 0,
        })
    duration_ms = max(int(item["timestampEndMs"]) for item in evidence)
    for index, chapter in enumerate(normalized):
        end_ms = normalized[index + 1]["startMs"] if index + 1 < len(normalized) else duration_ms
        if end_ms <= chapter["startMs"]:
            raise MediaTaskStoreError("V352_SYNTHESIS_TIME_INVALID", "Synthesis chapter navigation interval is invalid.", status=502)
        chapter["endMs"] = end_ms
    return {"summary": summary, "chapters": normalized}
