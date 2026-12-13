"""The admitted downloader declaration grammar and its observed decoder families."""

from __future__ import annotations

import re


VIDEO_INGRESS_CODEC_PATTERN = r"^(avc1|avc3|h264|hev1|hvc1|hevc)(\.[A-Za-z0-9._-]+)?$"
_DECLARED_CODEC = re.compile(VIDEO_INGRESS_CODEC_PATTERN)
_OBSERVED_FAMILY = {"avc1": "h264", "avc3": "h264", "h264": "h264",
                    "hev1": "hevc", "hvc1": "hevc", "hevc": "hevc"}


def observed_video_codec_for_declaration(value: object) -> str | None:
    match = _DECLARED_CODEC.fullmatch(value) if isinstance(value, str) else None
    return _OBSERVED_FAMILY[match.group(1)] if match else None
