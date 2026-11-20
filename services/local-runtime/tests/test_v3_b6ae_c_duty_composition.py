"""T27: real long-GOP/sparse-window decode and the unchanged two-GiB bound.

T01 separately exercises complete 2/8/12-chapter publication. These cases
exercise actual decoder resource boundaries, not malformed semantic fixtures.
"""
from __future__ import annotations

import json
import shutil
import subprocess
import time
from pathlib import Path

import pytest

from display_fixtures import authored_frame, _write_frames, require_ffmpeg
from navia_runtime.modules.media_companion.display_representation.isolation import (
    DecodeSandbox, DecodeWindow, SandboxLimits,
)


@pytest.fixture(scope="module")
def long_gop_clip(tmp_path_factory):
    root = tmp_path_factory.mktemp("b6ae-c-long-gop")
    _write_frames(root, [authored_frame(index, 64, 48) for index in range(24)])
    clip = root / "long-gop.mkv"
    result = subprocess.run([
        require_ffmpeg(), "-hide_banner", "-loglevel", "error", "-y",
        "-framerate", "10", "-i", str(root / "frame-%04d.png"),
        "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
        "-color_range", "tv", "-c:v", "libx264", "-qp", "0", "-preset", "veryslow",
        "-g", "96", "-keyint_min", "96", "-sc_threshold", "0", "-pix_fmt", "yuv444p",
        str(clip),
    ], capture_output=True, text=True, timeout=120)
    assert result.returncode == 0, result.stderr
    return clip


def _decode(clip: Path, root: Path, windows):
    sandbox = DecodeSandbox(work_root=root, timeout_ms=120_000)
    timeline = {
        "kind": "affine-v1", "streamIndex": 0,
        "origin": {"numerator": "0", "denominator": "1"},
        "sectionOffset": {"numerator": "0", "denominator": "1"},
        "sourceDuration": {"numerator": "12", "denominator": "5"},
        "mappingReceiptSha256": "8" * 64,
    }
    started = time.monotonic()
    with clip.open("rb") as source:
        outcome = sandbox.decode(
            source_fd=source.fileno(), windows=windows, timeline=timeline,
            deadline_monotonic=started + 120,
        )
    assert not sandbox.running
    assert time.monotonic() - started < 125
    return outcome


def test_the_authored_long_gop_clip_really_has_one_keyframe(long_gop_clip):
    probe = shutil.which("ffprobe")
    assert probe, "The real probe is required, not skipped as pass"
    result = subprocess.run([
        probe, "-v", "error", "-select_streams", "v:0", "-show_frames",
        "-show_entries", "frame=key_frame", "-of", "json", str(long_gop_clip),
    ], capture_output=True, text=True, timeout=60)
    assert result.returncode == 0, result.stderr
    frames = json.loads(result.stdout)["frames"]
    assert len(frames) == 24
    assert sum(frame["key_frame"] for frame in frames) == 1


def test_the_long_gop_clip_decodes_inside_the_budget(long_gop_clip, tmp_path):
    windows = [DecodeWindow(i, i * 200, (i + 1) * 200) for i in range(12)]
    outcome = _decode(long_gop_clip, tmp_path, windows)
    assert outcome.ok, (outcome.error_code, outcome.detail)
    assert len(outcome.frames) == 12
    assert {frame["chapterIndex"] for frame in outcome.frames} == set(range(12))
    assert outcome.counters["inputBytesRead"] > 0
    assert outcome.counters["decodedFrames"] <= SandboxLimits().total_decoded_frames


def test_a_sparse_twelve_chapter_window_is_refused_boundedly(long_gop_clip, tmp_path):
    # All twelve windows lie inside the media duration, between actual PTS.
    windows = [DecodeWindow(i, i * 200 + 30, i * 200 + 40) for i in range(12)]
    outcome = _decode(long_gop_clip, tmp_path, windows)
    assert not outcome.ok
    assert outcome.error_code == "DISPLAY_WINDOW_UNCOVERED"
    assert not outcome.frames


def test_the_source_size_boundary_is_exact(long_gop_clip, tmp_path):
    limit = SandboxLimits().source_bytes
    assert limit == 2_147_483_648
    padded = tmp_path / "authored-padded.mkv"
    padded.write_bytes(long_gop_clip.read_bytes())
    # Owned sparse padding exercises the real fstat boundary, without a
    # two-GiB allocation or any copy of private media.
    with padded.open("r+b") as source:
        source.truncate(limit)
    assert padded.stat().st_size == limit
    windows = [DecodeWindow(0, 0, 200), DecodeWindow(1, 200, 400)]
    exact = _decode(padded, tmp_path / "exact", windows)
    assert exact.ok or exact.error_code == "DISPLAY_BUDGET_EXHAUSTED", (exact.error_code, exact.detail)
    with padded.open("r+b") as source:
        source.truncate(limit + 1)
    assert padded.stat().st_size == limit + 1
    over = _decode(padded, tmp_path / "over", windows)
    assert not over.ok
    assert over.error_code == "DISPLAY_BUDGET_EXHAUSTED"
    assert not over.frames
