"""Independently authored FRAME-01 vectors; never import the pixel owner.

Geometry uses coordinate equations and exact integer block integrals, not
Pillow's scaler. SDR uses a content-pinned CLI with EXPLICIT matrix/range,
not the worker's implicit PyAV conversion. All comparisons are exact: the
frozen contract supplies no numeric pixel tolerance. The CLI and PyAV may
share libswscale; this is a wiring oracle, not a second colour implementation.
"""

from __future__ import annotations

import hashlib
import subprocess
from fractions import Fraction
from pathlib import Path

import numpy as np


FFMPEG = Path("/usr/bin/ffmpeg")
FFMPEG_SHA256 = "ed16af623947494a72e284b6eb8ff225f2da22b38b5d5069c2fd4b4ba3384e41"


def pinned_ffmpeg() -> str:
    assert FFMPEG.is_file(), "BLOCKED: independent CLI unavailable"
    assert hashlib.sha256(FFMPEG.read_bytes()).hexdigest() == FFMPEG_SHA256, (
        "BLOCKED: independent CLI identity changed; do not silently rebaseline"
    )
    return str(FFMPEG)


def _run(arguments: list[str], payload: bytes | None = None) -> bytes:
    result = subprocess.run(
        [pinned_ffmpeg(), "-hide_banner", "-loglevel", "error", "-nostdin", "-y", *arguments],
        input=payload, capture_output=True, timeout=120,
    )
    assert result.returncode == 0, result.stderr.decode("utf-8", errors="replace")[-1000:]
    return result.stdout


def authored_rgb(width: int, height: int) -> np.ndarray:
    """Asymmetric RGB content with exact, nonconstant 2/4-pixel means."""

    y, x = np.indices((height, width))
    return np.stack(
        ((x % 32) * 8, (y % 32) * 8, ((x + 3 * y) % 32) * 8), axis=2
    ).astype(np.uint8)


def quadrant_expected(rgb: np.ndarray, rotation: int) -> np.ndarray:
    """Map destination coordinates to source; positive angles are CCW."""

    height, width, _ = rgb.shape
    if rotation in (90, -90):
        y, x = np.indices((width, height))
        if rotation == 90:
            return rgb[x, width - 1 - y].copy()
        return rgb[height - 1 - x, y].copy()
    y, x = np.indices((height, width))
    if rotation == 180:
        return rgb[height - 1 - y, width - 1 - x].copy()
    assert rotation == 0
    return rgb.copy()


def box_expected(rgb: np.ndarray, *, x_factor: int, y_factor: int) -> np.ndarray:
    """Exact area integral for integer-aligned boxes, with no rounding slack."""

    height, width, _ = rgb.shape
    assert width % x_factor == height % y_factor == 0
    sums = rgb.astype(np.uint32).reshape(
        height // y_factor, y_factor, width // x_factor, x_factor, 3
    ).sum(axis=(1, 3))
    area = x_factor * y_factor
    assert not np.any(sums % area), "vectors must have integral channel means"
    return (sums // area).astype(np.uint8)


def author_rgb_clip(
    directory: Path, rgb: np.ndarray, *, rotation: int = 0, sar: str = "1/1"
) -> Path:
    """Encode only authored RGB; rotation is actual container metadata."""

    import av

    height, width, _ = rgb.shape
    arguments = [
        "-f", "rawvideo", "-pixel_format", "rgb24", "-video_size", f"{width}x{height}",
        "-framerate", "10", "-i", "pipe:0", "-an", "-vf", f"setsar={sar}",
        "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
        "-color_range", "tv", "-threads", "1",
    ]
    target = directory / "authored.mkv"
    _run([*arguments, "-c:v", "ffv1", "-pix_fmt", "gbrp", str(target)], rgb.tobytes() * 4)
    if rotation:
        matrix_path = directory / "display-matrix.mkv"
        with av.open(str(target)) as source, av.open(str(matrix_path), "w") as destination:
            stream = source.streams.video[0]
            output_stream = destination.add_stream_from_template(stream)
            output_stream.set_display_rotation(rotation)
            for packet in source.demux(stream):
                if packet.dts is not None:
                    packet.stream = output_stream
                    destination.mux(packet)
        # The PyAV template path does not preserve AVStream's SAR. Restore it
        # explicitly through the CLI, retaining the real Matroska projection.
        target = directory / "rotated.mkv"
        aspect = Fraction(width, height) * Fraction(sar)
        _run(["-i", str(matrix_path), "-map", "0:v:0", "-c", "copy",
              "-aspect", f"{aspect.numerator}:{aspect.denominator}", str(target)])
    with av.open(str(target)) as source:
        stream = source.streams.video[0]
        frame = next(source.decode(stream))
        assert frame.rotation % 360 == rotation % 360, "encoded display matrix absent or changed"
        assert (stream.sample_aspect_ratio or Fraction(1)) == Fraction(sar)
        assert frame.to_ndarray(format="rgb24").tobytes() == rgb.tobytes()
    return target


def authored_yuv444() -> tuple[bytes, int, int]:
    """Nonuniform luma/chroma tiles, including range endpoints and colours.

    Plane bytes are specified directly, avoiding an RGB->YUV round trip that
    could hide an inverse conversion defect. 4:4:4 avoids chroma siting slack.
    """

    samples = ((16, 128, 128), (235, 128, 128), (81, 90, 240), (145, 54, 34),
               (41, 240, 110), (126, 170, 200), (96, 180, 80), (180, 100, 160))
    width, height = 64, 32
    planes = []
    for channel in range(3):
        planes.append(bytes(
            samples[(x // 16 + 4 * (y // 16))][channel]
            for y in range(height) for x in range(width)
        ))
    return b"".join(planes), width, height


def author_sdr_clip_and_expected(
    directory: Path, *, matrix: str, primaries: str, transfer: str, colour_range: str
) -> tuple[Path, bytes, int, int]:
    raw, width, height = authored_yuv444()
    raw_input = ["-f", "rawvideo", "-pixel_format", "yuv444p", "-video_size",
                 f"{width}x{height}", "-framerate", "10", "-i", "pipe:0"]
    # Explicit reference parameters must not be inferred from production metadata.
    scaler_matrix = {"smpte170m": "bt601", "bt2020nc": "bt2020"}.get(matrix, matrix)
    expected = _run([
        *raw_input, "-frames:v", "1", "-vf",
        f"scale=in_color_matrix={scaler_matrix}:in_range={colour_range}:out_range=pc",
        "-threads", "1", "-pix_fmt", "rgb24", "-f", "rawvideo", "pipe:1",
    ], raw)
    assert len(expected) == width * height * 3
    target = directory / "authored-sdr.mkv"
    _run([
        *raw_input, "-an", "-c:v", "ffv1", "-pix_fmt", "yuv444p", "-threads", "1",
        "-colorspace", matrix, "-color_primaries", primaries, "-color_trc", transfer,
        "-color_range", colour_range, str(target),
    ], raw * 4)
    return target, expected, width, height
