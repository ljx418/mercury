"""The single owner of the display seek target digest.

The rule is frozen: the preimage is the UTF-8 domain separator
``navia-display-seek-target/v1\\n`` followed by the canonical bytes of
exactly ``{binding, displayGenerationId, manifestSha256, chapterId,
frameId, seekTarget}``.  The observed time and the booleans are excluded.

The extension implements the same rule; the two implementations are compared
against one shared parity vector, so the acceptance side never needs an
acceptance specific digest.
"""

from __future__ import annotations

import hashlib
from typing import Any, Dict

from .contracts import canonical_bytes

__all__ = ["DISPLAY_TARGET_DOMAIN", "seek_target_preimage", "seek_target_sha256"]

#: The frozen domain separator, including its single trailing line feed.
DISPLAY_TARGET_DOMAIN = "navia-display-seek-target/v1\n"


def seek_target_preimage(
    *,
    binding: Dict[str, Any],
    display_generation_id: str,
    manifest_sha256: str,
    chapter_id: str,
    frame_id: str,
    seek_target: Dict[str, str],
) -> bytes:
    """Return the exact preimage of the seek target digest."""

    payload = {
        "binding": binding,
        "displayGenerationId": display_generation_id,
        "manifestSha256": manifest_sha256,
        "chapterId": chapter_id,
        "frameId": frame_id,
        "seekTarget": seek_target,
    }
    return DISPLAY_TARGET_DOMAIN.encode("utf-8") + canonical_bytes(payload)


def seek_target_sha256(
    *,
    binding: Dict[str, Any],
    display_generation_id: str,
    manifest_sha256: str,
    chapter_id: str,
    frame_id: str,
    seek_target: Dict[str, str],
) -> str:
    """Return the seek target digest of one chapter frame."""

    return hashlib.sha256(
        seek_target_preimage(
            binding=binding,
            display_generation_id=display_generation_id,
            manifest_sha256=manifest_sha256,
            chapter_id=chapter_id,
            frame_id=frame_id,
            seek_target=seek_target,
        )
    ).hexdigest()
