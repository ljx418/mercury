#!/usr/bin/env python3
"""Seed ONE synthetic task for the GC-B6AE-C vertical slice.

The task is created through the PRODUCTION store API and the PRODUCTION
outline generator.  Nothing here writes raw SQL, nothing here calls the
materializer, nothing here downloads and nothing here fabricates a digest.

The seeder produces the four facts the display generation needs:

* a REAL evidence catalog with its REAL derived text and thumbnail;
* a REAL V2.1 semantic generation: the immutable derivative bytes, the
  provider receipt and the catalog digest, installed by the production publisher;
* a REAL source consumption receipt of the portal route, observed from the
  very file that is consumed;
* the REAL cached media file, authored locally and lossless.

Every root is EXPLICIT.  The script refuses to run without its own
database, task root, ASR task root, download cache root and Provider
database, so it can never touch a default or a historical root.

The script prints one JSON object:

    {"taskId": "...", "evidenceIds": [...], "thumbnailEvidenceId": "...",
     "semanticGenerationId": "...", "sourceBindingId": "..."}

Usage:

    NAVIA_DB_PATH=... NAVIA_MEDIA_TASK_ROOT=... NAVIA_MEDIA_ASR_TASK_ROOT=...
    NAVIA_MEDIA_DOWNLOAD_CACHE_ROOT=... NAVIA_VISION_PROVIDER_DB_PATH=...
    python3 seed_display_task.py
"""

from __future__ import annotations

import hashlib
import json
import os
import subprocess
import sys
from pathlib import Path
from jsonschema import Draft202012Validator

sys.path.insert(0, str(Path(__file__).resolve().parents[4] / "services/local-runtime"))

from navia_runtime.modules.media_companion.acquisition.timeline_provenance import (  # noqa: E402
    observe_container, serialize_mapping_observation, probe_identity,
    start_observation_budget, export_observation_budget,
)
from navia_runtime.modules.media_companion.acquisition.proof_context import finalize_acquisition_proof  # noqa: E402
from navia_runtime.modules.media_companion.acquisition.contracts import MediaIdentity  # noqa: E402
from navia_runtime.modules.media_companion.input_authority import MediaInputAuthority  # noqa: E402
from navia_runtime.modules.media_companion.media_cache import MediaDownloadCache  # noqa: E402
from navia_runtime.modules.media_companion.outline import (  # noqa: E402
    DeterministicExtractiveOutlineGenerator,
    canonical_hash,
)
from navia_runtime.modules.media_companion.task_store import MediaTaskStore  # noqa: E402
from navia_runtime.modules.media_companion.comprehension.quality import validate_grounded_comprehension  # noqa: E402
from navia_runtime.modules.media_companion.comprehension.service import MediaComprehensionService  # noqa: E402
from navia_runtime.modules.media_companion.display_representation.storage import DisplayStorageAccountant  # noqa: E402

def _arguments() -> dict:
    """Read the seeder arguments.

    The seeder is a FIXTURE: it may be pointed at any of the FROZEN
    registry sources, and its Provider identity may be the LOCAL offline
    one or the SYNTHETIC double of a six source proof.  It never reads a
    Provider credential, a Provider response or a private root.
    """

    import argparse

    parser = argparse.ArgumentParser(description="Seed one synthetic media task.")
    parser.add_argument("--bvid", default="BV11t8w6oEtP")
    parser.add_argument("--task-seed", default="c7" + "b" * 30)
    parser.add_argument("--provider-id", default="offline-fixture")
    parser.add_argument("--endpoint-class", default="offline_local")
    parser.add_argument("--model-id", default="offline-fixture-v1")
    parser.add_argument("--attempt-seed", default="a" * 32)
    parser.add_argument("--chapters", type=int, default=3)
    parser.add_argument("--frames", type=int, default=12)
    arguments = {key: value for key, value in vars(parser.parse_args()).items()}
    attempt_seed = arguments["attempt_seed"]
    if not attempt_seed or len(attempt_seed) > 32 or any(
        character not in "0123456789abcdef" for character in attempt_seed
    ):
        print("the attempt seed must be 1..32 lowercase hex characters", file=sys.stderr)
        raise SystemExit(2)
    return arguments


#: The DEFAULTS of the fixture.  The command line may point the seeder at
#: another FROZEN registry source; the defaults are the frozen order 1.
TASK_ID = "media_task_" + "c7" + "b" * 30
BVID = "BV11t8w6oEtP"
SOURCE_IDENTITY = f"portal:bilibili:{BVID}:41828944992:p1"
DEPENDENCY_GENERATION = "depgen_" + "c" * 64

#: A 2x2 opaque black PNG (the frozen approved thumbnail bytes).
PNG_BYTES = bytes.fromhex(
    "89504e470d0a1a0a0000000d494844520000000100000001080600000"
    "01f15c4890000000d4944415478da63fccfc0500f000485018084a98c21000"
    "0000049454e44ae426082"
)


def _normalized(text: str) -> str:
    return " ".join(text.split()).strip()


def _require_roots() -> dict[str, Path]:
    names = (
        "NAVIA_DB_PATH",
        "NAVIA_MEDIA_TASK_ROOT",
        "NAVIA_MEDIA_ASR_TASK_ROOT",
        "NAVIA_MEDIA_DOWNLOAD_CACHE_ROOT",
        "NAVIA_VISION_PROVIDER_DB_PATH",
    )
    roots: dict[str, Path] = {}
    for name in names:
        value = os.environ.get(name)
        if not value:
            print(f"{name} is required; the seeder never uses a default root", file=sys.stderr)
            raise SystemExit(2)
        roots[name] = Path(value)
    for name in ("NAVIA_MEDIA_TASK_ROOT", "NAVIA_MEDIA_ASR_TASK_ROOT", "NAVIA_MEDIA_DOWNLOAD_CACHE_ROOT"):
        roots[name].mkdir(parents=True, exist_ok=True)
    return roots


def _author_clip(target: Path, frame_count: int = 12) -> None:
    """Author a small lossless clip with real frames and real timestamps."""

    target.parent.mkdir(parents=True, exist_ok=True)
    frames = target.parent / "frames"
    frames.mkdir(parents=True, exist_ok=True)
    for index in range(frame_count):
        raw = bytearray()
        for row in range(48):
            raw.append(0)
            for column in range(64):
                raw.extend(((index * 17 + column) % 256, (row * 5 + index) % 256, (index * 31 + row) % 256))
        header = f"P6\n64 48\n255\n".encode("ascii")
        (frames / f"frame-{index:04d}.ppm").write_bytes(header + bytes(raw))
    command = [
        "ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
        "-framerate", "10",
        "-i", str(frames / "frame-%04d.ppm"),
        "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
        "-color_range", "tv",
        "-c:v", "ffv1", "-pix_fmt", "gbrp",
        str(target),
    ]
    completed = subprocess.run(command, capture_output=True, text=True, timeout=300)
    if completed.returncode != 0:
        print(f"ffmpeg failed: {completed.stderr[-400:]}", file=sys.stderr)
        raise SystemExit(3)


def main() -> int:
    global TASK_ID, BVID, SOURCE_IDENTITY, DEPENDENCY_GENERATION
    arguments = _arguments()
    frame_count = arguments["frames"]
    chapters = arguments["chapters"]
    if not 2 <= chapters <= 12 or frame_count < 10:
        raise SystemExit("The authored positive requires 2..12 chapters and at least one second of media")
    task_seed = arguments["task_seed"]
    if len(task_seed) != 32 or any(character not in "0123456789abcdef" for character in task_seed):
        print("the task seed must be 32 lowercase hex characters", file=sys.stderr)
        raise SystemExit(2)
    TASK_ID = f"media_task_{task_seed}"
    BVID = arguments["bvid"]
    SOURCE_IDENTITY = f"portal:bilibili:{BVID}:41828944992:p1"
    DEPENDENCY_GENERATION = "depgen_" + hashlib.sha256(f"depgen:{task_seed}".encode("utf-8")).hexdigest()
    roots = _require_roots()
    db_path = roots["NAVIA_DB_PATH"]
    media_task_root = roots["NAVIA_MEDIA_TASK_ROOT"]
    download_cache_root = roots["NAVIA_MEDIA_DOWNLOAD_CACHE_ROOT"]
    private_root = media_task_root / "product-evidence"

    # 1. The REAL cached media: authored locally, lossless, with real frames.
    staging = media_task_root / "seed-staging"
    staging.mkdir(parents=True, exist_ok=True)
    clip = staging / "clip.mkv"
    _author_clip(clip, frame_count)

    cache = MediaDownloadCache(download_cache_root, db_path)
    try:
        actual_probe_sha256 = probe_identity()
        mapping_budget = start_observation_budget()
        initial_budget = export_observation_budget(mapping_budget)
        original_input = observe_container(clip, _budget=mapping_budget)
        input_document = serialize_mapping_observation(original_input, _budget=mapping_budget)
        completed_budget = export_observation_budget(mapping_budget)

        def produce(destination: Path) -> None:
            destination.write_bytes(clip.read_bytes())
            destination.chmod(0o600)

        cache.get_or_create(SOURCE_IDENTITY, produce)
        entry = cache.lookup_exact(SOURCE_IDENTITY)
        assert entry is not None
        context = {"acquisitionRecordId": "mar_" + "d" * 32,
                   "dependencyGeneration": DEPENDENCY_GENERATION, "consentRevision": 1}
        mapping_receipt, final_budget = finalize_acquisition_proof(
            pending={
                "sourceIdentity": SOURCE_IDENTITY, "context": context, "entry": entry,
                "identity": MediaIdentity("bilibili", BVID, "41828944992", "p1", 1, 1, frame_count / 10),
                "lineage": {"transformClass": "identity", "transport": {
                    "schemaVersion": "navia-premux-observation/internal-v1",
                    "inputObservation": input_document, "inputAudioObservation": None,
                    "configuration": {"mode": "no-remux"},
                    "initialBudget": initial_budget, "completedBudget": completed_budget,
                }},
            },
            source_path=download_cache_root / str(entry["filename"]),
            selected={"video": {"formatId": "authored-ffv1", "videoCodec": original_input.codec,
                                "width": original_input.width, "height": original_input.height}},
            wav_path=None, wav_sha256=None, audio_output_pts=None,
            probe_sha256=actual_probe_sha256, ffmpeg_sha256=actual_probe_sha256,
        )
        assert cache.bind_acquisition_receipt(
            SOURCE_IDENTITY, task_id=TASK_ID, acquisition_record_id=context["acquisitionRecordId"],
            dependency_generation=DEPENDENCY_GENERATION, consent_revision=1,
            cache_entry_generation=entry["cacheEntryGeneration"], content_sha256=entry["contentSha256"],
            byte_length=entry["byteLength"], receipt=mapping_receipt, deadline_check=final_budget.check,
        )
        del original_input, input_document, initial_budget, completed_budget
    finally:
        cache._conn.close()

    # The clip is authored at ten frames per second: the duration is the
    # REAL duration of the authored media.
    duration_ms = frame_count * 100
    chapter_count = chapters

    # 2. The REAL evidence catalog and the REAL derived artifacts.
    evidence_dir = private_root / "evidence" / TASK_ID
    frames_dir = evidence_dir / "frames"
    frames_dir.mkdir(parents=True, exist_ok=True)
    texts: list[tuple[str, str, int, int]] = []
    transcript_count = max(6, chapter_count * 2)
    for index in range(transcript_count):
        start_ms = index * (duration_ms // transcript_count)
        texts.append((
            "transcript",
            f"离线派生字幕片段 {index + 1}，用于验证真实目录与捕获闭合。",
            start_ms,
            min(duration_ms, start_ms + max(1, duration_ms // transcript_count)),
        ))
    for index in range(3):
        start_ms = index * (duration_ms // 3)
        texts.extend([
            ("frame", f"选中画面 {index + 1}", start_ms, start_ms + 1),
            ("ocr_block", f"离线 OCR 片段 {index + 1}", start_ms, start_ms + 1),
            ("vision_caption", f"离线视觉描述 {index + 1}", start_ms, start_ms + 1),
        ])
    evidence: list[dict[str, object]] = []
    first_thumbnail_evidence_id: str | None = None
    for index, (kind, text, timestamp_start_ms, timestamp_end_ms) in enumerate(texts):
        evidence_id = f"mtr_{index:032x}"
        normalized = _normalized(text)
        digest = hashlib.sha256(normalized.encode("utf-8")).hexdigest()
        relative = f"evidence/{TASK_ID}/{index:04d}.json"
        payload: dict[str, object] = {"text": normalized, "contentSha256": digest}
        if kind == "frame":
            thumbnail_relative = f"evidence/{TASK_ID}/frames/{evidence_id}.png"
            (private_root / thumbnail_relative).write_bytes(PNG_BYTES)
            payload["thumbnailRelativeRef"] = thumbnail_relative
            if first_thumbnail_evidence_id is None:
                first_thumbnail_evidence_id = evidence_id
        (private_root / relative).write_text(
            json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(",", ":")),
            encoding="utf-8",
        )
        evidence.append({
            "evidenceId": evidence_id,
            "taskId": TASK_ID,
            "kind": kind,
            "timestampStartMs": timestamp_start_ms,
            "timestampEndMs": timestamp_end_ms,
            "contentSha256": digest,
            "relativeArtifactRef": relative,
            "text": normalized,
            **({"thumbnailRelativeRef": payload["thumbnailRelativeRef"]} if "thumbnailRelativeRef" in payload else {}),
        })

    store = MediaTaskStore(db_path)
    try:
        store.create(TASK_ID, SOURCE_IDENTITY)
        revision = 1
        for state in ("acquiring", "transcribing", "extracting_frames", "analyzing_vision", "synthesizing"):
            store.transition(TASK_ID, revision, state)
            revision += 1
        bundle = DeterministicExtractiveOutlineGenerator().generate(
            task_id=TASK_ID,
            source_identity=SOURCE_IDENTITY,
            revision=revision + 1,
            source_title="离线垂直闭环测试",
            evidence=evidence,
            state="ready",
        )
        store.commit_terminal(bundle, expected_revision=revision, idempotency_key="b6ae-c-seed-terminal-01")
        store.reserve_source_authority(
            SOURCE_IDENTITY, TASK_ID, "bilibili", "bilibili-media-consent/v1", 1,
        )
        store.mark_source_authority(TASK_ID, "published")

        # 3. The REAL catalog digest: the ordered projection of the catalog.
        ordered = sorted(
            evidence,
            key=lambda item: (item["timestampStartMs"], item["timestampEndMs"], item["evidenceId"]),
        )
        catalog_sha256 = canonical_hash([
            {key: item[key] for key in ("evidenceId", "contentSha256", "timestampStartMs", "timestampEndMs")}
            for item in ordered
        ])

        # 4. The REAL V2.1 semantic generation: the immutable bytes, the
        #    provider receipt and the catalog digest.
        transcript_ids = [item["evidenceId"] for item in ordered if item["kind"] == "transcript"]
        coverage_ids = [transcript_ids[index] for index in (0, len(transcript_ids) // 2, len(transcript_ids) - 1)]
        brief = {
            "text": "离线合成的真实语义摘要，覆盖三个时间区域与两条可核验表达。",
            "evidenceIds": coverage_ids,
            "regions": ["opening", "middle", "ending"],
            "origin": "provider",
            "sourceClaimIds": [],
        }
        claims = [
            {
                "claimId": "claim_" + "1" * 16,
                "text": "第一条可核验的核心表达。",
                "evidenceIds": coverage_ids[:2],
                "regions": ["opening"],
            },
            {
                "claimId": "claim_" + "2" * 16,
                "text": "第二条可核验的核心表达。",
                "evidenceIds": coverage_ids[-1:],
                "regions": ["middle"],
            },
        ]
        third = duration_ms // 3
        regions = [
            {"name": "opening", "startMs": 0, "endMs": third, "availability": "substantive", "evidenceIds": [ordered[0]["evidenceId"]]},
            {"name": "middle", "startMs": third, "endMs": 2 * third, "availability": "substantive", "evidenceIds": [ordered[1]["evidenceId"]]},
            {"name": "ending", "startMs": 2 * third, "endMs": duration_ms, "availability": "substantive", "evidenceIds": [ordered[2]["evidenceId"]]},
        ]
        # The chapters are the CONTRACT shape of the frozen V2.1 artifact:
        # the published derivative carries exactly the eight contracted
        # fields, so the durable bytes satisfy the frozen contract.
        chapter_window = duration_ms // chapter_count
        chapters = [
            {
                "chapterId": "chapter_" + f"{index:016x}",
                "order": index,
                "startMs": index * chapter_window,
                "endMs": (index + 1) * chapter_window,
                "title": f"第 {index + 1} 章",
                "thesis": f"第 {index + 1} 章的真实表达。",
                "evidenceIds": [item["evidenceId"] for item in ordered if item["timestampStartMs"] == index * chapter_window]
                    + ([ordered[-1]["evidenceId"]] if index == chapter_count - 1 else []),
                "relationToPrevious": "opening" if index == 0 else ("conclusion" if index == chapter_count - 1 else "continuation"),
            }
            for index in range(chapter_count)
        ]
        # The FROZEN V2.1 receipt identity: all eighteen contracted fields.
        # The receipt describes an OFFLINE deterministic generation: it never
        # claims an outbound Provider request, so the upload counters are
        # the hard zeros and the request count is the one local generation.
        receipt = {
            "providerId": arguments["provider_id"],
            "modelId": arguments["model_id"],
            "outboundDerivedTextSha256": hashlib.sha256(
                f"offline-derived-text:{task_seed}".encode("utf-8")
            ).hexdigest(),
            "requestCount": 1,
            "rawVideoUploadCount": 0,
            "rawAudioUploadCount": 0,
            "frameByteUploadCount": 0,
            "cookieUploadCount": 0,
            "apiKeyDisclosureCount": 0,
            "localPathUploadCount": 0,
            "endpointClass": arguments["endpoint_class"],
            "structureMode": "offline_deterministic",
            "attemptId": "attempt-" + arguments["attempt_seed"],
            "latencyMs": 1,
            "requestSha256": hashlib.sha256(
                f"offline-request:{task_seed}".encode("utf-8")
            ).hexdigest(),
            "responseSha256": hashlib.sha256(
                f"offline-response:{task_seed}".encode("utf-8")
            ).hexdigest(),
            "finishReason": "stop",
        }
        candidate = {
            "brief": {key: brief[key] for key in ("text", "evidenceIds")},
            "claims": [{key: claim[key] for key in ("text", "evidenceIds")} for claim in claims],
            "chapters": [{key: chapter[key] for key in ("title", "thesis", "evidenceIds", "relationToPrevious")} for chapter in chapters],
            "unresolvedEvidenceConflict": False,
        }
        derivative = validate_grounded_comprehension(
            candidate, ordered, task_id=TASK_ID, task_revision=revision + 1,
            source_identity=SOURCE_IDENTITY, evidence_catalog_sha256=catalog_sha256,
            media_duration_ms=duration_ms, receipt=receipt,
            schema_version="v3-media-grounded-comprehension/v2.1",
            provider_receipt_extras=receipt,
        )
        assert derivative["quality"]["status"] == "complete", derivative["quality"]
        claims, chapters, receipt = derivative["claims"], derivative["chapters"], derivative["receipt"]
        schema_path = Path(__file__).resolve().parents[4] / "docs/active/project/contracts/v3_media_grounded_comprehension_v2_1.schema.json"
        Draft202012Validator(json.loads(schema_path.read_text(encoding="utf-8"))).validate(derivative)
        derivative_bytes = json.dumps(
            derivative, ensure_ascii=False, sort_keys=True, separators=(",", ":")
        ).encode("utf-8")
        # The identity of the FROZEN V2.1 receipt, kept before the variable
        # name is reused for the source consumption receipt below.
        published_receipt = dict(receipt)
        provider_receipt_sha256 = hashlib.sha256(
            json.dumps(receipt, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
        ).hexdigest()
        MediaComprehensionService(
            store, private_root, storage_accountant=DisplayStorageAccountant(media_task_root)
        )._save_grounded_v2_1(derivative)
        generation_id = store.head(TASK_ID)["semanticGenerationId"]
        published = store.semantic_generation(TASK_ID, generation_id)
        assert (private_root / published["relativePath"]).read_bytes() == derivative_bytes
        assert published["providerReceiptSha256"] == canonical_hash(receipt)
    finally:
        store.close()

    # 5. The REAL source consumption receipt: observed from the very file
    #    that is consumed, with the REAL acquisition facts.
    authority = MediaInputAuthority(
        task_store=MediaTaskStore(db_path),
        private_root=private_root,
        generation_resolver=lambda task_id: DEPENDENCY_GENERATION if task_id == TASK_ID else None,
    )
    try:
        entry = MediaDownloadCache(download_cache_root, db_path).lookup_exact(SOURCE_IDENTITY)
        assert entry is not None
        receipt = authority.record_portal_consumption(
            TASK_ID,
            source_identity=SOURCE_IDENTITY,
            cache=MediaDownloadCache(download_cache_root, db_path),
            mapping_receipt=mapping_receipt,
            acquisition_record_id=context["acquisitionRecordId"],
            dependency_generation=DEPENDENCY_GENERATION,
            consent_revision=1,
        )
        assert receipt is not None, "the source consumption receipt must be written"
    finally:
        authority._task_store.close()

    (media_task_root / "authored-input-facts.json").write_text(json.dumps({
        "schemaVersion": "navia-authored-display-input/v1", "taskId": TASK_ID,
        "sourceIdentity": SOURCE_IDENTITY, "dependencyGeneration": DEPENDENCY_GENERATION,
    }, sort_keys=True), encoding="utf-8")
    print(json.dumps({
        "taskId": TASK_ID,
        "bvid": BVID,
        "sourceIdentity": SOURCE_IDENTITY,
        "dependencyGeneration": DEPENDENCY_GENERATION,
        "taskRevision": revision + 1,
        "evidenceIds": [item["evidenceId"] for item in ordered],
        "thumbnailEvidenceId": first_thumbnail_evidence_id,
        "semanticGenerationId": generation_id,
        "sourceBindingId": receipt["sourceBindingId"],
        "catalogSha256": catalog_sha256,
        # The identity facts of the published derivative: the machine row
        # binds the SAME bytes, never a re-computed copy of them.
        "derivativeSha256": hashlib.sha256(derivative_bytes).hexdigest(),
        "derivativeByteLength": len(derivative_bytes),
        "derivativeRelativePath": published["relativePath"],
        "providerReceiptSha256": provider_receipt_sha256,
        # The FROZEN V2.1 receipt of the published derivative: the machine
        # row and the receipt mirror carry THESE bytes, never a copy.
        "receipt": published_receipt,
        # The EXPECTED facts of the publication: the catalog digest, the
        # provider receipt digest and the citations.  A proof compares the
        # PRODUCTION state against THESE values; it never compares a
        # remembered dictionary with itself.
        "expectedCatalogSha256": catalog_sha256,
        "expectedProviderReceiptSha256": provider_receipt_sha256,
        "expectedCitations": [claim["evidenceIds"] for claim in claims],
        "expectedEvidenceIds": [item["evidenceId"] for item in ordered],
        "expectedChapterCount": len(chapters),
        "expectedDurationMs": duration_ms,
    }, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
