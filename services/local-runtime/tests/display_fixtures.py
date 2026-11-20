"""Synthetic media fixtures for the GC-B6AE display representation tests.

The fixtures are *authored*, not captured from a decoder: the expected
presentation timestamps and the expected pixels are given by the fixture
author.  The decoder under test is never used to produce an expectation.

The clip is encoded with FFV1 in Matroska, which is a lossless RGB codec, so
the decoded RGB24 bytes are bit identical to the authored PNG frames.
"""

from __future__ import annotations

import hashlib
import json
import shutil
import struct
import subprocess
from pathlib import Path
from typing import Dict, List, Optional, Sequence

from navia_runtime.modules.media_companion.display_representation import contracts
from navia_runtime.modules.media_companion.display_representation.identity import derive_generation_id
from navia_runtime.modules.media_companion.display_representation.isolation import DecodeSandbox
from navia_runtime.modules.media_companion.display_representation.service import (
    DisplayRepresentationService,
)
from navia_runtime.modules.media_companion.display_representation.storage import (
    DisplayStorageAccountant,
)
from navia_runtime.modules.media_companion.input_authority import MediaInputAuthority
from navia_runtime.modules.media_companion.media_cache import MediaDownloadCache
from navia_runtime.modules.media_companion.task_store import MediaTaskStore

__all__ = [
    "FixtureError",
    "DisplayComposition",
    "acquisition_observations",
    "authored_derivative",
    "require_ffmpeg",
    "authored_frame",
    "build_lossless_clip",
    "build_clip_with_audio",
    "build_h264_clip",
    "frozen_semantic_projection",
    "frozen_contract_case",
]


TASK_ID = "media_task_" + "a" * 32
SOURCE_IDENTITY = "portal:bilibili:BV11fixture:41828944992:p1"
EVIDENCE = ["mtr_" + "1" * 32, "mtr_" + "2" * 32, "mtr_" + "3" * 32]


class FixtureError(RuntimeError):
    """Raised when a fixture cannot be produced on this host."""


def require_ffmpeg() -> str:
    """Return the ffmpeg binary, or fail loudly.

    A missing encoder is a *capability* problem, not a reason to skip: the
    contract forbids treating an unavailable fixture as a pass.
    """

    binary = shutil.which("ffmpeg")
    if not binary:
        raise FixtureError("ffmpeg is required to author the display fixtures")
    return binary


def authored_frame(index: int, width: int = 64, height: int = 48, offset: int = 0):
    """Return an authored RGB frame whose pixels encode its own identity.

    The pattern is asymmetric so that a wrong rotation, a wrong crop or a
    wrong pixel order cannot be mistaken for the correct one.
    """

    from PIL import Image

    index = index + offset
    base = (index * 7) % 256
    image = Image.new("RGB", (width, height))
    pixels = image.load()
    for y in range(height):
        for x in range(width):
            pixels[x, y] = ((x * 4 + base) % 256, (y * 5 + index * 11) % 256, (index * 13 + x + y) % 256)
    return image


def _write_frames(directory: Path, frames: Sequence) -> List[Path]:
    paths = []
    for index, frame in enumerate(frames):
        path = directory / f"frame-{index:04d}.png"
        frame.save(path, format="PNG")
        paths.append(path)
    return paths


def _expected_rgb(frames: Sequence) -> List[bytes]:
    expected = []
    for frame in frames:
        raw = frame.tobytes()
        expected.append(raw)
    return expected


def build_lossless_clip(
    directory: Path,
    *,
    frame_count: int = 10,
    fps: int = 10,
    width: int = 64,
    height: int = 48,
    offset: int = 0,
) -> Dict[str, object]:
    """Build a lossless synthetic clip and return its authored expectations."""

    require_ffmpeg()
    directory = Path(directory)
    directory.mkdir(parents=True, exist_ok=True)
    frames = [authored_frame(index, width, height, offset) for index in range(frame_count)]
    _write_frames(directory, frames)

    clip = directory / "clip.mkv"
    command = [
        require_ffmpeg(),
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-framerate",
        str(fps),
        "-i",
        str(directory / "frame-%04d.png"),
        # The sealed pixel profile refuses a stream whose colour facts are
        # missing: the fixture therefore carries EXPLICIT, verified BT.709
        # SDR metadata.
        "-color_primaries",
        "bt709",
        "-color_trc",
        "bt709",
        "-colorspace",
        "bt709",
        "-color_range",
        "tv",
        "-c:v",
        "ffv1",
        "-pix_fmt",
        "gbrp",
        str(clip),
    ]
    completed = subprocess.run(command, capture_output=True, text=True, timeout=300)
    if completed.returncode != 0:
        raise FixtureError(f"ffmpeg failed to author the clip: {completed.stderr[-400:]}")

    expected_rgb = _expected_rgb(frames)
    # Matroska stores the presentation timestamps with a 1/1000 millisecond
    # time base, so frame ``i`` is authored at exactly ``i * 1000 / fps`` ms.
    interval_ms = 1000 // fps
    return {
        "path": clip,
        "frameCount": frame_count,
        "fps": fps,
        "width": width,
        "height": height,
        "timeBase": {"numerator": "1", "denominator": "1000"},
        "ptsMs": [index * interval_ms for index in range(frame_count)],
        "expectedRgb": expected_rgb,
        "expectedPixelSha256": [hashlib.sha256(raw).hexdigest() for raw in expected_rgb],
        "intervalMs": interval_ms,
    }


def build_clip_with_audio(
    directory: Path,
    *,
    frame_count: int = 10,
    fps: int = 10,
    width: int = 64,
    height: int = 48,
    audio_delay_ms: int = 250,
) -> Dict[str, object]:
    """Build a clip with a known audio start offset and return the expectations.

    The audio track starts ``audio_delay_ms`` after the video track, so the
    audio origin is provable from the container alone.
    """

    require_ffmpeg()
    directory = Path(directory)
    directory.mkdir(parents=True, exist_ok=True)
    video = build_lossless_clip(directory, frame_count=frame_count, fps=fps, width=width, height=height)

    clip = directory / "clip-av.mp4"
    command = [
        require_ffmpeg(),
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-itsoffset",
        str(audio_delay_ms / 1000.0),
        "-f",
        "lavfi",
        "-i",
        f"sine=frequency=440:sample_rate=48000:duration={frame_count / fps}",
        "-i",
        str(video["path"]),
        "-map",
        "1:v:0",
        "-map",
        "0:a:0",
        "-color_primaries",
        "bt709",
        "-color_trc",
        "bt709",
        "-colorspace",
        "bt709",
        "-color_range",
        "tv",
        "-c:v",
        "libx264",
        "-qp",
        "0",
        "-pix_fmt",
        "yuv444p",
        "-c:a",
        "pcm_s16le",
        str(clip),
    ]
    completed = subprocess.run(command, capture_output=True, text=True, timeout=300)
    if completed.returncode != 0:
        raise FixtureError(f"ffmpeg failed to author the audio clip: {completed.stderr[-400:]}")

    return {
        **video,
        "path": clip,
        "audioDelayMs": audio_delay_ms,
        "audioDurationMs": int(frame_count / fps * 1000),
    }


def build_h264_clip(
    directory: Path,
    *,
    frame_count: int = 12,
    fps: int = 10,
    width: int = 64,
    height: int = 48,
    video_track_timescale: int = 15360,
) -> Dict[str, object]:
    """Build a lossy H.264 clip that can be REMUXED to another time base.

    The remux proof needs two containers that carry the SAME samples with a
    different time base: a stream copy of an H.264 track does that, while an
    FFV1 track cannot be carried by an MP4 container.
    """

    require_ffmpeg()
    directory = Path(directory)
    directory.mkdir(parents=True, exist_ok=True)
    frames = [authored_frame(index, width, height) for index in range(frame_count)]
    _write_frames(directory, frames)
    clip = directory / "clip-h264.mp4"
    command = [
        require_ffmpeg(),
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-framerate",
        str(fps),
        "-i",
        str(directory / "frame-%04d.png"),
        "-color_primaries",
        "bt709",
        "-color_trc",
        "bt709",
        "-colorspace",
        "bt709",
        "-color_range",
        "tv",
        "-c:v",
        "libx264",
        "-qp",
        "0",
        "-pix_fmt",
        "yuv444p",
        "-video_track_timescale",
        str(video_track_timescale),
        str(clip),
    ]
    completed = subprocess.run(command, capture_output=True, text=True, timeout=300)
    if completed.returncode != 0:
        raise FixtureError(f"ffmpeg failed to author the h264 clip: {completed.stderr[-400:]}")
    interval_ms = 1000 // fps
    return {
        "path": clip,
        "frameCount": frame_count,
        "fps": fps,
        "width": width,
        "height": height,
        "intervalMs": interval_ms,
        "videoTrackTimescale": video_track_timescale,
    }


def write_json(path: Path, payload: object) -> Path:
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, sort_keys=True), encoding="utf-8")
    return path


def png_structure(png: bytes) -> Dict[str, object]:
    """Return the PNG chunk structure (used by the strict PNG reader tests)."""

    if png[:8] != b"\x89PNG\r\n\x1a\n":
        raise FixtureError("not a PNG signature")
    offset = 8
    chunks = []
    while offset + 8 <= len(png):
        (length,) = struct.unpack(">I", png[offset : offset + 4])
        kind = png[offset + 4 : offset + 8].decode("ascii")
        chunks.append({"type": kind, "length": length})
        offset += 12 + length
    return {"chunks": chunks, "trailingBytes": len(png) - offset}


def _contract_root() -> Path:
    return Path(__file__).resolve().parents[3] / "docs/active/project/contracts/gc-b6ae"


def frozen_contract_case(schema_suffix: str, *, valid: bool = True) -> dict:
    """Return one frozen contract case instance.

    The expectation is taken from the approved contract package, so the test
    never re-implements the rule it is checking.
    """

    suite = json.loads((_contract_root() / "product/cases.json").read_text(encoding="utf-8"))
    for case in suite["cases"]:
        if case["schema"].endswith(schema_suffix) and bool(case["valid"]) is valid:
            return case
    raise FixtureError(f"no frozen contract case for {schema_suffix}")


def frozen_semantic_projection(task_id: str) -> dict:
    """Return the frozen positive semantic projection bound to a task."""

    from copy import deepcopy

    instance = deepcopy(frozen_contract_case("semantic-projection/v1")["instance"])
    instance["task"]["taskId"] = task_id
    instance["outline"]["taskId"] = task_id
    for evidence in instance["evidenceCatalog"]:
        evidence["taskId"] = task_id
    return instance


def acquisition_observations(
    *,
    source_identity: str = SOURCE_IDENTITY,
    acquisition_record_id: str = "mar_" + "b" * 32,
    bvid: str = "BV11fixture",
    playback_unit: str = "41828944992",
    part: str = "p1",
    video_representation_id: str = "30280",
    audio_representation_id: str | None = "30216",
    video_codec: str = "ffv1",
    audio_codec: str | None = "pcm_s16le",
    width: int = 64,
    height: int = 48,
    output_video_sha256: str = "",
    dependency_generation: str = "depgen_" + "c" * 64,
    consent_revision: int = 1,
    probe_identity_sha256: str = "9" * 64,
    remux_executable_sha256: str = "a" * 64,
    stream_index: int = 0,
    audio_output_sha256: str | None = None,
    input_path: Path | None = None,
    input_observation=None,
    observed_transform_class: str | None = None,
):
    """Return the OBSERVED acquisition facts of the synthetic fixture.

    The values are the authored facts of the fixture, not placeholders: the
    ids are real strings, the digests are real digests and the
    configuration is the explicit allowlisted option object.
    Pre-input facts must be supplied explicitly before cache production. No
    cache/output lookup or post-mux observation is used as a default here.
    """

    from navia_runtime.modules.media_companion.acquisition.timeline_provenance import (
        AcquisitionObservations,
        MappingObservation,
        observe_container,
    )

    if input_path is not None and input_observation is not None:
        raise FixtureError("provide either the authored input path or its prior observation, not both")
    if input_path is not None:
        input_observation = observe_container(Path(input_path), stream_index=stream_index)
    if input_observation is not None and not isinstance(input_observation, MappingObservation):
        raise FixtureError("the authored input observation must be a MappingObservation")

    return AcquisitionObservations(
        acquisition_record_id=acquisition_record_id,
        source_identity=source_identity,
        bvid=bvid,
        playback_unit=playback_unit,
        part=part,
        video_representation_id=video_representation_id,
        audio_representation_id=audio_representation_id,
        video_codec=video_codec,
        audio_codec=audio_codec,
        width=width,
        height=height,
        output_video_sha256=output_video_sha256,
        dependency_generation=dependency_generation,
        consent_revision=consent_revision,
        probe_identity_sha256=probe_identity_sha256,
        remux_executable_sha256=remux_executable_sha256,
        remux_configuration={
            "mode": "full-part-presentation",
            "videoCodec": video_codec,
            "audioCodec": audio_codec,
            "container": "mp4",
            "trim": False,
            "speed": False,
            "reencode": False,
        },
        stream_index=stream_index,
        audio_output_sha256=audio_output_sha256,
        input_observation=input_observation,
        observed_transform_class=observed_transform_class,
        codec_extradata_sha256=input_observation.codec_extradata_sha256 if input_observation is not None else "",
    )


def authored_derivative(chapter_count: int = 3) -> dict:
    chapters = []
    for index in range(chapter_count):
        chapters.append(
            {
                "chapterId": "chapter_" + f"{index:016x}",
                "order": index,
                "title": f"第 {index + 1} 章",
                "thesis": f"第 {index + 1} 章的核心表达。",
                "startMs": index * 300,
                "endMs": (index + 1) * 300,
                "evidenceIds": [EVIDENCE[index % len(EVIDENCE)]],
                "relationToPrevious": "opening" if index == 0 else "continuation",
            }
        )
    return {
        "schemaVersion": "v3-media-grounded-comprehension/v2.1",
        "binding": {
            "taskId": TASK_ID,
            "taskRevision": 1,
            "sourceIdentity": SOURCE_IDENTITY,
            "evidenceCatalogSha256": "6" * 64,
            "mediaDurationMs": 1000,
            "spanStartMs": 0,
            "spanEndMs": 1000,
        },
        "brief": {
            "text": "这段离线测试概括覆盖视频开头中段与结尾的全部核心表达与限制条件。",
            "evidenceIds": [EVIDENCE[0]],
            "regions": ["opening"],
            "origin": "provider",
            "sourceClaimIds": [],
        },
        "claims": [
            {
                "claimId": "claim_" + "3" * 16,
                "text": "第一条可核验的核心表达，概括视频的一个要点与它的直接证据。",
                "evidenceIds": [EVIDENCE[0]],
                "regions": ["opening"],
            },
            {
                "claimId": "claim_" + "4" * 16,
                "text": "第二条可核验的核心表达，概括视频的另一个要点与它的直接证据。",
                "evidenceIds": [EVIDENCE[1]],
                "regions": ["middle"],
            },
        ],
        "chapters": chapters,
        "regions": [
            {"name": "opening", "startMs": 0, "endMs": 300, "availability": "available", "evidenceIds": [EVIDENCE[0]]},
            {"name": "middle", "startMs": 300, "endMs": 600, "availability": "available", "evidenceIds": [EVIDENCE[1]]},
            {"name": "closing", "startMs": 600, "endMs": 1000, "availability": "available", "evidenceIds": [EVIDENCE[2]]},
        ],
        "quality": {
            "status": "complete",
            "failureCodes": [],
            "sourceCoverageRatio": 0.9,
            "maxChapterStartConcentration": 0.4,
            "maxChapterSpanRatio": 0.5,
            "humanReviewRequired": True,
        },
        "receipt": {
            "providerId": "minimax",
            "modelId": "minimax-text",
            "outboundDerivedTextSha256": "7" * 64,
            "requestCount": 1,
            "rawVideoUploadCount": 0,
            "rawAudioUploadCount": 0,
            "frameByteUploadCount": 0,
            "cookieUploadCount": 0,
            "apiKeyDisclosureCount": 0,
            "localPathUploadCount": 0,
        },
    }


class _ComprehensionDouble:
    """The comprehension owner of the offline fixtures.

    The double carries the REAL interface of the production owner: the v1
    workspace projection AND the V2.1 semantic projection.  The display
    service asks for the semantic projection and the double must answer it
    with the same frozen document the product publishes.
    """

    def __init__(self, task_id: str) -> None:
        self._task_id = task_id
        self._projection = frozen_semantic_projection(task_id)

    def get(self, task_id: str, expected_revision: int | None = None) -> dict:
        assert task_id == self._task_id
        return self._projection

    def semantic_projection(self, task_id: str, expected_revision: int | None = None) -> dict:
        """The V2.1 ONLY semantic projection of the task."""

        assert task_id == self._task_id
        return self._projection


class DisplayComposition:
    def __init__(
        self,
        root: Path,
        *,
        task_id: str = TASK_ID,
        source_identity: str = SOURCE_IDENTITY,
    ) -> None:
        self.root = root
        self.task_id = task_id
        self.source_identity = source_identity
        self.private_root = root / "product-evidence"
        self.private_root.mkdir(parents=True, exist_ok=True)
        self.tool_root = root / "tool-root"
        self.tool_root.mkdir(parents=True, exist_ok=True)

        self.store = MediaTaskStore(root / "navia.sqlite3")
        self.cache = MediaDownloadCache(root / "cache", self.store.db_path)
        self.accountant = DisplayStorageAccountant(self.tool_root)
        self.input_authority = MediaInputAuthority(
            task_store=self.store, private_root=self.private_root
        )
        self.service = DisplayRepresentationService(
            store=self.store,
            accountant=self.accountant,
            private_root=self.private_root,
            cache=self.cache,
            input_authority=self.input_authority,
            comprehension=_ComprehensionDouble(task_id),
            sandbox_factory=lambda: DecodeSandbox(work_root=root / "sandbox", timeout_ms=180000),
        )

    def publish_task(self, *, with_receipt: bool = True, chapter_count: int = 3) -> dict:
        self.store.create(self.task_id, self.source_identity)
        self.store.reserve_source_authority(self.source_identity, self.task_id, "bilibili",
                                            "owned-display-fixture", 1)
        self.store.mark_source_authority(self.task_id, "published")
        derivative = authored_derivative(chapter_count)
        derivative["binding"]["taskId"] = self.task_id
        derivative["binding"]["sourceIdentity"] = self.source_identity
        payload = json.dumps(
            derivative, ensure_ascii=False, sort_keys=True, separators=(",", ":")
        ).encode("utf-8")
        target = (
            self.private_root
            / "grounded-comprehension-v2.1"
            / self.task_id
            / "revision-1"
            / ("6" * 64 + ".json")
        )
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(payload)
        generation_id = derive_generation_id(self.task_id, 1, "6" * 64)
        self.store.publish_semantic_generation(
            self.task_id,
            generation_id=generation_id,
            task_revision=1,
            evidence_catalog_sha256="6" * 64,
            derivative_sha256=hashlib.sha256(payload).hexdigest(),
            provider_receipt_sha256=contracts.canonical_hash(derivative["receipt"]),
            relative_path=target.relative_to(self.private_root).as_posix(),
            byte_length=len(payload),
        )
        if with_receipt:
            self.record_receipt(derivative)
        return derivative

    def record_receipt(self, derivative: dict) -> dict:
        from navia_runtime.modules.media_companion.acquisition import timeline_provenance as provenance

        # Match production: static tool identity precedes source observation.
        probe_sha256 = provenance.probe_identity()
        lease = self.cache.borrow_exact(self.source_identity, operation_id="test-operation")
        try:
            # This fixture consumes an unchanged authored clip, not a mux output.
            budget = provenance.start_observation_budget()
            observed = provenance.observe_container(lease.path, _budget=budget)
            if observed.audio_stream_index is not None:
                raise FixtureError("DisplayComposition requires an authored no-audio clip")
            output_sha256 = provenance.hash_observed_file(lease.path, budget)
            if output_sha256 != lease.content_sha256:
                raise FixtureError("the authored cache lease changed before consumption")
            portal, platform, bvid, playback_unit, part = self.source_identity.split(":")
            if (portal, platform) != ("portal", "bilibili"):
                raise FixtureError("DisplayComposition requires its authored portal identity")
            page_sha256 = provenance.page_identity_hash(
                source_identity=self.source_identity, bvid=bvid,
                playback_unit=playback_unit, part=part,
            )
            acquisition_record_id = "mar_" + "b" * 32
            mapping = provenance.build_mapping_receipt(
                observed,
                acquisition_record_id=acquisition_record_id,
                source_identity=self.source_identity,
                page_identity_sha256=page_sha256,
                selected_representation_sha256=provenance.selected_representation_hash(
                    page_identity_sha256=page_sha256,
                    video_representation_id="owned-authored-video",
                    audio_representation_id=None,
                    video_codec=observed.codec, audio_codec=None,
                    width=observed.width, height=observed.height,
                ),
                input_track_sha256=provenance.input_track_hash(
                    codec=observed.codec,
                    codec_extradata_sha256=observed.codec_extradata_sha256,
                    time_base=provenance.rational_object(observed.input_time_base),
                    stream_index=observed.stream_index,
                    sample_payload_sequence_sha256=observed.sample_payload_sequence_sha256,
                ),
                output_video_sha256=output_sha256,
                probe_identity_sha256=probe_sha256,
                remux_identity_sha256=provenance.remux_identity_hash(
                    transform_class="identity", executable_sha256=probe_sha256,
                    configuration={"mode": "identity", "remux": False},
                ),
                _budget=budget,
            )
            timeline = provenance.timeline_mapping_from_receipt(mapping)
            return self.input_authority.record_source_consumption(
                self.task_id,
                source_binding_id="00000000-0000-4000-8000-0000000000aa",
                acquisition_record_id=acquisition_record_id,
                cache_entry_generation=lease.cache_entry_generation,
                source_media_sha256=lease.content_sha256,
                byte_length=lease.byte_length,
                created_at_utc=lease.created_at,
                expires_at_utc=lease.expires_at,
                consent_revision=1,
                dependency_generation="depgen_" + "c" * 64,
                probe_identity_sha256=probe_sha256,
                stream_index=observed.stream_index,
                timeline_mapping=timeline,
                mapping_receipt=mapping,
            )
        finally:
            self.cache.release_lease(lease)

    def request_body(self, *, idempotency_key: str = "11111111-2222-4333-8444-555555555555") -> dict:
        binding = self.service.current_binding(self.task_id)
        if binding is None:
            # A shape valid binding that is deliberately not the current one.
            binding = {
                "taskId": self.task_id,
                "taskRevision": 1,
                "sourceIdentity": self.source_identity,
                "sourceBindingId": "00000000-0000-4000-8000-0000000000aa",
                "sourceMediaSha256": "1" * 64,
                "dependencyGeneration": "depgen_" + "c" * 64,
                "semanticGenerationId": "00000000-0000-4000-8000-0000000000bb",
                "evidenceCatalogSha256": "6" * 64,
                "derivativeSha256": "2" * 64,
                "providerReceiptSha256": "3" * 64,
                "authorityEpoch": 0,
            }
        return {
            "schemaVersion": "navia-display-request/v1",
            "idempotencyKey": idempotency_key,
            "expected": binding,
            "expectedDisplayGenerationId": None,
            "policyId": "chapter-display-local-v1",
        }




def test_isolation_probe() -> None:
    """Prove that the imported application uses the OWNED pytest roots.

    The probe is a test function of THIS module, and this module is not
    collected by the suite (it does not match the ``test_*`` pattern).  It
    runs inside an ISOLATED pytest subprocess whose ambient environment
    points at decoy directories, so the conftest of the suite binds the
    owned roots before the application is imported.  It writes the observed
    roots to the path the parent named and never reads a private value.
    """

    import json
    import os
    from pathlib import Path

    import navia_runtime.app as app

    result_path = Path(os.environ["NAVIA_ISOLATION_PROBE_RESULT"])
    roots = {
        "database": str(app.default_db_path()),
        "mediaTaskRoot": str(app.default_media_task_root()),
        "mediaAsrTaskRoot": str(app.default_media_asr_task_root()),
        "downloadCacheRoot": str(app.default_media_download_cache_root()),
        "visionProviderDb": os.environ.get("NAVIA_VISION_PROVIDER_DB_PATH", "")
    }
    owned_marker = "navia-pytest-runtime-"
    decoys = [
        value
        for value in os.environ.get("NAVIA_ISOLATION_DECOY_ROOTS", "").split(os.pathsep)
        if value
    ]
    payload = {
        "roots": roots,
        "ownedRoot": next(
            (
                str(path)
                for path in Path(roots["database"]).resolve().parents
                if path.name.startswith(owned_marker)
            ),
            ""
        ),
        "databaseExists": Path(roots["database"]).exists(),
        "visionProviderDbExists": Path(roots["visionProviderDb"]).exists(),
        "decoyRoots": decoys
    }
    result_path.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")

    for label, value in roots.items():
        assert value, label
        assert owned_marker in value, (label, value)
        for decoy in decoys:
            assert not value.startswith(decoy), (label, value)
