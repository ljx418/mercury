"""Original F2 budget boundaries; controlled faults are not decoder proofs.

The frame controls exercise the actual frozen 4096/32768 counters, not tiny
replacement limits. The counted-reader test really reads 4 GiB from an owned
sparse synthetic source; schedule this file through the main serial driver.
"""

from __future__ import annotations

import json
import hashlib
import os
import time
from fractions import Fraction
from pathlib import Path
from types import SimpleNamespace

import av
import numpy as np
import pytest

from navia_runtime.modules.media_companion.acquisition import timeline_provenance as timeline
from navia_runtime.modules.media_companion.display_representation.worker import WorkerError, _decode_window
from navia_runtime.modules.media_companion.display_representation import worker


def _frame_control(count, *, overshoot=False):
    frame = av.VideoFrame.from_ndarray(np.zeros((2, 2, 3), dtype=np.uint8), format="rgb24")

    def frames():
        for index in range(count):
            frame.pts = 1000000 if overshoot else index - count + 1
            yield frame

    return SimpleNamespace(decode=lambda stream: frames())


def _scan(count, counters, chapter, *, overshoot=False):
    return _decode_window(
        _frame_control(count, overshoot=overshoot), SimpleNamespace(),
        {"startMs": 0, "endMs": 1000}, Fraction(0), Fraction(0), Fraction(1, 1000),
        {"totalDecodedFrames": 32768, "chapterDecodedFrames": 4096, "chapterDecodeMilliseconds": 30000},
        counters, 0, time.monotonic(), chapter,
    )


@pytest.mark.parametrize("frames_in_retry", [4095, 4096])
def test_actual_chapter_boundary_includes_discarded_seek_overshoot(frames_in_retry):
    counters = {"decodedFrames": 0, "decodeAttempts": 0}
    chapter = {"decodedFrames": 0}
    assert _scan(1, counters, chapter, overshoot=True)[0] is None
    assert counters["decodedFrames"] == chapter["decodedFrames"] == 1
    if frames_in_retry == 4095:
        selected, _ = _scan(frames_in_retry, counters, chapter)
        assert selected["pts"] == 0
    else:
        with pytest.raises(WorkerError) as raised:
            _scan(frames_in_retry, counters, chapter)
        assert raised.value.code == "DISPLAY_BUDGET_EXHAUSTED"
        assert raised.value.detail == "chapter decoded frame budget exceeded"
    assert counters["decodedFrames"] == chapter["decodedFrames"] == 1 + frames_in_retry


def test_actual_global_boundary_counts_all_32768_then_refuses_32769():
    counters = {"decodedFrames": 0, "decodeAttempts": 0}
    for _ in range(8):
        selected, _ = _scan(4096, counters, {"decodedFrames": 0})
        assert selected["pts"] == 0
    assert counters["decodedFrames"] == 32768
    with pytest.raises(WorkerError) as raised:
        _scan(1, counters, {"decodedFrames": 0})
    assert raised.value.code == "DISPLAY_BUDGET_EXHAUSTED"
    assert raised.value.detail == "decoded frame budget exceeded"
    assert counters["decodedFrames"] == 32769


def test_worker_run_carries_chapter_counter_through_actual_fallback_call(tmp_path, monkeypatch):
    # Controlled decoder boundary: this proves run() wiring, not media decode.
    stream = SimpleNamespace(start_time=0, time_base=Fraction(1, 1000), sample_aspect_ratio=Fraction(1),
                             codec_context=SimpleNamespace(width=2, height=2, colorspace=1,
                                                           color_primaries=1, color_trc=1, color_range=1))
    state = {"decodes": 0, "seeks": []}

    class Container:
        streams = SimpleNamespace(video=[stream])

        def seek(self, position, **kwargs):
            state["seeks"].append(position)

        def decode(self, selected_stream):
            assert selected_stream is stream
            state["decodes"] += 1
            control = _frame_control(1, overshoot=True) if state["decodes"] == 1 else _frame_control(4096)
            return control.decode(stream)

        def close(self):
            state["closed"] = True

    monkeypatch.setattr(av, "open", lambda *args, **kwargs: Container())
    source = tmp_path / "owned-boundary-input.bin"
    source.write_bytes(b"controlled decoder boundary")
    fd = os.open(source, os.O_RDONLY)
    policy = Path(__file__).resolve().parents[3] / "docs/active/project/contracts/gc-b6ae/policy.json"
    with pytest.raises(WorkerError) as raised:
        worker.run({"phaseToken": "b" * 32, "sourceFd": fd, "outputDir": str(tmp_path / "out"),
                    "timeline": {"origin": {"numerator": "0", "denominator": "1"},
                                 "sectionOffset": {"numerator": "0", "denominator": "1"}, "streamIndex": 0},
                    "requests": [{"chapterIndex": 0, "startMs": 0, "endMs": 1000}],
                    "limits": json.loads(policy.read_text())["limits"]})
    assert raised.value.code == "DISPLAY_BUDGET_EXHAUSTED"
    assert raised.value.detail == "chapter decoded frame budget exceeded"
    assert raised.value.counters["decodedFrames"] == 4097
    assert state["decodes"] == 2 and state["seeks"] == [0, 0] and state["closed"]
    assert not list((tmp_path / "out").glob("*.png"))
    with pytest.raises(OSError):
        os.fstat(fd)


def test_mapping_source_actual_2gib_and_one_over(tmp_path):
    source = tmp_path / "owned-sparse-source.bin"
    with source.open("wb") as handle:
        handle.truncate(2147483648)
    budget = timeline._ObservationBudget(timeline.OBSERVER_LIMITS, float("inf"))
    reader = timeline._ObservedReader(source, budget)
    assert reader.size == 2147483648
    reader.close()
    with source.open("r+b") as handle:
        handle.truncate(2147483649)
    with pytest.raises(timeline.TimelineProvenanceError) as raised:
        timeline._ObservedReader(source, budget)
    assert raised.value.code == "DISPLAY_TIME_MAPPING_UNSUPPORTED"


def test_mapping_reader_counts_actual_4gib_including_repeated_seek_reads(tmp_path):
    source = tmp_path / "owned-sparse-io.bin"
    with source.open("wb") as handle:
        handle.truncate(2147483648)
    # Isolate I/O accounting from the independently tested ten-second clock.
    budget = timeline._ObservationBudget(timeline.OBSERVER_LIMITS, float("inf"))
    reader = timeline._ObservedReader(source, budget)
    try:
        for _ in range(2):
            reader.seek(0)
            measured = 0
            while measured < 2147483648:
                measured += len(reader.read(min(1024 * 1024, 2147483648 - measured)))
            assert measured == 2147483648
        assert budget.bytes_read == 4294967296
        reader.seek(0)
        with pytest.raises(timeline.TimelineProvenanceError) as raised:
            reader.read(1)
        assert raised.value.code == "DISPLAY_TIME_MAPPING_UNSUPPORTED"
        assert budget.bytes_read == 4294967296
    finally:
        reader.close()


@pytest.mark.parametrize("branch", ["audio", "other-video"])
def test_mapping_deadline_precedes_every_nonselected_packet_branch(tmp_path, monkeypatch, branch):
    source = tmp_path / "owned-fault-input.bin"
    source.write_bytes(b"synthetic resource-fault input")
    clock = {"now": 0.0}
    monkeypatch.setattr(timeline.time, "monotonic", lambda: clock["now"])
    video = SimpleNamespace(index=0, id=1, time_base=Fraction(1, 1000), start_time=0,
                            codec_context=SimpleNamespace(name="ffv1", extradata=b"", width=2, height=2))
    audio = SimpleNamespace(index=1, time_base=Fraction(1, 1000), start_time=0)
    state = {}

    class Container:
        streams = SimpleNamespace(video=[video], audio=[audio] if branch == "audio" else [])

        def demux(self):
            state["reader"].read(1)
            clock["now"] = 10.000001
            yield SimpleNamespace(stream=SimpleNamespace(index=1), pts=0, size=1)

        def close(self):
            state["closed"] = True

    def open_container(reader, **kwargs):
        state["reader"] = reader
        return Container()

    monkeypatch.setattr(av, "open", open_container)
    monkeypatch.setattr(timeline, "_container_structure", lambda *args: {"kind": "matroska", "samples": []})
    with pytest.raises(timeline.TimelineProvenanceError) as raised:
        timeline.observe_container(source)
    assert raised.value.code == "DISPLAY_TIME_MAPPING_UNSUPPORTED"
    assert raised.value.message == "the mapping observation ran out of time"
    assert state["closed"] and state["reader"].handle.closed
    assert state["reader"].budget.bytes_read == 1


def test_mapping_clock_checks_final_hash_serialization(monkeypatch):
    clock = {"now": 0.0}
    monkeypatch.setattr(timeline.time, "monotonic", lambda: clock["now"])
    budget = timeline._ObservationBudget(timeline.OBSERVER_LIMITS, 10.0)
    original = json.JSONEncoder.iterencode

    def expire_mid_encoding(encoder, value, *args, **kwargs):
        for token in original(encoder, value, *args, **kwargs):
            yield token
            clock["now"] = 10.000001

    monkeypatch.setattr(json.JSONEncoder, "iterencode", expire_mid_encoding)
    with pytest.raises(timeline.TimelineProvenanceError) as raised:
        budget.digest("presentation/v1", [{"ordinal": 0}])
    assert raised.value.message == "the mapping observation ran out of time"


@pytest.mark.parametrize("operation", ["read", "seek"])
def test_mapping_clock_checks_actual_reader_operations(tmp_path, monkeypatch, operation):
    source = tmp_path / "owned-clock-input.bin"
    source.write_bytes(b"fixture")
    clock = {"now": 0.0}
    monkeypatch.setattr(timeline.time, "monotonic", lambda: clock["now"])
    budget = timeline._ObservationBudget(timeline.OBSERVER_LIMITS, 10.0)
    reader = timeline._ObservedReader(source, budget)
    try:
        clock["now"] = 10.0
        assert reader.read(1) == b"f"
        clock["now"] = 10.000001
        with pytest.raises(timeline.TimelineProvenanceError) as raised:
            getattr(reader, operation)(0 if operation == "seek" else 1)
        assert raised.value.message == "the mapping observation ran out of time"
        assert budget.bytes_read == 1
    finally:
        reader.close()


@pytest.mark.parametrize("count", [65536, 65537])
def test_mapping_sample_counter_actual_65536_and_one_over(monkeypatch, count):
    # This is an internal metadata bound, not a synthetic media-success claim.
    monkeypatch.setattr(timeline.time, "monotonic", lambda: 0.0)
    presentations = [{"ordinal": i, "movieTime": {"numerator": "0", "denominator": "1"},
                      "duration": {"numerator": "1", "denominator": "1"}} for i in range(count)]
    payloads = [{"ordinal": i, "byteLength": 1, "sha256": "1" * 64} for i in range(count)]

    def digest(label, value):
        raw = json.dumps(value, sort_keys=True, separators=(",", ":")).encode()
        return hashlib.sha256(b"navia/gc-b6ae/mapping/" + label.encode() + b"\x00" + raw).hexdigest()

    observation = timeline.MappingObservation(
        transform_class="identity", stream_index=0, input_time_base=Fraction(1), output_time_base=Fraction(1),
        input_origin=Fraction(0), output_origin=Fraction(0), section_offset=Fraction(0), movie_duration=Fraction(1),
        packet_count=count, input_presentation_sequence_sha256=digest("presentation/v1", presentations),
        output_presentation_sequence_sha256=digest("presentation/v1", presentations),
        sample_payload_sequence_sha256=digest("payload/v1", payloads), codec="ffv1",
        codec_extradata_sha256="2" * 64, width=2, height=2,
        extra={"presentation": presentations, "payloads": payloads},
    )
    if count == 65536:
        document = timeline.serialize_mapping_observation(observation)
        assert timeline.deserialize_mapping_observation(document).packet_count == count
    else:
        with pytest.raises(timeline.TimelineProvenanceError) as raised:
            timeline.serialize_mapping_observation(observation)
        assert raised.value.code == "DISPLAY_TIME_MAPPING_UNSUPPORTED"


def test_mapping_metadata_actual_16mib_exact_and_one_over(monkeypatch):
    monkeypatch.setattr(timeline.time, "monotonic", lambda: 0.0)
    cap = 16777216
    # C({a:[...],b:[...]}) has 13 framing bytes plus 131 per 128-byte
    # string, and one adjustable tail string. No production serializer is
    # used to choose the boundary.
    count, remainder = divmod(cap - 16, 131)
    values = ["x" * 128] * count + ["x" * remainder]
    document = {"a": values[:65536], "b": values[65536:]}
    expected = json.dumps(document, separators=(",", ":"), sort_keys=True).encode()
    # Keep the fixture arithmetic honest before exercising the owner.
    assert len(expected) == cap
    budget = timeline._ObservationBudget(timeline.OBSERVER_LIMITS, 10)
    assert budget.encode(document) == expected
    document["b"][-1] += "x"
    with pytest.raises(timeline.TimelineProvenanceError) as raised:
        budget.encode(document)
    assert raised.value.code == "DISPLAY_TIME_MAPPING_UNSUPPORTED"
