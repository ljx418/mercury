"""GC-B6AE P1: the real local decoder produces the real frame time and pixels.

These tests drive the *production* decode sandbox with an authored, lossless
synthetic clip.  The expected presentation timestamps and the expected pixels
come from the fixture author; the decoder under test never produces them.
"""

from __future__ import annotations

import hashlib
from pathlib import Path

import pytest

from display_fixtures import build_clip_with_audio, build_lossless_clip
from navia_runtime.modules.media_companion.display_representation import pixels
from navia_runtime.modules.media_companion.display_representation.isolation import (
    DecodeSandbox,
    DecodeWindow,
)
from navia_runtime.modules.media_companion.display_representation.rational import (
    canonical,
    requested_target_for_window,
    to_fraction,
    window_contains,
)

ZERO_ORIGIN = {"numerator": "0", "denominator": "1"}


def _timeline(stream_index: int = 0) -> dict:
    return {
        "kind": "affine-v1",
        "streamIndex": stream_index,
        "origin": dict(ZERO_ORIGIN),
        "sectionOffset": dict(ZERO_ORIGIN),
        "sourceDuration": {"numerator": "1", "denominator": "1"},
        "mappingReceiptSha256": "0" * 64,
    }


@pytest.fixture(scope="module")
def clip(tmp_path_factory):
    directory = tmp_path_factory.mktemp("b6ae-clip")
    return build_lossless_clip(directory, frame_count=16, fps=10)


@pytest.fixture(scope="module")
def sandbox(tmp_path_factory):
    work_root = tmp_path_factory.mktemp("b6ae-work")
    return DecodeSandbox(work_root=work_root, timeout_ms=180000)


def test_decoder_returns_the_real_presentation_timestamp(sandbox, clip, tmp_path):
    """The reported PTS is the decoded frame PTS, not the requested target."""

    windows = [DecodeWindow(chapter_index=0, start_ms=0, end_ms=900)]
    outcome = sandbox.decode(
        source_path=Path(clip["path"]),
        windows=windows,
        timeline=_timeline(),
        output_dir=tmp_path / "frames",
    )
    assert outcome.ok, (outcome.error_code, outcome.detail)
    assert len(outcome.frames) == 1
    frame = outcome.frames[0]
    # The authored clip places frame 4 at exactly 400 ms.
    assert int(frame["decodedPts"]) == 400
    assert frame["timeBase"] == {"numerator": "1", "denominator": "1000"}
    assert frame["timelineTime"] == {"numerator": "2", "denominator": "5"}


def test_decoder_pixels_match_the_authored_frame(sandbox, clip, tmp_path):
    """The decoded RGB24 bytes are bit identical to the authored frame."""

    windows = [DecodeWindow(chapter_index=0, start_ms=0, end_ms=900)]
    outcome = sandbox.decode(
        source_path=Path(clip["path"]),
        windows=windows,
        timeline=_timeline(),
        output_dir=tmp_path / "frames",
    )
    assert outcome.ok, (outcome.error_code, outcome.detail)
    frame = outcome.frames[0]
    assert frame["pixelSha256"] == clip["expectedPixelSha256"][4]
    png_bytes = Path(frame["pngPath"]).read_bytes()
    assert hashlib.sha256(png_bytes).hexdigest() == frame["pngSha256"]
    decoded, width, height = pixels.decode_png_rgb24(png_bytes)
    assert (width, height) == (clip["width"], clip["height"])
    assert pixels.pixel_sha256(decoded) == clip["expectedPixelSha256"][4]
    assert decoded.tobytes() == clip["expectedRgb"][4]


def test_png_carries_only_the_essential_chunks(sandbox, clip, tmp_path):
    """The sealed PNG is a plain 8 bit truecolour image without metadata."""

    from display_fixtures import png_structure

    windows = [DecodeWindow(chapter_index=0, start_ms=0, end_ms=900)]
    outcome = sandbox.decode(
        source_path=Path(clip["path"]),
        windows=windows,
        timeline=_timeline(),
        output_dir=tmp_path / "frames",
    )
    assert outcome.ok
    png_bytes = Path(outcome.frames[0]["pngPath"]).read_bytes()
    structure = png_structure(png_bytes)
    kinds = [chunk["type"] for chunk in structure["chunks"]]
    assert kinds[0] == "IHDR"
    assert kinds[-1] == "IEND"
    assert set(kinds) <= {"IHDR", "IDAT", "IEND"}
    assert structure["trailingBytes"] == 0


def test_window_selection_prefers_the_midpoint_and_breaks_ties_early(sandbox, clip, tmp_path):
    """The selected frame is the one closest to the window midpoint.

    The authored clip has frames every 100 ms, so a 0..900 ms window has a
    perfect tie between 400 ms and 500 ms.  The contract requires the earlier
    presentation timestamp.
    """

    outcome = sandbox.decode(
        source_path=Path(clip["path"]),
        windows=[DecodeWindow(chapter_index=0, start_ms=0, end_ms=900)],
        timeline=_timeline(),
        output_dir=tmp_path / "frames",
    )
    assert outcome.ok
    assert int(outcome.frames[0]["decodedPts"]) == 400


def test_window_is_half_open(sandbox, clip, tmp_path):
    """A frame exactly at the window end is not inside the window."""

    outcome = sandbox.decode(
        source_path=Path(clip["path"]),
        windows=[DecodeWindow(chapter_index=0, start_ms=100, end_ms=200)],
        timeline=_timeline(),
        output_dir=tmp_path / "frames",
    )
    assert outcome.ok
    assert int(outcome.frames[0]["decodedPts"]) == 100


def test_window_without_any_frame_is_refused(sandbox, clip, tmp_path):
    """A window that contains no frame is refused, never faked."""

    outcome = sandbox.decode(
        source_path=Path(clip["path"]),
        windows=[DecodeWindow(chapter_index=0, start_ms=150, end_ms=200)],
        timeline=_timeline(),
        output_dir=tmp_path / "frames",
    )
    assert not outcome.ok
    assert outcome.error_code == "DISPLAY_WINDOW_UNCOVERED"


def test_requested_target_is_not_substituted_for_the_decoded_time(sandbox, clip, tmp_path):
    """The requested target and the decoded presentation time differ."""

    start_ms, end_ms = 455, 555
    requested = requested_target_for_window(start_ms, end_ms)
    assert requested == {"numerator": "101", "denominator": "200"}
    outcome = sandbox.decode(
        source_path=Path(clip["path"]),
        windows=[DecodeWindow(chapter_index=0, start_ms=start_ms, end_ms=end_ms)],
        timeline=_timeline(),
        output_dir=tmp_path / "frames",
    )
    assert outcome.ok
    decoded = outcome.frames[0]
    assert decoded["timelineTime"] != requested
    assert to_fraction(decoded["timelineTime"]) == to_fraction({"numerator": "1", "denominator": "2"})


def test_every_chapter_window_gets_its_own_frame(sandbox, clip, tmp_path):
    """A twelve chapter request yields twelve distinct frames."""

    windows = []
    for index in range(12):
        start = index * 100
        windows.append(DecodeWindow(chapter_index=index, start_ms=start, end_ms=start + 100))
    outcome = sandbox.decode(
        source_path=Path(clip["path"]),
        windows=windows,
        timeline=_timeline(),
        output_dir=tmp_path / "frames",
    )
    assert outcome.ok, (outcome.error_code, outcome.detail)
    assert len(outcome.frames) == 12
    assert [int(frame["decodedPts"]) for frame in outcome.frames] == [index * 100 for index in range(12)]
    assert [frame["chapterIndex"] for frame in outcome.frames] == list(range(12))
    assert outcome.counters["pngCount"] == 12
    assert outcome.counters["sourceBorrowAttempts"] == 1
    assert outcome.counters["inputBytesRead"] > 0


def test_audio_offset_is_observable_in_the_container(tmp_path_factory):
    """The authored audio offset is a real container fact, not an assumption."""

    directory = tmp_path_factory.mktemp("b6ae-clip-av")
    clip = build_clip_with_audio(directory, frame_count=10, fps=10, audio_delay_ms=250)

    import av

    with av.open(str(clip["path"])) as container:
        video = container.streams.video[0]
        audio = container.streams.audio[0]
        assert video.start_time == 0
        assert audio.start_time is not None
        audio_offset_ms = float(audio.start_time * audio.time_base) * 1000.0
        assert abs(audio_offset_ms - clip["audioDelayMs"]) < 1.0
        first_audio_pts = None
        for packet in container.demux(audio):
            if packet.pts is not None:
                first_audio_pts = float(packet.pts * audio.time_base) * 1000.0
                break
        assert first_audio_pts is not None
        assert abs(first_audio_pts - clip["audioDelayMs"]) < 1.0


def test_window_membership_is_exact_rational():
    """The window test is exact; it never rounds a timestamp into a window."""

    assert window_contains({"numerator": "1", "denominator": "2"}, 500, 501)
    assert not window_contains({"numerator": "1", "denominator": "2"}, 501, 600)
    assert not window_contains({"numerator": "1", "denominator": "2"}, 499, 500)
    # A sub millisecond timestamp that rounds to 500 ms is still outside the
    # 499..500 window and inside the 500..501 window only when it is >= 500 ms.
    assert window_contains({"numerator": "5001", "denominator": "10000"}, 500, 501)
    assert not window_contains({"numerator": "4999", "denominator": "10000"}, 500, 501)


def test_rational_is_reduced_and_bounded():
    assert canonical(4, 8) == {"numerator": "1", "denominator": "2"}
    assert canonical(0, 5) == {"numerator": "0", "denominator": "1"}
    assert canonical(-4, -8) == {"numerator": "1", "denominator": "2"}
    with pytest.raises(ValueError):
        canonical(1, 0)
    with pytest.raises(ValueError):
        canonical((1 << 128), 1)
