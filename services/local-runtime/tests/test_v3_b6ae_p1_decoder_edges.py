"""GC-B6AE: the decoder edge cases of the frozen obligations.

These cases close the T14..T17 obligations that the happy path does not
cover: the exact window boundary, an ambiguous presentation timestamp, a
PNG whose header is valid but whose pixels are not, and a remuxed source
whose mapping is proved structurally.
"""

from __future__ import annotations

import hashlib
import shutil
import subprocess
import time
from fractions import Fraction
from pathlib import Path

import numpy as np
import pytest

from display_fixtures import build_lossless_clip, require_ffmpeg
from navia_runtime.modules.media_companion.acquisition.timeline_provenance import (
    TimelineProvenanceError,
    compare_affine_remux,
    observe_container,
)
from navia_runtime.modules.media_companion.display_representation import pixels
from navia_runtime.modules.media_companion.display_representation.rational import (
    canonical,
    to_fraction,
    window_contains,
)
from navia_runtime.modules.media_companion.display_representation.worker import (
    ERROR_FRAME_TIME_AMBIGUOUS,
    WorkerError,
    _decode_window,
    _seek_to_pts,
    _seek_to_stream_start,
)


@pytest.mark.parametrize("target,expected", [
    (Fraction(-401, 4), -101),
    (Fraction(401, 4), 100),
    (Fraction(0), 0),
])
def test_stream_seek_floors_exact_ticks_without_zero_clamp(target, expected):
    calls = []

    class Container:
        def seek(self, offset, **options):
            calls.append((offset, options))

    stream = object()
    _seek_to_pts(Container(), stream, target)
    assert calls == [(expected, {"backward": True, "stream": stream})]


def test_stream_start_retry_uses_observed_negative_ticks():
    calls = []

    class Container:
        def seek(self, offset, **options):
            calls.append((offset, options))

    class Stream:
        start_time = -400

    stream = Stream()
    _seek_to_stream_start(Container(), stream)
    assert calls == [(-400, {"backward": True, "stream": stream})]


def test_stream_start_retry_without_observed_start_is_unsupported():
    class Container:
        def seek(self, offset, **options):
            pytest.fail("an unknown stream start must not be replaced with zero")

    class Stream:
        start_time = None

    with pytest.raises(WorkerError) as raised:
        _seek_to_stream_start(Container(), Stream())
    assert raised.value.code == "DISPLAY_TIME_MAPPING_UNSUPPORTED"


def test_stream_seek_failure_is_unsupported_without_zero_fallback():
    calls = []

    class Container:
        def seek(self, offset, **options):
            calls.append(offset)
            raise OSError("owned seek failure")

    with pytest.raises(WorkerError) as raised:
        _seek_to_pts(Container(), object(), Fraction(-401, 4))
    assert raised.value.code == "DISPLAY_TIME_MAPPING_UNSUPPORTED"
    assert calls == [-101]


# ----------------------------------------------------------------------
# T15: the window boundary is exact
# ----------------------------------------------------------------------
def test_the_window_boundary_is_exact_at_one_tick():
    """One tick before the start and one tick after the end are outside."""

    start_ms, end_ms = 500, 1000
    # The window is expressed in milliseconds; a rational target is compared
    # exactly, never rounded into the window.
    inside = canonical(500, 1000)
    assert window_contains(inside, start_ms, end_ms)
    just_before = canonical(499999, 1000000)
    assert not window_contains(just_before, start_ms, end_ms)
    exactly_at_end = canonical(1000, 1000)
    assert not window_contains(exactly_at_end, start_ms, end_ms)
    just_before_end = canonical(999999, 1000000)
    assert window_contains(just_before_end, start_ms, end_ms)


def test_a_sub_millisecond_target_is_not_rounded_into_the_window():
    # A target of 499.6 ms must not be rounded into the 500..501 window.
    assert not window_contains(canonical(4996, 10000), 500, 501)
    assert window_contains(canonical(5004, 10000), 500, 501)


# ----------------------------------------------------------------------
# T16: an ambiguous presentation timestamp is refused
# ----------------------------------------------------------------------
class _FakeFrame:
    def __init__(self, pts: int, pixel: int, width: int = 4, height: int = 4) -> None:
        self.pts = pts
        self.width = width
        self.height = height
        self.rotation = 0
        self._pixels = np.full((height, width, 3), pixel, dtype=np.uint8)

    def reformat(self, format: str = "rgb24"):
        frame = self

        class _Reformatted:
            width = frame.width
            height = frame.height

            def to_ndarray(self):
                return frame._pixels

        return _Reformatted()


class _FakeContainer:
    def __init__(self, frames) -> None:
        self._frames = frames

    def decode(self, stream):
        return iter(self._frames)


class _FakeStream:
    def __init__(self) -> None:
        self.time_base = Fraction(1, 1000)


def _decode(frames, *, start_ms: int, end_ms: int):
    limits = {
        "totalDecodedFrames": 32768,
        "chapterDecodeMilliseconds": 30000,
    }
    counters = {"decodedFrames": 0, "decodeAttempts": 0}
    return _decode_window(
        _FakeContainer(frames),
        _FakeStream(),
        {"startMs": start_ms, "endMs": end_ms},
        Fraction(0),
        Fraction(0),
        Fraction(1, 1000),
        limits,
        counters,
        0,
        time.monotonic(),
    )


def test_two_different_frames_with_one_timestamp_are_ambiguous():
    frames = [_FakeFrame(-100, 5), _FakeFrame(100, 10), _FakeFrame(100, 20)]
    with pytest.raises(WorkerError) as raised:
        _decode(frames, start_ms=0, end_ms=1000)
    assert raised.value.code == ERROR_FRAME_TIME_AMBIGUOUS


def test_the_same_pixels_with_one_timestamp_are_deduplicated():
    frames = [_FakeFrame(-100, 5), _FakeFrame(100, 10), _FakeFrame(100, 10)]
    selected, ordinal = _decode(frames, start_ms=0, end_ms=1000)
    assert selected["pts"] == 100
    assert selected["ordinal"] == 0
    assert ordinal == 1


def test_a_window_without_any_frame_is_refused():
    frames = [_FakeFrame(-100, 5), _FakeFrame(100, 10)]
    with pytest.raises(WorkerError) as raised:
        _decode(frames, start_ms=150, end_ms=200)
    assert raised.value.code == "DISPLAY_WINDOW_UNCOVERED"


# ----------------------------------------------------------------------
# T17: a PNG whose header is valid but whose pixels are not
# ----------------------------------------------------------------------
def test_a_png_with_a_broken_payload_is_refused(tmp_path):
    """The CRC is repaired, so only a FULL decode can refuse the image."""

    from PIL import Image

    array = np.full((8, 8, 3), 33, dtype=np.uint8)
    path = tmp_path / "frame.png"
    Image.fromarray(array, mode="RGB").save(path, format="PNG")
    payload = bytearray(path.read_bytes())
    # Corrupt one compressed byte of the image data and repair the CRC, so
    # that only a complete decode can detect the damage.
    data_start = payload.index(b"IDAT") + 4
    payload[data_start + 2] ^= 0xFF
    length = int.from_bytes(payload[data_start - 8 : data_start - 4], "big")
    body = bytes(payload[data_start - 4 : data_start - 4 + 4 + length])
    crc = zlib_crc32(body)
    payload[data_start + length : data_start + length + 4] = crc.to_bytes(4, "big")
    broken = bytes(payload)
    with pytest.raises(Exception):
        pixels.decode_png_rgb24(broken)


def zlib_crc32(data: bytes) -> int:
    import zlib

    return zlib.crc32(data) & 0xFFFFFFFF


def test_the_pixel_hash_is_the_hash_of_the_raw_rgb_rows(tmp_path):
    from PIL import Image

    array = np.full((6, 5, 3), 77, dtype=np.uint8)
    path = tmp_path / "frame.png"
    Image.fromarray(array, mode="RGB").save(path, format="PNG")
    decoded, width, height = pixels.decode_png_rgb24(path.read_bytes())
    assert (width, height) == (5, 6)
    assert pixels.pixel_sha256(decoded) == hashlib.sha256(array.tobytes()).hexdigest()


# ----------------------------------------------------------------------
# T14: the mapping of a remuxed source is proved structurally
# ----------------------------------------------------------------------
@pytest.fixture(scope="module")
def remuxed_clip(tmp_path_factory):
    directory = tmp_path_factory.mktemp("b6ae-remux")
    clip = build_lossless_clip(directory, frame_count=8, fps=10)
    source = Path(clip["path"])
    target = directory / "clip-remuxed.mkv"
    completed = subprocess.run(
        [
            require_ffmpeg(),
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-i",
            str(source),
            "-c",
            "copy",
            "-f",
            "matroska",
            str(target),
        ],
        capture_output=True,
        text=True,
        timeout=300,
    )
    assert completed.returncode == 0, completed.stderr
    return source, target


def test_a_remux_is_proved_to_preserve_the_samples(remuxed_clip):
    """The payload sequence is identical and the time mapping is affine."""

    source, target = remuxed_clip
    observation = compare_affine_remux(source, target)
    assert observation.transform_class == "affine_remux"
    assert observation.input_presentation_sequence_sha256 == observation.output_presentation_sequence_sha256
    assert observation.sample_payload_sequence_sha256
    assert observation.packet_count == 8


def test_a_different_source_is_not_an_affine_remux(remuxed_clip, tmp_path):
    """Two different clips never share a remux proof."""

    source, _target = remuxed_clip
    other = build_lossless_clip(tmp_path, frame_count=8, fps=10, offset=100)
    with pytest.raises(TimelineProvenanceError):
        compare_affine_remux(source, Path(other["path"]))


def test_the_identity_mapping_of_a_self_contained_clip(remuxed_clip):
    source, _target = remuxed_clip
    observation = observe_container(source)
    assert observation.transform_class == "identity"
    assert observation.packet_count == 8
    assert observation.input_presentation_sequence_sha256 == observation.output_presentation_sequence_sha256
    assert observation.movie_duration > 0
