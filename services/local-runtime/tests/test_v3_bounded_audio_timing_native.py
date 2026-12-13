"""Consolidated native qualification: generated media only, no network/model."""

import ast
import copy
import hashlib
import inspect
import subprocess
import re
import json
import textwrap
import wave
import time
from fractions import Fraction
from pathlib import Path

import pytest

from navia_runtime.modules.media_companion.acquisition import audio_timing as timing
from navia_runtime.modules.media_companion.acquisition import proof_context
from navia_runtime.modules.media_companion.acquisition import timeline_provenance as timeline
from navia_runtime.modules.media_companion.acquisition.downloaders.yt_dlp import YtDlpMediaDownloader
from navia_runtime.modules.media_companion.acquisition.task_artifacts import TaskArtifactSandbox
from navia_runtime.modules.media_companion.acquisition.remux_observer import observe_merge_inputs
from navia_runtime.modules.media_companion.acquisition.proof_context import finalize_acquisition_proof
from navia_runtime.modules.media_companion.display_representation.contracts import validate_mapping_receipt


FFMPEG = Path("/usr/bin/ffmpeg")


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def run(*arguments):
    done = subprocess.run([str(FFMPEG), "-nostdin", "-y", "-v", "error", *map(str, arguments)], capture_output=True, timeout=15)
    assert done.returncode == 0, done.stderr[-2000:]


def owner(tmp_path):
    return YtDlpMediaDownloader(
        TaskArtifactSandbox(tmp_path / "sandbox"), yt_dlp=Path("/usr/bin/true"),
        yt_dlp_sha256=digest(Path("/usr/bin/true")), ffmpeg=FFMPEG, ffmpeg_sha256=digest(FFMPEG),
        media_cache=object(), audio_extraction_recorder=lambda **_: None,
        audio_timing_profile=timing.BOUNDED, timeout_seconds=20,
    )


def observe_extraction(tmp_path, source, *, transport=None):
    downloader = owner(tmp_path)
    if transport is None:
        budget = timeline.start_observation_budget()
        initial = timeline.export_observation_budget(budget)
        native = timeline.observe_audio_container(source, _budget=budget, timing_profile=timing.BOUNDED)
        document = timeline.serialize_audio_observation(native, _budget=budget)
        transport = {"inputAudioObservation": document, "initialBudget": initial,
                     "completedBudget": timeline.export_observation_budget(budget)}
    downloader._pending_proofs["media_task_" + "1" * 32] = {"lineage": {"transport": transport}}
    wav_path = tmp_path / "derived.wav"
    first = downloader._extract_audio(source, wav_path, "media_task_" + "1" * 32)
    assert isinstance(first, Fraction)
    facts = downloader._extraction_timings.pop("media_task_" + "1" * 32)
    with wave.open(str(wav_path), "rb") as wav:
        count = wav.getnframes()
        pcm_sha = hashlib.sha256(wav.readframes(count)).hexdigest()
    return wav_path, first, facts, count, pcm_sha


@pytest.mark.parametrize("rate,channels,duration", [(44100, 1, "0.2"), (44100, 2, "0.6"), (48000, 1, "0.2"), (48000, 2, "0.6"), (48000, 1, "0.256")])
def test_actual_aac_extraction_clock_count_and_whole_output(tmp_path, rate, channels, duration):
    source = tmp_path / "source.m4a"
    run("-f", "lavfi", "-i", f"sine=frequency=440:sample_rate={rate}:duration={duration}",
        "-ac", channels, "-c:a", "aac", "-threads", 1, source)
    native = timeline.observe_audio_container(source, _budget=timeline.start_observation_budget(), timing_profile=timing.BOUNDED)
    wav_path, first, frames, count, pcm_sha = observe_extraction(tmp_path, source)
    result = timing.build_summary(native, frames, movie_origin=Fraction(0), wav_samples=count,
                                  wav_pcm_sha256=pcm_sha, executable_sha256=digest(FFMPEG))
    assert timing.validate_summary(result, first) > 0
    assert result["outputSamples"] == count
    assert len(frames["frames"]) > 1
    changed = copy.deepcopy(frames)
    changed["frames"][-1]["samples"] += 2
    with pytest.raises(ValueError):
        timing.build_summary(native, changed, movie_origin=Fraction(0), wav_samples=count,
                             wav_pcm_sha256=pcm_sha, executable_sha256=digest(FFMPEG))


SINGLE_CONTAINER_PROFILE = "single-container-audio-unknown/v1"
FIXTURE_SOURCE_IDENTITY = "portal:bilibili:BV11fixture:41828944992:p1"


def profile_declaration(*, audio_codec=None, video_codec="avc1.64001f"):
    """The ORIGINAL v2 selection declaration of one direct-http container."""
    return {"formatId": "v1", "videoCodec": video_codec, "audioCodec": audio_codec,
            "width": 64, "height": 48, "protocolClass": "direct-http"}


def single_container_profile(**declaration):
    return {"selectionProfile": SINGLE_CONTAINER_PROFILE,
            "selectedDeclaration": profile_declaration(**declaration)}


def actual_receipt(tmp_path, *, duration="0.6", fps=10, channels=1, timings=None, video_codec="h264",
                   lineage_profile=None, bind_receipt=None, use_finalizer=None):
    video, audio, source = [tmp_path / n for n in ("video.mp4", "audio.m4a", "source.mp4")]
    run("-f", "lavfi", "-i", f"testsrc2=size=64x48:rate={fps}:duration={duration}",
        "-c:v", "libx264", "-bf", 0, "-threads", 1, video)
    run("-f", "lavfi", "-i", f"sine=frequency=440:sample_rate=44100:duration={duration}",
        "-ac", channels, "-c:a", "aac", "-threads", 1, audio)
    arguments = ["-nostdin", "-y", "-loglevel", "error", "-i", str(video), "-i", str(audio),
                 "-c", "copy", "-map", "0:v:0", "-map", "1:a:0", "-movflags", "+faststart", str(source)]
    started = time.monotonic()
    def mark(phase):
        if timings is not None:
            timings.append({"phase": phase, "cumulativeSeconds": time.monotonic() - started})
    transport = observe_merge_inputs(arguments, media_root=tmp_path, audio_timing_profile=timing.BOUNDED)
    mark("premux-returned")
    done = subprocess.run([str(FFMPEG), *arguments], capture_output=True, timeout=15)
    assert done.returncode == 0, done.stderr[-2000:]
    mark("copy-remux-returned")
    wav, first, facts, _, _ = observe_extraction(tmp_path, source, transport=transport)
    mark("extract-returned")
    pending = {"lineage": {"transport": transport, "transformClass": "affine_remux"},
               "entry": {"contentSha256": digest(source)}, "context": {"acquisitionRecordId": "mar_" + "b" * 32},
               "sourceIdentity": FIXTURE_SOURCE_IDENTITY,
               "identity": type("Identity", (), {"media_id": "BV11fixture", "playback_unit_id": "41828944992", "part_id": "p1"})()}
    if use_finalizer is not None:
        return use_finalizer(pending, source, wav, first, facts)
    if lineage_profile is None:
        selected = {"video": {"formatId": "v1", "width": 64, "height": 48, "videoCodec": video_codec},
                   "audio": {"formatId": "a1", "audioCodec": "aac"}}
    else:
        # The ACTUAL producer builds the profile selection: neither the audio
        # codec nor the audio representation id is ever authored by a test.
        pending["lineage"]["selectionProfile"] = lineage_profile["selectionProfile"]
        pending["lineage"]["selectedDeclaration"] = dict(lineage_profile["selectedDeclaration"])
        selected = YtDlpMediaDownloader._selected_representations(
            [{"format_id": "v1", "vcodec": video_codec, "acodec": None,
              "width": 64, "height": 48, "protocol": "https"}], lineage_profile)
        assert selected is not None and set(selected) == {"video"}
    receipt, budget = finalize_acquisition_proof(
        pending=pending, source_path=source,
        selected=selected,
        wav_path=wav, wav_sha256=digest(wav), audio_output_pts=first,
        probe_sha256="3" * 64, ffmpeg_sha256=digest(FFMPEG),
        expected_audio_profile=timing.BOUNDED, extraction_observation=facts,
    )
    validate_mapping_receipt(receipt)
    assert receipt["schemaVersion"] == timing.MAPPING_VERSION
    assert receipt["audioOutputSha256"] == digest(wav)
    mark("receipt-returned")
    if bind_receipt is not None:
        bind_receipt(receipt, source, budget)
        mark("cache-bound")
    return receipt, source, wav


def test_actual_copy_remux_observation_extraction_final_receipt_chain(tmp_path):
    actual_receipt(tmp_path)


def test_observation_fast_size_preserves_canonical_bytes_and_exact_limit():
    value = {"": ["plain ASCII", 'quote"', "back\\slash", "\t\n\x7f", "\u6d4b\U0001f600", -3, True, None]}
    expected = json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    def budget(size):
        return timeline._ObservationBudget(timeline.ObserverLimits(metadata_bytes=size), time.monotonic() + 10)

    assert budget(len(expected)).encode(value) == expected
    with pytest.raises(timeline.TimelineProvenanceError) as error:
        budget(len(expected) - 1).encode(value)
    assert error.value.cause == timeline.OBSERVATION_CAUSE_SIZE_EXHAUSTED


@pytest.mark.parametrize(("num", "den", "predicate"), [
    ("0", "1", None), ("-7", "3", None), ("0", "2", "t126"),
    ("2", "4", "t126"), ("-0", "1", "t125"), ("1", "01", "t125"),
])
def test_observation_fast_rational_preserves_canonical_rejection(num, den, predicate):
    value = {"numerator": num, "denominator": den}
    if predicate is None:
        assert timeline.rational_object(timeline._strict_rational(value)) == value
    else:
        with pytest.raises(timeline.TimelineProvenanceError) as error:
            timeline._strict_rational(value)
        assert error.value.predicate_code == predicate


def test_observation_fast_rational_preserves_dict_subclass_inequality():
    class RejectingPair(dict):
        def __ne__(self, other):
            return True

    with pytest.raises(timeline.TimelineProvenanceError) as error:
        timeline._strict_rational(RejectingPair(numerator="1", denominator="1"))
    assert error.value.predicate_code == "t126"


@pytest.mark.parametrize("limit_ms", [10000, 15000])
def test_mapping_deadline_is_carried_without_refresh(monkeypatch, limit_ms):
    now = 1_000_000_000
    monkeypatch.setattr(timeline.time, "monotonic_ns", lambda: now)
    monkeypatch.setattr(timeline.time, "monotonic", lambda: now / 1_000_000_000)
    budget = timeline.start_observation_budget(limits=timeline.ObserverLimits(wall_clock_milliseconds=limit_ms))
    initial = timeline.export_observation_budget(budget)
    now += 1_000_000_000
    completed = timeline.export_observation_budget(budget)
    resumed = timeline.import_completed_observation_budget(initial, completed)
    assert resumed.started_ns == budget.started_ns
    assert resumed.limits.wall_clock_milliseconds == limit_ms
    assert resumed.limits.metadata_bytes == 16 * 1024**2
    now = budget.started_ns + limit_ms * 1_000_000
    resumed.check()
    now += 1
    with pytest.raises(timeline.TimelineProvenanceError) as error:
        resumed.check()
    assert error.value.cause == timeline.OBSERVATION_CAUSE_TIME_EXHAUSTED
    with pytest.raises(ValueError):
        timeline.ObserverLimits(wall_clock_milliseconds=15001)


@pytest.mark.parametrize(("fault", "refusal"), [
    ("none", None),
    ("expired", "mapping_proof_time_exhausted"),
    ("foreign", "mapping_proof_invalid_state"),
    ("metadata", "mapping_proof_size_exhausted"),
    ("selection", "mapping_proof_failed"),
    ("wav", "mapping_proof_failed"),
    ("video_hash", "mapping_proof_failed"),
    ("binder", "mapping_receipt_not_bound"),
])
def test_v78_native_mapping_refusal_is_bound_to_its_producer(tmp_path, fault, refusal, monkeypatch):
    import shutil
    from navia_runtime.modules.media_companion.media_cache import MediaDownloadCache
    from navia_runtime.modules.media_companion.source_producer_diagnostics import ProducerTrace, STAGE_MAPPING_FINALIZATION
    task_id = "media_task_" + "1" * 32

    def finalize(pending, source, wav, first, facts):
        context = {**pending["context"], "dependencyGeneration": "depgen_" + "c" * 64, "consentRevision": 1}
        sandbox = TaskArtifactSandbox(tmp_path / "owner-sandbox")
        sandbox.create(task_id)
        artifact = sandbox.write_bytes(task_id, "audio", wav.read_bytes())
        cache = MediaDownloadCache(tmp_path / "owner-cache", tmp_path / "owner.sqlite3")
        identity = pending["sourceIdentity"]

        def produce(dst):
            shutil.copyfile(source, dst)
            dst.chmod(0o600)

        cache.get_or_create(identity, produce)
        entry = cache.lookup_exact(identity)
        downloader = YtDlpMediaDownloader(
            sandbox, yt_dlp=Path("/usr/bin/true"), yt_dlp_sha256=digest(Path("/usr/bin/true")),
            ffmpeg=FFMPEG, ffmpeg_sha256=digest(FFMPEG), media_cache=cache,
            acquisition_context_provider=lambda _: context, audio_timing_profile=timing.BOUNDED,
        )
        pending.update(entry=entry, context=context, probeSha256="3" * 64)
        pending["lineage"]["selectedRepresentations"] = [
            {"format_id": "v1", "width": 64, "height": 48, "vcodec": "h264", "acodec": "none", "protocol": "https"},
            {"format_id": "a1", "vcodec": "none", "acodec": "aac", "protocol": "https"},
        ]
        transport = pending["lineage"]["transport"]
        if fault == "expired":
            start = str(time.monotonic_ns() - (timeline.OBSERVER_LIMITS.wall_clock_milliseconds + 1000) * 1_000_000)
            transport["initialBudget"]["startedNanoseconds"] = start
            transport["completedBudget"]["startedNanoseconds"] = start
        elif fault == "foreign":
            transport["initialBudget"]["clockDomainSha256"] = "0" * 64
        elif fault == "metadata":
            transport["fixturePadding"] = [["x" * 128] * 10_000 for _ in range(7)]
            facts["fixturePadding"] = [["y" * 128] * 10_000 for _ in range(7)]
            cap = timeline.OBSERVER_LIMITS.metadata_bytes
            encoded_bytes = lambda value: len(json.dumps(value, separators=(",", ":")).encode("utf-8"))
            assert encoded_bytes(transport) < cap and encoded_bytes(facts) < cap
            assert encoded_bytes({"input": transport, "extraction": facts}) > cap
        elif fault == "selection":
            pending["lineage"]["selectedRepresentations"][0]["width"] = 65
        elif fault == "wav":
            changed = bytearray(wav.read_bytes())
            changed[-1] ^= 1
            sandbox.private_path(task_id, artifact).write_bytes(changed)
        elif fault == "video_hash":
            actual_hash = timeline.hash_observed_file
            monkeypatch.setattr(timeline, "hash_observed_file",
                                lambda file, budget: "0" * 64 if file == source else actual_hash(file, budget))
        elif fault == "binder":
            monkeypatch.setattr(cache, "bind_acquisition_receipt", lambda *args, **kwargs: False)
        downloader._pending_proofs[task_id] = pending
        downloader._extraction_timings[task_id] = facts
        trace = ProducerTrace(task_id=task_id, acquisition_record_id=context["acquisitionRecordId"], source_identity=identity)
        result = downloader._finalize_mapping(
            task_id, pending["identity"], source, artifact=artifact, audio_pts=first, producer_trace=trace,
        )
        stored = cache.acquisition_provenance(
            identity, task_id=task_id, acquisition_record_id=context["acquisitionRecordId"],
            dependency_generation=context["dependencyGeneration"], consent_revision=context["consentRevision"],
            cache_entry_generation=entry["cacheEntryGeneration"], content_sha256=entry["contentSha256"],
            byte_length=entry["byteLength"],
        )
        if refusal is None:
            assert result is not None and stored == result
            assert trace.stage_fact(STAGE_MAPPING_FINALIZATION) == {"outcome": "reached", "refusal": "none"}
        else:
            assert result is None and stored is None
            assert trace.stage_fact(STAGE_MAPPING_FINALIZATION) == {"outcome": "refused", "refusal": refusal}

    actual_receipt(tmp_path, use_finalizer=finalize)


@pytest.mark.parametrize("declaration", ["avc1", "avc1.64001f", "avc3", "avc3.64001f", "h264.baseline"])
def test_h264_declaration_aliases_keep_actual_mapping_proof(tmp_path, declaration):
    actual_receipt(tmp_path, video_codec=declaration)


@pytest.mark.parametrize("declaration", ["avc10", "avc1 trailing", "hvc1.1.6", "vp9"])
def test_video_declaration_does_not_override_the_observed_codec(tmp_path, declaration):
    with pytest.raises(timeline.TimelineProvenanceError, match="the selected video codec was not observed"):
        actual_receipt(tmp_path, video_codec=declaration)


def expected_profile_representation_sha256(source):
    """Recompute the profile representation digest from INDEPENDENT observations."""
    budget = timeline.start_observation_budget()
    container = timeline.observe_container(source, _budget=budget, require_single_av=True)
    audio = timeline.observe_audio_container(source, _budget=budget, timing_profile=timing.BOUNDED)
    return timeline.selected_representation_hash(
        page_identity_sha256=timeline.page_identity_hash(
            source_identity=FIXTURE_SOURCE_IDENTITY, bvid="BV11fixture",
            playback_unit="41828944992", part="p1"),
        # The profile binds the audio representation to the SINGLE container id.
        video_representation_id="v1", audio_representation_id="v1",
        video_codec=container.codec, audio_codec=audio.codec,
        width=container.width, height=container.height,
    )


def test_single_container_profile_keeps_the_original_missing_audio_declaration(tmp_path):
    """The declared absence is what admits the actually observed audio."""
    receipt, source, wav = actual_receipt(
        tmp_path, video_codec="avc1.64001f",
        lineage_profile=single_container_profile(audio_codec=None))
    assert receipt["schemaVersion"] == timing.MAPPING_VERSION
    assert receipt["audioOutputSha256"] == digest(wav)
    assert receipt["audioTiming"] is not None
    assert receipt["selectedRepresentationSha256"] == expected_profile_representation_sha256(source)


@pytest.mark.parametrize("declaration", ["avc1", "avc3.64001f", "h264.baseline"])
def test_single_container_profile_admits_every_observed_h264_declaration(tmp_path, declaration):
    actual_receipt(tmp_path, video_codec=declaration,
                   lineage_profile=single_container_profile(video_codec=declaration))


def test_single_container_profile_refuses_a_declared_audio_codec(tmp_path):
    """An explicit audio codec is a CONFLICT under the unknown-audio profile."""
    with pytest.raises(timeline.TimelineProvenanceError,
                       match="the declared audio codec contradicts the profile"):
        actual_receipt(tmp_path, video_codec="avc1.64001f",
                       lineage_profile=single_container_profile(audio_codec="aac"))


@pytest.mark.parametrize("declaration", ["avc10", "hvc1.1.6", "vp9"])
def test_single_container_profile_keeps_the_video_codec_refusal(tmp_path, declaration):
    with pytest.raises(timeline.TimelineProvenanceError, match="the selected video codec was not observed"):
        actual_receipt(tmp_path, video_codec=declaration,
                       lineage_profile=single_container_profile(video_codec=declaration))


def test_finalization_reads_the_audio_declaration_from_the_original_document():
    """The scalar video codec must never stand in for the declaration document.

    The single-container branch answers a question about the ORIGINAL
    declaration, so its ``audioCodec`` read may only be made on the name that
    is bound from ``lineage``; a name bound from ``video_selection`` is the
    observed-codec scalar and answered the wrong question with an
    ``AttributeError`` instead of a refusal.
    """
    tree = ast.parse(textwrap.dedent(inspect.getsource(proof_context.finalize_acquisition_proof)))
    scalar_names = {
        target.id
        for node in ast.walk(tree)
        if isinstance(node, ast.Assign) and isinstance(node.value, ast.Subscript)
        and isinstance(node.value.value, ast.Name) and node.value.value.id == "video_selection"
        for target in node.targets if isinstance(target, ast.Name)
    }
    declared_names = set()
    for node in ast.walk(tree):
        if not isinstance(node, ast.Assign):
            continue
        # ``lineage.get("selectedDeclaration") or {}`` is one binding of the
        # ORIGINAL document; the default only makes an absent document empty.
        for call in ast.walk(node.value):
            if (isinstance(call, ast.Call) and isinstance(call.func, ast.Attribute)
                    and call.func.attr == "get"
                    and isinstance(call.func.value, ast.Name) and call.func.value.id == "lineage"
                    and call.args and isinstance(call.args[0], ast.Constant)
                    and call.args[0].value == "selectedDeclaration"):
                declared_names.update(t.id for t in node.targets if isinstance(t, ast.Name))
    readers = [
        node.func.value.id
        for node in ast.walk(tree)
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute)
        and node.func.attr == "get" and isinstance(node.func.value, ast.Name)
        and node.args and isinstance(node.args[0], ast.Constant)
        and node.args[0].value == "audioCodec"
    ]
    assert readers, "the single-container audio declaration read disappeared"
    assert declared_names, "the original declaration document is no longer bound from the lineage"
    for name in readers:
        assert name not in scalar_names, f"{name} is the observed video codec scalar, not a declaration"
        assert name in declared_names, f"{name} is not the original selected declaration document"


def test_single_container_profile_receipt_binds_through_the_synthetic_cache_chain(tmp_path):
    """The cache-bound callback chain carries the corrected profile receipt.

    No download, no network and no browser: the local ``produce`` callback
    fills the cache entry from the generated container and the receipt is
    bound and read back through a FRESH cache instance.
    """
    import shutil
    from test_v3_b6ae_c_audio_lineage import (
        ACQUISITION, SOURCE_IDENTITY, TASK_ID, MediaDownloadCache, MediaInputAuthority, MediaTaskStore,
    )

    receipt, source, wav = actual_receipt(
        tmp_path, video_codec="avc1.64001f",
        lineage_profile=single_container_profile(audio_codec=None))
    store = MediaTaskStore(tmp_path / "tasks.sqlite3")
    try:
        store.create(TASK_ID, SOURCE_IDENTITY)
        store.reserve_source_authority(SOURCE_IDENTITY, TASK_ID, "bilibili", "owned-bounded-audio", 1)
        cache = MediaDownloadCache(tmp_path / "cache", store.db_path)
        def produce(destination):
            shutil.copyfile(source, destination)
            destination.chmod(0o600)
        cache.get_or_create(SOURCE_IDENTITY, produce)
        entry = cache.lookup_exact(SOURCE_IDENTITY)
        context = dict(content_sha256=entry["contentSha256"], cache_entry_generation=entry["cacheEntryGeneration"],
            byte_length=entry["byteLength"], task_id=TASK_ID, acquisition_record_id=ACQUISITION,
            dependency_generation="depgen_" + "c" * 64, consent_revision=1)
        assert cache.bind_acquisition_receipt(SOURCE_IDENTITY, receipt=receipt, **context)
        fresh = MediaDownloadCache(tmp_path / "cache", store.db_path)
        assert fresh.acquisition_provenance(SOURCE_IDENTITY, **context) == receipt
        authority = MediaInputAuthority(task_store=store, private_root=tmp_path / "private",
            transcript_audio_resolver=lambda *_, **__: None,
            generation_resolver=lambda _: "depgen_" + "c" * 64)
        authority.record_audio_extraction(task_id=TASK_ID, source_identity=SOURCE_IDENTITY,
            acquisition_record_id=ACQUISITION, source_media_sha256=entry["contentSha256"],
            cache_entry_generation=entry["cacheEntryGeneration"], audio_output_sha256=digest(wav),
            audio_output_origin=Fraction(0))
        assert authority.record_portal_consumption(task_id=TASK_ID, source_identity=SOURCE_IDENTITY, cache=cache,
            mapping_receipt=receipt, acquisition_record_id=ACQUISITION,
            dependency_generation="depgen_" + "c" * 64, consent_revision=1) is not None
    finally:
        store.close()


@pytest.mark.parametrize("repetition", [1, 2])
def test_generated_six_minute_stereo_full_proof_binds_within_mapping_budget(tmp_path, repetition):
    import shutil
    from test_v3_b6ae_c_audio_lineage import TASK_ID, MediaDownloadCache

    def bind(receipt, source, budget):
        assert budget.limits.wall_clock_milliseconds == 15000
        cache = MediaDownloadCache(tmp_path / "long-cache", tmp_path / "long.sqlite3")
        identity = receipt["sourceIdentity"]

        def produce(destination):
            shutil.copyfile(source, destination)
            destination.chmod(0o600)

        cache.get_or_create(identity, produce)
        entry = cache.lookup_exact(identity)
        binding = dict(content_sha256=entry["contentSha256"], cache_entry_generation=entry["cacheEntryGeneration"],
                       byte_length=entry["byteLength"], task_id=TASK_ID,
                       acquisition_record_id=receipt["acquisitionRecordId"],
                       dependency_generation="depgen_" + "c" * 64, consent_revision=1)
        assert not cache.bind_acquisition_receipt(identity, receipt={**receipt, "sourceIdentity": identity + "-foreign"},
                                                  deadline_check=budget.check, **binding)
        assert cache.bind_acquisition_receipt(identity, receipt=receipt, deadline_check=budget.check, **binding)
        budget.check()
        assert cache.acquisition_provenance(identity, **binding) == receipt
        print(json.dumps({"repetition": repetition, "budgetMs": budget.limits.wall_clock_milliseconds,
                          "cacheBoundRemainingMs": (budget.deadline - time.monotonic()) * 1000}))

    receipt, _, _ = actual_receipt(tmp_path, duration="360", fps=30, channels=2, bind_receipt=bind)
    assert receipt["audioTiming"]["nativeSamples"] == 360 * 44100
    assert receipt["audioTiming"]["outputSamples"] == 360 * 16000


def test_same_call_audio_summary_keeps_canonical_receipt_and_wrong_wav_guard(tmp_path, monkeypatch):
    build = timing._build_summary
    summaries = []

    def check(native, extraction, *, observed_native_clock=None, **kwargs):
        assert observed_native_clock is not None
        full = build(native, extraction, **kwargs)
        optimized = build(native, extraction, observed_native_clock=observed_native_clock, **kwargs)
        assert timeline.canonical_bytes(full) == timeline.canonical_bytes(optimized)
        with pytest.raises(ValueError, match="counts differ"):
            build(native, extraction, observed_native_clock=observed_native_clock,
                  **{**kwargs, "wav_samples": kwargs["wav_samples"] + 1})
        with pytest.raises(ValueError, match="binding mismatch"):
            build(copy.copy(native), extraction, observed_native_clock=observed_native_clock, **kwargs)
        summaries.append(full)
        return optimized

    monkeypatch.setattr(timing, "_build_summary", check)
    receipt, _, _ = actual_receipt(tmp_path)
    assert summaries == [receipt["audioTiming"]]


def test_causal_full_proof_serialization_call_cost(tmp_path, monkeypatch):
    import time
    from collections import defaultdict

    costs = defaultdict(lambda: [0, 0.0])
    for name in ("observe_container", "observe_audio_container", "serialize_mapping_observation",
                 "deserialize_mapping_observation", "serialize_audio_observation", "deserialize_audio_observation"):
        original = getattr(timeline, name)
        def wrapper(*args, _original=original, _name=name, **kwargs):
            start = time.monotonic()
            try:
                return _original(*args, **kwargs)
            finally:
                costs[_name][0] += 1
                costs[_name][1] += time.monotonic() - start
        monkeypatch.setattr(timeline, name, wrapper)
    phases = []
    try:
        actual_receipt(tmp_path, duration="360", fps=30, channels=2, timings=phases)
    except timeline.TimelineProvenanceError as error:
        print(json.dumps({"measurementOnly": True, "refused": error.cause, "costs": dict(costs), "phases": phases}))
    else:
        print(json.dumps({"measurementOnly": True, "refused": None, "costs": dict(costs), "phases": phases}))


def test_actual_bounded_cache_restart_ASR_consumption_and_interval_commit(tmp_path):
    import shutil
    from types import SimpleNamespace
    from test_v3_b6ae_c_audio_lineage import (
        ACQUISITION, SOURCE_IDENTITY, TASK_ID, AuthoredAsrBoundary, _restart_transcript, _materializer,
        MediaDownloadCache, MediaInputAuthority, MediaTaskStore, MediaTaskStoreError,
        SenseVoiceTranscriptService, TaskAudioStager, TranscriptTask, AcquisitionAudioRef,
    )
    from navia_runtime.modules.media_companion.asr.provider import RawAsrTranscript

    receipt, source, wav = actual_receipt(tmp_path)
    sandbox = TaskArtifactSandbox(tmp_path / "transcript/acquisition")
    sandbox.create(TASK_ID)
    payload = wav.read_bytes()
    artifact = sandbox.write_bytes(TASK_ID, "audio", payload)
    reference = AcquisitionAudioRef(task_id=TASK_ID, source_identity=SOURCE_IDENTITY, acquisition_record_id=ACQUISITION,
        artifact=artifact, duration_ms=600, sample_rate_hz=16000, channels=1, sample_width_bytes=2)
    stager = TaskAudioStager(sandbox, tmp_path / "transcript/asr")

    class Boundary(AuthoredAsrBoundary):
        def transcribe(self, audio, *, timeout, cancel_event):
            self.consumed_sha256 = digest(self.root / audio.task_id / audio.relative_path)
            return RawAsrTranscript(provider_id=self.provider_id, model_id=self.model_id, task_id=audio.task_id,
                format="srt", text="1\n00:00:00,000 --> 00:00:00,100\nAuthored boundary text for generated media.\n",
                elapsed_seconds=0.1, vad_segment_count=1)

    boundary = Boundary(stager.tasks_root)
    service = SenseVoiceTranscriptService(stager, lambda: boundary, sandbox.cleanup)
    service.create(TranscriptTask(reference))
    store = MediaTaskStore(tmp_path / "tasks.sqlite3")
    try:
        store.create(TASK_ID, SOURCE_IDENTITY)
        store.reserve_source_authority(SOURCE_IDENTITY, TASK_ID, "bilibili", "owned-bounded-audio", 1)
        cache = MediaDownloadCache(tmp_path / "cache", store.db_path)
        def produce(destination):
            shutil.copyfile(source, destination)
            destination.chmod(0o600)
        cache.get_or_create(SOURCE_IDENTITY, produce)
        entry = cache.lookup_exact(SOURCE_IDENTITY)
        context = dict(content_sha256=entry["contentSha256"], cache_entry_generation=entry["cacheEntryGeneration"],
            byte_length=entry["byteLength"], task_id=TASK_ID, acquisition_record_id=ACQUISITION,
            dependency_generation="depgen_" + "c" * 64, consent_revision=1)
        assert cache.bind_acquisition_receipt(SOURCE_IDENTITY, receipt=receipt, **context)
        cache = MediaDownloadCache(tmp_path / "cache", store.db_path)
        assert cache.acquisition_provenance(SOURCE_IDENTITY, **context) == receipt
        authority = MediaInputAuthority(task_store=store, private_root=tmp_path / "private",
            transcript_audio_resolver=service.private_audio_consumption,
            generation_resolver=lambda _: "depgen_" + "c" * 64)
        authority.record_audio_extraction(task_id=TASK_ID, source_identity=SOURCE_IDENTITY,
            acquisition_record_id=ACQUISITION, source_media_sha256=entry["contentSha256"],
            cache_entry_generation=entry["cacheEntryGeneration"], audio_output_sha256=digest(wav),
            audio_output_origin=Fraction(0))
        assert authority.record_portal_consumption(task_id=TASK_ID, source_identity=SOURCE_IDENTITY, cache=cache,
            mapping_receipt=receipt, acquisition_record_id=ACQUISITION,
            dependency_generation="depgen_" + "c" * 64, consent_revision=1) is not None
        assert authority.audio_origin_milliseconds(TASK_ID) is None
        assert service.run(TASK_ID)["state"] == "succeeded"
        assert boundary.consumed_sha256 == digest(wav)
        transcript = SimpleNamespace(service=service, sandbox=sandbox, stager=stager)
        restarted = _restart_transcript(transcript)
        authority._transcript_audio_resolver = restarted.private_audio_consumption
        assert authority.audio_origin_milliseconds(TASK_ID) == 0
        assert authority.load_source_consumption(TASK_ID) is not None
        assert authority.validate_audio_intervals(TASK_ID, [{"startMs": 0, "endMs": 100}]) is True
        assert authority.validate_audio_intervals(TASK_ID, [{"startMs": 0, "endMs": 601}]) is False
        fixture = SimpleNamespace(store=store, root=tmp_path, authority=authority, transcript=transcript)
        materializer = _materializer(fixture)
        materializer._audio_interval_validator = authority.validate_audio_intervals
        product = materializer.materialize(TASK_ID)
        row = product["projections"]["evidenceCatalog"][0]
        assert (row["timestampStartMs"], row["timestampEndMs"]) == (0, 100)
        with pytest.raises(MediaTaskStoreError):
            materializer._translated_segments(TASK_ID, [{"startMs": 0, "endMs": 601, "text": "outside"}])
        assert materializer.materialize(TASK_ID) == product
        assert not (stager.tasks_root / TASK_ID).exists()
    finally:
        store.close()


@pytest.mark.parametrize("rate", [44100, 48000])
def test_causal_decoder_tail_padding_is_measured(tmp_path, rate):
    source = tmp_path / "tail.m4a"
    run("-f", "lavfi", "-i", f"sine=frequency=440:sample_rate={rate}:duration=0.2",
        "-c:a", "aac", "-threads", 1, source)
    native = timeline.observe_audio_container(source, _budget=timeline.start_observation_budget(), timing_profile=timing.BOUNDED)
    probe = subprocess.run([str(FFMPEG), "-nostdin", "-hide_banner", "-loglevel", "info", "-i", str(source),
                            "-map", "0:a:0", "-af", "ashowinfo", "-f", "null", "-"], capture_output=True, timeout=15)
    assert probe.returncode == 0
    observed = [int(x) for x in re.findall(rb"nb_samples:(\d+)", probe.stderr)]
    assert observed and all(x == 1024 for x in observed)
    assert sum(observed[:-1]) + native.decoded_frames[-1]["samples"] == native.decoded_samples
    assert sum(observed) > native.decoded_samples
    print(json.dumps({"rate": rate, "nativePresentedSamples": native.decoded_samples,
                      "ffmpegDecodedSamples": sum(observed), "nativeLastSamples": native.decoded_frames[-1]["samples"],
                      "ffmpegLastSamples": observed[-1]}))


def test_causal_packet_presented_extent_and_decoder_skip(tmp_path):
    import av

    source = tmp_path / "extent.m4a"
    run("-f", "lavfi", "-i", "sine=frequency=440:sample_rate=44100:duration=0.2", "-c:a", "aac", "-threads", 1, source)
    rows = []
    with av.open(str(source)) as container:
        for packet in container.demux(audio=0):
            if packet.size:
                skip = timeline._audio_skip(packet)
                decoded = packet.decode()
                rows.append({"pts": packet.pts, "duration": packet.duration,
                             "skip": skip, "decodedSamples": [x.samples for x in decoded]})
    assert len(rows) > 2
    print(json.dumps({"first": rows[:2], "last": rows[-2:]}))


def test_expired_acquisition_refuses_before_extraction_spawn(tmp_path):
    import time

    downloader = owner(tmp_path)
    budget = timeline.start_observation_budget()
    initial = timeline.export_observation_budget(budget)
    completed = timeline.export_observation_budget(budget)
    for state in (initial, completed):
        state["startedNanoseconds"] = str(time.monotonic_ns() - (budget.limits.wall_clock_milliseconds + 1000) * 1_000_000)
    task = "media_task_" + "1" * 32
    downloader._pending_proofs[task] = {"lineage": {"transport": {
        "initialBudget": initial, "completedBudget": completed, "inputAudioObservation": None}}}
    def forbid(*args, **kwargs):
        pytest.fail("Expired acquisition cannot spawn extraction")
    downloader._spawn_process = forbid
    with pytest.raises(timeline.TimelineProvenanceError) as error:
        downloader._extract_audio(tmp_path / "absent.m4a", tmp_path / "absent.wav", task)
    assert error.value.cause == timeline.OBSERVATION_CAUSE_TIME_EXHAUSTED
