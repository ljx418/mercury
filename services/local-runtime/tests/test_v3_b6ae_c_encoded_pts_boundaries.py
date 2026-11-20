"""Original T16 encoded equal PTS and a nonzero affine section offset.

Fixture-side Matroska edits change timestamps, never compressed picture bytes.
ffprobe and independent ffmpeg RGB decode must confirm the encoded properties.
"""

import hashlib
import json
from fractions import Fraction
from pathlib import Path
import shutil
import subprocess

import pytest

from display_fixtures import authored_frame, build_lossless_clip, require_ffmpeg
from navia_runtime.modules.media_companion.display_representation.isolation import DecodeSandbox, DecodeWindow
from navia_runtime.modules.media_companion.display_representation.pixels import decode_png_rgb24


def command(argv, *, binary=False):
    result = subprocess.run(argv, capture_output=True, text=not binary, timeout=60)
    assert result.returncode == 0, result.stderr
    return result.stdout


def vint(data, offset, *, identifier=False):
    first = data[offset]
    assert first != 0, "invalid authored EBML integer"
    width = 1
    mask = 128
    while not first & mask:
        mask >>= 1
        width += 1
    assert width <= 8 and offset + width <= len(data)
    value = int.from_bytes(data[offset:offset + width], "big")
    if not identifier:
        value &= (1 << (7 * width)) - 1
    return value, width


def elements(data, start, end):
    while start < end:
        kind, id_width = vint(data, start, identifier=True)
        size, size_width = vint(data, start + id_width)
        body = start + id_width + size_width
        # Unknown-length Segment extends to EOF in this owned fixture.
        stop = end if size == (1 << (7 * size_width)) - 1 else body + size
        assert body <= stop <= end
        yield kind, body, stop
        start = stop
    assert start == end


def duplicate_third_block_timestamp(path):
    data = bytearray(path.read_bytes())
    segments = [(a, b) for kind, a, b in elements(data, 0, len(data)) if kind == 0x18538067]
    assert len(segments) == 1
    blocks = []
    for kind, begin, end in elements(data, *segments[0]):
        if kind != 0x1F43B675:
            continue
        children = list(elements(data, begin, end))
        clocks = [(a, b) for key, a, b in children if key == 0xE7]
        assert len(clocks) == 1
        cluster_clock = int.from_bytes(data[clocks[0][0]:clocks[0][1]], "big")
        for key, a, b in children:
            if key != 0xA3:
                continue
            track, track_bytes = vint(data, a)
            stamp = a + track_bytes
            assert track == 1 and stamp + 3 <= b
            assert data[stamp + 2] & 0x06 == 0, "fixture must not use lacing"
            blocks.append((cluster_clock, stamp))
    assert len(blocks) == 4, "expected four explicit SimpleBlocks"
    assert blocks[1][0] == blocks[2][0], "duplicate pair must share cluster units"
    second = blocks[1][1]
    third = blocks[2][1]
    assert data[second:second + 2] != data[third:third + 2]
    data[third:third + 2] = data[second:second + 2]
    path.write_bytes(data)


def encoded_facts(path):
    probe = shutil.which("ffprobe")
    assert probe, "ffprobe capability required, never skip"
    common = [probe, "-v", "error", "-of", "json"]
    metadata = json.loads(command([*common, "-show_streams", "-show_packets", str(path)]))
    decoded = json.loads(command([*common, "-show_frames", str(path)]))
    stream, = [s for s in metadata["streams"] if s["codec_type"] == "video"]
    frames = [f for f in decoded["frames"] if f["media_type"] == "video"]
    packets = [p for p in metadata["packets"] if p["stream_index"] == stream["index"]]
    return stream, packets, frames


def timeline(offset=Fraction(0), origin=Fraction(0)):
    def rational(value):
        return {"numerator": str(value.numerator), "denominator": str(value.denominator)}
    return {"kind": "affine-v1", "streamIndex": 0, "origin": rational(origin),
            "sectionOffset": rational(offset), "sourceDuration": rational(Fraction(1)),
            "mappingReceiptSha256": "0" * 64}


@pytest.mark.parametrize("same_pixels", [True, False], ids=["same-pixels", "different-pixels"])
def test_encoded_equal_pts_deduplicates_or_refuses_ambiguity(tmp_path, same_pixels):
    inputs = tmp_path / "input"
    inputs.mkdir()
    indices = [0, 1, 1 if same_pixels else 2, 3]
    rgb = []
    for ordinal, index in enumerate(indices):
        picture = authored_frame(index)
        rgb.append(picture.tobytes())
        picture.save(inputs / f"frame-{ordinal:04d}.png", format="PNG")
    clip = inputs / "equal-pts.mkv"
    command([require_ffmpeg(), "-nostdin", "-v", "error", "-y", "-framerate", "10",
             "-i", str(inputs / "frame-%04d.png"), "-an", "-threads", "1",
             "-c:v", "ffv1", "-g", "1", "-pix_fmt", "gbrp",
             "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
             "-color_range", "tv", "-write_crc32", "0", str(clip)])
    duplicate_third_block_timestamp(clip)
    stream, packets, frames = encoded_facts(clip)
    base = Fraction(stream["time_base"])
    expected_times = [Fraction(0), Fraction(1, 10), Fraction(1, 10), Fraction(3, 10)]
    assert [int(p["pts"]) * base for p in packets] == expected_times
    assert [int(f["pts"]) * base for f in frames] == expected_times
    decoded = command([require_ffmpeg(), "-nostdin", "-v", "error", "-copyts", "-i", str(clip),
                       "-threads", "1", "-fps_mode", "passthrough", "-pix_fmt", "rgb24",
                       "-f", "rawvideo", "pipe:1"], binary=True)
    assert decoded == b"".join(rgb), "independent decoder must preserve all four authored pictures"
    outcome = DecodeSandbox(work_root=tmp_path / "work").decode(
        source_path=clip, windows=[DecodeWindow(0, 0, 300)], timeline=timeline(), output_dir=tmp_path / "out")
    assert outcome.counters_complete is True
    assert outcome.counters["decodedFrames"] >= 3
    if not same_pixels:
        assert not outcome.ok and outcome.error_code == "DISPLAY_FRAME_TIME_AMBIGUOUS"
        assert outcome.counters["pngCount"] == 0
        return
    assert outcome.ok, (outcome.error_code, outcome.detail)
    frame, = outcome.frames
    assert int(frame["decodedPts"]) * base == Fraction(1, 10)
    assert frame["decodeOrdinal"] == 1
    assert frame["pixelSha256"] == hashlib.sha256(rgb[1]).hexdigest()
    pixels, width, height = decode_png_rgb24(Path(frame["pngPath"]).read_bytes())
    assert (width, height) == (64, 48) and pixels.tobytes() == rgb[1]


def test_real_decode_nonzero_section_offset_selects_encoded_frame(tmp_path):
    clip = build_lossless_clip(tmp_path / "input", frame_count=5, fps=10)
    stream, _packets, frames = encoded_facts(Path(clip["path"]))
    base = Fraction(stream["time_base"])
    origin = int(stream["start_pts"]) * base
    offset = Fraction(7, 20)
    actual_times = [int(f["pts"]) * base - origin + offset for f in frames]
    assert actual_times == [offset + Fraction(i, 10) for i in range(5)]
    start_ms, end_ms = 451, 650
    midpoint = Fraction(start_ms + end_ms, 2000)
    eligible = [i for i, value in enumerate(actual_times) if Fraction(start_ms, 1000) <= value < Fraction(end_ms, 1000)]
    selected = min(eligible, key=lambda i: (abs(actual_times[i] - midpoint), actual_times[i], i))
    assert selected == 2
    outcome = DecodeSandbox(work_root=tmp_path / "work").decode(
        source_path=Path(clip["path"]), windows=[DecodeWindow(0, start_ms, end_ms)],
        timeline=timeline(offset, origin), output_dir=tmp_path / "out")
    assert outcome.ok, (outcome.error_code, outcome.detail)
    assert outcome.counters_complete is True
    frame, = outcome.frames
    assert int(frame["decodedPts"]) == int(frames[selected]["pts"])
    returned_time = Fraction(int(frame["timelineTime"]["numerator"]), int(frame["timelineTime"]["denominator"]))
    assert returned_time == actual_times[selected] == Fraction(11, 20)
    assert returned_time != midpoint
    assert frame["pixelSha256"] == clip["expectedPixelSha256"][selected]
    pixels, _width, _height = decode_png_rgb24(Path(frame["pngPath"]).read_bytes())
    assert pixels.tobytes() == clip["expectedRgb"][selected]
