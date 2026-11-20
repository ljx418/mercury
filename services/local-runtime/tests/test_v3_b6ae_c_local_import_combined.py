"""Original T07: eight imported PNGs, >8 semantic chapters, early raw delete.

Import upload, verified ffmpeg preparation, WAV staging/consumption, barrier,
materializer, validator and immutable publisher are production owners. ASR
text and OCR/vision content are explicit authored boundaries, not model proof.
"""

from __future__ import annotations

import hashlib
import json
import subprocess
from types import SimpleNamespace
import wave

from fastapi.testclient import TestClient

from display_fixtures import DisplayComposition, require_ffmpeg
from test_wp_b_c4_orchestrator import Harness, TASK_ID, SOURCE, GENERATION
from wp_b_ac1_stack import Consent
from navia_runtime import app as runtime_app
from navia_runtime.modules.media_companion.acquisition.task_artifacts import TaskArtifactSandbox
from navia_runtime.modules.media_companion.acquisition.transcript_service import SenseVoiceTranscriptService
from navia_runtime.modules.media_companion.asr.provider import RawAsrTranscript
from navia_runtime.modules.media_companion.comprehension.quality import validate_grounded_comprehension
from navia_runtime.modules.media_companion.comprehension.service import MediaComprehensionService
from navia_runtime.modules.media_companion.comprehension.synthesis import MiniMaxGroundedSynthesisProvider
from navia_runtime.modules.media_companion.display_representation.contracts import canonical_hash
from navia_runtime.modules.media_companion.input_authority import MediaInputAuthority
from navia_runtime.modules.media_companion.product_materializer import MediaProductMaterializer


def _srt_time(milliseconds):
    seconds, milliseconds = divmod(milliseconds, 1000)
    minutes, seconds = divmod(seconds, 60)
    hours, minutes = divmod(minutes, 60)
    return f"{hours:02}:{minutes:02}:{seconds:02},{milliseconds:03}"


def test_local_import_eight_frames_twelve_chapters_and_display_refusal(tmp_path, monkeypatch):
    # Lossless PCM in MOV avoids an authored AAC priming ambiguity. This is
    # small media: one 64x48 frame/second, with the original duration policy.
    media = tmp_path / "authored.mov"
    authored = subprocess.run([
        require_ffmpeg(), "-nostdin", "-hide_banner", "-loglevel", "error", "-y",
        "-f", "lavfi", "-i", "testsrc=size=64x48:rate=1:duration=36",
        "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=16000:duration=36",
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "pcm_s16le",
        "-ac", "1", "-shortest", "-t", "36", str(media),
    ], capture_output=True, text=True, timeout=120)
    assert authored.returncode == 0, authored.stderr
    harness = Harness(tmp_path, media)
    composition = DisplayComposition(tmp_path, task_id=TASK_ID, source_identity=SOURCE)
    assert harness.store.database_path == composition.store.db_path
    observations = {}

    class AuthoredAsr:
        provider_id = "funasr_edge_local"
        model_id = "funasr-sensevoice-small-q8"

        def load(self):
            pass

        def transcribe(self, audio, *, timeout, cancel_event):
            assert not cancel_event.is_set()
            assert not harness.orchestrator.shared_input(harness.import_id).exists()
            assert harness.orchestrator.barriers.get(harness.import_id)["phase"] == "video_deleted"
            path = harness.stager.tasks_root / audio.task_id / audio.relative_path
            payload = path.read_bytes()
            with wave.open(str(path), "rb") as staged:
                assert (staged.getframerate(), staged.getnchannels(), staged.getsampwidth()) == (16000, 1, 2)
                frames, rate = staged.getnframes(), staged.getframerate()
                assert frames > 0
                pcm = staged.readframes(frames)
                assert len(pcm) == frames * staged.getnchannels() * staged.getsampwidth()
                duration_ms = frames * 1000 // rate
                assert duration_ms > 0
                observations.update(wav_frames=frames, wav_rate=rate, wav_duration_ms=duration_ms)
                observations["pcm_sha256"] = hashlib.sha256(pcm).hexdigest()
            observations["wav_sha256"] = hashlib.sha256(payload).hexdigest()
            observations["wav_bytes"] = len(payload)
            # Production compacts twelve raw segments per catalog item. Keep
            # actual WAV timing and let that unchanged owner produce 24 items.
            segment_count = 24 * 12
            assert duration_ms >= segment_count
            observations["authored_segment_count"] = segment_count
            srt = []
            for index in range(segment_count):
                start = index * duration_ms // segment_count
                end = (index + 1) * duration_ms // segment_count
                srt.append(f"{index + 1}\n{_srt_time(start)} --> {_srt_time(end)}\n"
                           f"Authored observation {index + 1:02} identifies this timed local sample.\n")
            return RawAsrTranscript(
                provider_id=self.provider_id, model_id=self.model_id, task_id=audio.task_id,
                format="srt", text="\n".join(srt), elapsed_seconds=0.1, vad_segment_count=segment_count,
            )

        def close(self):
            pass

    transcript = SenseVoiceTranscriptService(
        harness.stager, AuthoredAsr, harness.coordinator.sandbox.cleanup,
        barrier_terminal=harness.orchestrator.transcript_terminal,
    )
    harness.orchestrator.transcript_service = transcript
    actual_start = transcript.start

    def start(task_id):
        assert task_id == TASK_ID
        barrier = harness.orchestrator.barriers.get(harness.import_id)
        assert barrier["phase"] == "video_deleted"
        assert not harness.orchestrator.shared_input(harness.import_id).exists()
        assert harness.stager.receipt(task_id)["manifestSha256"] == barrier["audioOwnerReceiptSha256"]
        observations["deleted_before_start"] = True
        return actual_start(task_id)

    monkeypatch.setattr(transcript, "start", start)
    receipts = harness.orchestrator.run(harness.import_id)
    assert receipts["frameCount"] == 8
    assert receipts["barrierPhase"] in {"video_deleted", "transcript_terminal"}
    assert observations["deleted_before_start"] is True
    terminal = transcript.wait(TASK_ID, timeout=30)
    result = terminal.get("result") or {}
    terminal_facts = {
        "state": terminal.get("state"), "resultStatus": result.get("status"),
        "failureCode": result.get("failureCode"), "segmentCount": result.get("segmentCount"),
        "wavFrames": observations.get("wav_frames"), "wavRate": observations.get("wav_rate"),
        "wavDurationMs": observations.get("wav_duration_ms"),
        "authoredSegmentCount": observations.get("authored_segment_count"),
        "barrierPhase": harness.orchestrator.barriers.get(harness.import_id)["phase"],
    }
    assert terminal["state"] == "succeeded", json.dumps(terminal_facts, sort_keys=True)[:1024]
    parsed_segments = transcript.private_segments(TASK_ID)
    assert len(parsed_segments) == 24 * 12
    assert parsed_segments[0]["startMs"] == 0
    assert parsed_segments[-1]["endMs"] == observations["wav_duration_ms"]
    consumption = transcript.private_audio_consumption(TASK_ID)
    assert consumption is not None
    assert consumption.staged_sha256 == observations["wav_sha256"]
    assert consumption.byte_length == observations["wav_bytes"]
    imported = harness.orchestrator.imported_visual_receipt(TASK_ID)
    assert len(imported["frames"]) == 8
    frame_root = harness._preparer(TASK_ID, SOURCE, media).visual_root
    for frame in imported["frames"]:
        path = frame_root / (frame["artifact"]["artifactId"] + ".png")
        assert path.is_file()
        assert hashlib.sha256(path.read_bytes()).hexdigest() == frame["artifact"]["sha256"]

    visual = TaskArtifactSandbox(tmp_path / "visual-product")

    class Projection:
        def get(self, task_id):
            assert transcript.get(task_id)["state"] == "succeeded"
            return {"taskId": task_id, "sourceIdentity": SOURCE, "sourceTitle": "Authored local input",
                    "state": "succeeded", "terminal": True,
                    "segments": list(transcript.private_segments(task_id))}

    class OcrBoundary:
        def __init__(self, sandbox):
            self.sandbox = sandbox

        def observe(self, task_id, artifact):
            assert self.sandbox.private_path(task_id, artifact).read_bytes().startswith(b"\x89PNG")
            return SimpleNamespace(blocks=(SimpleNamespace(text="Authored local label"),))

    class VisionBoundary:
        def __init__(self, sandbox, *unused):
            self.sandbox = sandbox

        def dispatch(self, selected):
            assert self.sandbox.private_path(selected.task_id, selected.artifact).read_bytes().startswith(b"\x89PNG")
            return SimpleNamespace(caption="Authored local frame observation")

    def forbidden(*args, **kwargs):
        raise AssertionError("local input must not resolve portal media or start a display decoder")

    import navia_runtime.modules.media_companion.product_materializer as materializer_module
    monkeypatch.setattr(materializer_module, "LocalOcrAdapter", OcrBoundary)
    monkeypatch.setattr(materializer_module, "GovernedMediaVisionAdapter", VisionBoundary)
    monkeypatch.setattr(composition.cache, "borrow_exact", forbidden)
    monkeypatch.setattr(composition.service, "_sandbox_factory", forbidden)
    composition.store.reserve_source_authority(SOURCE, TASK_ID, "bilibili", "owned-local-fixture", 1)
    materializer = MediaProductMaterializer(
        composition.store, Projection(), composition.private_root,
        visual_sandbox=visual, visual_downloader_resolver=forbidden,
        imported_visual_receipt=harness.orchestrator.imported_visual_receipt,
        vision_consent=Consent(), vision_providers=object(), vision_adapters=object(),
        visual_terminal=harness.orchestrator.visual_terminal,
    )
    materializer._imported_frame_root = lambda _task_id: frame_root
    legacy = materializer.materialize_visual(TASK_ID, "unused-local-route")
    assert legacy["state"] == "ready"
    assert harness.orchestrator.barriers.get(harness.import_id)["phase"] == "cleaned"
    assert not harness.orchestrator.shared_input(harness.import_id).exists()
    evidence = legacy["projections"]["evidenceCatalog"]
    catalog_before = canonical_hash(evidence)
    assert sum(item["kind"] == "frame" for item in evidence) == 8
    spoken = sorted((item for item in evidence if item["kind"] == "transcript"),
                    key=lambda item: item["timestampStartMs"])
    assert len(spoken) == 24
    ordered = sorted(evidence, key=lambda item: (
        item["timestampStartMs"], item["timestampEndMs"], item["evidenceId"]))
    catalog_hash = canonical_hash([{key: item[key] for key in (
        "evidenceId", "contentSha256", "timestampStartMs", "timestampEndMs")} for item in ordered])
    coverage = [spoken[index]["evidenceId"] for index in (0, 12, 23)]
    candidate = {
        "brief": {"text": "Twelve timed observations describe the authored local sequence and its staged audio.",
                  "evidenceIds": coverage},
        "claims": [
            {"text": "The opening and middle samples identify the local sequence.", "evidenceIds": coverage[:2]},
            {"text": "The final sample closes the authored temporal sequence.", "evidenceIds": coverage[1:]},
        ],
        "chapters": [{
            "title": f"Local chapter {index + 1:02}",
            "thesis": f"Authored chapter {index + 1:02} describes its own pair of timed local observations.",
            "evidenceIds": [item["evidenceId"] for item in spoken[index * 2:index * 2 + 2]],
            "relationToPrevious": "opening" if index == 0 else ("conclusion" if index == 11 else "continuation"),
        } for index in range(12)],
        "unresolvedEvidenceConflict": False,
    }
    # The adapter's boundary contract names the actual ordered catalog, not
    # the transcript subset; tied frame/OCR/vision records remain authoritative.
    for chapter, boundary in ((candidate["chapters"][0], ordered[0]),
                              (candidate["chapters"][-1], ordered[-1])):
        if boundary["evidenceId"] not in chapter["evidenceIds"]:
            chapter["evidenceIds"].append(boundary["evidenceId"])
    assert MiniMaxGroundedSynthesisProvider._stage_b_temporal_candidate_valid(candidate, ordered)
    receipt = {
        "providerId": "offline-fixture", "modelId": "authored-local-candidate",
        "outboundDerivedTextSha256": hashlib.sha256(b"authored-local-candidate").hexdigest(),
        "requestCount": 1, "rawVideoUploadCount": 0, "rawAudioUploadCount": 0,
        "frameByteUploadCount": 0, "cookieUploadCount": 0, "apiKeyDisclosureCount": 0,
        "localPathUploadCount": 0, "endpointClass": "offline_local",
        "structureMode": "offline_deterministic", "attemptId": "attempt-" + "d" * 32,
        "latencyMs": 1, "requestSha256": hashlib.sha256(b"local-request").hexdigest(),
        "responseSha256": hashlib.sha256(b"local-response").hexdigest(), "finishReason": "stop",
    }
    derivative = validate_grounded_comprehension(
        candidate, ordered, task_id=TASK_ID, task_revision=legacy["revision"],
        source_identity=SOURCE, evidence_catalog_sha256=catalog_hash,
        media_duration_ms=receipts["durationMs"], receipt=receipt,
        schema_version="v3-media-grounded-comprehension/v2.1", provider_receipt_extras=receipt,
    )
    assert derivative["quality"]["status"] == "complete", derivative["quality"]
    assert len(derivative["chapters"]) == 12 > 8
    assert ordered[0]["evidenceId"] in derivative["chapters"][0]["evidenceIds"]
    assert ordered[-1]["evidenceId"] in derivative["chapters"][-1]["evidenceIds"]
    seed_frames = [item for item in evidence if item["kind"] == "frame"]
    assert any(not any(chapter["startMs"] <= frame["timestampStartMs"] < chapter["endMs"]
                       for frame in seed_frames) for chapter in derivative["chapters"])
    assert canonical_hash(evidence) == catalog_before
    comprehension = MediaComprehensionService(composition.store, composition.private_root,
                                             storage_accountant=composition.accountant)
    comprehension._save_grounded_v2_1(derivative)
    semantic = composition.store.semantic_generation(TASK_ID, composition.store.head(TASK_ID)["semanticGenerationId"])
    path = composition.private_root / semantic["relativePath"]
    original = path.read_bytes()
    assert json.loads(original)["chapters"] == derivative["chapters"]
    authority = MediaInputAuthority(
        task_store=composition.store, local_import_store=harness.store,
        private_root=composition.private_root, generation_resolver=lambda _task_id: GENERATION,
    )
    composition.service._input_authority = authority
    assert authority.load_source_consumption(TASK_ID) is None
    assert composition.service.current_binding(TASK_ID) is None
    baseline = composition.accountant.usage()
    extension = "e" * 32
    origin = "chrome-extension://" + extension
    monkeypatch.setenv("NAVIA_LOCAL_FILES_EXTENSION_ID", extension)
    monkeypatch.setattr(runtime_app, "media_display_service", composition.service)
    runtime_app.companion_session_broker.clear()
    with TestClient(runtime_app.app) as client:
        session = client.post("/v1/companion/sessions", headers={"Origin": origin})
        assert session.status_code == 201
        headers = {"Origin": origin, "Authorization": "Bearer " + session.json()["data"]["token"]}
        workspace = client.get(f"/v2/media/tasks/{TASK_ID}/workspace", headers=headers)
        assert workspace.status_code == 200
        workspace = workspace.json()["data"]["workspace"]
        assert workspace["semanticState"] == "legacy_readonly"
        assert workspace["display"]["state"] == "unavailable"
        # Existing helper supplies deliberately non-authoritative, shape-valid
        # expected fields for this refusal; it does not fabricate source proof.
        refused = client.post(f"/v2/media/tasks/{TASK_ID}/display-representations",
                              headers=headers, json=composition.request_body())
        assert refused.status_code == 422, refused.text
        assert refused.json()["error"]["code"] == "DISPLAY_SOURCE_UNAVAILABLE"
    assert composition.store.latest_display_operation(TASK_ID) is None
    assert composition.accountant.usage() == baseline
    assert path.read_bytes() == original
    assert composition.store.get(TASK_ID) == legacy
    assert canonical_hash(composition.store.get(TASK_ID)["projections"]["evidenceCatalog"]) == catalog_before
