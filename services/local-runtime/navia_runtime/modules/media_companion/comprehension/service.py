from __future__ import annotations

import hashlib
import fcntl
import json
import logging
import math
import os
import re
import secrets
import stat
import time
from collections import Counter
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Callable

from ..outline import canonical_hash
from ..task_store import MediaTaskStore, MediaTaskStoreError, process_start_token
from .attempt_journal import (
    JOURNAL_STATE_INVALID,
    PROVIDER_ATTEMPT_JOURNAL_MAX_RECORDS,
    ProviderAttemptJournal,
    bind_attempt_observer,
)
from .quality import compose_brief_from_validated_claims, validate_grounded_comprehension
from .synthesis import GroundedSynthesisReceipt, MiniMaxGroundedSynthesisProvider, synthesis_style


_SENTENCE_SPLIT = re.compile(r"(?<=[。！？!?；;])\s*|\n+")
_LATIN_TOKEN = re.compile(r"[A-Za-z0-9_]{2,}")
_TRANSITION_PREFIX = re.compile(
    r"^(?:首先|第一|其次|第二|然后|接下来|随后|另一方面|最后|最终|总结|结论|这里|现在|我们(?:先|再|来|看))"
)
_VISUAL_KINDS = {"frame", "ocr_block", "vision_caption"}
_BRIEF_COMPOSER_FAILURES = {"V3510B_BRIEF_LENGTH_INVALID", "V3510B_BRIEF_RAW_PREFIX"}
_NO_RETRY_FAILURES = {
    "V3510B_PROVIDER_REFUSAL",
    "V3510B_PROVIDER_AUTHORIZATION_DENIED",
    "V3510B_PROVIDER_QUALIFICATION_DENIED",
    "V3510B_PROVIDER_REGION_MISMATCH",
    "V3510B_PROVIDER_CONTRACT_MISMATCH",
}
# The input-authority refusals. Every code here already exists in the frozen
# media failure inventory; this workpack adds no code and edits no inventory.
_INPUT_REFUSAL_MESSAGES = {
    "V3510B_TASK_REVISION_CONFLICT": "Task revision changed.",
    "V3_MEDIA_TRANSCRIPT_SOURCE_MISMATCH": "The media input does not belong to this task under this identity.",
    "V3_MEDIA_CROSS_TASK_REUSE": "The media input was prepared for another task or another run.",
    "V3_MEDIA_IMPORT_CANCELLED": "The local media import of this task was cancelled.",
    "V3_MEDIA_IMPORT_WRITE_FAILED": "The local media import of this task did not complete.",
    "V3_MEDIA_DEPENDENCY_NOT_READY": "The current dependency generation of this task could not be verified.",
}
_INPUT_REFUSAL_CODES = frozenset(_INPUT_REFUSAL_MESSAGES)
logger = logging.getLogger(__name__)
_SEMANTIC_MAX_BYTES = 16777216
# Private fixed-field control records fit within this slice of the existing
# metadata budget; this is not a new product payload limit.
_SEMANTIC_INTENT_MAX_BYTES = 4096


def _stable_id(prefix: str, *parts: object, length: int) -> str:
    digest = hashlib.sha256("\x1f".join(str(part) for part in parts).encode("utf-8")).hexdigest()
    return f"{prefix}_{digest[:length]}"


def _clean(value: object) -> str:
    return " ".join(str(value or "").split()).strip()


def recipient_config_sha256(
    provider_id: str,
    model_id: str,
    endpoint_class: str,
    structure_mode: str,
    adapter_kind: str,
    base_url: str,
) -> str:
    """The configuration digest of ONE producing recipient.

    The SAME digest is computed by the synthesis owner when it pins the
    recipient and by the composition root when it resolves the provider
    for a request: a resolved configuration that differs from the
    confirmed one is a drift and it is refused.
    """

    return canonical_hash({
        "providerId": str(provider_id or ""),
        "modelId": str(model_id or ""),
        "endpointClass": str(endpoint_class or ""),
        "structureMode": str(structure_mode or ""),
        "adapterKind": str(adapter_kind or ""),
        "baseUrl": str(base_url or ""),
    })


def recipient_snapshot(provider: Any) -> dict[str, Any]:
    """The RECIPIENT identity of ONE producing adapter.

    It is the NON SECRET metadata of the pinned provider configuration.
    The credential itself never enters the snapshot, the lineage, the
    grant or any receipt.
    """

    config = getattr(provider, "provider", None) or {}
    base_url = str(config.get("baseUrl") or "")
    snapshot = {
        "providerId": str(config.get("id") or ""),
        "modelId": str(config.get("model") or ""),
        "endpointClass": str(getattr(provider, "_endpoint_class", "") or ""),
        "structureMode": str(getattr(provider, "_structure_mode", "") or ""),
        "endpointOrigin": recipient_origin(base_url),
    }
    snapshot["providerConfigSha256"] = recipient_config_sha256(
        snapshot["providerId"],
        snapshot["modelId"],
        snapshot["endpointClass"],
        snapshot["structureMode"],
        str(config.get("adapterKind") or ""),
        base_url,
    )
    return snapshot


def recipient_origin(base_url: str) -> str:
    """The ORIGIN of ONE endpoint base url.

    It is the ONLY projection of the endpoint that a recipient carries,
    and the metadata-only composition uses the SAME projection as the
    adapter that pinned the recipient.
    """

    origin = ""
    if "://" in base_url:
        scheme, _, rest = base_url.partition("://")
        host = rest.split("/", 1)[0].split("?", 1)[0].split("#", 1)[0]
        origin = f"{scheme}://{host}"
    return origin


def _sentences(text: str) -> list[str]:
    result: list[str] = []
    for value in _SENTENCE_SPLIT.split(_clean(text)):
        sentence = value.strip(" ，,。！？!?；;：:")
        if len(sentence) >= 4 and sentence not in result:
            result.append(sentence)
    return result


def _tokens(text: str) -> set[str]:
    normalized = re.sub(r"\s+", "", text.lower())
    chinese = "".join(re.findall(r"[\u4e00-\u9fff]", normalized))
    grams = {chinese[index:index + 2] for index in range(max(0, len(chinese) - 1))}
    return grams | set(_LATIN_TOKEN.findall(normalized))


def _jaccard(left: set[str], right: set[str]) -> float:
    union = left | right
    return len(left & right) / len(union) if union else 1.0


class MediaComprehensionService:
    """Builds an evidence-closed local preview or validated grounded projection."""

    def __init__(
        self,
        store: MediaTaskStore,
        private_evidence_root: str | Path,
        synthesis_provider_factory: Callable[[], MiniMaxGroundedSynthesisProvider] | None = None,
        input_authority: Any | None = None,
        storage_accountant: Any | None = None,
        synthesis_recipient_factory: Callable[[], dict[str, Any] | None] | None = None,
    ) -> None:
        self._store = store
        self._private_root = Path(private_evidence_root).resolve()
        self._synthesis_provider_factory = synthesis_provider_factory
        self._synthesis_recipient_factory = synthesis_recipient_factory
        # GC-B6AE-C (F1): the durable capacity owner. The published semantic
        # bytes are charged against the SAME persistent quota as the display
        # generations, so a semantic publication is never free.
        if storage_accountant is None:
            from ..display_representation.storage import DisplayStorageAccountant

            storage_accountant = DisplayStorageAccountant(self._private_root.parent)
        self._storage_accountant = storage_accountant
        # The ONE composition point that binds the input of a task to the
        # grounded chain. When no authority is injected, the service composes
        # the default one from the durable owners of the SAME Runtime: the
        # local-import binding and the task's dependency lease.
        self._input_authority = input_authority
        self._default_input_authority: Any | None = None

    def semantic_projection(self, task_id: str, expected_revision: int | None = None) -> dict[str, Any] | None:
        """The V2.1 ONLY semantic projection of a task.

        Preserve the immutable derivative's chapter identities without changing
        the legacy workspace projection or its outline identity formula.
        """

        head = self._store.head(task_id)
        if head is None or not head.get("semanticGenerationId"):
            return None
        projection = self.get(task_id, expected_revision)
        if not isinstance(projection, dict):
            return None
        if projection.get("schemaVersion") != "v3-media-workspace-comprehension-projection/v2":
            return None
        quality = dict(projection.get("quality") or {})
        if quality.get("mode") != "grounded_model":
            return None
        status = quality.get("status")
        if status not in {"complete", "limited"}:
            return None
        grounded = projection.get("grounded")
        if not isinstance(grounded, dict) or not grounded.get("brief"):
            return None
        authorization = dict(projection.get("authorization") or {})
        if authorization.get("groundedTextCloudStatus") != "granted":
            return None
        task = projection["task"]
        catalog = projection.get("evidenceCatalog") or []
        if (task.get("taskId") != task_id or not catalog
                or any(item.get("taskId") != task_id for item in catalog)
                or catalog != sorted(catalog, key=lambda item: (
                    item["timestampStartMs"], item["timestampEndMs"], item["evidenceId"]))):
            return None
        evidence_sha256 = canonical_hash([
            {key: item[key] for key in ("evidenceId", "contentSha256", "timestampStartMs", "timestampEndMs")}
            for item in catalog
        ])
        derivative = self._load_grounded_v2_1(task_id, task["taskRevision"], evidence_sha256)
        if derivative is None or derivative["binding"].get("sourceIdentity") != task["sourceIdentity"]:
            return None
        source_chapters = derivative.get("chapters")
        outline = dict(projection["outline"])
        chapters = outline.get("chapters")
        if (not isinstance(source_chapters, list) or not source_chapters
                or not isinstance(chapters, list) or len(chapters) != len(source_chapters)):
            return None
        ids = [chapter.get("chapterId") for chapter in source_chapters]
        if (any(not isinstance(value, str) or not re.fullmatch(r"chapter_[a-f0-9]{16}", value) for value in ids)
                or len(set(ids)) != len(ids)
                or any(chapter.get("order") != index for index, chapter in enumerate(source_chapters))):
            return None
        result = {
            "summary": derivative["brief"]["text"],
            "chapters": [{**chapter, "keyPoints": [chapter["thesis"]], "evidenceNote": ""}
                         for chapter in source_chapters],
        }
        expected_chapters = self._synthesized_chapters(task_id, task["taskRevision"], catalog, result)
        outline_id = _stable_id(
            "outline", task_id, task["taskRevision"], "grounded-v2", evidence_sha256,
            canonical_hash(result), "structured", length=32,
        )
        if (chapters != expected_chapters or task.get("outlineId") != outline_id
                or outline.get("outlineId") != outline_id
                or outline.get("taskId") != task_id or outline.get("taskRevision") != task["taskRevision"]
                or outline.get("summary") != derivative["brief"]["text"]
                or outline.get("contentSha256") != canonical_hash({
                    key: value for key, value in outline.items() if key != "contentSha256"})
                or any(grounded.get(key) != derivative.get(key) for key in ("brief", "claims", "regions"))
                or quality.get("status") != derivative["quality"]["status"]
                or quality.get("failureCodes") != derivative["quality"]["failureCodes"]
                or any(authorization.get(key) != derivative["receipt"][key]
                       for key in ("providerId", "modelId", "outboundDerivedTextSha256"))):
            return None
        nodes = projection["mindmap"].get("nodes") or []
        if not nodes or nodes[0].get("kind") != "root" or not isinstance(nodes[0].get("label"), str):
            return None
        title = nodes[0]["label"]
        if (outline.get("title") != title[:240]
                or projection["timeline"] != self._timeline(outline_id, chapters, catalog)
                or projection["mindmap"] != self._mindmap(outline_id, task_id, title, chapters)):
            return None
        # Only IDs change here; semantic text, windows and evidence stay exact.
        chapters = [{**chapter, "chapterId": source["chapterId"]}
                    for chapter, source in zip(chapters, source_chapters)]
        outline["chapters"] = chapters
        outline.pop("contentSha256")
        outline["contentSha256"] = canonical_hash(outline)
        timeline = self._timeline(outline_id, chapters, catalog)
        mindmap = self._mindmap(outline_id, task_id, title, chapters)
        if self._store.head(task_id) != head:
            return None
        # The style fields of the semantic projection are always null: the
        # style risk belongs to the workspace projection, not to the
        # semantic product.
        quality["style"] = None
        quality["styleRisk"] = None
        return {
            "schemaVersion": "navia-semantic-projection/v1",
            "task": dict(projection["task"]),
            "authorization": {
                "groundedTextCloudStatus": authorization.get("groundedTextCloudStatus"),
                "providerId": authorization.get("providerId"),
                "modelId": authorization.get("modelId"),
                "outboundDerivedTextSha256": authorization.get("outboundDerivedTextSha256"),
                "rawMediaUploadCount": int(authorization.get("rawMediaUploadCount") or 0),
            },
            "quality": quality,
            "grounded": {
                "brief": dict(grounded["brief"]),
                "claims": [dict(item) for item in grounded.get("claims") or []],
                "regions": [dict(item) for item in grounded.get("regions") or []],
            },
            "evidenceCatalog": [dict(item) for item in projection.get("evidenceCatalog") or []],
            "outline": outline,
            "timeline": timeline,
            "mindmap": mindmap,
        }

    def served_semantic_snapshot(self, task_id: str, generation_id: str) -> dict[str, Any] | None:
        """The SERVED snapshot of ONE NAMED immutable semantic generation.

        The ordered catalog rows and the V2.1 derivative are verified
        against the NAMED immutable semantic row: a projection that does
        not reproduce THAT row is not the served snapshot of that
        generation, and the reader is told so instead of being handed a
        separately current projection.
        """

        record = self._store.semantic_generation(task_id, generation_id)
        if record is None:
            return None
        projection = self.semantic_projection(task_id)
        if not isinstance(projection, dict):
            return None
        catalog = projection.get("evidenceCatalog") or []
        if not catalog:
            return None
        evidence_sha256 = canonical_hash([
            {key: item[key] for key in ("evidenceId", "contentSha256", "timestampStartMs", "timestampEndMs")}
            for item in catalog
        ])
        if evidence_sha256 != str(record["evidenceCatalogSha256"]):
            return None
        derivative = self._load_grounded_v2_1(
            task_id, int(record["taskRevision"]), evidence_sha256
        )
        if derivative is None:
            return None
        task = projection.get("task") or {}
        duration_ms = int(task.get("mediaDurationMs") or 0)
        if duration_ms <= 0:
            return None
        return {
            "generationId": str(generation_id),
            "taskRevision": int(record["taskRevision"]),
            "evidenceCatalogSha256": evidence_sha256,
            "derivativeSha256": str(record["derivativeSha256"]),
            "catalog": catalog,
            "durationMs": duration_ms,
            "sourceIdentity": str(task.get("sourceIdentity") or ""),
        }

    def get(self, task_id: str, expected_revision: int | None = None) -> dict[str, Any]:
        task = self._store.get(task_id)
        if expected_revision is not None and task["revision"] != expected_revision:
            raise MediaTaskStoreError("TASK_REVISION_CONFLICT", "Task revision changed.", status=409)
        bundle = task.get("projections")
        if task["state"] not in {"ready", "degraded"} or not isinstance(bundle, dict) or not bundle.get("outline"):
            raise MediaTaskStoreError("V351_TASK_NOT_READY", "Workspace comprehension requires a published media task.", status=409)
        catalog = bundle.get("evidenceCatalog")
        if not isinstance(catalog, list) or not catalog:
            raise MediaTaskStoreError("V351_EVIDENCE_REQUIRED", "Workspace comprehension requires evidence.", status=409)
        evidence = [self._evidence_with_text(item) for item in catalog]
        ordered = sorted(evidence, key=lambda item: (item["timestampStartMs"], item["timestampEndMs"], item["evidenceId"]))
        duration_ms = max(item["timestampEndMs"] for item in ordered)
        evidence_sha256 = canonical_hash([
            {key: item[key] for key in ("evidenceId", "contentSha256", "timestampStartMs", "timestampEndMs")}
            for item in ordered
        ])
        semantic_head = self._store.head(task_id)
        has_semantic_head = bool(semantic_head and semantic_head.get("semanticGenerationId"))
        grounded_v2 = self._load_grounded_v2_1(task_id, task["revision"], evidence_sha256)
        if grounded_v2 is None and not has_semantic_head:
            grounded_v2 = self._load_grounded_v2(task_id, task["revision"], evidence_sha256)
        synthesis = (
            self._load_synthesis(task_id, task["revision"], evidence_sha256)
            if grounded_v2 is None and not has_semantic_head else None
        )
        grounded_result = None
        if grounded_v2 is not None:
            grounded_result = {
                "summary": grounded_v2["brief"]["text"],
                "chapters": [{
                    **chapter,
                    "keyPoints": [chapter["thesis"]],
                    "evidenceNote": "",
                } for chapter in grounded_v2["chapters"]],
            }
        projection_result = grounded_result or (synthesis["result"] if synthesis else None)
        chapters = (
            self._synthesized_chapters(task_id, task["revision"], ordered, projection_result)
            if projection_result else self._chapters(task_id, task["revision"], ordered, duration_ms)
        )
        outline_id = _stable_id(
            "outline", task_id, task["revision"], "grounded-v2" if grounded_v2 else ("comprehension-v2" if synthesis else "comprehension-v1"),
            evidence_sha256,
            canonical_hash(projection_result) if projection_result else "local",
            synthesis.get("style", "structured") if synthesis else ("structured" if grounded_v2 else "local"),
            length=32,
        )
        title = _clean(bundle["outline"].get("title")) or task["sourceIdentity"].split(":")[2]
        outline = {
            "outlineId": outline_id,
            "taskId": task_id,
            "taskRevision": task["revision"],
            "title": title[:240],
            "summary": projection_result["summary"] if projection_result else " ".join(chapter["thesis"] for chapter in chapters)[:4000],
            "chapters": chapters,
        }
        outline["contentSha256"] = canonical_hash(outline)
        timeline = self._timeline(outline_id, chapters, ordered)
        mindmap = self._mindmap(outline_id, task_id, title, chapters)
        public_catalog = [
            {
                **{key: item[key] for key in (
                    "evidenceId", "taskId", "kind", "timestampStartMs", "timestampEndMs",
                    "contentSha256", "relativeArtifactRef",
                )},
                "thumbnailAvailable": bool(item.get("thumbnailRelativeRef")),
                "excerpt": item["text"][:280],
            }
            for item in ordered
        ]
        return {
            "schemaVersion": "v3-media-workspace-comprehension-projection/v2" if projection_result else "v3-media-workspace-comprehension-projection/v1",
            "task": {
                "taskId": task_id,
                "taskRevision": task["revision"],
                "sourceIdentity": task["sourceIdentity"],
                "mediaDurationMs": duration_ms,
                "outlineId": outline_id,
            },
            "authorization": {
                "groundedTextCloudStatus": "granted" if projection_result else "disabled",
                "providerId": (grounded_v2 or synthesis)["receipt"]["providerId"] if projection_result else None,
                "modelId": (grounded_v2 or synthesis)["receipt"]["modelId"] if projection_result else None,
                "outboundDerivedTextSha256": (grounded_v2 or synthesis)["receipt"]["outboundDerivedTextSha256"] if projection_result else None,
                "rawMediaUploadCount": 0,
            },
            "quality": {
                "mode": "grounded_model" if projection_result else "local_extract_only",
                "humanQualityReviewRequired": True,
                "warning": (
                    "当前结果证据覆盖受限，不能标记为完整视频理解。"
                    if grounded_v2 and grounded_v2["quality"]["status"] == "limited"
                    else (None if projection_result else "当前为本地提取预览，不能代表完整视频理解。")
                ),
                "style": synthesis.get("style") if synthesis else None,
                "styleRisk": synthesis.get("styleRisk") if synthesis else None,
                "status": grounded_v2["quality"]["status"] if grounded_v2 else None,
                "failureCodes": grounded_v2["quality"]["failureCodes"] if grounded_v2 else [],
            },
            "grounded": ({
                "brief": grounded_v2["brief"],
                "claims": grounded_v2["claims"],
                "regions": grounded_v2["regions"],
            } if grounded_v2 else None),
            "evidenceCatalog": public_catalog,
            "outline": outline,
            "timeline": timeline,
            "mindmap": mindmap,
        }

    def _write_stage_b_diagnostic(
        self,
        *,
        task_id: str,
        stage: str,
        failure_code: str,
        candidate: Any,
        evidence: list[dict[str, Any]],
        provider: Any = None,
    ) -> None:
        """Write the PRIVATE redacted diagnostic of a failed validation stage.

        It is an internal record: it never changes a public endpoint, a public
        schema or a public error envelope, and it never contains a Provider
        response, a transcript, an evidence text, a title, a Cookie, a key, a
        private path, raw media or an evidence id.
        """
        from .diagnostics import (
            DIAGNOSTIC_SET_SCHEMA_VERSION,
            build_stage_b_diagnostic,
        )

        try:
            stages: list[dict[str, Any]] = []
            for entry in getattr(provider, "stage_b_diagnostics", []) or []:
                if isinstance(entry, dict):
                    stages.append(entry)
            stages.append(build_stage_b_diagnostic(
                stage=stage,
                failure_code=failure_code,
                candidate=candidate,
                evidence=evidence,
                final_outcome="fail_closed",
                provider_outbound_http_attempts=self._provider_outbound_attempts(provider),
                provider_transport=self._provider_transport(provider),
            ))
            payload = {
                "schemaVersion": DIAGNOSTIC_SET_SCHEMA_VERSION,
                "taskId": task_id,
                "stages": stages,
            }
        except Exception:  # noqa: BLE001 - a diagnostic is a record, never a gate
            # The collection of the ACTUAL facts must never change the
            # failure the caller sees: a defect in the private diagnostic
            # is never a new refusal and never a masked one.
            logger.warning(
                "V3510B_DIAGNOSTIC_BUILD_FAILED taskId=%s stage=%s", task_id, stage,
            )
            return
        try:
            directory = self._private_root / "diagnostics" / task_id
            directory.mkdir(parents=True, exist_ok=True, mode=0o700)
            target = directory / "stage-b-diagnostic.json"
            # The stages of the EARLIER routes of THIS task are RETAINED:
            # the initial, the repair and the terminal facts of one task
            # are one trail and the last write never erases the earlier
            # ones.  A record of another task or of another private
            # profile is never merged.
            retained = self._retained_stages(target, task_id)
            known = {
                json.dumps(stage, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
                for stage in payload["stages"]
            }
            payload["stages"] = [
                stage for stage in retained
                if json.dumps(stage, ensure_ascii=False, sort_keys=True, separators=(",", ":")) not in known
            ] + payload["stages"]
            temporary = target.with_name(target.name + ".tmp")
            temporary.write_bytes(
                json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
            )
            try:
                temporary.chmod(0o600)
            except OSError:
                pass
            temporary.replace(target)
        except OSError:
            # The diagnostic is a record, never a gate: a failed write must not
            # change the failure the caller sees.
            logger.warning("V3510B_DIAGNOSTIC_WRITE_FAILED taskId=%s stage=%s", task_id, stage)

    @staticmethod
    def _retained_stages(target: Any, task_id: str) -> list[dict[str, Any]]:
        """The stages of the CURRENT private set of THIS task, if any.

        The ONE owner of the private chapter diagnostic decides whether
        the previous record is admissible: a missing, an unreadable, a
        foreign, a malformed, a mixed or an HISTORICAL record is refused
        WHOLESALE.  It is never repaired, never partially retained and
        never merged into the next record, and the newly collected
        diagnostic is never lost because of it.
        """

        from .diagnostics import chapter_diagnostic_set_is_admissible

        try:
            parsed = json.loads(Path(target).read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return []
        if not isinstance(parsed, dict) or parsed.get("taskId") != task_id:
            return []
        if not chapter_diagnostic_set_is_admissible(parsed):
            logger.warning(
                "V3510B_DIAGNOSTIC_HISTORY_REFUSED taskId=%s", task_id,
            )
            return []
        return [dict(stage) for stage in parsed["stages"]]

    @staticmethod
    def _provider_outbound_attempts(provider: Any) -> int | None:
        """The ACTUAL number of outbound Provider HTTP attempts.

        It is owned by the production adapter and it is a COUNT only: no
        response text, no prompt, no evidence id, no path and no secret.
        """
        value = getattr(provider, "provider_outbound_http_attempts", None)
        if isinstance(value, int) and not isinstance(value, bool) and value >= 0:
            return value
        return None

    @staticmethod
    def _provider_transport(provider: Any) -> dict[str, Any]:
        """The ACTUAL Provider transport facts of the CURRENT adapter.

        The count is KNOWN only when the adapter instrumented its own HTTP
        boundary AND its own observations account for EVERY attempt the
        adapter reports.  The task-scoped attempts that a PREVIOUS adapter
        instance already made were never observed: the count stays UNKNOWN,
        the missing attempts are never invented and an UNKNOWN count is
        never a zero physical request count.
        """

        from .diagnostics import (
            build_provider_transport,
        )

        observations = getattr(provider, "provider_transport_observations", None)
        if not isinstance(observations, dict):
            return build_provider_transport(attempt_count_known=False)
        known = observations.get("attemptCountKnown")
        attempts = observations.get("attempts")
        if type(known) is not bool or not known or not isinstance(attempts, list):
            return build_provider_transport(attempt_count_known=False)
        records = [attempt for attempt in attempts if isinstance(attempt, dict)]
        total = MediaComprehensionService._provider_outbound_attempts(provider)
        if not (
            isinstance(total, int)
            and not isinstance(total, bool)
            and total == len(records)
        ):
            # The observations of THIS instance do not account for EVERY
            # attempt the adapter reports.  The count stays UNKNOWN: the
            # missing attempts are NEVER padded with invented records and
            # a task baseline is never a per-adapter proof.
            return build_provider_transport(attempt_count_known=False)
        return build_provider_transport(attempt_count_known=True, attempts=records)

    @staticmethod
    def _provider_current_receipt(provider: Any) -> GroundedSynthesisReceipt | None:
        """Return the adapter's current receipt without inventing a count."""
        snapshot = getattr(provider, "current_grounded_receipt", None)
        if not callable(snapshot):
            return None
        try:
            value = snapshot()
        except Exception:  # pragma: no cover - an optional diagnostic surface
            return None
        return value if isinstance(value, GroundedSynthesisReceipt) else None

    @staticmethod
    def _provider_receipt_extras(provider: Any) -> dict[str, Any]:
        """The Provider's receipt extras, read AFTER its request."""
        extras = getattr(provider, "b5_provider_receipt_extras", None)
        if callable(extras):
            try:
                extras = extras()
            except Exception:  # noqa: BLE001 - the extras are a record, not a gate
                extras = {}
        return extras if isinstance(extras, dict) else {}

    def _default_authority(self) -> Any:
        """The default input authority, composed from the durable owners.

        It is composed once per service and reads only the durable owners. It
        carries NO dependency-generation resolver, so a LOCAL input can never
        be verified against a CURRENT generation here and the local route is
        refused before the Provider. The production composition in
        `navia_runtime/app.py` injects the manager-owned resolver.
        """
        if self._default_input_authority is None:
            from ..input_authority import MediaInputAuthority

            self._default_input_authority = MediaInputAuthority.for_task_store(self._store)
        return self._default_input_authority

    def _require_current_input(self, task_id: str, expected_revision: int) -> None:
        """Refuse a task whose input is not the CURRENT task's own input.

        The refusal happens BEFORE any Provider is asked and again before the
        publication, so a stale or foreign asset can never reach a Provider
        and can never be published.
        """
        authority = self._input_authority
        if authority is None:
            authority = self._default_authority()
        try:
            authority.require_current_input(
                task_id, expected_revision=expected_revision
            )
        except ValueError as error:
            code = str(error)
            if code in _INPUT_REFUSAL_CODES:
                raise MediaTaskStoreError(
                    code, _INPUT_REFUSAL_MESSAGES[code], status=409,
                ) from error
            raise MediaTaskStoreError(
                "V3_MEDIA_TRANSCRIPT_SOURCE_MISMATCH",
                "The media input does not belong to this task under this identity.",
                status=409,
            ) from error

    def _recipient_snapshot(self, provider: Any) -> dict[str, Any]:
        """The RECIPIENT identity of ONE producing adapter.

        It is the NON SECRET metadata of the pinned provider
        configuration.  The credential itself never enters the snapshot,
        the lineage, the grant or any receipt.
        """

        return recipient_snapshot(provider)

    def _close_synthesis_intents(
        self,
        task_id: str,
        lineage: Any,
        *,
        phase: str,
        receipt_json: str | None = None,
        intent_ids: list[str] | None = None,
    ) -> None:
        """Close the OWNED send intents of ONE synthesis invocation.

        A HEALTHY synthesis closes its OWN intents as terminal; an
        UNPROVEN finality closes them as uncertain and it never claims a
        clean exit.  A closing failure leaves the intent open and the
        recovery reconciles it as uncertain.

        The scope is EXACT: only the intents that THIS invocation
        admitted are closed.  Another active owner of the SAME lineage,
        for example the concept send of the same task, keeps its own
        intent, its own phase and its own receipt.
        """

        if lineage is None:
            return
        lineage_id = str(lineage["lineageId"])
        for intent_id in list(intent_ids or []):
            intent = self._store.send_intent(intent_id)
            if intent is None:
                continue
            if str(intent.get("taskId") or "") != str(task_id):
                continue
            if str(intent.get("lineageId") or "") != lineage_id:
                continue
            try:
                self._store.close_send_intent(
                    intent_id, phase=phase, receipt_json=receipt_json
                )
            except MediaTaskStoreError:
                pass

    def _synthesis_recipient(self) -> dict[str, str] | None:
        """Discovery uses only verified metadata, never the credential-bearing adapter."""
        if self._synthesis_recipient_factory is None or self._synthesis_provider_factory is None:
            return None
        try:
            recipient = self._synthesis_recipient_factory()
        except MediaTaskStoreError:
            return None
        if not isinstance(recipient, dict):
            return None
        keys = ("providerId", "modelId", "providerConfigSha256")
        if not all(isinstance(recipient.get(key), str) and recipient[key].strip() for key in keys):
            return None
        if not re.fullmatch(r"[a-f0-9]{64}", recipient["providerConfigSha256"]):
            return None
        return {key: recipient[key] for key in keys}

    @contextmanager
    def _synthesis_slot(self, task_id: str, revision: int, *, claim: bool):
        # Separate from the outbound journal lock: its observer runs inside this section.
        # A nonempty slot survives process death; flock alone identifies a live owner.
        flags = os.O_RDWR | os.O_CREAT if claim else os.O_RDONLY
        try:
            path = self._semantic_owned_path(f"diagnostics/{task_id}/synthesis-{revision}.claim")
            if claim:
                path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
            fd = os.open(path, flags | os.O_NOFOLLOW | os.O_NONBLOCK, 0o600)
        except OSError as error:
            if claim or not isinstance(error, FileNotFoundError):
                raise MediaTaskStoreError("V3510B_CONSENT_REQUIRED", "无法核实任务的生成记录。", status=409) from error
            yield None
            return
        try:
            info = os.fstat(fd)
            if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1 or info.st_uid != os.getuid():
                raise MediaTaskStoreError("V3510B_CONSENT_REQUIRED", "无法核实任务的生成记录。", status=409)
            try:
                fcntl.flock(fd, (fcntl.LOCK_EX if claim else fcntl.LOCK_SH) | fcntl.LOCK_NB)
            except BlockingIOError:
                if claim:
                    raise MediaTaskStoreError("V3510B_TASK_REVISION_CONFLICT", "当前任务正在生成理解结果。", status=409)
                yield "pending"
                return
            yield fd
        finally:
            os.close(fd)

    def _synthesis_state(self, task_id: str, projection: dict[str, Any], slot: int | None) -> str:
        if projection["quality"]["mode"] == "grounded_model":
            return "published"
        # Include work predating automatic synthesis, and never treat a missing
        # derivative for an existing semantic head as permission to send again.
        if (slot is not None and os.fstat(slot).st_size) or (self._store.head(task_id) or {}).get("semanticGenerationId"):
            return "blocked"
        journal = ProviderAttemptJournal(self._private_root, task_id).state()
        lineage = self._store.budget_lineage(task_id)
        if journal.is_invalid or journal.count or (lineage and (
            lineage["state"] == "blocked" or lineage.get("recipient") or
            (journal.is_absent and lineage["state"] != "virgin")
        )):
            return "blocked"
        return "eligible"

    def synthesis_status(self, task_id: str, expected_revision: int) -> dict[str, Any]:
        self._store.require_current_authority(task_id)
        self._require_current_input(task_id, expected_revision)
        with self._synthesis_slot(task_id, expected_revision, claim=False) as slot:
            if slot == "pending":
                return {"state": "pending", "recipient": None}
            state = self._synthesis_state(task_id, self.get(task_id, expected_revision), slot)
            if state in ("blocked", "published"):
                journal = ProviderAttemptJournal(self._private_root, task_id).state()
                if not journal.is_invalid and journal.count == PROVIDER_ATTEMPT_JOURNAL_MAX_RECORDS:
                    return {"state": state, "recipient": None, "budgetExhausted": True}
            recipient = self._synthesis_recipient() if state == "eligible" else None
            if state == "eligible" and not recipient:
                state = "unavailable"
            return {"state": state, "recipient": recipient}

    def synthesize(
        self, task_id: str, expected_revision: int, consent: bool, style: str = "structured",
        *, automatic: bool = False, provider_config_sha256: str | None = None, first_only: bool = False,
    ) -> dict[str, Any]:
        self._store.require_current_authority(task_id)
        # G1: the input must be the current task's own input BEFORE any
        # Provider is asked.
        self._require_current_input(task_id, expected_revision)
        if consent is not True:
            raise MediaTaskStoreError(
                "V3510B_CONSENT_REQUIRED",
                "发送派生字幕与画面描述前需要本次任务授权。",
                status=403,
            )
        if not automatic and self._synthesis_provider_factory is None:
            raise MediaTaskStoreError("V352_SYNTHESIS_PROVIDER_MISSING", "没有可用的高质量理解模型。", status=409)
        if type(expected_revision) is not int or type(automatic) is not bool or (
            automatic and (style != "structured" or not isinstance(provider_config_sha256, str)
                           or not re.fullmatch(r"[a-f0-9]{64}", provider_config_sha256))
        ) or (not automatic and provider_config_sha256 is not None):
            raise MediaTaskStoreError("V3510B_CONSENT_REQUIRED", "请确认本次结构化理解的接收方。", status=403)
        with self._synthesis_slot(task_id, expected_revision, claim=True) as slot:
            recipient = None
            if first_only and (self.get(task_id, expected_revision).get("quality") or {}).get("mode") == "grounded_model":
                raise MediaTaskStoreError("V3510B_TASK_REVISION_CONFLICT", "其他窗口已生成理解，请刷新查看。", status=409)
            if automatic:
                projection = self.get(task_id, expected_revision)
                state = self._synthesis_state(task_id, projection, slot)
                if state == "published":
                    raise MediaTaskStoreError("V3510B_TASK_REVISION_CONFLICT", "理解结果已发布，请重新读取。", status=409)
                if state != "eligible":
                    raise MediaTaskStoreError("V3510B_CONSENT_REQUIRED", "已尝试生成，请检查结果后手动确认。", status=409)
                recipient = self._synthesis_recipient()
                if not recipient or recipient["providerConfigSha256"] != provider_config_sha256:
                    raise MediaTaskStoreError("V3510B_CONSENT_REQUIRED", "理解模型配置已变化，请重新授权。", status=403)
            return self._synthesize_owned(task_id, expected_revision, style, slot, recipient)

    def _synthesize_owned(
        self, task_id: str, expected_revision: int, style: str, slot: int, recipient_binding: dict[str, str] | None,
    ) -> dict[str, Any]:
        style_risk = synthesis_style(style)
        task = self._store.get(task_id)
        if task["revision"] != expected_revision:
            raise MediaTaskStoreError("V3510B_TASK_REVISION_CONFLICT", "Task revision changed.", status=409)
        bundle = task.get("projections")
        if task["state"] not in {"ready", "degraded"} or not isinstance(bundle, dict):
            raise MediaTaskStoreError("V351_TASK_NOT_READY", "Workspace comprehension requires a published media task.", status=409)
        evidence = [self._evidence_with_text(item) for item in bundle.get("evidenceCatalog", [])]
        ordered = sorted(evidence, key=lambda item: (item["timestampStartMs"], item["timestampEndMs"], item["evidenceId"]))
        if not ordered:
            raise MediaTaskStoreError("V351_EVIDENCE_REQUIRED", "Workspace comprehension requires evidence.", status=409)
        evidence_sha256 = canonical_hash([
            {key: item[key] for key in ("evidenceId", "contentSha256", "timestampStartMs", "timestampEndMs")}
            for item in ordered
        ])
        title = _clean(bundle.get("outline", {}).get("title")) or task["sourceIdentity"].split(":")[2]
        outbound = [{
            "evidenceId": item["evidenceId"],
            "kind": item["kind"],
            "timestampStartMs": item["timestampStartMs"],
            "timestampEndMs": item["timestampEndMs"],
            "text": item["text"],
        } for item in ordered]
        # Persist before provider resolution. Neither a lost reply nor a failed publication
        # authorizes an automatic replay. Manual regeneration remains explicit.
        try:
            if not os.fstat(slot).st_size:
                if os.write(slot, b"1") != 1:
                    raise OSError("Incomplete synthesis claim")
                os.fsync(slot)
                self._semantic_sync_directory(ProviderAttemptJournal(self._private_root, task_id).directory)
        except OSError as error:
            raise MediaTaskStoreError("V3510B_CONSENT_REQUIRED", "无法保存任务的生成记录。", status=409) from error
        provider = self._synthesis_provider_factory()
        if recipient_binding is not None:
            resolved = self._recipient_snapshot(provider)
            if (not resolved["endpointOrigin"].startswith("https://") or "@" in resolved["endpointOrigin"]
                    or any(resolved[key] != value for key, value in recipient_binding.items())):
                raise MediaTaskStoreError("V3510B_CONSENT_REQUIRED", "实际接收方与授权不一致，请重新确认。", status=403)
        # The intents of THIS invocation: the completion closes exactly
        # them and never another owner of the same lineage.
        owned_intent_ids: list[str] = []
        # GC-B6Q: the DURABLE outbound attempt journal of THIS task. It is
        # created BEFORE the first send, so a Runtime that dies before any
        # send still proves ZERO, and an attempt that was sent and whose
        # response was lost is still counted. The binding is INTERNAL: it
        # never changes a public endpoint, a public schema or a response.
        attempt_journal = ProviderAttemptJournal(self._private_root, task_id)
        lineage = self._store.budget_lineage(task_id)
        if lineage is not None:
            # GC-C3 (V6): the trusted lineage path.  The ledger is
            # initialized ONLY for a provably VIRGIN lineage, the FIRST
            # producing recipient is committed BEFORE the first append and
            # every append runs through the PINNED descriptor of the
            # continuity marker.  EVERY actual send gets its OWN prepared
            # and committed intent: one reused intent would overwrite the
            # sequence of the previous send.
            root_sha256 = hashlib.sha256(str(self._private_root).encode("utf-8")).hexdigest()
            if str(lineage.get("state") or "") == "virgin":
                if attempt_journal.read_continuity() is not None or attempt_journal.path.exists():
                    raise MediaTaskStoreError(
                        "V352_SYNTHESIS_RESPONSE_INVALID",
                        "The virgin lineage already carries a durable ledger.",
                        status=502,
                    )
                # The virgin initialization is OWNED by the store: the store
                # transaction is opened FIRST and the journal lock is taken
                # INSIDE it, so the marker, the empty ledger, the ready
                # checkpoint and the initialized state commit together.
                def _initialize_lineage() -> None:
                    attempt_journal.initialize_continuity(
                        task_id=task_id,
                        lineage_id=str(lineage["lineageId"]),
                        root_sha256=root_sha256,
                    )

                self._store.initialize_budget_lineage(
                    task_id,
                    str(lineage["lineageId"]),
                    initializer=_initialize_lineage,
                )
            pin = attempt_journal.continuity_pin(
                task_id=task_id,
                lineage_id=str(lineage["lineageId"]),
                root_sha256=root_sha256,
            )
            # The committed intent WITNESS and the durable ledger count
            # must agree before the next send is admitted: a ledger that
            # moved without its committed witness is an integrity failure.
            witness = self._store.last_committed_intent(task_id, str(lineage["lineageId"]))
            witnessed_count = int(witness.get("admittedSequence") or 0) if witness else 0
            if int(pin["count"]) != witnessed_count:
                raise MediaTaskStoreError(
                    "V352_SYNTHESIS_RESPONSE_INVALID",
                    "The durable ledger and its committed witness disagree.",
                    status=502,
                )
            # The marker and the committed witness must name the SAME last
            # admitted intent: a ledger that moved without its witness is
            # an integrity failure and the send is refused.
            witness_intent_id = str((witness or {}).get("intentId") or "")
            if str(pin.get("lastIntentId") or "") != witness_intent_id:
                raise MediaTaskStoreError(
                    "V352_SYNTHESIS_RESPONSE_INVALID",
                    "The durable ledger and its committed witness disagree.",
                    status=502,
                )
            recipient = self._recipient_snapshot(provider)
            if not (
                recipient["endpointOrigin"].startswith("https://")
                and "@" not in recipient["endpointOrigin"]
            ):
                # An UNUSABLE identity never sends through a trusted
                # lineage: the send refuses instead of pinning nothing.
                raise MediaTaskStoreError(
                    "V352_SYNTHESIS_RESPONSE_INVALID",
                    "The producing recipient is not a usable HTTPS origin.",
                    status=502,
                )
            # The FIRST producing recipient is committed BEFORE the first
            # append of this lineage.
            self._store.commit_budget_recipient(
                task_id, str(lineage["lineageId"]), recipient
            )

            def _append_synthesis(observed_request_sha256: str | None = None) -> int:
                # ONE prepared and committed intent per ACTUAL send, and
                # the intent is bound to the BYTES that are about to be
                # sent.
                if not observed_request_sha256:
                    # The REAL request bytes are the ONLY binding of the
                    # admitted intent: a digest that the observer did not
                    # report is never guessed from a payload that
                    # resembles the sent one.
                    raise MediaTaskStoreError(
                        "V352_SYNTHESIS_RESPONSE_INVALID",
                        "The outbound attempt was not observed before the send.",
                        status=502,
                    )
                request_sha256 = str(observed_request_sha256)
                intent = self._store.create_send_intent(
                    task_id=task_id,
                    lineage_id=str(lineage["lineageId"]),
                    purpose="synthesis",
                    operation_id=None,
                    recipient_sha256=str(recipient["providerConfigSha256"]),
                    request_sha256=request_sha256,
                    owner_pid=os.getpid(),
                    owner_start=process_start_token(os.getpid()),
                )
                owned_intent_ids.append(str(intent["intentId"]))

                def _journal_append(
                    witness_intent_id: str | None = None,
                    expected_sequence: int | None = None,
                ) -> int:
                    return attempt_journal.continuity_append(
                        pin,
                        str(intent["intentId"]),
                        expected_previous_intent_id=witness_intent_id,
                        expected_sequence=expected_sequence,
                    )

                self._store.admit_send(
                    str(intent["intentId"]),
                    append=_journal_append,
                    fences={
                        "ownerPid": os.getpid(),
                        "ownerStart": process_start_token(os.getpid()),
                        "lineageId": str(lineage["lineageId"]),
                        "recipientSha256": str(recipient["providerConfigSha256"]),
                        "requestSha256": request_sha256,
                    },
                )
                return int(intent.get("admittedSequence") or 0)

            if not bind_attempt_observer(provider, _append_synthesis, int(pin["count"])):
                # The adapter that cannot carry the durable observer never
                # sends: the binding failure is never ignored.
                raise MediaTaskStoreError(
                    "V352_SYNTHESIS_RESPONSE_INVALID",
                    "The durable outbound attempt observer is not accepted.",
                    status=502,
                )
        else:
            # The LEGACY path: a task without a trusted lineage keeps its
            # valid existing journal and its cap, but it never creates a
            # missing ledger, it never gains a graph budget and it never
            # sends without the durable observer.
            attempt_state = attempt_journal.state()
            if attempt_state.state == JOURNAL_STATE_INVALID:
                # An INVALID existing journal is TERMINAL: it is never treated as
                # absent and it is never replaced by a reported count.
                raise MediaTaskStoreError(
                    "V352_SYNTHESIS_RESPONSE_INVALID",
                    "The durable outbound attempt journal is invalid.",
                    status=502,
                )
            if attempt_state.is_absent:
                # A MISSING ledger is NOT zero: the accounting of this task
                # is unattributed, and it refuses instead of being created
                # and counted as a fresh allowance.
                raise MediaTaskStoreError(
                    "V352_SYNTHESIS_RESPONSE_INVALID",
                    "The durable outbound attempt journal is missing.",
                    status=502,
                )
            attempt_baseline = attempt_state.count or 0
            if not bind_attempt_observer(provider, attempt_journal.observer(), attempt_baseline):
                # The adapter that cannot carry the durable observer never
                # sends: the binding failure is never ignored.
                raise MediaTaskStoreError(
                    "V352_SYNTHESIS_RESPONSE_INVALID",
                    "The durable outbound attempt observer is not accepted.",
                    status=502,
                )
        # The Provider's receipt extras (attempt id, request/response digests,
        # latency, finish reason) are a record of the request that ALREADY
        # HAPPENED. They are therefore read AFTER the request, never before it:
        # reading them before would publish an empty attemptId and empty
        # digests, and the published V2.1 derivative would not satisfy the
        # frozen schema.
        provider_receipt_extras = {}
        if hasattr(provider, "synthesize_v2"):
            try:
                from ..reading_metrics import span
                with span(task_id, "structured"):
                    candidate, receipt = provider.synthesize_v2(title=title, evidence=outbound, style=style)
            except MediaTaskStoreError as error:
                # The adapter refused. The INTERNAL diagnostic records the
                # ACTUAL number of outbound Provider HTTP attempts, so the
                # runner never has to guess one attempt per endpoint call.
                self._close_synthesis_intents(
                    task_id,
                    lineage,
                    phase="uncertain",
                    intent_ids=owned_intent_ids,
                )
                self._write_stage_b_diagnostic(
                    task_id=task_id,
                    stage="provider_attempt",
                    failure_code=error.code,
                    candidate=None,
                    evidence=ordered,
                    provider=provider,
                )
                if error.code == "V352_SYNTHESIS_TIMEOUT":
                    raise MediaTaskStoreError("V3510B_PROVIDER_TIMEOUT", str(error), status=error.status) from error
                if error.code == "V352_SYNTHESIS_PROVIDER_UNAVAILABLE":
                    raise MediaTaskStoreError("V3510B_PROVIDER_UNAVAILABLE", str(error), status=error.status) from error
                if error.code == "V352_SYNTHESIS_CREDENTIAL_REGION_MISMATCH":
                    raise MediaTaskStoreError("V3510B_PROVIDER_AUTHORIZATION_DENIED", str(error), status=error.status) from error
                if error.code.startswith("V352_SYNTHESIS_"):
                    raise MediaTaskStoreError("V3510B_PROVIDER_RESPONSE_INVALID", str(error), status=error.status) from error
                raise
            provider_receipt_extras = self._provider_receipt_extras(provider)
            # The HEALTHY synthesis closes its open send intents as
            # terminal: a successful answer never leaves the durable
            # intent admitted.
            self._close_synthesis_intents(
                task_id,
                lineage,
                phase="terminal",
                intent_ids=owned_intent_ids,
                receipt_json=json.dumps(
                    provider_receipt_extras,
                    ensure_ascii=False,
                    sort_keys=True,
                    separators=(",", ":"),
                ),
            )
            validation_args = {
                "task_id": task_id,
                "task_revision": expected_revision,
                "source_identity": task["sourceIdentity"],
                "evidence_catalog_sha256": evidence_sha256,
                "media_duration_ms": max(item["timestampEndMs"] for item in ordered),
                "schema_version": "v3-media-grounded-comprehension/v2.1",
                "provider_receipt_extras": provider_receipt_extras,
            }
            try:
                derivative = validate_grounded_comprehension(
                    candidate, ordered, receipt=self._receipt_dict(receipt), **validation_args,
                )
            except MediaTaskStoreError as error:
                self._write_stage_b_diagnostic(
                    task_id=task_id,
                    stage="validator_initial",
                    failure_code=error.code,
                    candidate=candidate,
                    evidence=ordered,
                    provider=provider,
                )
                if error.code in _NO_RETRY_FAILURES:
                    logger.warning(
                        "V3510B_NO_REPAIR taskId=%s revision=%s code=%s",
                        task_id, expected_revision, error.code,
                    )
                    raise
                repair = getattr(provider, "repair_v2", None)
                if repair is None or not error.code.startswith("V3510B_"):
                    raise
                try:
                    candidate, receipt = repair(
                        title=title, evidence=outbound, candidate=candidate,
                        failure_code=error.code, style=style,
                    )
                except MediaTaskStoreError as repair_refusal:
                    # The bounded repair REFUSED. The INTERNAL diagnostic
                    # records the ACTUAL number of outbound Provider HTTP
                    # attempts, so the runner never has to guess one attempt
                    # per endpoint call, and it records the FINAL refusal
                    # rather than the previous one.
                    self._write_stage_b_diagnostic(
                        task_id=task_id,
                        stage="provider_bounded_repair",
                        failure_code=repair_refusal.code,
                        candidate=None,
                        evidence=ordered,
                        provider=provider,
                    )
                    raise
                provider_receipt_extras = self._provider_receipt_extras(provider)
                validation_args["provider_receipt_extras"] = provider_receipt_extras
                try:
                    derivative = validate_grounded_comprehension(
                        candidate, ordered, receipt=self._receipt_dict(receipt), **validation_args,
                    )
                except MediaTaskStoreError as repair_error:
                    self._write_stage_b_diagnostic(
                        task_id=task_id,
                        stage="validator_bounded_repair",
                        failure_code=repair_error.code,
                        candidate=candidate,
                        evidence=ordered,
                        provider=provider,
                    )
                    if repair_error.code in _NO_RETRY_FAILURES:
                        logger.warning(
                            "V3510B_NO_COMPOSER taskId=%s revision=%s code=%s",
                            task_id, expected_revision, repair_error.code,
                        )
                        raise
                    if repair_error.code not in _BRIEF_COMPOSER_FAILURES:
                        raise
                    composition = compose_brief_from_validated_claims(
                        candidate,
                        ordered,
                        task_id=task_id,
                        task_revision=expected_revision,
                        media_duration_ms=validation_args["media_duration_ms"],
                    )
                    if composition is None:
                        logger.warning(
                            "V3510B_COMPOSER_NO_VALID_SUBSET taskId=%s revision=%s catalog=%s original=%s",
                            task_id,
                            expected_revision,
                            evidence_sha256,
                            repair_error.code,
                        )
                        raise
                    derivative = validate_grounded_comprehension(
                        composition.candidate,
                        ordered,
                        receipt=self._receipt_dict(receipt),
                        brief_origin="deterministic_claim_composer",
                        source_claim_indexes=composition.source_claim_indexes,
                        **validation_args,
                    )
            # Coverage-only output is valid and publishable, but the brief can
            # often be completed without another cloud request. Recompose it
            # exclusively from already validated claims; if no closed subset
            # exists, retain the honest limited result unchanged.
            if derivative["quality"]["failureCodes"] == ["V3510B_BRIEF_COVERAGE_INSUFFICIENT"]:
                composition = compose_brief_from_validated_claims(
                    candidate,
                    ordered,
                    task_id=task_id,
                    task_revision=expected_revision,
                    media_duration_ms=validation_args["media_duration_ms"],
                )
                if composition is not None:
                    derivative = validate_grounded_comprehension(
                        composition.candidate,
                        ordered,
                        receipt=self._receipt_dict(receipt),
                        brief_origin="deterministic_claim_composer",
                        source_claim_indexes=composition.source_claim_indexes,
                        **validation_args,
                    )
            # A disclosed evidence conflict is an honest, publishable LIMITED
            # result, but the same Provider may still be able to resolve it by
            # narrowing unsupported statements or selecting consistent direct
            # evidence. Spend only the remaining task-wide request budget and
            # accept the regenerated candidate only when the unchanged
            # independent validator proves it COMPLETE. Any refusal, malformed
            # response, persistent conflict or new quality defect preserves the
            # original limited derivative byte-for-byte.
            recoverable_conflict_failures = {
                "V3510B_EVIDENCE_CONFLICT_UNRESOLVED",
                "V3510B_BRIEF_COVERAGE_INSUFFICIENT",
            }
            current_failure_codes = set(derivative["quality"]["failureCodes"])
            if (
                "V3510B_EVIDENCE_CONFLICT_UNRESOLVED" in current_failure_codes
                and current_failure_codes.issubset(recoverable_conflict_failures)
            ):
                resolve_conflict = getattr(provider, "resolve_conflict_v2", None)
                if resolve_conflict is not None:
                    original_derivative = derivative
                    original_candidate = candidate

                    def retain_original_with_current_receipt(
                        current_receipt: GroundedSynthesisReceipt,
                    ) -> None:
                        nonlocal derivative, receipt, provider_receipt_extras, validation_args
                        current_extras = self._provider_receipt_extras(provider)
                        current_args = {
                            **validation_args,
                            "provider_receipt_extras": current_extras,
                        }
                        derivative = validate_grounded_comprehension(
                            original_candidate,
                            ordered,
                            receipt=self._receipt_dict(current_receipt),
                            **current_args,
                        )
                        receipt = current_receipt
                        provider_receipt_extras = current_extras
                        validation_args = current_args

                    try:
                        resolved_candidate, resolved_receipt = resolve_conflict(
                            title=title,
                            evidence=outbound,
                            candidate=candidate,
                            style=style,
                        )
                        resolved_extras = self._provider_receipt_extras(provider)
                        resolved_args = {
                            **validation_args,
                            "provider_receipt_extras": resolved_extras,
                        }
                        resolved_derivative = validate_grounded_comprehension(
                            resolved_candidate,
                            ordered,
                            receipt=self._receipt_dict(resolved_receipt),
                            **resolved_args,
                        )
                        # Conflict resolution can honestly leave only brief
                        # coverage unresolved. Reuse the existing deterministic
                        # claim composer in that exact case, then require the
                        # unchanged independent validator to prove COMPLETE.
                        resolved_candidate_for_publication = resolved_candidate
                        if resolved_derivative["quality"]["failureCodes"] == [
                            "V3510B_BRIEF_COVERAGE_INSUFFICIENT"
                        ]:
                            composition = compose_brief_from_validated_claims(
                                resolved_candidate,
                                ordered,
                                task_id=task_id,
                                task_revision=expected_revision,
                                media_duration_ms=validation_args["media_duration_ms"],
                            )
                            if composition is not None:
                                resolved_candidate_for_publication = composition.candidate
                                resolved_derivative = validate_grounded_comprehension(
                                    composition.candidate,
                                    ordered,
                                    receipt=self._receipt_dict(resolved_receipt),
                                    brief_origin="deterministic_claim_composer",
                                    source_claim_indexes=composition.source_claim_indexes,
                                    **resolved_args,
                                )
                        if resolved_derivative["quality"]["status"] == "complete":
                            candidate = resolved_candidate_for_publication
                            receipt = resolved_receipt
                            provider_receipt_extras = resolved_extras
                            validation_args = resolved_args
                            derivative = resolved_derivative
                        else:
                            self._write_stage_b_diagnostic(
                                task_id=task_id,
                                stage="provider_conflict_resolution",
                                failure_code=(resolved_derivative["quality"]["failureCodes"] or [
                                    "V3510B_EVIDENCE_CONFLICT_UNRESOLVED",
                                ])[0],
                                candidate=resolved_candidate,
                                evidence=ordered,
                                provider=provider,
                            )
                            retain_original_with_current_receipt(resolved_receipt)
                    except MediaTaskStoreError as conflict_error:
                        self._write_stage_b_diagnostic(
                            task_id=task_id,
                            stage="provider_conflict_resolution",
                            failure_code=conflict_error.code,
                            candidate=None,
                            evidence=ordered,
                            provider=provider,
                        )
                        current_receipt = self._provider_current_receipt(provider)
                        if (
                            current_receipt is not None
                            and current_receipt.request_count > receipt.request_count
                        ):
                            retain_original_with_current_receipt(current_receipt)
                        else:
                            derivative = original_derivative
            # G1: the authority is checked again immediately before the
            # atomic publication, so a task that moved during the Provider
            # call can never publish.
            self._require_current_input(task_id, expected_revision)
            self._assert_current_binding(task_id, expected_revision, evidence_sha256)
            self._save_grounded_v2_1(derivative)
        else:
            result, receipt = provider.synthesize(title=title, evidence=outbound, style=style)
            self._store.require_current_authority(task_id)
            # The V1 route publishes its own bytes, so the same input
            # authority applies to it.
            self._require_current_input(task_id, expected_revision)
            self._save_synthesis(task_id, expected_revision, evidence_sha256, result, receipt, style, style_risk)
        return self.get(task_id, expected_revision)

    def _publish_semantic_generation(
        self,
        task_id: str,
        revision: int,
        evidence_sha256: str,
        derivative: dict[str, Any],
    ) -> dict[str, Any]:
        """Record the published V2.1 bytes as an immutable semantic generation."""

        from ..display_representation.contracts import canonical_hash as contract_canonical_hash
        from ..display_representation.identity import derive_generation_id

        payload = json.dumps(
            derivative, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False
        ).encode("utf-8")
        receipt = derivative.get("receipt")
        if not isinstance(receipt, dict):
            raise MediaTaskStoreError(
                "V3510B_PROVIDER_RESPONSE_INVALID",
                "The published derivative does not carry a provider receipt.",
                status=500,
            )
        if len(payload) > _SEMANTIC_MAX_BYTES:
            from ..display_representation.storage import StorageQuotaError

            raise StorageQuotaError("The semantic object exceeds its fixed reservation", scope="semantic", task_id=task_id)
        digest = hashlib.sha256(payload).hexdigest()
        with self._semantic_publication_lock():
            self._recover_semantic_publications_locked()
            existing = self._store.find_semantic_generation(
                task_id, task_revision=revision, evidence_catalog_sha256=evidence_sha256,
                derivative_sha256=digest,
            )
            generation_id = (
                existing["generationId"] if existing is not None
                else derive_generation_id(task_id, revision, evidence_sha256, digest)
            )
            relative = (
                existing["relativePath"] if existing is not None
                else f"semantic-generations/{task_id}/{generation_id}/derivative.json"
            )
            path = self._semantic_owned_path(relative)
            if existing is not None and self._read_semantic_bytes(path) != payload:
                raise MediaTaskStoreError("DISPLAY_SOURCE_DRIFT", "Immutable semantic bytes changed.", status=409)
            _, intent = self._semantic_intent(
                task_id, generation_id, relative, digest, len(payload), retain=path.exists()
            )
            # The intent names the reservation BEFORE admission. A crash at
            # either boundary cannot leave written bytes without an owner.
            self._reserve_semantic_intent(intent)
            self._semantic_mkdir(path.parent)
            if path.exists():
                if self._read_semantic_bytes(path) != payload:
                    raise MediaTaskStoreError("DISPLAY_SOURCE_DRIFT", "Immutable semantic bytes changed.", status=409)
            else:
                self._write_semantic_file(path, payload)
            # Do not free anything on an exception: COMMIT may already have
            # happened. Recovery queries the durable row before any deletion.
            published = self._store.publish_semantic_generation(
                task_id,
                generation_id=generation_id,
                task_revision=revision,
                evidence_catalog_sha256=evidence_sha256,
                derivative_sha256=digest,
                provider_receipt_sha256=contract_canonical_hash(receipt),
                relative_path=relative,
                byte_length=len(payload),
            )
            self._storage_accountant.settle(
                intent["reservationId"], actual_bytes=len(payload)
            )
            return published

    @contextmanager
    def _semantic_publication_lock(self):
        self._private_root.mkdir(parents=True, exist_ok=True, mode=0o700)
        path = self._private_root / "semantic-publication.lock"
        descriptor = os.open(path, os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
        try:
            deadline = time.monotonic() + 10
            while True:
                try:
                    fcntl.flock(descriptor, fcntl.LOCK_EX | fcntl.LOCK_NB)
                    break
                except BlockingIOError:
                    if time.monotonic() >= deadline:
                        raise MediaTaskStoreError("DISPLAY_SOURCE_DRIFT", "Semantic publication is busy.", status=409)
                    time.sleep(0.05)
            yield
        finally:
            os.close(descriptor)

    def _semantic_owned_path(self, relative: str) -> Path:
        parts = Path(relative).parts
        if not parts or Path(relative).is_absolute() or any(part in {"..", "."} for part in parts):
            raise OSError("Invalid semantic ownership path")
        path = self._private_root
        for part in parts:
            path = path / part
            if path.is_symlink():
                raise OSError("A semantic ownership path is a symbolic link")
        if not path.resolve().is_relative_to(self._private_root):
            raise OSError("Semantic ownership escaped its root")
        return path

    @staticmethod
    def _read_semantic_bytes(path: Path, *, limit: int = _SEMANTIC_MAX_BYTES) -> bytes:
        descriptor = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
        try:
            facts = os.fstat(descriptor)
            if not stat.S_ISREG(facts.st_mode) or facts.st_size > limit:
                raise OSError("Semantic payload exceeds its read budget or is not a regular file")
            with os.fdopen(descriptor, "rb", closefd=False) as stream:
                payload = stream.read(limit + 1)
            # Keep the allocation bounded even if the same file grows after
            # fstat; the opened descriptor also pins the object being read.
            if len(payload) > limit:
                raise OSError("Semantic payload exceeds its read budget")
            return payload
        finally:
            os.close(descriptor)

    @staticmethod
    def _semantic_sync_directory(path: Path) -> None:
        descriptor = os.open(path, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
        try:
            os.fsync(descriptor)
        finally:
            os.close(descriptor)

    def _semantic_mkdir(self, path: Path) -> None:
        missing = []
        current = path
        while not current.exists():
            missing.append(current)
            current = current.parent
        for directory in reversed(missing):
            directory.mkdir(mode=0o700)
            self._semantic_sync_directory(directory.parent)

    def _write_semantic_file(self, path: Path, payload: bytes) -> None:
        descriptor = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
        with os.fdopen(descriptor, "wb") as stream:
            stream.write(payload)
            stream.flush()
            os.fsync(stream.fileno())
        self._semantic_sync_directory(path.parent)

    def _semantic_intent(
        self, task_id: str, generation_id: str, relative: str, digest: str, size: int, *, retain: bool
    ) -> tuple[Path, dict[str, Any]]:
        key = hashlib.sha256(relative.encode("utf-8")).hexdigest()
        path = self._semantic_owned_path(f"semantic-publication-intents/{key}.json")
        facts = {
            "taskId": task_id, "generationId": generation_id, "relativePath": relative,
            "derivativeSha256": digest, "byteLength": size,
        }
        if path.exists():
            intent = json.loads(self._read_semantic_bytes(path, limit=_SEMANTIC_INTENT_MAX_BYTES))
            self._validate_semantic_intent(intent)
            if any(
                intent.get(key) != value for key, value in facts.items()
                if key != "generationId" or not intent["retain"]
            ):
                raise OSError("Semantic install ownership changed")
            return path, intent
        intent = {**facts, "reservationId": "res_" + secrets.token_hex(16), "retain": retain}
        self._semantic_mkdir(path.parent)
        temporary = path.with_suffix(".pending")
        if temporary.is_symlink():
            raise OSError("Semantic intent staging is a symbolic link")
        if temporary.exists():
            temporary.unlink()
        self._write_semantic_file(
            temporary, json.dumps(intent, sort_keys=True, separators=(",", ":")).encode("utf-8")
        )
        temporary.replace(path)
        self._semantic_sync_directory(path.parent)
        return path, intent

    @staticmethod
    def _validate_semantic_intent(intent: dict[str, Any]) -> None:
        required = {"taskId", "generationId", "relativePath", "derivativeSha256", "byteLength", "reservationId", "retain"}
        if not isinstance(intent, dict) or set(intent) != required or type(intent["retain"]) is not bool:
            raise OSError("Malformed semantic install intent")
        if (
            not isinstance(intent["taskId"], str)
            or not re.fullmatch(r"media_task_[0-9a-f]{32}", intent["taskId"])
            or not isinstance(intent["generationId"], str)
            or not re.fullmatch(r"[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}", intent["generationId"])
            or not isinstance(intent["reservationId"], str)
            or not re.fullmatch(r"res_[0-9a-f]{32}", intent["reservationId"])
            or not isinstance(intent["derivativeSha256"], str)
            or not re.fullmatch(r"[0-9a-f]{64}", intent["derivativeSha256"])
            or type(intent["byteLength"]) is not int or intent["byteLength"] < 0
        ):
            raise OSError("Malformed semantic ownership identity")
        expected = f"semantic-generations/{intent['taskId']}/{intent['generationId']}/derivative.json"
        legacy = rf"grounded-comprehension-v2\.1/{intent['taskId']}/revision-[0-9]+/[0-9a-f]{{64}}\.json"
        if intent["relativePath"] != expected and not (
            intent["retain"] and isinstance(intent["relativePath"], str)
            and re.fullmatch(legacy, intent["relativePath"])
        ):
            raise OSError("Semantic install ownership path changed")

    def _reserve_semantic_intent(self, intent: dict[str, Any]) -> None:
        self._validate_semantic_intent(intent)
        self._storage_accountant.reserve(
            scope="semantic", task_id=intent["taskId"], reservation_id=intent["reservationId"]
        )

    def recover_semantic_publications(self) -> list[dict[str, Any]]:
        """Reconcile exact committed bytes or remove only an owned uncommitted install."""
        with self._semantic_publication_lock():
            return self._recover_semantic_publications_locked()

    def _recover_semantic_publications_locked(self) -> list[dict[str, Any]]:
        from ..display_representation.identity import derive_generation_id

        # Old V2.1 files remain readable and immutable. Register their physical
        # bytes conservatively, without making an old file a new semantic head.
        legacy = self._semantic_owned_path("grounded-comprehension-v2.1")
        for path in sorted(legacy.glob("*/revision-*/*.json")):
            relative = path.relative_to(self._private_root).as_posix()
            path = self._semantic_owned_path(relative)
            payload = self._read_semantic_bytes(path)
            digest = hashlib.sha256(payload).hexdigest()
            task_id = path.parent.parent.name
            generation_id = derive_generation_id(task_id, 0, digest, digest)
            self._semantic_intent(task_id, generation_id, relative, digest, len(payload), retain=True)
        results = []
        root = self._semantic_owned_path("semantic-publication-intents")
        for intent_path in sorted(root.glob("*.json")):
            self._semantic_owned_path(intent_path.relative_to(self._private_root).as_posix())
            intent = json.loads(self._read_semantic_bytes(intent_path, limit=_SEMANTIC_INTENT_MAX_BYTES))
            self._validate_semantic_intent(intent)
            relative = intent["relativePath"]
            if intent_path.stem != hashlib.sha256(relative.encode("utf-8")).hexdigest():
                raise OSError("Semantic install intent identity changed")
            path = self._semantic_owned_path(relative)
            committed = self._store.semantic_generation(intent["taskId"], intent["generationId"])
            if committed is not None:
                expected = (intent["derivativeSha256"], relative, intent["byteLength"])
                actual = (committed["derivativeSha256"], committed["relativePath"], committed["byteLength"])
                if actual != expected:
                    raise OSError("Committed semantic ownership changed")
            if committed is not None or intent["retain"]:
                self._reserve_semantic_intent(intent)
                payload = self._read_semantic_bytes(path)
                if len(payload) != intent["byteLength"] or hashlib.sha256(payload).hexdigest() != intent["derivativeSha256"]:
                    raise OSError("Immutable semantic bytes changed")
                self._storage_accountant.settle(intent["reservationId"], actual_bytes=len(payload))
                results.append({"generationId": intent["generationId"], "state": "retained"})
            else:
                if path.exists():
                    path.unlink()
                    self._semantic_sync_directory(path.parent)
                if path.exists() or path.is_symlink():
                    raise OSError("Semantic cleanup remains incomplete")
                self._storage_accountant.release(intent["reservationId"], verified_deleted=True)
                intent_path.unlink()
                self._semantic_sync_directory(root)
                results.append({"generationId": intent["generationId"], "state": "removed"})
        return results

    def _synthesis_path(self, task_id: str, revision: int) -> Path:
        return self._private_root / "synthesis" / task_id / f"revision-{revision}.json"

    def _grounded_v2_path(self, task_id: str, revision: int, evidence_sha256: str) -> Path:
        return self._private_root / "grounded-comprehension-v2" / task_id / f"revision-{revision}" / f"{evidence_sha256}.json"

    def _grounded_v2_1_path(self, task_id: str, revision: int, evidence_sha256: str) -> Path:
        return self._private_root / "grounded-comprehension-v2.1" / task_id / f"revision-{revision}" / f"{evidence_sha256}.json"

    def _load_grounded_v2_1(self, task_id: str, revision: int, evidence_sha256: str) -> dict[str, Any] | None:
        head = self._store.head(task_id)
        if head is not None and head.get("semanticGenerationId"):
            record = self._store.semantic_generation(task_id, head["semanticGenerationId"])
            if record is None:
                raise MediaTaskStoreError("DISPLAY_SOURCE_DRIFT", "Semantic head is unavailable.", status=409)
            if (record["taskRevision"], record["evidenceCatalogSha256"]) != (revision, evidence_sha256):
                return None
            path = self._semantic_owned_path(record["relativePath"])
            payload = self._read_semantic_bytes(path)
            if len(payload) != record["byteLength"] or hashlib.sha256(payload).hexdigest() != record["derivativeSha256"]:
                raise MediaTaskStoreError("DISPLAY_SOURCE_DRIFT", "Immutable semantic bytes changed.", status=409)
            return self._load_versioned_grounded(
                path, "v3-media-grounded-comprehension/v2.1", task_id, revision, evidence_sha256,
                payload=payload,
            )
        return self._load_versioned_grounded(
            self._grounded_v2_1_path(task_id, revision, evidence_sha256),
            "v3-media-grounded-comprehension/v2.1",
            task_id,
            revision,
            evidence_sha256,
        )

    def _load_grounded_v2(self, task_id: str, revision: int, evidence_sha256: str) -> dict[str, Any] | None:
        return self._load_versioned_grounded(
            self._grounded_v2_path(task_id, revision, evidence_sha256),
            "v3-media-grounded-comprehension/v2",
            task_id,
            revision,
            evidence_sha256,
        )

    @staticmethod
    def _load_versioned_grounded(
        path: Path,
        schema_version: str,
        task_id: str,
        revision: int,
        evidence_sha256: str,
        *,
        payload: bytes | None = None,
    ) -> dict[str, Any] | None:
        try:
            if payload is None:
                payload = MediaComprehensionService._read_semantic_bytes(path)
            value = json.loads(payload.decode("utf-8"))
        except (OSError, UnicodeError, json.JSONDecodeError):
            return None
        if not isinstance(value, dict):
            return None
        binding = value.get("binding")
        if value.get("schemaVersion") != schema_version or not isinstance(binding, dict):
            return None
        if (binding.get("taskId"), binding.get("taskRevision"), binding.get("evidenceCatalogSha256")) != (task_id, revision, evidence_sha256):
            return None
        return value

    def _assert_current_binding(self, task_id: str, revision: int, evidence_sha256: str) -> None:
        self._store.require_current_authority(task_id)
        task = self._store.get(task_id)
        if task["revision"] != revision:
            raise MediaTaskStoreError("V3510B_TASK_REVISION_CONFLICT", "Task revision changed before commit.", status=409)
        bundle = task.get("projections") or {}
        evidence = [self._evidence_with_text(item) for item in bundle.get("evidenceCatalog", [])]
        ordered = sorted(evidence, key=lambda item: (item["timestampStartMs"], item["timestampEndMs"], item["evidenceId"]))
        current_hash = canonical_hash([
            {key: item[key] for key in ("evidenceId", "contentSha256", "timestampStartMs", "timestampEndMs")}
            for item in ordered
        ])
        if current_hash != evidence_sha256:
            raise MediaTaskStoreError("V3510B_EVIDENCE_CATALOG_CHANGED", "Evidence catalog changed before commit.", status=409)

    def _save_grounded_v2(self, value: dict[str, Any]) -> None:
        binding = value["binding"]
        path = self._grounded_v2_path(binding["taskId"], binding["taskRevision"], binding["evidenceCatalogSha256"])
        self._atomic_save_grounded(path, value)

    def _save_grounded_v2_1(self, value: dict[str, Any]) -> None:
        if value.get("schemaVersion") != "v3-media-grounded-comprehension/v2.1":
            raise MediaTaskStoreError("V3510B_PROVIDER_RESPONSE_INVALID", "V2.1 writer requires a V2.1 derivative.", status=500)
        binding = value["binding"]
        from ..reading_metrics import span
        with span(binding["taskId"], "publish"):
            self._publish_semantic_generation(
                binding["taskId"], binding["taskRevision"], binding["evidenceCatalogSha256"], value
            )

    @staticmethod
    def _atomic_save_grounded(path: Path, value: dict[str, Any]) -> None:
        path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        temporary = path.with_name(path.name + ".tmp")
        temporary.write_bytes(json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8"))
        try:
            temporary.chmod(0o600)
        except OSError:
            pass
        temporary.replace(path)

    @staticmethod
    def _receipt_dict(receipt: GroundedSynthesisReceipt) -> dict[str, Any]:
        return {
            "providerId": receipt.provider_id,
            "modelId": receipt.model_id,
            "outboundDerivedTextSha256": receipt.outbound_sha256,
            "requestCount": receipt.request_count,
            "usage": dict(receipt.usage) if isinstance(getattr(receipt, "usage", None), dict) else {},
        }

    def _load_synthesis(self, task_id: str, revision: int, evidence_sha256: str) -> dict[str, Any] | None:
        path = self._synthesis_path(task_id, revision)
        try:
            value = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return None
        if not isinstance(value, dict) or value.get("evidenceSha256") != evidence_sha256:
            return None
        if not isinstance(value.get("result"), dict) or not isinstance(value.get("receipt"), dict):
            return None
        return value

    def _save_synthesis(
        self,
        task_id: str,
        revision: int,
        evidence_sha256: str,
        result: dict[str, Any],
        receipt: GroundedSynthesisReceipt,
        style: str,
        style_risk: dict[str, str],
    ) -> None:
        path = self._synthesis_path(task_id, revision)
        path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        value = {
            "schemaVersion": "v3-grounded-media-synthesis/v1",
            "taskId": task_id,
            "taskRevision": revision,
            "evidenceSha256": evidence_sha256,
            "style": style,
            "styleRisk": {key: style_risk[key] for key in ("label", "riskLevel", "riskCode", "riskDescription")},
            "result": result,
            "receipt": {
                "providerId": receipt.provider_id,
                "modelId": receipt.model_id,
                "outboundDerivedTextSha256": receipt.outbound_sha256,
                "requestCount": receipt.request_count,
                "usage": receipt.usage,
                "rawMediaUploadCount": 0,
            },
        }
        temporary = path.with_suffix(".tmp")
        temporary.write_bytes(json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8"))
        temporary.replace(path)
        try:
            path.chmod(0o600)
        except OSError:
            pass

    @staticmethod
    def _synthesized_chapters(
        task_id: str,
        revision: int,
        evidence: list[dict[str, Any]],
        result: dict[str, Any],
    ) -> list[dict[str, Any]]:
        by_id = {item["evidenceId"]: item for item in evidence}
        chapters: list[dict[str, Any]] = []
        for order, value in enumerate(result["chapters"]):
            ids = list(value["evidenceIds"])
            frames = [by_id[item] for item in ids if by_id[item]["kind"] == "frame"]
            midpoint = value["startMs"] + (value["endMs"] - value["startMs"]) // 2
            representative = min(frames, key=lambda item: abs(item["timestampStartMs"] - midpoint))["evidenceId"] if frames else None
            chapters.append({
                "chapterId": _stable_id("chapter", task_id, revision, "grounded", order, value["startMs"], length=16),
                "parentChapterId": None,
                "depth": 1,
                "order": order,
                "startMs": value["startMs"],
                "endMs": value["endMs"],
                "title": value["title"],
                "thesis": value["thesis"],
                "keyPoints": list(value["keyPoints"]),
                "evidenceIds": ids,
                "representativeFrameEvidenceId": representative,
                "evidenceNote": value.get("evidenceNote", ""),
                "relationToPrevious": value.get("relationToPrevious", "continuation"),
            })
        return chapters

    def thumbnail(self, task_id: str, evidence_id: str) -> Path:
        task = self._store.get(task_id)
        bundle = task.get("projections") or {}
        item = next((value for value in bundle.get("evidenceCatalog", []) if value.get("evidenceId") == evidence_id), None)
        if not item or item.get("kind") != "frame":
            raise MediaTaskStoreError("V351_THUMBNAIL_NOT_FOUND", "Frame thumbnail was not found.", status=404)
        metadata = self._read_metadata(item)
        relative = metadata.get("thumbnailRelativeRef")
        if not isinstance(relative, str):
            raise MediaTaskStoreError("V351_THUMBNAIL_NOT_FOUND", "Frame thumbnail was not retained.", status=404)
        target = (self._private_root / relative).resolve()
        if self._private_root not in target.parents or not target.is_file() or target.suffix.lower() != ".png":
            raise MediaTaskStoreError("V351_THUMBNAIL_NOT_FOUND", "Frame thumbnail is unavailable.", status=404)
        return target

    def _evidence_with_text(self, item: dict[str, Any]) -> dict[str, Any]:
        if item.get("taskId") is None:
            raise MediaTaskStoreError("V351_EVIDENCE_ORPHAN", "Evidence task binding is missing.", status=409)
        metadata = self._read_metadata(item)
        text = _clean(metadata.get("text"))
        if not text:
            raise MediaTaskStoreError("V351_EVIDENCE_REQUIRED", "Evidence text is unavailable.", status=409)
        return {**item, "text": text, "thumbnailRelativeRef": metadata.get("thumbnailRelativeRef")}

    def verified_evidence_text(self, item: dict[str, Any]) -> str:
        """The EXACT producer text bytes of ONE evidence row.

        The digest is RECOMPUTED over the bytes the producer wrote, so a
        metadata declared digest alone never proves the text and the text
        is never re-normalized on the way out.
        """

        if item.get("taskId") is None:
            raise MediaTaskStoreError("V351_EVIDENCE_ORPHAN", "Evidence task binding is missing.", status=409)
        metadata = self._read_metadata(item)
        text = metadata.get("text")
        if not isinstance(text, str) or not text:
            raise MediaTaskStoreError("V351_EVIDENCE_REQUIRED", "Evidence text is unavailable.", status=409)
        digest = hashlib.sha256(text.encode("utf-8")).hexdigest()
        if digest != str(item.get("contentSha256") or ""):
            raise MediaTaskStoreError(
                "V351_EVIDENCE_HASH_MISMATCH", "Private evidence text changed.", status=409
            )
        return text

    def _read_metadata(self, item: dict[str, Any]) -> dict[str, Any]:
        target = (self._private_root / str(item.get("relativeArtifactRef", ""))).resolve()
        if self._private_root not in target.parents or not target.is_file():
            raise MediaTaskStoreError("V351_EVIDENCE_UNAVAILABLE", "Private evidence is unavailable.", status=409)
        try:
            value = json.loads(target.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as error:
            raise MediaTaskStoreError("V351_EVIDENCE_UNAVAILABLE", "Private evidence metadata is invalid.", status=409) from error
        if not isinstance(value, dict) or value.get("contentSha256") != item.get("contentSha256"):
            raise MediaTaskStoreError("V351_EVIDENCE_HASH_MISMATCH", "Private evidence metadata changed.", status=409)
        return value

    def _chapters(
        self,
        task_id: str,
        revision: int,
        evidence: list[dict[str, Any]],
        duration_ms: int,
    ) -> list[dict[str, Any]]:
        transcript = [item for item in evidence if item["kind"] == "transcript"]
        units = self._transcript_units(transcript or evidence)
        count = len(units)
        target_count = min(12, count, max(1, round(math.sqrt(count))))
        if count >= 3:
            target_count = max(3, target_count)
        boundary_scores: list[tuple[float, int]] = []
        for index in range(1, count):
            previous, current = units[index - 1], units[index]
            similarity = _jaccard(_tokens(previous["text"]), _tokens(current["text"]))
            gap = max(0, current["timestampStartMs"] - previous["timestampEndMs"])
            cue = 1.5 if _TRANSITION_PREFIX.search(current["text"]) else 0.0
            score = (1.0 - similarity) * 4.0 + min(2.0, gap / 10_000) + cue
            boundary_scores.append((score, index))
        selected = {index for _, index in sorted(boundary_scores, key=lambda item: (-item[0], item[1]))[: max(0, target_count - 1)]}
        boundaries = [0, *sorted(selected), count]
        chapters = []
        for order, (start, end) in enumerate(zip(boundaries, boundaries[1:])):
            items = units[start:end]
            key_points = self._key_points(items)
            title = self._chapter_title(items, key_points, order)
            start_ms = items[0]["timestampStartMs"]
            end_ms = min(duration_ms, max(item["timestampEndMs"] for item in items))
            if end_ms <= start_ms:
                end_ms = min(duration_ms, start_ms + 1)
            attached = [
                item for item in evidence
                if item["timestampStartMs"] < end_ms and item["timestampEndMs"] > start_ms
            ]
            if not attached:
                attached = [min(evidence, key=lambda item: abs(item["timestampStartMs"] - start_ms))]
            midpoint = start_ms + (end_ms - start_ms) // 2
            frames = [item for item in attached if item["kind"] == "frame"]
            representative = min(frames, key=lambda item: abs(item["timestampStartMs"] - midpoint))["evidenceId"] if frames else None
            chapter_id = _stable_id("chapter", task_id, revision, order, start_ms, end_ms, length=16)
            evidence_ids = list(dict.fromkeys(item["evidenceId"] for item in attached))
            chapters.append({
                "chapterId": chapter_id,
                "parentChapterId": None,
                "depth": 1,
                "order": order,
                "startMs": start_ms,
                "endMs": end_ms,
                "title": title,
                "thesis": "；".join(key_points[:2])[:1000],
                "keyPoints": key_points,
                "evidenceIds": evidence_ids,
                "representativeFrameEvidenceId": representative,
            })
        return chapters

    @staticmethod
    def _transcript_units(evidence: list[dict[str, Any]]) -> list[dict[str, Any]]:
        units: list[dict[str, Any]] = []
        for item in evidence:
            sentences = _sentences(item["text"])
            if len(sentences) < 3 and len(item["text"]) >= 18:
                text = _clean(item["text"])
                width = max(6, math.ceil(len(text) / 3))
                sentences = [text[index:index + width] for index in range(0, len(text), width)]
            sentences = sentences or [item["text"]]
            span = max(1, item["timestampEndMs"] - item["timestampStartMs"])
            for index, sentence in enumerate(sentences):
                start_ms = item["timestampStartMs"] + round(span * index / len(sentences))
                end_ms = item["timestampStartMs"] + round(span * (index + 1) / len(sentences))
                units.append({
                    **item,
                    "timestampStartMs": start_ms,
                    "timestampEndMs": max(start_ms + 1, end_ms),
                    "text": sentence,
                })
        return sorted(units, key=lambda item: (item["timestampStartMs"], item["timestampEndMs"], item["evidenceId"]))

    @staticmethod
    def _key_points(items: list[dict[str, Any]]) -> list[str]:
        candidates: list[str] = []
        for item in items:
            for sentence in _sentences(item["text"]):
                normalized = _TRANSITION_PREFIX.sub("", sentence).strip(" ，,：:")
                if normalized and normalized not in candidates:
                    candidates.append(normalized[:180])
        if not candidates:
            candidates.append(_clean(items[0]["text"])[:180])
        group_tokens = Counter(token for item in items for token in _tokens(item["text"]))
        candidates.sort(key=lambda sentence: (-sum(group_tokens[token] for token in _tokens(sentence)), len(sentence)))
        return candidates[:4]

    @staticmethod
    def _chapter_title(items: list[dict[str, Any]], key_points: list[str], order: int) -> str:
        visual = next((item for item in items if item["kind"] in _VISUAL_KINDS), None)
        sentence = key_points[0] if key_points else _clean(items[0]["text"])
        sentence = re.sub(r"^(?:这个|这里|视频|我们)", "", sentence).strip(" ，,：:")
        if len(sentence) > 26:
            clause = re.split(r"[，,：:（(]", sentence, maxsplit=1)[0]
            sentence = clause if len(clause) >= 6 else sentence[:26]
        suffix = "与画面" if visual and len(sentence) <= 20 else ""
        return (sentence + suffix or f"主题 {order + 1}")[:40]

    @staticmethod
    def _timeline(outline_id: str, chapters: list[dict[str, Any]], evidence: list[dict[str, Any]]) -> dict[str, Any]:
        evidence_by_id = {item["evidenceId"]: item for item in evidence}
        moments: list[dict[str, Any]] = []
        for chapter in chapters:
            first_evidence = evidence_by_id[chapter["evidenceIds"][0]]
            moments.append({
                "momentId": _stable_id("moment", outline_id, chapter["chapterId"], "chapter", length=16),
                "chapterId": chapter["chapterId"], "timestampMs": chapter["startMs"], "kind": "chapter",
                "title": chapter["title"], "evidenceIds": [first_evidence["evidenceId"]], "frameEvidenceId": None,
            })
            for index, point in enumerate(chapter["keyPoints"][:2]):
                source = evidence_by_id[chapter["evidenceIds"][min(index, len(chapter["evidenceIds"]) - 1)]]
                point_count = min(2, len(chapter["keyPoints"]))
                semantic_timestamp = chapter["startMs"] + round(
                    (chapter["endMs"] - chapter["startMs"]) * (index + 1) / (point_count + 1)
                )
                moments.append({
                    "momentId": _stable_id("moment", outline_id, chapter["chapterId"], "point", index, length=16),
                    "chapterId": chapter["chapterId"], "timestampMs": semantic_timestamp, "kind": "key_point",
                    "title": point[:120], "evidenceIds": [source["evidenceId"]], "frameEvidenceId": None,
                })
            frame_id = chapter["representativeFrameEvidenceId"]
            if frame_id:
                frame = evidence_by_id[frame_id]
                moments.append({
                    "momentId": _stable_id("moment", outline_id, chapter["chapterId"], "frame", length=16),
                    "chapterId": chapter["chapterId"], "timestampMs": frame["timestampStartMs"], "kind": "frame",
                    "title": f"{chapter['title']}代表画面", "evidenceIds": [frame_id], "frameEvidenceId": frame_id,
                })
        result = {
            "projectionId": _stable_id("timeline", outline_id, length=32),
            "outlineId": outline_id,
            "chapterIds": [chapter["chapterId"] for chapter in chapters],
            "moments": sorted(moments, key=lambda item: (item["timestampMs"], item["momentId"])),
        }
        result["contentSha256"] = canonical_hash(result)
        return result

    @staticmethod
    def _mindmap(outline_id: str, task_id: str, title: str, chapters: list[dict[str, Any]]) -> dict[str, Any]:
        root_id = _stable_id("node", outline_id, "root", length=16)
        nodes: list[dict[str, Any]] = [{
            "nodeId": root_id, "parentNodeId": None, "depth": 0, "kind": "root", "label": title,
            "chapterId": None, "timestampMs": None, "evidenceIds": [],
        }]
        for chapter in chapters:
            chapter_node_id = _stable_id("node", outline_id, chapter["chapterId"], length=16)
            nodes.append({
                "nodeId": chapter_node_id, "parentNodeId": root_id, "depth": 1, "kind": "chapter",
                "label": chapter["title"], "chapterId": chapter["chapterId"], "timestampMs": chapter["startMs"],
                "evidenceIds": chapter["evidenceIds"],
            })
            for index, key_point in enumerate(chapter["keyPoints"]):
                nodes.append({
                    "nodeId": _stable_id("node", outline_id, chapter["chapterId"], "point", index, length=16),
                    "parentNodeId": chapter_node_id, "depth": 2, "kind": "key_point", "label": key_point,
                    "chapterId": chapter["chapterId"], "timestampMs": chapter["startMs"],
                    "evidenceIds": chapter["evidenceIds"][:1],
                })
        result = {
            "projectionId": _stable_id("mindmap", outline_id, task_id, length=32),
            "outlineId": outline_id,
            "nodes": nodes,
        }
        result["contentSha256"] = canonical_hash(result)
        return result
