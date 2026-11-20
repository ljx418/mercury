"""GC-B6AE P4: the seek target digest is the single product owner.

The extension implements the same rule; this test pins the shared parity
vector so the two implementations cannot drift apart.
"""

from __future__ import annotations

from navia_runtime.modules.media_companion.display_representation.seek import (
    DISPLAY_TARGET_DOMAIN,
    seek_target_preimage,
    seek_target_sha256,
)

BINDING = {
    "taskId": "media_task_" + "a" * 32,
    "taskRevision": 1,
    "sourceIdentity": "portal:bilibili:BV11fixture:41828944992:p1",
    "sourceBindingId": "00000000-0000-4000-8000-0000000000aa",
    "sourceMediaSha256": "1" * 64,
    "dependencyGeneration": "depgen_" + "c" * 64,
    "semanticGenerationId": "00000000-0000-4000-8000-0000000000bb",
    "evidenceCatalogSha256": "6" * 64,
    "derivativeSha256": "2" * 64,
    "providerReceiptSha256": "3" * 64,
    "authorityEpoch": 1,
}

PARITY = {
    "binding": BINDING,
    "display_generation_id": "11111111-2222-4333-8444-555555555555",
    "manifest_sha256": "4" * 64,
    "chapter_id": "chapter_" + "0" * 16,
    "frame_id": "00000000-0000-4000-8000-000000000064",
    "seek_target": {"numerator": "3", "denominator": "2"},
}

EXPECTED_DIGEST = "bf0f8b6f4ab18a0342897eb90e6a79a4a445b46a3214158d61785413d0b4ed48"


def test_the_shared_parity_vector_is_stable():
    assert seek_target_sha256(**PARITY) == EXPECTED_DIGEST


def test_the_preimage_carries_the_domain_and_the_exact_fields():
    preimage = seek_target_preimage(**PARITY).decode("utf-8")
    assert preimage.startswith("navia-display-seek-target/v1\n")
    assert preimage.count("\n") == 1
    for field in (
        "authorityEpoch",
        "chapterId",
        "displayGenerationId",
        "frameId",
        "manifestSha256",
        "seekTarget",
    ):
        assert f'"{field}"' in preimage
    # The observed time and the booleans are not part of the digest.
    assert "observedTime" not in preimage
    assert "commandAccepted" not in preimage
    assert "observedTimeAvailable" not in preimage


def test_the_domain_separator_has_exactly_one_line_feed():
    assert DISPLAY_TARGET_DOMAIN == "navia-display-seek-target/v1\n"
