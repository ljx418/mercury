"""F2 actual WAV staging lineage and one-time catalog translation.

The PCM, staging owner, SQLite receipts, video/remux observations, authority,
and materializer are real. ASR text is authored at the local adapter boundary;
no model, Provider, browser, remote acquisition, or cloud action is used.
Only strict mapping receipts/digests are persisted, not sample vectors.
"""

from __future__ import annotations

import copy
import hashlib
import io
import json
import os
import shutil
import stat
import subprocess
import time
import wave
from dataclasses import FrozenInstanceError, replace
from fractions import Fraction
from pathlib import Path
from types import SimpleNamespace

import pytest

from display_fixtures import SOURCE_IDENTITY, TASK_ID, authored_derivative, build_h264_clip, frozen_semantic_projection, require_ffmpeg
from navia_runtime.modules.media_companion.acquisition import audio_consumption as consumption_module
from navia_runtime.modules.media_companion.acquisition.audio_ref import TaskAudioStager
from navia_runtime.modules.media_companion.acquisition.contracts import AcquisitionAudioRef
from navia_runtime.modules.media_companion.acquisition.task_artifacts import TaskArtifactSandbox
from navia_runtime.modules.media_companion.acquisition.timeline_provenance import (
    build_mapping_receipt, compare_observations, input_track_hash, observe_container,
    page_identity_hash, probe_identity, rational_object, remux_identity_hash, selected_representation_hash,
    timeline_mapping_from_receipt,
)
from navia_runtime.modules.media_companion.acquisition.transcript_service import (
    SenseVoiceTranscriptService, TranscriptTask,
)
from navia_runtime.modules.media_companion.asr.provider import AsrProviderError, RawAsrTranscript
from navia_runtime.modules.media_companion.comprehension.service import MediaComprehensionService
from navia_runtime.modules.media_companion.display_representation.contracts import canonical_bytes
from navia_runtime.modules.media_companion.display_representation.identity import derive_uuid
from navia_runtime.modules.media_companion.display_representation.service import DisplayRepresentationService
from navia_runtime.modules.media_companion.display_representation.storage import DisplayStorageAccountant
from navia_runtime.modules.media_companion.input_authority import MediaInputAuthority
from navia_runtime.modules.media_companion.media_cache import MediaDownloadCache
from navia_runtime.modules.media_companion.product_materializer import MediaProductMaterializer
from navia_runtime.modules.media_companion.task_store import MediaTaskStore, MediaTaskStoreError


ACQUISITION = "mar_" + "b" * 32
ORIGIN = Fraction(1, 4)


def _wav():
    stream = io.BytesIO()
    with wave.open(stream, "wb") as writer:
        writer.setnchannels(1)
        writer.setsampwidth(2)
        writer.setframerate(16000)
        writer.writeframes(b"\x01\x00" * 16000)
    return stream.getvalue()


class AuthoredAsrBoundary:
    provider_id = "funasr_edge_local"
    model_id = "funasr-sensevoice-small-q8"

    def __init__(self, root, *, failure=False):
        self.root = root
        self.failure = failure
        self.consumed_sha256 = None

    def load(self):
        pass

    def transcribe(self, audio, *, timeout, cancel_event):
        if self.failure:
            raise AsrProviderError("V3_ASR_PROCESS_FAILED", "Authored ASR boundary fault")
        self.consumed_sha256 = hashlib.sha256((self.root / audio.task_id / audio.relative_path).read_bytes()).hexdigest()
        return RawAsrTranscript(
            provider_id=self.provider_id, model_id=self.model_id, task_id=audio.task_id,
            format="srt", text="1\n00:00:00,000 --> 00:00:01,000\nAn authored, precisely bounded PCM observation.\n",
            elapsed_seconds=0.1, vad_segment_count=1,
        )

    def close(self):
        pass


def _transcript(root, *, failure=False, cleanup_failure=False):
    sandbox = TaskArtifactSandbox(root / "acquisition")
    sandbox.create(TASK_ID)
    payload = _wav()
    artifact = sandbox.write_bytes(TASK_ID, "audio", payload)
    reference = AcquisitionAudioRef(
        task_id=TASK_ID, source_identity=SOURCE_IDENTITY, acquisition_record_id=ACQUISITION,
        artifact=artifact, duration_ms=1000, sample_rate_hz=16000, channels=1, sample_width_bytes=2,
    )
    stager = TaskAudioStager(sandbox, root / "asr")
    boundary = AuthoredAsrBoundary(stager.tasks_root, failure=failure)

    def cleanup(task_id):
        if cleanup_failure:
            raise OSError("Authored acquisition cleanup fault")
        return sandbox.cleanup(task_id)

    service = SenseVoiceTranscriptService(stager, lambda: boundary, cleanup)
    service.create(TranscriptTask(reference))
    return SimpleNamespace(service=service, stager=stager, boundary=boundary, sandbox=sandbox, reference=reference, payload=payload)


def _restart_transcript(fixture):
    sandbox = TaskArtifactSandbox(fixture.sandbox.root)
    stager = TaskAudioStager(sandbox, fixture.stager.tasks_root, fixture.stager.receipt_db_path)

    def forbid():
        pytest.fail("loading durable consumption must not start ASR")

    return SenseVoiceTranscriptService(stager, forbid, sandbox.cleanup)


def _consumption_path(fixture, task_id=TASK_ID):
    return fixture.stager.tasks_root / ".audio-consumption" / (task_id + ".json")


@pytest.fixture(scope="module")
def movie(tmp_path_factory):
    root = tmp_path_factory.mktemp("audio-lineage-movie")
    video = build_h264_clip(root / "pre-mux", frame_count=10, fps=10)
    # Finalize the strict proof within one real observation window; no sample
    # vectors escape this fixture setup or survive into later ASR consumers.
    started = time.monotonic()
    before = observe_container(Path(video["path"]))
    wav = root / "authored-pcm.wav"
    wav.write_bytes(_wav())
    output = root / "movie.mkv"
    command = [
        require_ffmpeg(), "-nostdin", "-v", "error", "-y", "-i", str(video["path"]),
        "-itsoffset", "0.25", "-i", str(wav), "-map", "0:v:0", "-map", "1:a:0", "-c", "copy", str(output),
    ]
    completed = subprocess.run(command, capture_output=True, timeout=60)
    assert completed.returncode == 0, completed.stderr[-1000:]
    observed = observe_container(output)
    assert observed.audio_stream_index is not None
    assert before.input_time_base != observed.output_time_base
    receipt = _mapping_from_observations(before, observed, hashlib.sha256(output.read_bytes()).hexdigest())
    assert time.monotonic() - started <= 10
    return SimpleNamespace(output=output, receipt=receipt)


@pytest.fixture
def lineage(tmp_path, movie):
    transcript = _transcript(tmp_path / "transcript")
    assert transcript.service.run(TASK_ID)["state"] == "succeeded"
    store = MediaTaskStore(tmp_path / "tasks.sqlite3")
    store.create(TASK_ID, SOURCE_IDENTITY)
    cache = MediaDownloadCache(tmp_path / "cache", store.db_path)

    def produce(destination):
        shutil.copyfile(movie.output, destination)
        destination.chmod(0o600)

    cache.get_or_create(SOURCE_IDENTITY, produce)
    entry = cache.lookup_exact(SOURCE_IDENTITY)
    authority = MediaInputAuthority(
        task_store=store, private_root=tmp_path / "private",
        transcript_audio_resolver=transcript.service.private_audio_consumption,
    )
    facts = {
        "task_id": TASK_ID, "source_identity": SOURCE_IDENTITY, "acquisition_record_id": ACQUISITION,
        "source_media_sha256": entry["contentSha256"], "cache_entry_generation": entry["cacheEntryGeneration"],
        "audio_output_sha256": hashlib.sha256(transcript.payload).hexdigest(), "audio_output_origin": ORIGIN,
    }
    yield SimpleNamespace(authority=authority, transcript=transcript, store=store, cache=cache, entry=entry,
                          facts=facts, movie=movie, root=tmp_path)
    store.close()


def _mapping_from_observations(before, output, output_sha256):
    observation = compare_observations(
        before, output, transform_class="affine_remux",
        audio_output_sha256=hashlib.sha256(_wav()).hexdigest(), audio_output_origin=ORIGIN,
    )
    page = page_identity_hash(source_identity=SOURCE_IDENTITY, bvid="BV11fixture", playback_unit="41828944992", part="p1")
    return build_mapping_receipt(
        observation, acquisition_record_id=ACQUISITION, source_identity=SOURCE_IDENTITY,
        page_identity_sha256=page,
        selected_representation_sha256=selected_representation_hash(
            page_identity_sha256=page, video_representation_id="owned-video", audio_representation_id="owned-pcm",
            video_codec=before.codec, audio_codec="pcm_s16le", width=before.width, height=before.height,
        ),
        input_track_sha256=input_track_hash(
            codec=before.codec, codec_extradata_sha256=before.codec_extradata_sha256,
            time_base=rational_object(before.input_time_base), stream_index=before.stream_index,
            sample_payload_sequence_sha256=before.sample_payload_sequence_sha256,
        ),
        output_video_sha256=output_sha256, probe_identity_sha256=probe_identity(),
        remux_identity_sha256=remux_identity_hash(
            transform_class="affine_remux", executable_sha256=hashlib.sha256(Path(require_ffmpeg()).read_bytes()).hexdigest(),
            configuration={
                "mode": "full-part-presentation", "container": "matroska", "videoCodec": before.codec,
                "audioCodec": "pcm_s16le", "trim": False, "speed": False, "reencode": False,
            },
        ),
    )


def _strict_mapping(fixture):
    receipt = copy.deepcopy(fixture.movie.receipt)
    assert receipt["outputVideoSha256"] == fixture.entry["contentSha256"]
    return receipt


def _register_mapping(fixture):
    mapping = _strict_mapping(fixture)
    entry = fixture.entry
    binding = derive_uuid("navia-source-binding/v1", SOURCE_IDENTITY, entry["cacheEntryGeneration"])
    fixture.authority.record_source_consumption(
        TASK_ID, source_binding_id=binding, acquisition_record_id=ACQUISITION,
        cache_entry_generation=entry["cacheEntryGeneration"], source_media_sha256=entry["contentSha256"],
        byte_length=entry["byteLength"], created_at_utc=entry["createdAt"], expires_at_utc=entry["expiresAt"],
        consent_revision=1, dependency_generation="depgen_" + "c" * 64,
        probe_identity_sha256=mapping["probeIdentitySha256"], stream_index=mapping["streamIndex"],
        timeline_mapping=timeline_mapping_from_receipt(mapping), mapping_receipt=mapping,
    )
    return binding, mapping


def _bind_finalized_cache_proof(fixture):
    mapping = _strict_mapping(fixture)
    fixture.store.reserve_source_authority(SOURCE_IDENTITY, TASK_ID, "bilibili", "owned-audio-lineage", 1)
    fixture.authority._generation_resolver = lambda task_id: "depgen_" + "c" * 64
    context = {
        "content_sha256": fixture.entry["contentSha256"], "cache_entry_generation": fixture.entry["cacheEntryGeneration"],
        "byte_length": fixture.entry["byteLength"], "task_id": TASK_ID, "acquisition_record_id": ACQUISITION,
        "dependency_generation": "depgen_" + "c" * 64, "consent_revision": 1,
    }
    assert fixture.cache.bind_acquisition_receipt(SOURCE_IDENTITY, receipt=mapping, **context)
    return mapping, context


def _record_finalized(fixture, mapping, **changes):
    arguments = {
        "task_id": TASK_ID, "source_identity": SOURCE_IDENTITY, "cache": fixture.cache,
        "mapping_receipt": mapping, "acquisition_record_id": ACQUISITION,
        "dependency_generation": "depgen_" + "c" * 64, "consent_revision": 1,
    }
    return fixture.authority.record_portal_consumption(**{**arguments, **changes})


@pytest.mark.parametrize("index", range(8))
def test_portal_authority_first_predicate_is_precise_and_short_circuited(index):
    from navia_runtime.modules.media_companion import source_producer_diagnostics as diagnostic

    source = SOURCE_IDENTITY if index != 2 else SOURCE_IDENTITY.replace("bilibili", "other")
    facts = {"route": "automatic_acquisition", "sourceIdentity": source}
    row = {"task_id": TASK_ID, "source_identity": source, "consent_policy_revision": 2, "state": "active"}
    if index == 0:
        facts["route"] = "explicit_local_media_asr"
        facts["sourceIdentity"] = "malformed-later-predicate-must-not-run"
    elif index == 1:
        facts["sourceIdentity"] = "foreign"
    elif index == 3:
        row = None
    elif index == 4:
        row["task_id"] = "foreign"
    elif index == 5:
        row["source_identity"] = "foreign"
    elif index == 6:
        row["consent_policy_revision"] = 1
    elif index == 7:
        row["state"] = "cancelled"
    refusal = MediaInputAuthority._portal_authority_refusal(facts, row, TASK_ID, source, 2)
    assert refusal == diagnostic.QUALIFICATION_AUTHORITY_REFUSALS[index]
    trace = diagnostic.ProducerTrace(task_id=TASK_ID)
    trace.refuse(diagnostic.STAGE_MAPPING_FINALIZATION, refusal)
    assert trace.stage_fact(diagnostic.STAGE_MAPPING_FINALIZATION)["outcome"] == "unreached"
    trace.refuse(diagnostic.STAGE_QUALIFICATION, refusal)
    trace.refuse(diagnostic.STAGE_QUALIFICATION, diagnostic.REFUSAL_QUALIFICATION_AUTHORITY)
    assert trace.stage_fact(diagnostic.STAGE_QUALIFICATION)["refusal"] == refusal


@pytest.mark.parametrize("change", [None, "missing", "task", "consent", "state"])
def test_real_store_revision_two_portal_callback_and_authority_refusals(lineage, change):
    from navia_runtime.modules.media_companion import source_producer_diagnostics as diagnostic

    mapping = _strict_mapping(lineage)
    context = dict(content_sha256=lineage.entry["contentSha256"],
        cache_entry_generation=lineage.entry["cacheEntryGeneration"], byte_length=lineage.entry["byteLength"],
        task_id=TASK_ID, acquisition_record_id=ACQUISITION,
        dependency_generation="depgen_" + "c" * 64, consent_revision=2)
    lineage.authority._generation_resolver = lambda _: context["dependency_generation"]
    assert lineage.cache.bind_acquisition_receipt(SOURCE_IDENTITY, receipt=mapping, **context)
    if change != "missing":
        lineage.store.reserve_source_authority(SOURCE_IDENTITY,
            "media_task_" + "f" * 32 if change == "task" else TASK_ID,
            "bilibili", "owned-revision-two", 1 if change == "consent" else 2)
    if change == "state":
        lineage.store.mark_source_authority(TASK_ID, "cancelled")
    lineage.authority.record_audio_extraction(**lineage.facts)
    trace = diagnostic.ProducerTrace(task_id=TASK_ID)
    result = _record_finalized(lineage, mapping, consent_revision=2, producer_trace=trace)
    if change is None:
        assert result is not None
        assert result["consentRevision"] == 2
        assert trace.stage_fact(diagnostic.STAGE_QUALIFICATION)["outcome"] == "reached"
    else:
        assert result is None
        assert trace.stage_fact(diagnostic.STAGE_QUALIFICATION)["refusal"] == "qualification_authority_" + change
        assert lineage.authority.load_source_consumption(TASK_ID) is None


def _materializer(fixture, *, route="credentialed_media_asr"):
    class Projection:
        def get(self, task_id):
            return {
                "taskId": task_id, "sourceIdentity": SOURCE_IDENTITY, "state": "succeeded", "terminal": True,
                # The ACTUAL route of this projection: the ASR route is the
                # WAV-local one and the subtitle route keeps the movie time.
                "route": route,
                "segments": list(fixture.transcript.service.private_segments(task_id)),
            }

    return MediaProductMaterializer(
        fixture.store, Projection(), fixture.root / "private",
        audio_origin_resolver=fixture.authority.audio_origin_milliseconds,
    )


def test_successful_consumption_fact_is_actual_read_only_task_bound_and_private(tmp_path):
    fixture = _transcript(tmp_path)
    service = fixture.service
    assert service.private_audio_consumption(TASK_ID) is None
    assert service.run(TASK_ID)["state"] == "succeeded"
    fact = service.private_audio_consumption(TASK_ID)
    assert fact.task_id == TASK_ID and fact.source_identity == SOURCE_IDENTITY
    assert fact.acquisition_record_id == ACQUISITION
    assert fact.source_sha256 == fact.staged_sha256 == fixture.boundary.consumed_sha256
    assert fact.staged_sha256 == hashlib.sha256(fixture.payload).hexdigest()
    assert fact.byte_length == len(fixture.payload)
    with pytest.raises(FrozenInstanceError):
        fact.staged_sha256 = "0" * 64
    assert service.private_audio_consumption("media_task_" + "f" * 32) is None
    assert not any("sha256" in key.lower() for key in service.get(TASK_ID))
    assert fixture.sandbox.active_task_count() == 0
    assert not (fixture.stager.tasks_root / TASK_ID).exists()


@pytest.mark.parametrize("terminal", ["cancelled", "failed", "cleanup_failed"])
def test_unsuccessful_asr_never_exports_consumption_fact(tmp_path, terminal):
    fixture = _transcript(tmp_path, failure=terminal == "failed", cleanup_failure=terminal == "cleanup_failed")
    if terminal == "cancelled":
        assert fixture.service.cancel(TASK_ID)["state"] == "cancelled"
    else:
        assert fixture.service.run(TASK_ID)["state"] == "failed"
    assert fixture.service.private_audio_consumption(TASK_ID) is None
    if terminal == "cleanup_failed":
        fixture.sandbox.cleanup(TASK_ID)


@pytest.mark.parametrize("changed", ["receipt", "actual_staged_bytes"])
def test_changed_staging_cannot_export_original_wav_as_consumed(tmp_path, changed):
    fixture = _transcript(tmp_path)
    audio, receipt = fixture.service._staged_audio[TASK_ID]
    if changed == "receipt":
        fixture.service._staged_audio[TASK_ID] = (audio, replace(receipt, staged_sha256="0" * 64))
    else:
        path = fixture.stager.tasks_root / TASK_ID / audio.relative_path
        payload = bytearray(path.read_bytes())
        payload[-1] ^= 1
        path.write_bytes(payload)
    assert fixture.service.run(TASK_ID)["state"] == "succeeded"
    assert fixture.service.private_audio_consumption(TASK_ID) is None


def test_exact_extraction_receipt_replay_is_immutable(lineage):
    authority = lineage.authority
    first = authority.record_audio_extraction(**lineage.facts)
    path = authority._audio_extraction_path(TASK_ID, ACQUISITION)
    payload = path.read_bytes()
    assert authority.record_audio_extraction(**lineage.facts) == first
    assert path.read_bytes() == payload
    assert set(first) == {
        "schemaVersion", "taskId", "sourceIdentity", "acquisitionRecordId", "sourceMediaSha256",
        "cacheEntryGeneration", "audioOutputSha256", "audioOutputOrigin",
    }
    with pytest.raises(ValueError, match="different facts"):
        authority.record_audio_extraction(**{**lineage.facts, "audio_output_sha256": "0" * 64})
    assert path.read_bytes() == payload


def test_exact_wav_source_and_acquisition_bind_before_one_time_catalog_translation(lineage):
    lineage.authority.record_audio_extraction(**lineage.facts)
    assert lineage.authority.audio_origin_milliseconds(TASK_ID) is None
    _register_mapping(lineage)
    assert lineage.authority.audio_origin_milliseconds(TASK_ID) == 250
    assert lineage.authority.load_source_consumption(TASK_ID) is not None
    service = _materializer(lineage)
    original = list(lineage.transcript.service.private_segments(TASK_ID))
    translated = service._translated_segments(TASK_ID, original)
    assert (original[0]["startMs"], original[0]["endMs"]) == (0, 1000)
    assert (translated[0]["startMs"], translated[0]["endMs"]) == (250, 1250)
    assert service._translated_segments(TASK_ID, original) == translated
    product = service.materialize(TASK_ID)
    evidence = product["projections"]["evidenceCatalog"]
    assert (evidence[0]["timestampStartMs"], evidence[0]["timestampEndMs"]) == (250, 1250)
    assert service.materialize(TASK_ID) == product
    assert list(lineage.transcript.service.private_segments(TASK_ID)) == original


def test_r8_the_subtitle_route_is_never_shifted_by_the_real_nonzero_origin(lineage):
    """R8: the SAME real 250 ms lineage, on the SUBTITLE route.

    The origin is the same real non-zero one and the subtitle route keeps
    the MOVIE time.  The production guard is not relaxed and the original
    expectation is not changed to zero.
    """

    lineage.authority.record_audio_extraction(**lineage.facts)
    _register_mapping(lineage)
    assert lineage.authority.audio_origin_milliseconds(TASK_ID) == 250
    service = _materializer(lineage, route="credentialed_subtitle")
    original = list(lineage.transcript.service.private_segments(TASK_ID))
    translated = service._translated_segments(TASK_ID, original)
    assert (original[0]["startMs"], original[0]["endMs"]) == (0, 1000)
    assert (translated[0]["startMs"], translated[0]["endMs"]) == (0, 1000)
    product = service.materialize(TASK_ID)
    evidence = product["projections"]["evidenceCatalog"]
    assert (evidence[0]["timestampStartMs"], evidence[0]["timestampEndMs"]) == (0, 1000)


@pytest.mark.parametrize("field,value", [
    ("source_identity", "portal:bilibili:BV11other:41828944992:p1"),
    ("acquisition_record_id", "mar_" + "f" * 32),
    ("source_media_sha256", "0" * 64),
    ("cache_entry_generation", "11111111-2222-4333-8444-555555555555"),
    ("audio_output_sha256", "0" * 64),
])
def test_wrong_extraction_binding_keeps_v1_times_and_disables_display(lineage, field, value):
    lineage.authority.record_audio_extraction(**{**lineage.facts, field: value})
    _register_mapping(lineage)
    assert lineage.authority.audio_origin_milliseconds(TASK_ID) is None
    assert lineage.authority.load_source_consumption(TASK_ID) is None
    segments = list(lineage.transcript.service.private_segments(TASK_ID))
    assert _materializer(lineage)._translated_segments(TASK_ID, segments) == segments


@pytest.mark.parametrize("field,value", [
    ("task_id", "media_task_" + "f" * 32), ("source_identity", "portal:bilibili:BV11other:41828944992:p1"),
    ("acquisition_record_id", "mar_" + "f" * 32), ("source_sha256", "0" * 64),
    ("staged_sha256", "0" * 64), ("byte_length", 0),
])
def test_wrong_asr_consumption_fact_keeps_v1_times_and_disables_display(lineage, field, value):
    lineage.authority.record_audio_extraction(**lineage.facts)
    _register_mapping(lineage)
    fact = lineage.transcript.service.private_audio_consumption(TASK_ID)
    lineage.authority._transcript_audio_resolver = lambda task_id: replace(fact, **{field: value})
    assert lineage.authority.audio_origin_milliseconds(TASK_ID) is None
    assert lineage.authority.load_source_consumption(TASK_ID) is None
    segments = list(lineage.transcript.service.private_segments(TASK_ID))
    assert _materializer(lineage)._translated_segments(TASK_ID, segments) == segments


def test_missing_asr_owner_cannot_use_an_encoded_packet_origin_as_offset(lineage):
    lineage.authority.record_audio_extraction(**lineage.facts)
    _register_mapping(lineage)
    lineage.authority._transcript_audio_resolver = None
    assert lineage.authority.audio_origin_milliseconds(TASK_ID) is None
    assert lineage.authority.load_source_consumption(TASK_ID) is None


def test_rehashed_wrong_wav_in_mapping_is_still_rejected(lineage):
    lineage.authority.record_audio_extraction(**lineage.facts)
    binding, mapping = _register_mapping(lineage)
    mapping["audioOutputSha256"] = "0" * 64
    source_path = lineage.authority._receipt_path(TASK_ID, binding)
    source = json.loads(source_path.read_bytes())
    source["timelineMapping"] = timeline_mapping_from_receipt(mapping)
    source_path.with_suffix(".mapping.json").write_bytes(canonical_bytes(mapping))
    source_path.write_bytes(canonical_bytes(source))
    assert lineage.authority.load_mapping_receipt(TASK_ID) is not None
    assert lineage.authority.audio_origin_milliseconds(TASK_ID) is None
    assert lineage.authority.load_source_consumption(TASK_ID) is None


def test_unproved_or_fractional_millisecond_offset_is_not_rounded(lineage):
    lineage.authority.record_audio_extraction(**{**lineage.facts, "audio_output_origin": Fraction(1, 3000)})
    binding, mapping = _register_mapping(lineage)
    mapping["audioOutputOrigin"] = rational_object(Fraction(1, 3000))
    source_path = lineage.authority._receipt_path(TASK_ID, binding)
    source = json.loads(source_path.read_bytes())
    source["timelineMapping"] = timeline_mapping_from_receipt(mapping)
    source_path.with_suffix(".mapping.json").write_bytes(canonical_bytes(mapping))
    source_path.write_bytes(canonical_bytes(source))
    assert lineage.authority.audio_origin_milliseconds(TASK_ID) is None
    assert lineage.authority.load_source_consumption(TASK_ID) is None


def test_finalized_proof_records_before_asr_but_translation_waits_for_actual_consumption(lineage, monkeypatch):
    from navia_runtime.modules.media_companion.acquisition import timeline_provenance

    lineage.authority.record_audio_extraction(**lineage.facts)
    mapping, context = _bind_finalized_cache_proof(lineage)
    pending = _transcript(lineage.root / "pending-asr")
    lineage.authority._transcript_audio_resolver = pending.service.private_audio_consumption

    def forbid(*args, **kwargs):
        pytest.fail("a finalized receipt consumer must not re-probe the whole container")

    monkeypatch.setattr(timeline_provenance, "observe_container", forbid)
    assert pending.service.private_audio_consumption(TASK_ID) is None
    assert _record_finalized(lineage, mapping) is not None
    assert lineage.authority.audio_origin_milliseconds(TASK_ID) is None
    assert lineage.authority.load_source_consumption(TASK_ID) is None
    assert pending.service.run(TASK_ID)["state"] == "succeeded"
    assert lineage.authority.audio_origin_milliseconds(TASK_ID) == 250
    assert lineage.authority.load_source_consumption(TASK_ID) is not None
    proof = lineage.cache.acquisition_provenance(SOURCE_IDENTITY, **context)
    assert proof == mapping
    assert "presentation" not in proof and "payloads" not in proof
    assert all(not isinstance(value, list) for value in proof.values())


@pytest.mark.parametrize("field,value", [
    ("acquisition_record_id", "mar_" + "f" * 32),
    ("dependency_generation", "depgen_" + "f" * 64),
    ("consent_revision", 2),
])
def test_finalized_proof_rejects_context_substitution_without_retagging(lineage, field, value):
    lineage.authority.record_audio_extraction(**lineage.facts)
    mapping, context = _bind_finalized_cache_proof(lineage)
    before = canonical_bytes(lineage.cache.acquisition_provenance(SOURCE_IDENTITY, **context))
    assert _record_finalized(lineage, mapping, **{field: value}) is None
    assert lineage.authority.load_source_consumption(TASK_ID) is None
    assert canonical_bytes(lineage.cache.acquisition_provenance(SOURCE_IDENTITY, **context)) == before


def test_finalized_cache_receipt_cannot_be_retagged_for_another_task(lineage):
    lineage.authority.record_audio_extraction(**lineage.facts)
    mapping, context = _bind_finalized_cache_proof(lineage)
    changed = {**context, "task_id": "media_task_" + "f" * 32, "acquisition_record_id": "mar_" + "f" * 32}
    assert lineage.cache.acquisition_provenance(SOURCE_IDENTITY, **changed) is None
    retagged = {**mapping, "acquisitionRecordId": changed["acquisition_record_id"]}
    assert not lineage.cache.bind_acquisition_receipt(SOURCE_IDENTITY, receipt=retagged, **changed)
    assert lineage.cache.acquisition_provenance(SOURCE_IDENTITY, **context) == mapping


def test_rehashed_caller_receipt_does_not_replace_the_finalized_proof(lineage):
    lineage.authority.record_audio_extraction(**lineage.facts)
    mapping, context = _bind_finalized_cache_proof(lineage)
    changed = {**mapping, "inputTrackSha256": "0" * 64}
    assert _record_finalized(lineage, changed) is None
    assert lineage.authority.load_source_consumption(TASK_ID) is None
    assert lineage.cache.acquisition_provenance(SOURCE_IDENTITY, **context) == mapping


def test_visual_catalog_translation_waits_for_finalized_receipt_consumption(lineage, monkeypatch):
    from navia_runtime.modules.media_companion import product_materializer as materializer_module

    lineage.authority.record_audio_extraction(**lineage.facts)
    mapping, _ = _bind_finalized_cache_proof(lineage)
    service = _materializer(lineage)
    events = []
    observed = []
    sandbox = TaskArtifactSandbox(lineage.root / "visual")

    class Downloader:
        def acquire_video(self, task_id, identity, credentials):
            assert not events
            assert _record_finalized(lineage, mapping) is not None
            source = lineage.cache.root / lineage.entry["filename"]
            assert source.stat().st_mode & 0o077 == 0
            artifact = sandbox.import_private_file(task_id, "video", source)
            assert artifact.sha256 == lineage.entry["contentSha256"]
            events.append("video-proof")
            return artifact, 1250

    service._visual_sandbox = sandbox
    service._visual_downloader = Downloader()
    service._lease_store = SimpleNamespace(resolve_credentials=lambda *args: {})
    service._vision_consent = SimpleNamespace(grant=lambda: None, revoke=lambda task_id: None)
    service._vision_providers = object()
    service._vision_adapters = object()
    monkeypatch.setattr(materializer_module, "FrameExtractor", lambda owner: object())
    monkeypatch.setattr(materializer_module, "LocalOcrAdapter", lambda owner: object())
    original = service._compact_segments

    class CatalogObserved(RuntimeError):
        pass

    def compact(task_id, segments):
        assert events == ["video-proof"]
        result = original(task_id, segments)
        observed.append((result[0]["timestampStartMs"], result[0]["timestampEndMs"]))
        # Stop before frame extraction or any vision adapter dispatch: this
        # case proves ordering, not image/model quality.
        raise CatalogObserved("Authored stop after actual catalog compaction")

    monkeypatch.setattr(service, "_compact_segments", compact)
    with pytest.raises(MediaTaskStoreError) as stopped:
        service.materialize_visual(TASK_ID, "owned-no-secret-lease")
    assert stopped.value.code == "VISUAL_EVIDENCE_UNAVAILABLE"
    assert isinstance(stopped.value.__cause__, CatalogObserved)
    assert events == ["video-proof"]
    assert observed == [(250, 1250)]
    assert sandbox.active_task_count() == 0


def test_oversized_private_extraction_is_unknown_not_an_offset(lineage):
    lineage.authority.record_audio_extraction(**lineage.facts)
    _register_mapping(lineage)
    path = lineage.authority._audio_extraction_path(TASK_ID, ACQUISITION)
    with path.open("wb") as stream:
        stream.truncate(4097)
    assert lineage.authority.load_audio_extraction(TASK_ID, ACQUISITION) is None
    assert lineage.authority.audio_origin_milliseconds(TASK_ID) is None
    assert lineage.authority.load_source_consumption(TASK_ID) is None


def test_asr_receipt_persists_after_cleanup_and_restores_fresh_display_binding(lineage):
    lineage.authority.record_audio_extraction(**lineage.facts)
    _register_mapping(lineage)
    previous_fact = lineage.transcript.service.private_audio_consumption(TASK_ID)
    assert previous_fact is not None
    assert lineage.transcript.sandbox.active_task_count() == 0
    assert not (lineage.transcript.stager.tasks_root / TASK_ID).exists()
    path = _consumption_path(lineage.transcript)
    payload = path.read_bytes()
    record = json.loads(payload)
    assert set(record) == {"schemaVersion", "fact", "factSha256"}
    assert set(record["fact"]) == {
        "task_id", "source_identity", "acquisition_record_id", "source_sha256", "staged_sha256", "byte_length",
    }
    assert path.stat().st_mode & 0o777 == 0o600 and path.stat().st_nlink == 1
    accountant = DisplayStorageAccountant(lineage.root / "tool-root")
    semantic = MediaComprehensionService(lineage.store, lineage.root / "private", storage_accountant=accountant)
    semantic._save_grounded_v2_1(authored_derivative())
    display = DisplayRepresentationService(
        store=lineage.store, accountant=accountant, private_root=lineage.root / "private",
        cache=lineage.cache, input_authority=lineage.authority,
        comprehension=SimpleNamespace(semantic_projection=lambda task_id: frozen_semantic_projection(task_id)),
    )
    before = display.current_binding(TASK_ID)
    assert before is not None
    assert display.workspace(TASK_ID)["semanticState"] == "current"
    fresh = _restart_transcript(lineage.transcript)
    assert fresh._tasks == {} and fresh._requests == {} and fresh._audio_consumption == {}
    assert fresh.private_audio_consumption(TASK_ID) == previous_fact
    lineage.authority._transcript_audio_resolver = fresh.private_audio_consumption
    assert lineage.authority.audio_origin_milliseconds(TASK_ID) == 250
    assert lineage.authority.load_source_consumption(TASK_ID) is not None
    assert display.current_binding(TASK_ID) == before
    assert display.workspace(TASK_ID)["semanticState"] == "current"
    assert path.read_bytes() == payload
    assert not (fresh._stager.tasks_root / TASK_ID).exists()


def test_consumption_is_durable_before_public_success_without_rewriting_replay(tmp_path, monkeypatch):
    fixture = _transcript(tmp_path)
    original = fixture.service._terminal
    written = []

    def terminal(task_id, status, failure_code, validated):
        if status == "succeeded":
            assert fixture.service._tasks[task_id]["state"] != "succeeded"
            assert fixture.service._audio_consumption_store.load(task_id) is not None
            assert fixture.service.private_audio_consumption(task_id) is None
            assert not (fixture.stager.tasks_root / task_id).exists()
            assert fixture.sandbox.active_task_count() == 0
            written.append(_consumption_path(fixture).read_bytes())
        return original(task_id, status, failure_code, validated)

    monkeypatch.setattr(fixture.service, "_terminal", terminal)
    assert fixture.service.run(TASK_ID)["state"] == "succeeded"
    fact = fixture.service.private_audio_consumption(TASK_ID)
    assert fact is not None
    before = _consumption_path(fixture).stat()
    fixture.service._audio_consumption_store.publish(fact)
    after = _consumption_path(fixture).stat()
    assert (after.st_ino, after.st_size, after.st_mtime_ns) == (before.st_ino, before.st_size, before.st_mtime_ns)
    assert _consumption_path(fixture).read_bytes() == written[0]
    with pytest.raises(ValueError, match="different facts"):
        fixture.service._audio_consumption_store.publish(replace(fact, acquisition_record_id="mar_" + "f" * 32))
    assert _consumption_path(fixture).read_bytes() == written[0]


@pytest.mark.parametrize("terminal", ["cancelled", "failed", "cleanup_failed"])
def test_unsuccessful_asr_cannot_create_a_recoverable_consumption_receipt(tmp_path, terminal):
    fixture = _transcript(tmp_path, failure=terminal == "failed", cleanup_failure=terminal == "cleanup_failed")
    result = fixture.service.cancel(TASK_ID) if terminal == "cancelled" else fixture.service.run(TASK_ID)
    assert result["state"] == ("cancelled" if terminal == "cancelled" else "failed")
    assert not _consumption_path(fixture).exists()
    assert _restart_transcript(fixture).private_audio_consumption(TASK_ID) is None
    if terminal == "cleanup_failed":
        fixture.sandbox.cleanup(TASK_ID)


@pytest.mark.parametrize("boundary", ["publish", "file_fsync", "directory_fsync"])
def test_optional_consumption_write_failure_preserves_v1_success_not_display_proof(tmp_path, monkeypatch, boundary):
    fixture = _transcript(tmp_path)
    owner = fixture.service._audio_consumption_store
    original_fsync = consumption_module.os.fsync
    injected = []

    if boundary == "publish":
        def refuse(fact):
            injected.append(boundary)
            raise OSError("Authored consumption publication failure")
        monkeypatch.setattr(owner, "publish", refuse)
    else:
        def refuse(descriptor):
            mode = os.fstat(descriptor).st_mode
            inject = (boundary == "file_fsync" and stat.S_ISREG(mode)) or (
                boundary == "directory_fsync" and stat.S_ISDIR(mode) and _consumption_path(fixture).exists()
            )
            if inject and not injected:
                injected.append(boundary)
                raise OSError("Authored consumption fsync failure")
            return original_fsync(descriptor)
        monkeypatch.setattr(consumption_module.os, "fsync", refuse)
    assert fixture.service.run(TASK_ID)["state"] == "succeeded"
    assert injected
    assert fixture.service.private_audio_consumption(TASK_ID) is None
    assert not _consumption_path(fixture).exists()
    assert _restart_transcript(fixture).private_audio_consumption(TASK_ID) is None


@pytest.mark.parametrize("mutation", ["digest", "task", "source", "acquisition", "staged", "bytes", "extra", "whitespace"])
def test_corrupt_consumption_receipt_is_not_hidden_by_memory_or_restart(lineage, mutation):
    lineage.authority.record_audio_extraction(**lineage.facts)
    _register_mapping(lineage)
    path = _consumption_path(lineage.transcript)
    record = json.loads(path.read_bytes())
    if mutation == "digest":
        record["factSha256"] = "0" * 64
    elif mutation == "task":
        record["fact"]["task_id"] = "media_task_" + "f" * 32
    elif mutation == "source":
        record["fact"]["source_identity"] = "portal:bilibili:BV11other:41828944992:p1"
    elif mutation == "acquisition":
        record["fact"]["acquisition_record_id"] = "mar_" + "f" * 32
    elif mutation == "staged":
        record["fact"]["staged_sha256"] = "0" * 64
    elif mutation == "bytes":
        record["fact"]["byte_length"] += 1
    elif mutation == "extra":
        record["fact"]["audio_path"] = "must-not-be-retained"
    payload = canonical_bytes(record) + (b"\n" if mutation == "whitespace" else b"")
    path.write_bytes(payload)
    assert lineage.transcript.service.private_audio_consumption(TASK_ID) is None
    fresh = _restart_transcript(lineage.transcript)
    assert fresh.private_audio_consumption(TASK_ID) is None
    lineage.authority._transcript_audio_resolver = fresh.private_audio_consumption
    assert lineage.authority.audio_origin_milliseconds(TASK_ID) is None
    assert lineage.authority.load_source_consumption(TASK_ID) is None
    assert path.read_bytes() == payload


def test_rehashed_substituted_consumption_cannot_rebind_mapping_or_extraction(lineage):
    lineage.authority.record_audio_extraction(**lineage.facts)
    _register_mapping(lineage)
    path = _consumption_path(lineage.transcript)
    record = json.loads(path.read_bytes())
    record["fact"]["source_sha256"] = record["fact"]["staged_sha256"] = "0" * 64
    record["factSha256"] = hashlib.sha256(canonical_bytes(record["fact"])).hexdigest()
    path.write_bytes(canonical_bytes(record))
    fresh = _restart_transcript(lineage.transcript)
    lineage.authority._transcript_audio_resolver = fresh.private_audio_consumption
    assert lineage.authority.audio_origin_milliseconds(TASK_ID) is None
    assert lineage.authority.load_source_consumption(TASK_ID) is None


@pytest.mark.parametrize("mutation", ["symlink", "directory_link", "hardlink", "fifo", "directory", "mode", "oversized", "truncated"])
def test_consumption_reader_enforces_actual_file_type_links_mode_and_size(tmp_path, monkeypatch, mutation):
    fixture = _transcript(tmp_path)
    assert fixture.service.run(TASK_ID)["state"] == "succeeded"
    path = _consumption_path(fixture)
    original = path.read_bytes()
    if mutation == "symlink":
        other = tmp_path / "owned-other.json"
        other.write_bytes(original)
        path.unlink()
        path.symlink_to(other)
    elif mutation == "directory_link":
        original_directory = path.parent
        moved = original_directory.with_name("owned-moved-metadata")
        original_directory.rename(moved)
        original_directory.symlink_to(moved, target_is_directory=True)
    elif mutation == "hardlink":
        os.link(path, tmp_path / "owned-extra-link.json")
    elif mutation == "fifo":
        path.unlink()
        os.mkfifo(path, 0o600)
    elif mutation == "directory":
        path.unlink()
        path.mkdir(mode=0o700)
    elif mutation == "mode":
        path.chmod(0o644)
    elif mutation == "oversized":
        with path.open("wb") as stream:
            stream.truncate(consumption_module._MAX_METADATA_BYTES + 1)
        original_fdopen = consumption_module.os.fdopen
        target = path.stat()

        def refuse(descriptor, *args, **kwargs):
            metadata = os.fstat(descriptor)
            if (metadata.st_dev, metadata.st_ino) == (target.st_dev, target.st_ino):
                pytest.fail("oversized metadata reached payload allocation")
            return original_fdopen(descriptor, *args, **kwargs)

        monkeypatch.setattr(consumption_module.os, "fdopen", refuse)
    else:
        path.write_bytes(original[:-1])
    assert fixture.service.private_audio_consumption(TASK_ID) is None
    assert _restart_transcript(fixture).private_audio_consumption(TASK_ID) is None


def test_absent_legacy_consumption_is_not_inferred_from_a_mapping(lineage):
    lineage.authority.record_audio_extraction(**lineage.facts)
    _register_mapping(lineage)
    _consumption_path(lineage.transcript).unlink()
    fresh = _restart_transcript(lineage.transcript)
    assert fresh.private_audio_consumption(TASK_ID) is None
    lineage.authority._transcript_audio_resolver = fresh.private_audio_consumption
    assert lineage.authority.audio_origin_milliseconds(TASK_ID) is None
    assert lineage.authority.load_source_consumption(TASK_ID) is None
