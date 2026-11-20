"""Original T15/TIME-02: final requested-window edges, not publication proof.

The six predicate cases use an authored one-microsecond rational tick. The
encoded cases use the existing lossless fixture and independently probe its
actual PTS before invoking the production sandbox. Existing missing-PTS,
sub-millisecond and derivative-publication cases remain compositional evidence.
"""

from __future__ import annotations

import hashlib
import json
import shutil
import subprocess
from fractions import Fraction
from pathlib import Path

import pytest

from display_fixtures import build_lossless_clip
from navia_runtime.modules.media_companion.display_representation import pixels
from navia_runtime.modules.media_companion.display_representation.isolation import (
    DecodeSandbox,
    DecodeWindow,
)
from navia_runtime.modules.media_companion.display_representation.rational import (
    canonical,
    to_fraction,
    window_contains,
)


@pytest.mark.parametrize(
    "numerator,expected",
    [
        pytest.param(1099999, False, id="start-minus-tick"),
        pytest.param(1100000, True, id="start-equal"),
        pytest.param(1100001, True, id="start-plus-tick"),
        pytest.param(1199999, True, id="end-minus-tick"),
        pytest.param(1200000, False, id="end-equal"),
        pytest.param(1200001, False, id="end-plus-tick"),
    ],
)
def test_final_requested_window_has_exact_rational_edges(numerator, expected):
    windows = [DecodeWindow(0, 0, 100), DecodeWindow(1, 1100, 1200)]
    final = windows[-1]
    assert final.chapter_index == 1
    assert window_contains(
        canonical(numerator, 1000000), final.start_ms, final.end_ms
    ) is expected


@pytest.fixture(scope="module")
def final_window_clip(tmp_path_factory):
    clip = build_lossless_clip(
        tmp_path_factory.mktemp("t15-final-requested-window"),
        frame_count=16,
        fps=10,
    )
    probe = shutil.which("ffprobe")
    assert probe, "ffprobe is required to observe actual encoded boundary PTS"
    observed = subprocess.run(
        [
            probe,
            "-v", "error",
            "-select_streams", "v:0",
            "-show_frames",
            "-show_streams",
            "-show_entries", "stream=time_base:frame=pts",
            "-of", "json",
            str(clip["path"]),
        ],
        capture_output=True,
        text=True,
        timeout=60,
    )
    assert observed.returncode == 0, observed.stderr
    facts = json.loads(observed.stdout)
    stream, = facts["streams"]
    time_base = Fraction(stream["time_base"])
    assert time_base == Fraction(1, 1000)
    pts = [int(frame["pts"]) for frame in facts["frames"]]
    assert len(pts) == 16
    assert 1100 in pts and 1200 in pts
    assert not any(1100 < value < 1200 for value in pts)
    return clip, pts, time_base


@pytest.mark.parametrize(
    "final_start_ms,expected_ok",
    [
        pytest.param(1100, True, id="final-start-frame-selected"),
        pytest.param(1101, False, id="final-only-end-frame-refused"),
    ],
)
def test_real_decode_enforces_final_requested_window(
    final_window_clip, tmp_path, final_start_ms, expected_ok
):
    clip, observed_pts, time_base = final_window_clip
    windows = [DecodeWindow(0, 0, 100), DecodeWindow(1, final_start_ms, 1200)]
    timeline = {
        "kind": "affine-v1",
        "streamIndex": 0,
        "origin": canonical(0, 1),
        "sectionOffset": canonical(0, 1),
        "sourceDuration": canonical(8, 5),
        "mappingReceiptSha256": "0" * 64,
    }
    output = tmp_path / "collected-frames"
    sandbox = DecodeSandbox(work_root=tmp_path / "sandbox", timeout_ms=180000)
    outcome = sandbox.decode(
        source_path=Path(clip["path"]),
        windows=windows,
        timeline=timeline,
        output_dir=output,
    )
    if not expected_ok:
        assert not outcome.ok
        assert outcome.error_code == "DISPLAY_WINDOW_UNCOVERED"
        assert not outcome.frames
        # Only successful sandbox collection may populate this caller-owned
        # directory. The first window may already have consumed resources and
        # written intermediate PNGs in sandbox-owned staging; do not claim
        # zero work or inspect all scratch as if it were published output.
        assert not list(output.rglob("*.png"))
        return

    assert outcome.ok, (outcome.error_code, outcome.detail)
    assert [frame["chapterIndex"] for frame in outcome.frames] == [0, 1]
    final = outcome.frames[-1]
    assert int(final["decodedPts"]) == 1100
    assert int(final["decodedPts"]) in observed_pts
    assert to_fraction(final["timeBase"]) == time_base
    assert to_fraction(final["timelineTime"]) == Fraction(11, 10)
    assert final["pixelSha256"] == clip["expectedPixelSha256"][11]
    png = Path(final["pngPath"]).read_bytes()
    assert hashlib.sha256(png).hexdigest() == final["pngSha256"]
    rgb, width, height = pixels.decode_png_rgb24(png)
    assert (width, height) == (clip["width"], clip["height"])
    assert rgb.tobytes() == clip["expectedRgb"][11]
    assert pixels.pixel_sha256(rgb) == clip["expectedPixelSha256"][11]
