"""Explicit L2 qualification using original installed models and generated speech."""

import hashlib
import json
import os
from pathlib import Path
import subprocess
import wave

import pytest

from navia_runtime.modules.media_companion.acquisition.audio_ref import OWNER_FILE, TaskAudioStager
from navia_runtime.modules.media_companion.acquisition.contracts import AcquisitionAudioRef
from navia_runtime.modules.media_companion.acquisition.source_proof import SourceProofConsumer
from navia_runtime.modules.media_companion.acquisition.task_artifacts import TaskArtifactSandbox
from navia_runtime.modules.media_companion.acquisition.transcript_service import SenseVoiceTranscriptService
from navia_runtime.modules.media_companion.asr.funasr_llamacpp import FunAsrLlamaCppProviderAdapter
from navia_runtime.modules.media_companion.asr.provider import AsrProviderError


@pytest.mark.skipif(not os.environ.get("NAVIA_BOUNDED_NATIVE_MODEL_ROOT"),
                    reason="Requires explicit lawful native-model qualification assets")
def test_real_auxiliary_provider_preserves_input_until_after_validation(tmp_path):
    source = tmp_path / "generated-speech.wav"
    completed = subprocess.run([
        "/usr/bin/ffmpeg", "-nostdin", "-y", "-v", "error", "-f", "lavfi", "-i",
        "flite=text=This is a local speech verification sample for checking source audio.",
        "-ar", "16000", "-ac", "1", "-c:a", "pcm_s16le", str(source),
    ], capture_output=True, timeout=15)
    assert completed.returncode == 0
    source.chmod(0o600)
    with wave.open(str(source), "rb") as reader:
        duration_ms = round(reader.getnframes() / reader.getframerate() * 1000)
    task_id = "media_task_" + "8" * 32
    acquisition = "mar_" + "9" * 32
    sandbox = TaskArtifactSandbox(tmp_path / "visual")
    sandbox.create(task_id)
    artifact = sandbox.import_private_file(task_id, "audio", source)
    reference = AcquisitionAudioRef(
        task_id=task_id, source_identity="portal:bilibili:BV1HTbi6LERi:123456:p1",
        acquisition_record_id=acquisition, artifact=artifact, duration_ms=duration_ms,
        sample_rate_hz=16000, channels=1, sample_width_bytes=2,
    )
    tasks = tmp_path / "asr"
    stager = TaskAudioStager(sandbox, tasks, tmp_path / "receipts.sqlite3")
    facts = {"syntheticSpeech": True, "realVideo": False, "afterTranscribeInputExists": None}
    providers = []

    class ObservedProvider(FunAsrLlamaCppProviderAdapter):
        def transcribe(self, audio, **kwargs):
            stager._validate_recovery_owner(task_id, tasks / task_id)
            paths = (tasks / task_id / "audio/current-part.wav", tasks / task_id / OWNER_FILE)
            before = [hashlib.sha256(p.read_bytes()).hexdigest() for p in paths]
            result = super().transcribe(audio, **kwargs)
            facts["afterTranscribeInputExists"] = (tasks / task_id).is_dir()
            if facts["afterTranscribeInputExists"]:
                stager._validate_recovery_owner(task_id, tasks / task_id)
                facts["inputStillExact"] = [hashlib.sha256(p.read_bytes()).hexdigest() for p in paths] == before
            return result

    def factory():
        provider = ObservedProvider(Path(os.environ["NAVIA_BOUNDED_NATIVE_MODEL_ROOT"]), tasks,
                                    model_id="funasr-sensevoice-small-q8")
        providers.append(provider)
        return provider

    service = SenseVoiceTranscriptService(stager, factory, lambda *_: {}, proof_stager=stager)
    consumer = SourceProofConsumer(transcript_service=service)
    try:
        result = consumer.prove(
            task_id=task_id, source_identity=reference.source_identity,
            acquisition_record_id=acquisition, audio=reference, budget_seconds=90,
            release_input=lambda: sandbox.delete_artifact(task_id, artifact),
        )
        facts.update(consumptionPublished=result["consumptionPublished"],
                     failureCode=result["failureCode"], segmentCount=result["segmentCount"])
        assert facts["afterTranscribeInputExists"] is True
        assert facts["inputStillExact"] is True
        assert result["consumptionPublished"] is True
        assert service.private_audio_consumption(task_id) is not None
    except AsrProviderError as error:
        facts["failureCode"] = error.code
        raise
    finally:
        facts["stagingRemoved"] = not (tasks / task_id).exists()
        facts["activeNativeProcesses"] = sum(p._host.active_process_count() for p in providers)
        print(json.dumps(facts, sort_keys=True))
        assert facts["stagingRemoved"]
        assert facts["activeNativeProcesses"] == 0
