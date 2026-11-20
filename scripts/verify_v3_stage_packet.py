#!/usr/bin/env python3
"""Validate a Navia V3 stage packet and its payload manifest."""

from __future__ import annotations

import argparse
import hashlib
import json
import re
from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parents[1]
DEFAULT_PACKET = ROOT / "docs/active/project/stage-packets/v3-stage-b-closeout-2026-10-31"
REQUIRED_FILES = (
    "00-coordinate.md",
    "01-scope-and-non-goals.md",
    "02-architecture-and-ownership.md",
    "03-workpack-plan.md",
    "04-acceptance-matrix.md",
    "05-risk-and-authorization-register.md",
    "06-claudecode-stage-prompt.md",
    "07-codex-checkpoint-plan.md",
    "stage-control.json",
)


def require(condition: bool, message: str) -> None:
    if not condition:
        raise ValueError(message)


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def validate_manifest(packet: Path) -> None:
    manifest = packet / "PAYLOAD_MANIFEST.sha256"
    require(manifest.is_file(), "missing PAYLOAD_MANIFEST.sha256")
    rows = [line for line in manifest.read_text(encoding="utf-8").splitlines() if line]
    require(len(rows) == len(REQUIRED_FILES), "manifest must cover every payload exactly once")
    seen: set[str] = set()
    for row in rows:
        match = re.fullmatch(r"([0-9a-f]{64})  ([A-Za-z0-9._-]+)", row)
        require(match is not None, f"invalid manifest row: {row}")
        expected, name = match.groups()
        require(name in REQUIRED_FILES, f"unexpected manifest payload: {name}")
        require(name not in seen, f"duplicate manifest payload: {name}")
        seen.add(name)
        require(sha256(packet / name) == expected, f"manifest drift: {name}")
    require(seen == set(REQUIRED_FILES), "manifest payload set is incomplete")


def validate_control(data: dict[str, Any], packet: Path) -> None:
    require(data.get("schemaVersion") == "navia-v3-stage-packet/v1", "invalid schemaVersion")
    require(
        data.get("status") in {
            "blocked_until_explicit_authorization",
            "authorized_awaiting_claudecode",
            "offline_corrective_required",
            "awaiting_independent_review",
            "offline_design_required",
            "offline_implementation_awaiting_claudecode",
        },
        "unexpected packet status",
    )

    coordinate = data.get("coordinate", {})
    for key in ("version", "program", "stage", "workpack", "checkpoint"):
        require(isinstance(coordinate.get(key), str) and coordinate[key], f"missing coordinate.{key}")

    authority = data.get("authority", {})
    for key in ("executionControl", "prd", "stageGate", "workflow", "rebaseline", "checkpoint"):
        value = authority.get(key)
        require(isinstance(value, str) and value, f"missing authority.{key}")
        require((ROOT / value).is_file(), f"missing authority file: {value}")

    if data.get("status") == "authorized_awaiting_claudecode":
        execution_control = json.loads((ROOT / authority["executionControl"]).read_text(encoding="utf-8"))
        execution_state = execution_control.get("coordinate", {}).get("state")
        require(
            execution_state in {
                "authorized_awaiting_claudecode",
                "preauthorization_offline_corrective_awaiting_claudecode",
            },
            "authorized packet disagrees with execution control",
        )
        authorization = execution_control.get("currentAuthorization", {})
        require(authorization.get("consumed") is False, "authorized packet points to a consumed authorization")
        require(authorization.get("runId") is None, "authorized packet points to an already-bound run")
    if data.get("status") == "offline_corrective_required":
        execution_control = json.loads((ROOT / authority["executionControl"]).read_text(encoding="utf-8"))
        require(
            execution_control.get("coordinate", {}).get("state")
            in {
                "offline_corrective_awaiting_claudecode",
                "preauthorization_offline_corrective_awaiting_claudecode",
            },
            "offline corrective packet disagrees with execution control",
        )
    if data.get("status") == "awaiting_independent_review":
        execution_control = json.loads((ROOT / authority["executionControl"]).read_text(encoding="utf-8"))
        require(
            execution_control.get("coordinate", {}).get("state") == "awaiting_independent_review",
            "independent review packet disagrees with execution control",
        )
        authorization = execution_control.get("currentAuthorization", {})
        require(authorization.get("consumed") is True, "independent review packet points to an unspent candidate")
        require(isinstance(authorization.get("runId"), str) and authorization["runId"], "independent review packet lacks its run id")

    if data.get("status") == "offline_design_required":
        execution_control = json.loads((ROOT / authority["executionControl"]).read_text(encoding="utf-8"))
        from verify_v3_execution_control import validate as validate_execution_control

        validate_execution_control(execution_control)
        require(execution_control["coordinate"]["state"] == "offline_design_required", "design packet disagrees with execution control")
        require(data.get("implementationAllowed") is False, "design packet must forbid implementation")
        require(data.get("visibleActionAllowed") is False, "design packet must forbid visible actions")

    if data.get("status") == "offline_implementation_awaiting_claudecode":
        execution_control = json.loads((ROOT / authority["executionControl"]).read_text(encoding="utf-8"))
        from verify_v3_execution_control import validate as validate_execution_control

        validate_execution_control(execution_control)
        require(execution_control["coordinate"]["state"] == data["status"], "implementation packet disagrees with execution control")
        require(data.get("implementationAllowed") is True, "implementation packet permission is missing")
        require(data.get("visibleActionAllowed") is False, "implementation packet must forbid visible actions")
        require(data.get("contractPolicy") == "explicit_versioned_product_and_acceptance_changes", "implementation packet contract delta is missing")
        require(data.get("contractManifestSha256") == execution_control["nextClaudeCodeGate"].get("contractManifestSha256"),
                "implementation packet contract identity disagrees")

    denominator = data.get("denominator", [])
    require(len(denominator) == 6, "Stage B closeout denominator must contain six sources")
    require([row.get("order") for row in denominator] == [1, 2, 3, 4, 5, 6], "invalid source order")
    require(len({row.get("bvid") for row in denominator}) == 6, "source identities must be unique")

    workpacks = data.get("workpacks", [])
    require([row.get("id") for row in workpacks] == ["GC-B6B", "B6-HOST-REVIEW", "B7"], "invalid workpack order")
    for workpack in workpacks:
        for key in ("owner", "authorizationClass", "entry", "exit", "oracle"):
            require(workpack.get(key) not in (None, "", []), f"{workpack.get('id')} missing {key}")

    candidate = workpacks[0]
    require(candidate.get("entry") == "scripts/stage_b_b5_3/prepare_candidate.mjs", "candidate must use the sealed entrypoint")
    require(candidate.get("authorizationClass") == "visible_private_external", "candidate authorization class is wrong")
    require(candidate.get("requiresExplicitUserAuthorization") is True, "candidate must require explicit authorization")
    require(workpacks[1].get("owner") == "independent_host_evaluator", "positive review owner is not independent")
    require(workpacks[2].get("owner") == "independent_codex_reviewer", "B-7 owner is not independent")

    forbidden = set(data.get("forbiddenEntrypoints", []))
    require({"scripts/stage_b_b5_3/sequencer.mjs", "scripts/stage_b_b5_3/run_one_bvid.mjs"} <= forbidden, "direct runner entrypoints are not forbidden")

    budget = data.get("externalActionBudget", {})
    require(budget.get("candidateRuns") == 1, "candidate run budget must be one")
    require(budget.get("retries") == 0, "retry budget must be zero")
    require(budget.get("reserveSources") == 0, "reserve budget must be zero")
    require(budget.get("primarySources") == 6, "primary source budget must be six")

    branches = data.get("branchPolicy", {})
    require(branches.get("machineNegative", {}).get("reviewAllowed") is False, "negative machine gate must forbid review")
    require(branches.get("machinePositive", {}).get("reviewOwner") == "independent_host_evaluator", "positive review owner is not independent")

    stops = set(data.get("hardStops", []))
    required_stops = {
        "authority_or_source_drift",
        "fatal_or_major",
        "public_contract_or_security_change",
        "cleanup_or_owned_process_failure",
        "machine_negative_before_review",
        "independent_review_boundary",
        "stage_boundary",
    }
    require(required_stops <= stops, "packet is missing a hard stop")

    command_text = "\n".join(data.get("commands", {}).values())
    require("prepare_candidate.mjs" in command_text, "sealed candidate command is missing")
    require("sequencer.mjs" not in command_text and "run_one_bvid.mjs" not in command_text, "commands bypass the sealed entrypoint")
    require(not re.search(r"<[^>]+>|\b(?:TODO|TBD)\b", command_text), "commands contain a placeholder")

    for name in REQUIRED_FILES:
        text = (packet / name).read_text(encoding="utf-8")
        require(not re.search(r"\b(?:TODO|TBD)\b", text), f"unresolved placeholder in {name}")


def validate(packet: Path) -> None:
    require(packet.is_dir(), f"missing stage packet: {packet}")
    for name in REQUIRED_FILES:
        require((packet / name).is_file(), f"missing packet payload: {name}")
    data = json.loads((packet / "stage-control.json").read_text(encoding="utf-8"))
    validate_control(data, packet)
    validate_manifest(packet)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("packet", nargs="?", type=Path, default=DEFAULT_PACKET)
    args = parser.parse_args()
    packet = args.packet.resolve()
    try:
        validate(packet)
    except (OSError, json.JSONDecodeError, ValueError) as error:
        raise SystemExit(str(error)) from error
    control = json.loads((packet / "stage-control.json").read_text(encoding="utf-8"))
    print(f"V3 stage packet OK: {len(control['workpacks'])} workpacks, status={control['status']}")


if __name__ == "__main__":
    main()
