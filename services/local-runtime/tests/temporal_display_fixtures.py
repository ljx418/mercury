"""Owned encoded temporal fixtures; construction runs only inside requested tests.

No fixture property is inferred from its filename or encoder flags. ffprobe
must confirm the actual packet/frame timestamps before production is exercised.
"""

from __future__ import annotations

import hashlib
import json
import shutil
import subprocess
import struct
from dataclasses import dataclass
from fractions import Fraction
from pathlib import Path

from display_fixtures import FixtureError, authored_frame, require_ffmpeg


@dataclass(frozen=True)
class TemporalClip:
    path: Path
    kind: str
    authored_times: tuple[Fraction, ...]
    authored_rgb: tuple[bytes, ...]
    authored_yuv: bytes | None = None


def _execute(arguments: list[str], *, binary: bool = False, payload: bytes | None = None):
    result = subprocess.run(
        arguments, input=payload, capture_output=True, text=not binary, timeout=60,
    )
    if result.returncode:
        raise FixtureError(f"temporal fixture command failed: {result.stderr[-2000:]!r}")
    return result.stdout


def probe_clip(path: Path) -> dict:
    probe = shutil.which("ffprobe")
    if not probe:
        raise FixtureError("ffprobe is required to verify encoded temporal facts")
    common = [probe, "-v", "error", "-of", "json"]
    packets = json.loads(_execute([
        *common, "-show_streams", "-show_packets", str(path),
    ]))
    frames = json.loads(_execute([*common, "-show_frames", str(path)]))
    return {**packets, "frames": frames["frames"]}


def video_facts(probe: dict, video_index: int = 0):
    stream = [s for s in probe["streams"] if s["codec_type"] == "video"][video_index]
    index = stream["index"]
    packets = [p for p in probe["packets"] if p["stream_index"] == index and int(p["size"]) > 0]
    frames = [f for f in probe["frames"] if f["stream_index"] == index and f["media_type"] == "video"]
    return stream, packets, frames


def _encode(directory: Path, output: Path, *, rate: str = "10", options=(), offset: int = 0):
    directory.mkdir(parents=True, exist_ok=True)
    frames = tuple(authored_frame(i, offset=offset) for i in range(12))
    for index, frame in enumerate(frames):
        frame.save(directory / f"frame-{index:04d}.png", format="PNG")
    _execute([
        require_ffmpeg(), "-nostdin", "-hide_banner", "-loglevel", "error", "-y",
        "-framerate", rate, "-i", str(directory / "frame-%04d.png"),
        "-an", "-threads", "1", "-filter_threads", "1", "-color_primaries", "bt709",
        "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv",
        *options, str(output),
    ])
    return tuple(frame.tobytes() for frame in frames)


def _build_cfr_clip(directory: Path) -> TemporalClip:
    from display_pixel_oracle import pinned_ffmpeg

    # Author explicit YUV planes before encoding. libx264rgb plus a BT.709
    # matrix tag mislabels RGB planes as YUV; losslessness cannot repair that.
    raw_rgb = b"".join(authored_frame(i).tobytes() for i in range(12))
    base = [pinned_ffmpeg(), "-nostdin", "-v", "error", "-y"]
    raw_input = ["-f", "rawvideo", "-video_size", "64x48", "-framerate", "30000/1001"]
    yuv = _execute([
        *base, *raw_input, "-pixel_format", "rgb24", "-i", "pipe:0",
        "-vf", "scale=out_color_matrix=bt709:out_range=tv", "-threads", "1",
        "-pix_fmt", "yuv444p", "-f", "rawvideo", "pipe:1",
    ], binary=True, payload=raw_rgb)
    expected_rgb = _execute([
        *base, *raw_input, "-pixel_format", "yuv444p", "-i", "pipe:0",
        "-vf", "scale=in_color_matrix=bt709:in_range=tv:out_range=pc", "-threads", "1",
        "-pix_fmt", "rgb24", "-f", "rawvideo", "pipe:1",
    ], binary=True, payload=yuv)
    frame_bytes = 64 * 48 * 3
    assert len(yuv) == len(expected_rgb) == 12 * frame_bytes
    path = directory / "temporal.mp4"
    _execute([
        *base, *raw_input, "-pixel_format", "yuv444p", "-i", "pipe:0",
        "-an", "-c:v", "libx264", "-qp", "0", "-bf", "0", "-threads", "1",
        "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
        "-color_range", "tv", "-video_track_timescale", "30000", "-use_editlist", "1", str(path),
    ], binary=True, payload=yuv)
    return TemporalClip(
        path, "cfr_30000_1001", tuple(Fraction(i * 1001, 30000) for i in range(12)),
        tuple(expected_rgb[i:i + frame_bytes] for i in range(0, len(expected_rgb), frame_bytes)), yuv,
    )


def build_temporal_clip(directory: Path, kind: str) -> TemporalClip:
    directory.mkdir(parents=True, exist_ok=True)
    lossless = ("-c:v", "ffv1", "-pix_fmt", "gbrp")
    times = tuple(Fraction(i, 10) for i in range(12))
    path = directory / "temporal.mkv"
    if kind == "cfr_30000_1001":
        return _build_cfr_clip(directory)
    elif kind == "vfr":
        times = tuple(Fraction(i + i // 2, 10) for i in range(12))
        rgb = _encode(directory, path, options=(
            "-vf", "settb=1/10,setpts=N+floor(N/2)",
            "-fps_mode", "passthrough", *lossless,
        ))
    elif kind == "b_reorder":
        path = directory / "temporal.mp4"
        rgb = _encode(directory, path, options=(
            "-c:v", "libx264", "-pix_fmt", "yuv444p", "-qp", "18", "-bf", "2",
            "-x264-params", "b-adapt=0:scenecut=0:keyint=24:min-keyint=24",
        ))
    elif kind == "negative_origin":
        rgb = _encode(directory, path, options=(
            *lossless, "-output_ts_offset", "-0.4", "-avoid_negative_ts", "disabled",
            "-fps_mode", "passthrough",
        ))
    elif kind == "missing_pts":
        path = directory / "temporal.h264"
        rgb = _encode(directory, path, options=(
            "-c:v", "libx264", "-pix_fmt", "yuv444p", "-bf", "0", "-f", "h264",
        ))
    else:
        raise ValueError(kind)
    return TemporalClip(path, kind, times, rgb)


def assert_encoded_properties(clip: TemporalClip, probe: dict) -> None:
    stream, packets, frames = video_facts(probe)
    assert len(packets) == len(frames) == 12, "fixture lost or duplicated samples"
    if clip.kind == "missing_pts":
        assert all("pts" not in p for p in packets), "raw input unexpectedly acquired PTS"
        assert all("pts" not in f for f in frames), "decoder supplied actual PTS unexpectedly"
        return
    time_base = Fraction(stream["time_base"])
    pts = [int(f["pts"]) * time_base for f in frames]
    origin = int(stream["start_pts"]) * time_base
    assert tuple(t - origin for t in pts) == clip.authored_times
    if clip.kind == "cfr_30000_1001":
        assert Fraction(stream["r_frame_rate"]) == Fraction(30000, 1001)
        assert set(b - a for a, b in zip(pts, pts[1:])) == {Fraction(1001, 30000)}
        decoded_yuv = _execute([
            require_ffmpeg(), "-nostdin", "-v", "error", "-i", str(clip.path),
            "-threads", "1", "-fps_mode", "passthrough", "-pix_fmt", "yuv444p",
            "-f", "rawvideo", "pipe:1",
        ], binary=True)
        assert decoded_yuv == clip.authored_yuv, "CFR encoder did not preserve the authored planes"
    elif clip.kind == "vfr":
        assert set(b - a for a, b in zip(pts, pts[1:])) == {Fraction(1, 10), Fraction(1, 5)}
    elif clip.kind == "b_reorder":
        assert any(f["pict_type"] == "B" for f in frames)
        packet_pts = [int(p["pts"]) for p in packets]
        assert any(b < a for a, b in zip(packet_pts, packet_pts[1:])), "no actual packet reorder"
        assert any(int(p["pts"]) != int(p["dts"]) for p in packets)
        assert pts == sorted(pts), "decoded presentation order is not monotonic"
    elif clip.kind == "negative_origin":
        assert origin == pts[0] == Fraction(-2, 5), "muxer normalized away the negative origin"


def independent_rgb_hashes(clip: TemporalClip, video_index: int = 0) -> list[str]:
    """Independent full sequential ffmpeg decode, without production seek/select."""
    raw = _execute([
        require_ffmpeg(), "-nostdin", "-v", "error", "-copyts", "-i", str(clip.path),
        "-map", f"0:v:{video_index}", "-threads", "1", "-fps_mode", "passthrough",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1",
    ], binary=True)
    frame_bytes = 64 * 48 * 3
    assert len(raw) == 12 * frame_bytes
    return [hashlib.sha256(raw[i:i + frame_bytes]).hexdigest() for i in range(0, len(raw), frame_bytes)]


def build_multistream_clip(directory: Path) -> TemporalClip:
    directory.mkdir(parents=True, exist_ok=True)
    first = directory / "first.mkv"
    second = directory / "second.mkv"
    options = ("-c:v", "ffv1", "-pix_fmt", "gbrp")
    _encode(directory / "first", first, options=options)
    rgb = _encode(directory / "second", second, options=options, offset=83)
    output = directory / "multistream.mkv"
    _execute([
        require_ffmpeg(), "-nostdin", "-v", "error", "-y", "-i", str(first),
        "-i", str(second), "-map", "0:v:0", "-map", "1:v:0", "-c", "copy", str(output),
    ])
    return TemporalClip(output, "multistream", tuple(Fraction(i, 10) for i in range(12)), rgb)


def change_authored_mp4_edit_rate(path: Path) -> None:
    """Mutate a real owned clip's elst rate, never its sample bytes/timing flags."""
    data = bytearray(path.read_bytes())

    def boxes(start, end):
        while start < end:
            size, kind = struct.unpack_from(">I4s", data, start)
            header = 8
            if size == 1:
                size = struct.unpack_from(">Q", data, start + 8)[0]
                header = 16
            elif size == 0:
                size = end - start
            assert size >= header and start + size <= end
            yield kind, start + header, start + size
            start += size

    containers = [(0, len(data))]
    for kind in (b"moov", b"trak", b"edts"):
        containers = [(a, b) for start, end in containers for key, a, b in boxes(start, end) if key == kind]
        assert containers
    edits = [(a, b) for start, end in containers for key, a, b in boxes(start, end) if key == b"elst"]
    assert len(edits) == 1
    start, end = edits[0]
    version = data[start]
    assert version in (0, 1)
    count = struct.unpack_from(">I", data, start + 4)[0]
    stride = 20 if version else 12
    assert count and end - start == 8 + count * stride
    rate = start + 8 + stride - 4
    assert data[rate:rate + 4] == b"\x00\x01\x00\x00"
    data[rate:rate + 4] = b"\x00\x02\x00\x00"
    path.write_bytes(data)


def build_multi_access_unit_clip(directory: Path) -> tuple[TemporalClip, Path]:
    """Combine two actual encoded access units into one declared MP4 sample."""
    import av

    original = build_temporal_clip(directory, "cfr_30000_1001")
    output = directory / "two-access-units.mp4"
    with av.open(str(original.path)) as source, av.open(str(output), "w") as destination:
        stream = source.streams.video[0]
        target = destination.add_stream_from_template(stream)
        packets = iter(packet for packet in source.demux(stream) if packet.size)
        first, second = next(packets), next(packets)
        assert first.pts != second.pts and bytes(first) != bytes(second)
        combined = av.Packet(bytes(first) + bytes(second))
        combined.pts, combined.dts = first.pts, first.dts
        combined.duration = first.duration + second.duration
        combined.time_base = stream.time_base
        combined.stream = target
        destination.mux(combined)
        for packet in packets:
            packet.stream = target
            destination.mux(packet)
    return original, output


def authored_mp4_boxes(data, start=0, end=None):
    """Independent fixture-side structural inspection, never production proof."""
    end = len(data) if end is None else end
    while start < end:
        size, kind = struct.unpack_from(">I4s", data, start)
        header = 8
        if size == 1:
            size = struct.unpack_from(">Q", data, start + 8)[0]
            header = 16
        elif size == 0:
            size = end - start
        assert size >= header and start + size <= end
        yield kind, start + header, start + size
        start += size


def change_authored_fragment_decode_origin(path: Path):
    data = bytearray(path.read_bytes())
    fragments = [(a, b) for k, a, b in authored_mp4_boxes(data) if k == b"moof"]
    assert len(fragments) >= 2
    tracks = [(a, b) for k, a, b in authored_mp4_boxes(data, *fragments[1]) if k == b"traf"]
    assert len(tracks) == 1
    origins = [(a, b) for k, a, b in authored_mp4_boxes(data, *tracks[0]) if k == b"tfdt"]
    assert len(origins) == 1
    start, end = origins[0]
    assert data[start] in (0, 1) and end - start == (12 if data[start] else 8)
    origin = int.from_bytes(data[start + 4:end], "big")
    data[start + 4:end] = (origin + 1).to_bytes(end - start - 4, "big")
    path.write_bytes(data)
