"""Affected L1: real bounded-clock owners; no native/media/network operations."""

import copy
import hashlib
import json
from fractions import Fraction as F
from pathlib import Path
from types import SimpleNamespace

import pytest

from navia_runtime.modules.media_companion.acquisition import audio_timing as timing
from navia_runtime.modules.media_companion.acquisition import timeline_provenance as timeline
from navia_runtime.modules.media_companion.display_representation.contracts import canonical_bytes
from navia_runtime.modules.media_companion.display_representation.rational import from_fraction as r
from navia_runtime.modules.media_companion.product_materializer import MediaProductMaterializer
from navia_runtime.modules.media_companion.task_store import MediaTaskStoreError


def frame_sequence(residuals, rate=44100):
    return [{"ordinal": i, "packetOrdinal": i, "pts": r(F(i * 1024, rate) + x), "samples": 1024, "sha256": "a" * 64}
            for i, x in enumerate(residuals)]


def native(residuals=(F(0), F(1, 44100)), rate=44100):
    frames = frame_sequence(residuals, rate)
    packets = [{"ordinal": i, "pts": f["pts"], "duration": r(F(1024, rate)),
                "byteLength": 8, "sha256": "b" * 64, "skipStart": 0, "skipEnd": 0}
               for i, f in enumerate(frames)]
    return timeline.AudioMappingObservation(0, "aac", "c" * 64, F(1, rate), F(0), rate, 1,
        packets, frames, F(0), len(frames) * 1024, "d" * 64, "e" * 64, "fltp", "f" * 64, timing.BOUNDED, 1024)


def fraction_clock_reference(frames, rate, first):
    timing.integer(rate, 1)
    if not isinstance(first, F) or not isinstance(frames, list) or not frames:
        raise ValueError("Audio clock observations are absent")
    count, maximum, step, previous, previous_pts = 0, F(0), F(0), None, None
    for frame in frames:
        pts = timing.to_fraction(frame["pts"])
        samples = timing.integer(frame["samples"], 1)
        residual = pts - first - F(count, rate)
        if previous_pts is None and pts != first:
            raise ValueError("Audio first sample mismatch")
        if previous_pts is not None and pts <= previous_pts:
            raise ValueError("Audio frame order is not monotone")
        maximum = max(maximum, abs(residual))
        if previous is not None:
            step = max(step, abs(residual - previous))
        previous_pts, previous = pts, residual
        count += samples
        timing.integer(count, 1)
    if maximum > timing.TOTAL_BUDGET or step > timing.STEP_BUDGET:
        raise ValueError("Audio clock exceeds the selected budget")
    return maximum, step, count


def clock_outcome(assessor, frames, rate, first):
    try:
        return assessor(frames, rate, first)
    except (TypeError, ValueError) as error:
        return type(error), str(error)


@pytest.mark.parametrize("rate,origin", [(44100, F(-7, 13)), (48000, F(0)), (96000, F(5, 17))])
def test_native_exact_clock_matches_fraction_reference_at_and_around_both_limits(rate, origin):
    epsilon = F(1, 10**8)
    programs = (
        [F(0)], [F(0), F(1, rate), -F(1, 2 * rate), F(1, 7 * rate)],
        [F(0), timing.STEP_BUDGET], [F(0), timing.STEP_BUDGET + epsilon],
        [timing.TOTAL_BUDGET * i / 20 for i in range(21)],
        [(timing.TOTAL_BUDGET + epsilon) * i / 20 for i in range(21)],
        [F(0), -timing.STEP_BUDGET / 2, timing.STEP_BUDGET / 2 + epsilon],
    )
    for program in programs:
        frames = frame_sequence(program, rate)
        for frame in frames:
            frame["pts"] = r(origin + timing.to_fraction(frame["pts"]))
        assert clock_outcome(timing.assess_native_clock, frames, rate, origin) == clock_outcome(
            fraction_clock_reference, frames, rate, origin)


@pytest.mark.parametrize("mutation", ["duplicate", "decreasing", "wrong-first", "bad-time", "true", "zero", "overflow"])
def test_native_exact_clock_preserves_first_refusal(mutation):
    frames = frame_sequence([F(0), F(0)])
    if mutation == "duplicate":
        frames[1]["pts"] = frames[0]["pts"]
    elif mutation == "decreasing":
        frames[1]["pts"] = r(F(-1, 44100))
    elif mutation == "wrong-first":
        frames[0]["pts"] = r(F(1, 44100))
    elif mutation == "bad-time":
        frames[0]["pts"] = {"numerator": 0, "denominator": 0}
    elif mutation == "overflow":
        frames[0]["samples"] = 9007199254740991
    else:
        frames[0]["samples"] = True if mutation == "true" else 0
    assert clock_outcome(timing.assess_native_clock, frames, 44100, F(0)) == clock_outcome(
        fraction_clock_reference, frames, 44100, F(0))


def test_measured_one_tick_roundtrips_and_old_exact_still_refuses():
    actual = native()
    document = timeline.serialize_audio_observation(actual, _budget=timeline.start_observation_budget())
    assert document["schemaVersion"] == "navia-audio-observation/bounded-v3"
    restored = timeline.deserialize_audio_observation(document, _budget=timeline.start_observation_budget())
    assert restored.decoded_frames == actual.decoded_frames
    actual.timing_profile = timing.EXACT
    with pytest.raises(timeline.TimelineProvenanceError):
        timeline.serialize_audio_observation(actual, _budget=timeline.start_observation_budget())


@pytest.mark.parametrize("changed", [None, "pcm", "packet", "frame", "profile"])
def test_same_call_audio_comparison_matches_public_boundary(changed):
    pre, post = native(), native()
    if changed == "pcm":
        post.pcm_sha256 = "1" * 64
    elif changed == "packet":
        post.packets[0]["sha256"] = "1" * 64
    elif changed == "frame":
        post.decoded_frames[0]["sha256"] = "1" * 64
    before = timeline.serialize_audio_observation(pre, _budget=timeline.start_observation_budget())
    after = timeline.serialize_audio_observation(post, _budget=timeline.start_observation_budget())
    if changed == "profile":
        post.access_unit_samples = 960
    arguments = {"input_video_origin": F(0), "output_video_origin": F(0)}
    private = lambda: timeline._compare_validated_audio(pre, post, before, after,
        _budget=timeline.start_observation_budget(), **arguments)
    public = lambda: timeline.compare_audio_observations(pre, post,
        _budget=timeline.start_observation_budget(), **arguments)
    if changed is None:
        assert private() == public() == F(0)
    else:
        for call in (private, public):
            with pytest.raises((timeline.TimelineProvenanceError, ValueError)):
                call()


def test_same_call_audio_pair_still_checks_combined_cap_and_deadline():
    from dataclasses import replace
    import time

    pre, post = native(), native()
    before = timeline.serialize_audio_observation(pre, _budget=timeline.start_observation_budget())
    after = timeline.serialize_audio_observation(post, _budget=timeline.start_observation_budget())
    size = len(canonical_bytes([before, after]))
    limits = replace(timeline.OBSERVER_LIMITS, metadata_bytes=size - 1)
    for budget in (timeline._ObservationBudget(limits, time.monotonic() + 10),
                   timeline._ObservationBudget(timeline.OBSERVER_LIMITS, time.monotonic() - 1)):
        with pytest.raises(timeline.TimelineProvenanceError):
            timeline._compare_validated_audio(pre, post, before, after,
                input_video_origin=F(0), output_video_origin=F(0), _budget=budget)


@pytest.mark.parametrize("count", [10, 700])
def test_metadata_polling_detects_midwalk_or_final_expiry_before_C_encode(monkeypatch, count):
    state = {"lengthReads": 0, "encoded": False}
    class ObservedString(str):
        def __len__(self):
            state["lengthReads"] += 1
            return super().__len__()
    def encode(*_):
        state["encoded"] = True
        raise AssertionError("Expired traversal must not start encoding")
    monkeypatch.setattr(timeline.time, "monotonic", lambda: 2 if state["lengthReads"] >= 10 else 0)
    monkeypatch.setattr(timeline.json.JSONEncoder, "encode", encode)
    budget = timeline._ObservationBudget(timeline.OBSERVER_LIMITS, 1)
    with pytest.raises(timeline.TimelineProvenanceError) as caught:
        budget.encode([ObservedString("x") for _ in range(count)])
    assert caught.value.cause == "time_exhausted"
    assert not state["encoded"]
    if count > 256:
        assert state["lengthReads"] < count


def test_same_call_video_clone_preserves_public_optional_rational_normalization():
    presentation = [{"ordinal": 0, "movieTime": r(F(0)), "duration": r(F(1))}]
    payloads = [{"ordinal": 0, "byteLength": 8, "sha256": "a" * 64}]
    source = timeline.MappingObservation(
        transform_class="identity", stream_index=0, input_time_base=F(1, 1000), output_time_base=F(1, 1000),
        input_origin=F(0), output_origin=F(0), section_offset=F(0), movie_duration=F(1), packet_count=1,
        input_presentation_sequence_sha256=timeline.mapping_hash("presentation/v1", presentation),
        output_presentation_sequence_sha256=timeline.mapping_hash("presentation/v1", presentation),
        sample_payload_sequence_sha256=timeline.mapping_hash("payload/v1", payloads),
        codec="h264", codec_extradata_sha256="b" * 64, width=64, height=48,
        audio_stream_index=1, audio_time_base=r(F(1, 44100)), audio_origin=r(F(0)),
        extra={"presentation": presentation, "payloads": payloads})
    target = copy.deepcopy(source)
    left = timeline.serialize_mapping_observation(source, _budget=timeline.start_observation_budget())
    right = timeline.serialize_mapping_observation(target, _budget=timeline.start_observation_budget())
    result = timeline._compare_validated_video(source, target, left, right,
        budget=timeline.start_observation_budget())
    public = timeline.compare_observations(source, target, _budget=timeline.start_observation_budget())
    assert result == public
    assert result.audio_time_base == F(1, 44100) and result.audio_origin == F(0)
    assert result.extra["audioFirstMovieTime"] is None
    assert "audioFirstMovieTime" not in target.extra and isinstance(target.audio_time_base, dict)
    for doc in (left, right):
        doc["payloads"] = copy.deepcopy(doc["payloads"])
    right["payloads"][0]["sha256"] = "c" * 64
    with pytest.raises(timeline.TimelineProvenanceError):
        timeline._compare_validated_video(source, target, left, right,
            budget=timeline.start_observation_budget())


def test_current_B_vectors_call_production_assessor_not_a_duplicate_oracle():
    path = Path(__file__).resolve().parents[3] / "docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-audio-test-vectors.json"
    cases = json.loads(path.read_text())["cases"]
    for case in cases:
        program = case["residualProgram"]
        q = lambda x: F(int(x["numerator"]), int(x["denominator"]))
        if program["kind"] == "literal":
            values = list(map(q, program["values"]))
        else:
            values = [i * q(program["step"]) for i in range(program["count"] + 1)]
            if program["kind"] == "triangle":
                values += values[-2::-1]
        # These three rows are deliberately hard downstream failures, not
        # claims that the native-clock assessor checks consumed WAV identity.
        if not case["hardIdentityValid"] or q(case["outputClockError"]) > timing.OUTPUT_BUDGET or q(case["offsetRoundingError"]) > timing.ROUNDING_BUDGET:
            continue
        try:
            maximum, step, _ = timing.assess_native_clock(frame_sequence(values), 44100, F(0))
            accepted = maximum + q(case["outputClockError"]) + q(case["offsetRoundingError"]) <= timing.TOTAL_BUDGET
        except ValueError:
            accepted = False
        assert accepted == (case["expected"]["B"] == "ACCEPT"), case["id"]


def summary():
    source = native()
    count = -(-(source.decoded_samples * 16000) // source.sample_rate)
    extraction = {"frames": [{"ordinal": 0, "pts": r(F(0)), "samples": count}],
                  "nativeFrames": [{"ordinal": i, "pts": f["pts"], "samples": f["samples"],
                                    "rate": source.sample_rate, "channels": source.channels, "format": source.pcm_format}
                                   for i, f in enumerate(source.decoded_frames)],
                  "recipeSha256": timing.recipe_hash("1" * 64, source.decoded_samples)}
    result = timing.build_summary(source, extraction, movie_origin=F(0), wav_samples=count,
                                  wav_pcm_sha256="2" * 64, executable_sha256="1" * 64)
    return source, extraction, result


def test_summary_recomputes_budget_count_and_digests():
    source, extraction, result = summary()
    assert timing.validate_summary(result, F(0)) == F(source.decoded_samples, source.sample_rate)
    assert result["extractionSequenceSha256"] == hashlib.sha256(canonical_bytes(extraction["frames"])).hexdigest()
    for key, value in (("totalError", r(F(0))), ("outputSamples", 1), ("sourceMaxStep", r(F(1, 10))),
                       ("nativeSamples", True), ("recipeSha256", "not-a-digest")):
        altered = copy.deepcopy(result)
        altered[key] = value
        with pytest.raises((ValueError, TypeError)):
            timing.validate_summary(altered, F(0))


@pytest.mark.parametrize("value,expected", [(F(1, 2000), 1), (-F(1, 2000), -1), (F(1, 44100), 0), (F(2), 2000)])
def test_offset_rounding_once_is_explicit(value, expected):
    assert timing.round_milliseconds(value) == expected


def test_output_and_domain_vectors_use_actual_core():
    path = Path(__file__).resolve().parents[3] / "docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-audio-test-vectors.json"
    for case in json.loads(path.read_text())["supportDomainCases"]:
        ratio = F(case["nativeSamples"] * 16000, case["nativeRate"])
        count_ok = case["outputSamples"] in {ratio.numerator // ratio.denominator, -(-ratio.numerator // ratio.denominator)}
        accepted = case["flushCompleted"] and count_ok and timing.intervals_supported(
            [{"startMs": case["startMs"], "endMs": case["endMs"]}],
            duration=min(F(case["nativeSamples"], case["nativeRate"]), F(case["outputSamples"], 16000)),
            offset_ms=case["offsetMs"], movie_duration=F(case["movieDurationMs"], 1000))
        assert accepted == (case["expected"] == "ACCEPT"), case["id"]


def test_materializer_checks_domain_even_zero_offset_and_never_shifts_subtitles():
    materializer = object.__new__(MediaProductMaterializer)
    materializer._audio_origin_resolver = lambda _: 0
    calls = []
    materializer._audio_interval_validator = lambda task, rows: calls.append(task) or False
    materializer._selected_route_is_wav_local = lambda _: True
    rows = [{"startMs": 0, "endMs": 10, "text": "owned"}]
    with pytest.raises(MediaTaskStoreError):
        materializer._translated_segments("task", rows)
    assert calls == ["task"]
    materializer._selected_route_is_wav_local = lambda _: False
    assert materializer._translated_segments("subtitle", rows) is rows
    assert calls == ["task"]


def test_unknown_profile_and_hidden_extraction_mutation_refuse():
    source, extraction, _ = summary()
    extraction["recipeSha256"] = "0" * 64
    with pytest.raises(ValueError):
        timing.build_summary(source, extraction, movie_origin=F(0), wav_samples=744,
                            wav_pcm_sha256="2" * 64, executable_sha256="1" * 64)
    source.timing_profile = "unknown"
    with pytest.raises(timeline.TimelineProvenanceError):
        timeline.serialize_audio_observation(source, _budget=timeline.start_observation_budget())


@pytest.mark.parametrize("mutation", ["missing", "head", "oversized", "pts", "rate", "packetExtent"])
def test_decoder_alignment_never_accepts_arbitrary_padding(mutation):
    source, extraction, _ = summary()
    if mutation == "missing":
        extraction["nativeFrames"].pop()
    elif mutation == "packetExtent":
        source.packets[-1]["duration"] = r(F(1023, source.sample_rate))
    else:
        frame = extraction["nativeFrames"][0 if mutation == "head" else -1]
        frame[{"head": "samples", "oversized": "samples", "pts": "pts", "rate": "rate"}[mutation]] = {
            "head": 1025, "oversized": 2048, "pts": r(F(0)), "rate": 48000}[mutation]
    with pytest.raises(ValueError):
        timing.validate_decoder_frames(source, extraction["nativeFrames"])


def test_known_AAC_geometry_is_parsed_not_assumed():
    assert timing.aac_access_unit_samples(bytes.fromhex("120856e500"), "LC", 44100, 1) == 1024
    assert timing.aac_access_unit_samples(bytes.fromhex("120c"), "LC", 44100, 1) == 960
    for extra, profile, rate, channels in [(b"", "LC", 44100, 1), (bytes.fromhex("1208"), "HE-AAC", 44100, 1),
        (bytes.fromhex("120a"), "LC", 44100, 1), (bytes.fromhex("1208"), "LC", 48000, 1),
        (bytes.fromhex("1208"), "LC", 44100, 2), (bytes.fromhex("1208ff"), "LC", 44100, 1)]:
        with pytest.raises(ValueError):
            timing.aac_access_unit_samples(extra, profile, rate, channels)


def test_bounded_parser_rejects_rehashed_noncanonical_rational():
    document = timeline.serialize_audio_observation(native(), _budget=timeline.start_observation_budget())
    document["decodedFrames"][0]["pts"] = {"numerator": "00", "denominator": "2"}
    document["decodedSequenceSha256"] = hashlib.sha256(canonical_bytes(document["decodedFrames"])).hexdigest()
    with pytest.raises(timeline.TimelineProvenanceError):
        timeline.deserialize_audio_observation(document, _budget=timeline.start_observation_budget())


@pytest.mark.parametrize("value", [None, True, False, -9007199254740991, "quote\"\\\n\t\x00", "中文😀", "e\u0301",
    {"a": [{"b": 1, "c": False}], "x": []}, {"\u202e": "é", "emoji": "😀" * 128}])
def test_bounded_metadata_encoder_matches_standard_canonical_bytes_and_exact_size(value):
    from dataclasses import replace

    expected = canonical_bytes(value)
    budget = timeline.start_observation_budget(limits=replace(timeline.OBSERVER_LIMITS, metadata_bytes=len(expected)))
    assert budget.encode(value) == expected
    if len(expected) > 1:
        budget = timeline.start_observation_budget(limits=replace(timeline.OBSERVER_LIMITS, metadata_bytes=len(expected) - 1))
        with pytest.raises(timeline.TimelineProvenanceError):
            budget.encode(value)


@pytest.mark.parametrize("value", ["\ud800", "x" * 129, 9007199254740992, 0.1, {1: "invalid"}, (1,),
                                  {str(i): 0 for i in range(33)}])
def test_bounded_metadata_encoder_preserves_invalid_type_and_unicode_refusals(value):
    with pytest.raises(timeline.TimelineProvenanceError):
        timeline.start_observation_budget().encode(value)


def test_metadata_depth_and_expired_budget_still_refuse():
    import time

    value = 0
    for _ in range(10):
        value = {"value": value}
    with pytest.raises(timeline.TimelineProvenanceError) as error:
        timeline.start_observation_budget().encode(value)
    assert error.value.predicate_code == "t004"
    budget = timeline.start_observation_budget()
    budget.deadline = time.monotonic() - 1
    with pytest.raises(timeline.TimelineProvenanceError) as error:
        budget.encode({"value": 1})
    assert error.value.cause == timeline.OBSERVATION_CAUSE_TIME_EXHAUSTED


def test_metadata_C_encoding_cannot_accept_late_or_size_changed_output(monkeypatch):
    import time

    original = json.JSONEncoder.encode
    for mutation in ("late", "size"):
        budget = timeline.start_observation_budget()
        def encode(encoder, value):
            if mutation == "size":
                value["extra"] = "changed"
            result = original(encoder, value)
            if mutation == "late":
                budget.deadline = time.monotonic() - 1
            return result
        with monkeypatch.context() as scope:
            scope.setattr(json.JSONEncoder, "encode", encode)
            with pytest.raises(timeline.TimelineProvenanceError):
                budget.encode({"value": 1})


@pytest.mark.parametrize("key", ["packetSequenceSha256", "decodedSequenceSha256"])
def test_single_call_hash_recomputation_still_rejects_wrong_declared_digest(key):
    document = timeline.serialize_audio_observation(native(), _budget=timeline.start_observation_budget())
    document[key] = "0" * 64
    with pytest.raises(timeline.TimelineProvenanceError) as error:
        timeline.deserialize_audio_observation(document, _budget=timeline.start_observation_budget())
    assert error.value.predicate_code == "t194"
