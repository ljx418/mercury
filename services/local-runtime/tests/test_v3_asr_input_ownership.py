"""L1: real ASR owners composed together; only native inference is doubled."""

import hashlib
import wave

import pytest

from navia_runtime.modules.media_companion.acquisition.audio_ref import OWNER_FILE, TaskAudioStager
from navia_runtime.modules.media_companion.acquisition.contracts import AcquisitionAudioRef
from navia_runtime.modules.media_companion.acquisition.source_proof import SourceProofConsumer
from navia_runtime.modules.media_companion.acquisition.task_artifacts import TaskArtifactSandbox
from navia_runtime.modules.media_companion.acquisition.transcript_service import SenseVoiceTranscriptService
from navia_runtime.modules.media_companion.asr.funasr_llamacpp import FunAsrLlamaCppProviderAdapter
from navia_runtime.modules.media_companion.asr.native_process import NativeAsrProcessHost, NativeProcessResult
from navia_runtime.modules.media_companion.asr.provider import AsrProviderError


@pytest.mark.parametrize("tamper", [False, True])
def test_real_adapter_and_service_keep_the_after_validation_boundary(tmp_path, monkeypatch, tamper):
    task_id, acquisition = "media_task_" + "7" * 32, "mar_" + "6" * 32
    source = tmp_path / "neutral.wav"
    with wave.open(str(source), "wb") as writer:
        writer.setnchannels(1)
        writer.setsampwidth(2)
        writer.setframerate(16000)
        writer.writeframes(b"\x00\x00" * 16000)
    source.chmod(0o600)
    sandbox = TaskArtifactSandbox(tmp_path / "visual")
    sandbox.create(task_id)
    artifact = sandbox.import_private_file(task_id, "audio", source)
    reference = AcquisitionAudioRef(
        task_id=task_id, source_identity="portal:bilibili:BV1HTbi6LERi:123456:p1",
        acquisition_record_id=acquisition, artifact=artifact, duration_ms=1000,
        sample_rate_hz=16000, channels=1, sample_width_bytes=2,
    )
    install, tasks = tmp_path / "install", tmp_path / "asr"
    install.mkdir()
    for name in ("llama-funasr-sensevoice", "sensevoice-small-q8.gguf", "fsmn-vad.gguf"):
        (install / name).write_bytes(b"explicit-native-boundary-fixture")
    stager = TaskAudioStager(sandbox, tasks, tmp_path / "receipts.sqlite3")
    observed = {}

    def native_boundary(host, spec, **_):
        assert spec.task_id == task_id
        directory = tasks / task_id
        path = directory / "audio/current-part.wav"
        observed["before"] = [hashlib.sha256(p.read_bytes()).hexdigest()
                              for p in (path, directory / OWNER_FILE)]
        if tamper:
            data = bytearray(path.read_bytes())
            data[-1] ^= 1
            path.write_bytes(data)
        return NativeProcessResult(0, "1\n00:00:00,000 --> 00:00:00,100\nfixture speech\n",
            "[sensevoice] VAD ready: 1 segments\n[sensevoice] 1 vad segments\n", 0.001)

    monkeypatch.setattr(NativeAsrProcessHost, "run", native_boundary)
    providers = []

    def factory():
        provider = FunAsrLlamaCppProviderAdapter(install, tasks, model_id="funasr-sensevoice-small-q8")
        providers.append(provider)
        return provider

    service = SenseVoiceTranscriptService(stager, factory, lambda *_: {}, proof_stager=stager)
    consumer = SourceProofConsumer(transcript_service=service)
    arguments = dict(task_id=task_id, source_identity=reference.source_identity,
        acquisition_record_id=acquisition, audio=reference,
        release_input=lambda: sandbox.delete_artifact(task_id, artifact))
    if tamper:
        with pytest.raises(AsrProviderError) as caught:
            consumer.prove(**arguments)
        assert caught.value.code == "V3_MEDIA_TRANSCRIPT_CLEANUP_INCOMPLETE"
        assert service.private_audio_consumption(task_id) is None
    else:
        result = consumer.prove(**arguments)
        assert result["consumptionPublished"] is True
        assert service.private_audio_consumption(task_id) is not None
    assert observed["before"]
    assert not (tasks / task_id).exists()
    assert sum(p._host.active_process_count() for p in providers) == 0
