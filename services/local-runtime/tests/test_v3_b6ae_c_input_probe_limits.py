"""Frozen T19 input/probe guards: real narrow-axis media and timed boundaries.

Controlled clocks prove exact/one-over decisions, not hard interruption of an
opaque native call. Real sandbox cases prove media dimensions reach the guard;
they do not substitute a simulated decoder or allocate a full 8K corner frame.
"""

from __future__ import annotations

import json
import os
from fractions import Fraction
from pathlib import Path
from types import SimpleNamespace

import pytest

from display_fixtures import build_lossless_clip
from navia_runtime.modules.media_companion.display_representation import worker
from navia_runtime.modules.media_companion.display_representation.isolation import (
    DecodeSandbox, DecodeWindow, SandboxLimits, SandboxOutcome,
)


def _timeline():
    return {
        "kind": "affine-v1", "streamIndex": 0,
        "origin": {"numerator": "0", "denominator": "1"},
        "sectionOffset": {"numerator": "0", "denominator": "1"},
        "sourceDuration": {"numerator": "3", "denominator": "10"},
        "mappingReceiptSha256": "0" * 64,
    }


def test_limits_match_frozen_resource_fields_and_cannot_be_raised():
    policy_path = Path(__file__).resolve().parents[3] / "docs/active/project/contracts/gc-b6ae/policy.json"
    policy = json.loads(policy_path.read_bytes())["limits"]
    limits = SandboxLimits().as_payload()
    for name in ("inputWidthPx", "inputHeightPx", "probeMilliseconds"):
        assert limits[name] == policy[name]
    for values in ({"input_width_px": 7681}, {"input_height_px": 4321}, {"probe_milliseconds": 10001}):
        with pytest.raises(ValueError):
            SandboxLimits(**values)


def test_private_payload_transports_reduced_limits_without_new_allowance(tmp_path, monkeypatch):
    source = tmp_path / "owned-source"
    source.write_bytes(b"payload-boundary-only")
    sandbox = DecodeSandbox(venv_lib_dir=tmp_path / "lib", work_root=tmp_path / "work",
                            limits=SandboxLimits(input_width_px=64, input_height_px=48, probe_milliseconds=5))
    seen = []

    def child(root, payload, descriptor, **kwargs):
        seen.append(payload["limits"])
        return SandboxOutcome(status="error", error_code="DISPLAY_BUDGET_EXHAUSTED")

    monkeypatch.setattr(sandbox, "_run_child", child)
    outcome = sandbox.decode(source_path=source, windows=[DecodeWindow(0, 0, 100)], timeline=_timeline())
    assert not outcome.ok
    assert (seen[0]["inputWidthPx"], seen[0]["inputHeightPx"], seen[0]["probeMilliseconds"]) == (64, 48, 5)


@pytest.mark.parametrize("width,height,allowed", [(7680, 4320, True), (7681, 4320, False), (7680, 4321, False)])
def test_exact_corner_and_one_over_input_guard(width, height, allowed):
    if allowed:
        worker._check_input_dimensions(width, height, SandboxLimits().as_payload())
    else:
        with pytest.raises(worker.WorkerError) as raised:
            worker._check_input_dimensions(width, height, SandboxLimits().as_payload())
        assert raised.value.code == "DISPLAY_BUDGET_EXHAUSTED"


@pytest.mark.parametrize("width,height", [(7681, 16), (16, 4321)])
@pytest.mark.parametrize("pts", [None, -1, 1001])
def test_every_oversized_decoded_frame_is_rejected_before_rgb_conversion(width, height, pts):
    frame = SimpleNamespace(width=width, height=height, pts=pts,
                            reformat=lambda **kwargs: pytest.fail("oversized/preroll frame converted to RGB"))
    container = SimpleNamespace(decode=lambda stream: iter([frame]))
    counters = {"decodedFrames": 0, "decodeAttempts": 0}
    with pytest.raises(worker.WorkerError) as raised:
        worker._decode_window(
            container, object(), {"startMs": 0, "endMs": 1000}, Fraction(0), Fraction(0),
            Fraction(1, 1000), SandboxLimits().as_payload(), counters, 0, worker.time.monotonic(),
        )
    assert raised.value.code == "DISPLAY_BUDGET_EXHAUSTED"
    assert counters["decodedFrames"] == 1


@pytest.mark.parametrize("width,height", [(7681, 16), (16, 4321)])
def test_advertised_stream_dimensions_are_guarded_before_decode(width, height):
    stream = SimpleNamespace(codec_context=SimpleNamespace(
        width=width, height=height,
    ))
    with pytest.raises(worker.WorkerError) as raised:
        worker._check_stream_dimensions(stream, SandboxLimits().as_payload())
    assert raised.value.code == "DISPLAY_BUDGET_EXHAUSTED"


@pytest.mark.parametrize("width,height,allowed", [(7680, 16, True), (7681, 16, False), (16, 4320, True), (16, 4321, False)])
def test_real_media_exact_and_one_over_each_input_axis(tmp_path, width, height, allowed):
    import av

    clip = build_lossless_clip(tmp_path / "clip", frame_count=3, fps=10, width=width, height=height)
    with av.open(str(clip["path"])) as authored:
        context = authored.streams.video[0].codec_context
        assert (context.width, context.height) == (width, height), "fixture mux normalized the intended boundary"
    sandbox = DecodeSandbox(work_root=tmp_path / "work")
    outcome = sandbox.decode(source_path=Path(clip["path"]), windows=[DecodeWindow(0, 0, 200)],
                             timeline=_timeline(), output_dir=tmp_path / "out")
    assert outcome.ok is allowed, (outcome.error_code, outcome.detail)
    assert outcome.counters["inputBytesRead"] > 0
    if allowed:
        assert len(outcome.frames) == 1
        assert max(outcome.frames[0]["widthPx"], outcome.frames[0]["heightPx"]) <= 1280
    else:
        assert outcome.error_code == "DISPLAY_BUDGET_EXHAUSTED"
        assert outcome.counters["decodedFrames"] == 0
        assert list((tmp_path / "work").iterdir()) == []


def test_probe_allowance_is_cumulative_exact_then_one_nanosecond_over(monkeypatch):
    clock = {"ns": 0}
    monkeypatch.setattr(worker, "time", SimpleNamespace(monotonic_ns=lambda: clock["ns"]))
    budget = worker._MediaProbeBudget(10000)
    with budget.measure():
        clock["ns"] += 6000000000
        budget.check()
    with budget.measure():
        clock["ns"] += 4000000000
        budget.check()
    assert budget.used_ns == 10000000000
    with pytest.raises(worker.WorkerError) as raised:
        with budget.measure():
            clock["ns"] += 1
            budget.check()
    assert raised.value.code == "DISPLAY_BUDGET_EXHAUSTED"
    assert budget.used_ns == 10000000001


@pytest.mark.parametrize("elapsed_ns,allowed", [(10000000000, True), (10000000001, False)])
def test_actual_read_is_counted_before_probe_return_boundary_failure(tmp_path, monkeypatch, elapsed_ns, allowed):
    source_path = tmp_path / "read-boundary"
    source_path.write_bytes(b"owned-bytes")
    clock = {"ns": 0}
    monkeypatch.setattr(worker, "time", SimpleNamespace(monotonic_ns=lambda: clock["ns"]))
    budget = worker._MediaProbeBudget(10000)
    source = worker.CountingSource(os.open(source_path, os.O_RDONLY), 100, on_boundary=budget.check)
    handle = source._handle

    class TimedRead:
        def read(self, size):
            data = handle.read(size)
            clock["ns"] = elapsed_ns
            return data

        def close(self):
            handle.close()

    source._handle = TimedRead()
    try:
        if allowed:
            with budget.measure():
                assert source.read(5) == b"owned"
        else:
            with pytest.raises(worker.WorkerError) as raised:
                with budget.measure():
                    source.read(5)
            assert raised.value.code == "DISPLAY_BUDGET_EXHAUSTED"
        assert source.bytes_read == 5
    finally:
        source.close()


@pytest.mark.parametrize("elapsed_ns,allowed", [(10000000000, True), (10000000001, False)])
def test_real_native_probe_return_exact_and_over_preserve_measurements(tmp_path, monkeypatch, elapsed_ns, allowed):
    import av

    clip = build_lossless_clip(tmp_path / "clip", frame_count=3, fps=10)
    clock = {"ns": 0}
    real_open = av.open

    def timed_native_open(*args, **kwargs):
        container = real_open(*args, **kwargs)
        clock["ns"] = elapsed_ns
        return container

    monkeypatch.setattr(av, "open", timed_native_open)
    monkeypatch.setattr(worker, "time", SimpleNamespace(
        monotonic_ns=lambda: clock["ns"], monotonic=lambda: clock["ns"] / 1000000000,
    ))
    descriptor = os.open(clip["path"], os.O_RDONLY)
    original = os.fstat(descriptor)
    payload = {"phaseToken": "a" * 32, "sourceFd": descriptor, "limits": SandboxLimits().as_payload(), "timeline": _timeline(),
               "outputDir": str(tmp_path / "out"), "requests": [DecodeWindow(0, 0, 200).as_payload()]}
    try:
        if allowed:
            result = worker.run(payload)
            assert result["status"] == "ok" and result["counters"]["pngCount"] == 1
            assert result["counters"]["inputBytesRead"] > 0
        else:
            with pytest.raises(worker.WorkerError) as raised:
                worker.run(payload)
            assert raised.value.code == "DISPLAY_BUDGET_EXHAUSTED"
            assert raised.value.counters["inputBytesRead"] > 0
            assert raised.value.counters["decodedFrames"] == 0
            assert raised.value.counters["pngCount"] == 0
            assert list((tmp_path / "out").iterdir()) == []
    finally:
        try:
            current = os.fstat(descriptor)
            if (current.st_dev, current.st_ino) == (original.st_dev, original.st_ino):
                os.close(descriptor)
        except OSError:
            pass
