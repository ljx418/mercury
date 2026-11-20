"""Validate a user-approved implementation-owner overlay without refreezing D1."""
from __future__ import annotations

import json
from pathlib import Path

from verify_v3_execution_control import CONTROL, validate


def validate_active(data: dict) -> None:
    validate(data)
    takeover = data.get("implementationTakeover")
    if takeover is None:
        return
    expected = {
        "approvedBy": "user",
        "newOwner": "Codex",
        "packetId": "GC-B6AE-C",
        "independentAcceptanceRequired": True,
        "authority": "docs/active/project/design/gc-b6ae-c-codex-takeover.md",
    }
    if takeover != expected:
        raise ValueError("The implementation-owner overlay is not the approved takeover")
    dispatch = data.get("implementationDispatch", {})
    if dispatch.get("owner") != "Codex":
        raise ValueError("The active implementation owner disagrees with the takeover")
    if dispatch.get("state") != "implementing_user_authorized_codex_takeover":
        raise ValueError("The takeover dispatch is not active")
    if not (Path(__file__).resolve().parents[1] / expected["authority"]).is_file():
        raise ValueError("The takeover authority is absent")


if __name__ == "__main__":
    validate_active(json.loads(CONTROL.read_text(encoding="utf-8")))
    print("V3 active execution control OK: owner overlay validated; independent I1 required")
