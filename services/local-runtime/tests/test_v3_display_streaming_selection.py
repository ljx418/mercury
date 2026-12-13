"""Same selection and limits with bounded RGB retention; generated media only."""

import subprocess
import time
import weakref
from fractions import Fraction
from pathlib import Path

import numpy as np
import pytest

from navia_runtime.modules.media_companion.display_representation import worker
from navia_runtime.modules.media_companion.display_representation.isolation import DecodeSandbox, DecodeWindow, SandboxLimits


def decode_authored(points, *, end_ms, ordinal=0):
    references, live_counts = [], []

    class Frame:
        width, height, rotation = 8, 8, 0

        def __init__(self, pts, value):
            self.pts, self.value = pts, value

        def reformat(self, **_):
            return self

        def to_ndarray(self):
            pixels = np.full((8, 8, 3), self.value, dtype=np.uint8)
            references.append(weakref.ref(pixels))
            live_counts.append(sum(reference() is not None for reference in references))
            return pixels

    class Container:
        def decode(self, _):
            yield from (Frame(pts, value) for pts, value in points)

    counters = {"decodedFrames": 0, "decodeAttempts": 0}
    result = worker._decode_window(Container(), None, {"startMs": 0, "endMs": end_ms},
        Fraction(0), Fraction(0), Fraction(1, 10), SandboxLimits().as_payload(),
        counters, ordinal, time.monotonic())
    return result, counters, live_counts


def test_rgb_retention_is_bounded_without_changing_midpoint_or_counts():
    (selected, ordinal), counters, live = decode_authored([(i, i) for i in range(64)], end_ms=6400)
    assert selected["pts"] == 32
    assert ordinal == 64
    assert counters == {"decodedFrames": 64, "decodeAttempts": 1}
    assert max(live) <= 3


def test_midpoint_tie_still_chooses_earlier_presentation():
    (selected, ordinal), counters, _ = decode_authored([(i, i) for i in range(4)], end_ms=300)
    assert selected["pts"] == 1
    assert selected["ordinal"] == 1
    assert ordinal == 3
    assert counters["decodedFrames"] == 4


@pytest.mark.parametrize("same_pixels", [True, False])
def test_duplicate_pts_preserves_exact_ambiguity_rule(same_pixels):
    points = [(0, 0), (1, 1), (1, 1 if same_pixels else 2), (3, 3)]
    if not same_pixels:
        with pytest.raises(worker.WorkerError) as caught:
            decode_authored(points, end_ms=300)
        assert caught.value.code == "DISPLAY_FRAME_TIME_AMBIGUOUS"
    else:
        (selected, ordinal), counters, _ = decode_authored(points, end_ms=300)
        assert (selected["pts"], selected["ordinal"], ordinal) == (1, 1, 2)
        assert counters == {"decodedFrames": 4, "decodeAttempts": 1}


def test_overshoot_preserves_original_retry_ordinal_and_charged_frame():
    result, counters, _ = decode_authored([(1, 1)], end_ms=300, ordinal=7)
    assert result == (None, 7)
    assert counters == {"decodedFrames": 1, "decodeAttempts": 0}


def test_native_memory_control_1080p_window_keeps_original_one_gib_limit(tmp_path):
    source = tmp_path / "generated-h264.mp4"
    done = subprocess.run(["/usr/bin/ffmpeg", "-nostdin", "-v", "error", "-y",
        "-f", "lavfi", "-i", "testsrc2=size=1920x1080:rate=30:duration=8",
        "-an", "-c:v", "libx264", "-preset", "ultrafast", "-threads", "1",
        "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
        "-color_range", "tv", str(source)], capture_output=True, timeout=60)
    assert done.returncode == 0, done.stderr[-1000:]
    source.chmod(0o600)
    limits = SandboxLimits()
    assert limits.address_space_bytes == 1073741824
    rational = lambda value: {"numerator": str(value), "denominator": "1"}
    mapping = {"kind": "affine-v1", "streamIndex": 0, "origin": rational(0),
        "sectionOffset": rational(0), "sourceDuration": rational(8), "mappingReceiptSha256": "0" * 64}
    outcome = DecodeSandbox(work_root=tmp_path / "sandbox", limits=limits).decode(
        source_path=source, windows=[DecodeWindow(0, 0, 8000)], timeline=mapping,
        output_dir=tmp_path / "frames")
    assert outcome.ok, (outcome.error_code, outcome.detail, outcome.exit_code, outcome.counters_complete)
    assert outcome.counters_complete is True
    assert outcome.counters["decodedFrames"] == 240
    frame, = outcome.frames
    timestamp = int(frame["decodedPts"]) * Fraction(int(frame["timeBase"]["numerator"]), int(frame["timeBase"]["denominator"]))
    assert timestamp == 4
    assert (frame["widthPx"], frame["heightPx"]) == (1280, 720)
    assert Path(frame["pngPath"]).is_file()
