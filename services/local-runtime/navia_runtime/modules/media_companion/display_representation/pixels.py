"""The sealed pixel transform and PNG encoder for GC-B6AE display frames.

``pixelTransformId = navia-rgb24-fit1280-png-v1`` (frozen in
``contracts/gc-b6ae/policy.json`` and ``01-security-and-integration.md``):

* the source display rotation metadata is applied as an integer
  0/90/180/270 degree rotation; any other angle is rejected;
* the display aspect ratio is preserved, the longest edge never exceeds 1280
  pixels and the image is never upscaled;
* scaling uses area (box) downsampling of the sealed library;
* the output is tightly packed, row major RGB24;
* PNG encoding is lossless and carries no text, EXIF or ancillary metadata.

The module is package agnostic on purpose: the decode worker imports it by
plain module name inside the sandbox.
"""

from __future__ import annotations

import hashlib
import io
from fractions import Fraction
from typing import Any, Dict, Tuple

import numpy as np
from PIL import Image

__all__ = [
    "PIXEL_TRANSFORM_ID",
    "MAX_LONGEST_EDGE_PX",
    "PixelTransformError",
    "normalize_rotation",
    "rotate_rgb24",
    "fit_dimensions",
    "transform_rgb24",
    "display_dimensions",
    "fit_display_dimensions",
    "transform_frame_rgb24",
    "verify_sdr_colour",
    "encode_png",
    "decode_png_rgb24",
    "pixel_sha256",
    "png_sha256",
]

PIXEL_TRANSFORM_ID = "navia-rgb24-fit1280-png-v1"
MAX_LONGEST_EDGE_PX = 1280

#: Rotation is only defined on the four exact display quadrants.
_ALLOWED_ROTATIONS = (0, 90, 180, 270)

#: The verified SDR colour profiles of the sealed transform.
#:
#: The values are the FFmpeg ``AVColorSpace`` / ``AVColorPrimaries`` /
#: ``AVColorTransferCharacteristic`` / ``AVColorRange`` constants that the
#: sealed decoder reports.  A stream whose colour facts are missing,
#: contradictory or HDR is REFUSED: the transform never guesses.
_COLOR_MATRIX_BT709 = 1
_COLOR_MATRIX_SMPTE170M = 6
_COLOR_MATRIX_BT2020_NCL = 9
_COLOR_MATRIX_BT2020_CL = 10

_PRIMARIES_BT709 = 1
_PRIMARIES_BT470BG = 5
_PRIMARIES_SMPTE170M = 6
_PRIMARIES_BT2020 = 9

_TRC_BT709 = 1
_TRC_BT470BG = 5
_TRC_SMPTE170M = 6
_TRC_BT2020_10 = 14
_TRC_BT2020_12 = 15
_TRC_SMPTE2084 = 16
_TRC_ARIB_STD_B67 = 18

_RANGE_MPEG = 1
_RANGE_JPEG = 2

#: The verified SDR profiles: the matrix, its allowed primaries and its
#: allowed transfer characteristics.
_SDR_PROFILES = {
    "bt709": (
        {_COLOR_MATRIX_BT709},
        {_PRIMARIES_BT709},
        {_TRC_BT709},
    ),
    "bt601": (
        {_COLOR_MATRIX_SMPTE170M},
        {_PRIMARIES_BT470BG, _PRIMARIES_SMPTE170M},
        {_TRC_BT470BG, _TRC_SMPTE170M, _TRC_BT709},
    ),
    "bt2020": (
        {_COLOR_MATRIX_BT2020_NCL, _COLOR_MATRIX_BT2020_CL},
        {_PRIMARIES_BT2020},
        {_TRC_BT2020_10, _TRC_BT2020_12},
    ),
}

#: The HDR transfer characteristics that are never accepted.
_HDR_TRANSFERS = {_TRC_SMPTE2084, _TRC_ARIB_STD_B67}


class PixelTransformError(ValueError):
    """Raised when a frame cannot be transformed under the sealed policy."""


def normalize_rotation(degrees: Any) -> int:
    """Normalise a display rotation angle to one of 0/90/180/270.

    ``degrees`` may be a float coming from the container metadata.  Angles that
    are not an exact quadrant (within a small numeric tolerance) are rejected
    instead of being rounded into a wrong orientation.
    """

    if isinstance(degrees, bool) or not isinstance(degrees, (int, float)):
        raise PixelTransformError("rotation must be a number")
    value = float(degrees)
    if abs(value) < 1e-6:
        return 0
    if abs(value - 90.0) < 1e-6:
        return 90
    if abs(abs(value) - 180.0) < 1e-6:
        return 180
    if abs(value + 90.0) < 1e-6 or abs(value - 270.0) < 1e-6:
        return 270
    raise PixelTransformError(f"unsupported display rotation angle: {degrees!r}")


def rotate_rgb24(rgb: np.ndarray, degrees: int) -> np.ndarray:
    """Rotate a tightly packed RGB24 buffer by a display rotation.

    The rotation is counter clockwise, matching the container display
    rotation convention used by the sealed decoder library.
    """

    rotation = normalize_rotation(degrees)
    if rotation == 0:
        return rgb
    if rotation == 90:
        return np.rot90(rgb, k=1)
    if rotation == 180:
        return np.rot90(rgb, k=2)
    return np.rot90(rgb, k=3)


def fit_dimensions(width: int, height: int, longest_edge: int = MAX_LONGEST_EDGE_PX) -> Tuple[int, int]:
    """Return the display size after rotation, fitted to ``longest_edge``.

    The aspect ratio is preserved and the image is never upscaled.
    """

    if width <= 0 or height <= 0:
        raise PixelTransformError("frame dimensions must be positive")
    if longest_edge <= 0:
        raise PixelTransformError("longest edge must be positive")
    longest = max(width, height)
    if longest <= longest_edge:
        return width, height
    if width >= height:
        scaled = longest_edge
        other = max(1, int(round(height * longest_edge / float(width))))
    else:
        other = longest_edge
        scaled = max(1, int(round(width * longest_edge / float(height))))
    return scaled, other


def transform_rgb24(
    rgb: np.ndarray,
    width: int,
    height: int,
    rotation_degrees: int,
    longest_edge: int = MAX_LONGEST_EDGE_PX,
) -> Tuple[np.ndarray, int, int]:
    """Apply the sealed transform and return ``(rgb, width, height)``."""

    if rgb.dtype != np.uint8:
        raise PixelTransformError("rgb buffer must be uint8")
    if rgb.ndim != 3 or rgb.shape[2] != 3:
        raise PixelTransformError("rgb buffer must be HxWx3")
    if rgb.shape[0] != height or rgb.shape[1] != width:
        raise PixelTransformError("rgb buffer shape does not match the frame size")
    rotated = rotate_rgb24(rgb, rotation_degrees)
    rotated_height, rotated_width = rotated.shape[0], rotated.shape[1]
    target_width, target_height = fit_dimensions(rotated_width, rotated_height, longest_edge)
    if (target_width, target_height) != (rotated_width, rotated_height):
        image = Image.fromarray(rotated, mode="RGB")
        resized = image.resize((target_width, target_height), Image.Resampling.BOX)
        rotated = np.asarray(resized, dtype=np.uint8)
    if not rotated.flags["C_CONTIGUOUS"]:
        rotated = np.ascontiguousarray(rotated)
    return rotated, int(rotated.shape[1]), int(rotated.shape[0])


def verify_sdr_colour(
    *,
    colorspace: Any,
    color_primaries: Any,
    color_trc: Any,
    color_range: Any,
) -> str:
    """Verify the colour facts of a stream and return its SDR profile.

    The matrix, the primaries, the transfer characteristic and the range
    must all be PRESENT and must agree with each other.  An HDR transfer
    is refused.  The transform never guesses a colour space.
    """

    values = {
        "matrix": colorspace,
        "primaries": color_primaries,
        "trc": color_trc,
        "range": color_range,
    }
    for label, value in values.items():
        if value is None:
            raise PixelTransformError(f"the stream has no verified {label}")
        if isinstance(value, bool) or not isinstance(value, int):
            raise PixelTransformError(f"the stream has an unusable {label}")
    if values["trc"] in _HDR_TRANSFERS:
        raise PixelTransformError("the stream is HDR and is not supported")
    if values["range"] not in {_RANGE_MPEG, _RANGE_JPEG}:
        raise PixelTransformError("the stream has no verified range")
    for profile, (matrices, primaries, transfers) in _SDR_PROFILES.items():
        if values["matrix"] in matrices:
            if values["primaries"] not in primaries:
                raise PixelTransformError(
                    "the stream primaries contradict its colour matrix"
                )
            if values["trc"] not in transfers:
                raise PixelTransformError(
                    "the stream transfer characteristic contradicts its colour matrix"
                )
            return profile
    raise PixelTransformError("the stream colour matrix is not an approved SDR profile")


def display_dimensions(
    width: int, height: int, sample_aspect_ratio: Any = None
) -> Tuple[Fraction, Fraction]:
    """Return the DISPLAY dimensions of a coded frame.

    The sample aspect ratio is part of the display geometry: an undefined
    ratio means square pixels, which is the container convention.
    """

    if width <= 0 or height <= 0:
        raise PixelTransformError("frame dimensions must be positive")
    ratio = Fraction(1, 1)
    if sample_aspect_ratio is not None:
        try:
            candidate = Fraction(sample_aspect_ratio)
        except (TypeError, ValueError, ZeroDivisionError) as error:
            raise PixelTransformError("the sample aspect ratio is unusable") from error
        if candidate != 0:
            ratio = candidate
    return Fraction(width) * ratio, Fraction(height)


def fit_display_dimensions(
    display_width: Fraction,
    display_height: Fraction,
    longest_edge: int = MAX_LONGEST_EDGE_PX,
) -> Tuple[int, int]:
    """Fit the DISPLAY size into the sealed bound, never upscaling.

    The display aspect ratio is preserved: the output pixel dimensions
    carry the sample aspect ratio of the source.
    """

    if display_width <= 0 or display_height <= 0:
        raise PixelTransformError("the display dimensions must be positive")
    longest = max(display_width, display_height)
    if longest <= longest_edge:
        scale = Fraction(1, 1)
    else:
        scale = Fraction(longest_edge, 1) / longest
    width = max(1, int(round(display_width * scale)))
    height = max(1, int(round(display_height * scale)))
    return width, height


def transform_frame_rgb24(
    rgb: np.ndarray,
    width: int,
    height: int,
    rotation_degrees: int,
    sample_aspect_ratio: Any = None,
    longest_edge: int = MAX_LONGEST_EDGE_PX,
) -> Tuple[np.ndarray, int, int]:
    """Apply the sealed transform to one decoded frame.

    The display rotation is applied first, then the display aspect ratio
    is preserved by an area downscale that never upscales.  The result is
    tightly packed, row major RGB24.
    """

    display_width, display_height = display_dimensions(
        width, height, sample_aspect_ratio
    )
    rotation = normalize_rotation(rotation_degrees)
    rotated = rotate_rgb24(rgb, rotation)
    rotated_height, rotated_width = rotated.shape[0], rotated.shape[1]
    # SAR describes the original horizontal axis, which becomes vertical
    # after a quarter turn. Resolve the display geometry before swapping axes.
    if rotation in (90, 270):
        display_width, display_height = display_height, display_width
    target_width, target_height = fit_display_dimensions(
        display_width, display_height, longest_edge
    )
    if (target_width, target_height) != (rotated_width, rotated_height):
        image = Image.fromarray(np.ascontiguousarray(rotated), mode="RGB")
        resized = image.resize((target_width, target_height), Image.Resampling.BOX)
        rotated = np.asarray(resized, dtype=np.uint8)
    if not rotated.flags["C_CONTIGUOUS"]:
        rotated = np.ascontiguousarray(rotated)
    return rotated, int(rotated.shape[1]), int(rotated.shape[0])


def encode_png(rgb: np.ndarray, width: int, height: int) -> bytes:
    """Encode a tightly packed RGB24 buffer as a deterministic lossless PNG."""

    if rgb.dtype != np.uint8 or rgb.ndim != 3 or rgb.shape[2] != 3:
        raise PixelTransformError("rgb buffer must be HxWx3 uint8")
    if rgb.shape[0] != height or rgb.shape[1] != width:
        raise PixelTransformError("rgb buffer shape does not match the frame size")
    image = Image.fromarray(np.ascontiguousarray(rgb), mode="RGB")
    buffer = io.BytesIO()
    # No dpi, no pnginfo: the encoder emits only the essential PNG chunks.
    image.save(buffer, format="PNG", optimize=False, compress_level=6)
    return buffer.getvalue()


def decode_png_rgb24(png: bytes) -> Tuple[np.ndarray, int, int]:
    """Fully decode a PNG and return ``(rgb, width, height)``.

    The decoder validates the CRC of every chunk (Pillow does this) and
    materialises the pixels; a PNG whose header is valid but whose payload is
    not decodable is rejected here.
    """

    if not png:
        raise PixelTransformError("empty png payload")
    with Image.open(io.BytesIO(png)) as image:
        image.load()
        if image.mode != "RGB":
            image = image.convert("RGB")
        rgb = np.asarray(image, dtype=np.uint8)
    if rgb.ndim != 3 or rgb.shape[2] != 3:
        raise PixelTransformError("png did not decode to RGB24")
    return np.ascontiguousarray(rgb), int(rgb.shape[1]), int(rgb.shape[0])


def pixel_sha256(rgb: np.ndarray) -> str:
    """Hash the raw RGB24 row bytes (not the PNG bytes)."""

    if not isinstance(rgb, np.ndarray):
        raise PixelTransformError("expected a numpy array")
    return hashlib.sha256(np.ascontiguousarray(rgb).tobytes()).hexdigest()


def png_sha256(png: bytes) -> str:
    return hashlib.sha256(png).hexdigest()
