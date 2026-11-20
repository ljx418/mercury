from __future__ import annotations

import hashlib
import json
import shutil
from pathlib import Path

import pytest

from scripts.verify_v3_stage_packet import DEFAULT_PACKET, REQUIRED_FILES, validate


def rewrite_manifest(packet: Path) -> None:
    rows = []
    for name in REQUIRED_FILES:
        digest = hashlib.sha256((packet / name).read_bytes()).hexdigest()
        rows.append(f"{digest}  {name}")
    (packet / "PAYLOAD_MANIFEST.sha256").write_text("\n".join(rows) + "\n", encoding="utf-8")


def copy_packet(tmp_path: Path) -> Path:
    target = tmp_path / "packet"
    shutil.copytree(DEFAULT_PACKET, target)
    return target


def test_canonical_stage_packet_passes() -> None:
    validate(DEFAULT_PACKET)


def test_manifest_drift_is_rejected(tmp_path: Path) -> None:
    packet = copy_packet(tmp_path)
    with (packet / "00-coordinate.md").open("a", encoding="utf-8") as handle:
        handle.write("drift\n")
    with pytest.raises(ValueError, match="manifest drift"):
        validate(packet)


@pytest.mark.parametrize(
    ("mutation", "message"),
    [
        (lambda data: data.update(status="ready"), "unexpected packet status"),
        (lambda data: data["externalActionBudget"].update(retries=1), "retry budget"),
        (lambda data: data["branchPolicy"]["machineNegative"].update(reviewAllowed=True), "must forbid review"),
        (lambda data: data["workpacks"][0].update(entry="scripts/stage_b_b5_3/sequencer.mjs"), "sealed entrypoint"),
        (lambda data: data["workpacks"][1].update(owner="ClaudeCode"), "positive review owner"),
    ],
)
def test_control_false_green_is_rejected(tmp_path: Path, mutation, message: str) -> None:
    packet = copy_packet(tmp_path)
    control = packet / "stage-control.json"
    data = json.loads(control.read_text(encoding="utf-8"))
    mutation(data)
    control.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    rewrite_manifest(packet)
    with pytest.raises(ValueError, match=message):
        validate(packet)


def test_placeholder_command_is_rejected(tmp_path: Path) -> None:
    packet = copy_packet(tmp_path)
    control = packet / "stage-control.json"
    data = json.loads(control.read_text(encoding="utf-8"))
    data["commands"]["candidate"] += " --private-root=<private-root>"
    control.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    rewrite_manifest(packet)
    with pytest.raises(ValueError, match="placeholder"):
        validate(packet)
