#!/usr/bin/env python3
"""Check V3 planning completeness and render statuses, not product acceptance."""

from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
DIRECTORY = Path("docs/active/project/design/v3-delivery-plan-2026-11-05")
REQUIRED = {
    "V3-0X", "V3-1", "V3-1.4", "WP0", "WP-A", "WP-B", "WP-C",
    "V3-2-4", "Stage-A", "Stage-B-B5", "B6AE-D1", "B6AE-I1",
    "B6-CANDIDATE", "B6-REVIEW", "Stage-B-B7", "Stage-C", "H-PREVIEW",
    "V3-4.1-5", "Stage-D", "Stage-E", "V3-6", "V3-7", "V3-CLOSEOUT-R",
}
RULES = {
    "primarySources": 6, "finalBilibiliPages": 12, "providerRequestBound": 8,
    "retriesPerCandidate": 0, "minimumReviewAxis": 4, "criticalErrors": 0,
    "child06Consumed": True, "formalHumanCannotBeAutomated": True,
}
STATUSES = {"passed", "baseline", "limited", "current", "unverified", "blocked", "planned", "deferred"}
RETAINED_PASSES = {"WP0", "WP-A", "WP-B", "Stage-B-B5"}


def require(condition: bool, message: str) -> None:
    if not condition:
        raise ValueError(message)


def local_file(root: Path, value: str) -> bool:
    if not isinstance(value, str) or not value or Path(value).is_absolute():
        return False
    candidate = root / value
    return candidate.resolve().is_relative_to(root.resolve()) and candidate.is_file()


def validate(data: dict, root: Path = ROOT, control: dict | None = None) -> None:
    if control is None:
        control = json.loads((root / "docs/active/project/design/v3-execution-control.json").read_text())
    require(data.get("schemaVersion") == "navia-v3-delivery-plan/v1", "invalid plan schema")
    require(data.get("scope") == "all_v3", "plan must cover all V3")
    require(type(data.get("planOnly")) is bool, "planOnly must be explicit")
    require(set(data.get("statusVocabulary", {})) == STATUSES, "status vocabulary changed")
    require(data.get("formalHumanGate") == "Stage-E/E3", "formal human gate missing")
    require(data.get("nextHumanGate") in {"H-PREVIEW", "Stage-E/E3"}, "unknown human gate")
    for key, expected in RULES.items():
        actual = data.get("fixedRules", {}).get(key)
        require(type(actual) is type(expected) and actual == expected, f"fixed rule drift: {key}")
    require(isinstance(data.get("documents"), list) and len(data["documents"]) >= 5, "documents missing")
    for name in data["documents"]:
        require(isinstance(name, str) and Path(name).name == name, "invalid document name")
        require(local_file(root, str(DIRECTORY / name)), f"document missing: {name}")
    rows = data.get("stages")
    require(isinstance(rows, list) and all(isinstance(row, dict) for row in rows), "stages missing")
    ids = [row.get("id") for row in rows]
    require(all(isinstance(item, str) for item in ids), "invalid stage id")
    require(len(ids) == len(set(ids)), "duplicate stages")
    require(REQUIRED <= set(ids), "full V3 stage coverage missing")
    require([row["id"] for row in rows if row.get("status") == "current"] == [data.get("current")],
            "exactly one matching current stage required")
    by_id = {row["id"]: row for row in rows}
    controlled_rows = {row["id"]: row for row in control.get("roadmap", [])}
    gate = control.get("nextClaudeCodeGate", {})
    for plan_field, gate_field in (("productImplementationAllowed", "implementationAllowed"),
                                   ("externalActionAllowed", "visibleActionAllowed")):
        actual = data.get(plan_field)
        require(type(actual) is bool and actual is (gate.get(gate_field) is True),
                f"plan permission disagrees with control: {plan_field}")
    for row in rows:
        require(row.get("status") in STATUSES, f"unknown status: {row['id']}")
        require(isinstance(row.get("owner"), str) and row["owner"].strip(), "owner missing")
        steps, accepted = row.get("subphases"), row.get("acceptedSubphases")
        require(isinstance(steps, list) and steps and all(isinstance(s, str) and s for s in steps), "subphases missing")
        require(len(steps) == len(set(steps)), "duplicate subphases")
        require(isinstance(accepted, list) and len(accepted) == len(set(accepted)) and set(accepted) <= set(steps),
                "invalid accepted subphases")
        if row["status"] == "passed":
            require(set(accepted) == set(steps), "passed stage has open subphases")
            authoritative = controlled_rows.get(row["id"])
            if authoritative is not None:
                require(authoritative.get("status") == "passed", "passed stage contradicts execution control")
            if row["id"] in RETAINED_PASSES:
                require(authoritative is not None, "retained pass lacks machine authority")
            elif row["id"] == "B6AE-D1":
                freeze = json.loads((root / "docs/active/project/contracts/gc-b6ae/freeze.json").read_text())
                require(freeze.get("status") == "approved" and freeze.get("review", {}).get("independent") is True,
                        "D1 lacks approved independent freeze")
            else:
                decision = row.get("acceptanceDecision")
                binding = control.get("planAcceptances", {}).get(row["id"])
                require(isinstance(decision, dict) and decision == binding, "acceptance decision not bound by control")
                path = decision.get("path", "")
                require(path.startswith("docs/active/project/evidence/") and local_file(root, path),
                        "acceptance must reference evidence, not a plan card")
                raw = (root / path).read_bytes()
                require(hashlib.sha256(raw).hexdigest() == decision.get("sha256"), "acceptance decision drift")
                record = json.loads(raw)
                require(record.get("stageId") == row["id"] and record.get("decision") == "passed"
                        and record.get("independent") is True, "invalid stage acceptance decision")
        require(isinstance(row.get("completionBasis"), str) and row["completionBasis"], "completion basis missing")
        require(local_file(root, row.get("evidence")), f"evidence/reference missing: {row['id']}")
        require(local_file(root, str(DIRECTORY / row.get("card", ""))), "batch card missing")
        deps = row.get("dependsOn")
        require(isinstance(deps, list) and all(dep in by_id and dep != row["id"] for dep in deps), "unknown dependency")
        require(type(row.get("implementationReady")) is bool, "readiness must be explicit")
        if row["implementationReady"]:
            require(row["id"] == data["current"] and gate.get("implementationAllowed") is True,
                    "implementation readiness contradicts machine authority")
        if data.get("planOnly") is True:
            require(row["implementationReady"] is False, "plan-only cannot authorize implementation")

    # Validate the whole DAG, including branches outside the current critical path.
    visited, active = set(), set()
    def visit(item: str) -> None:
        require(item not in active, "dependency cycle")
        if item in visited:
            return
        active.add(item)
        for dep in by_id[item]["dependsOn"]:
            visit(dep)
        active.remove(item)
        visited.add(item)
    for item in ids:
        visit(item)
    require({"Stage-D", "V3-1.4", "V3-4.1-5"} <= set(by_id["Stage-E"]["dependsOn"]), "formal acceptance omits product integration")
    require("Stage-E" in by_id["V3-6"]["dependsOn"], "V3-6 bypasses human stage")
    require("V3-7" in by_id["V3-CLOSEOUT-R"]["dependsOn"], "retrospective prerequisite missing")
    decisions = data.get("openDecisions")
    require(isinstance(decisions, list), "decision register missing")
    require(len({d.get("id") for d in decisions}) == len(decisions), "duplicate decision")
    for decision in decisions:
        require(decision.get("owner") and decision.get("topic") and decision.get("before") in by_id, "incomplete decision")
    require(control.get("deliveryPlan") == str(DIRECTORY / "plan.json"), "control does not bind plan")
    require(gate.get("id") == data.get("currentGateId"), "current gate disagrees")
    if data.get("planOnly") is True:
        for field in ("implementationAllowed", "visibleActionAllowed", "semanticReviewAllowed"):
            require(gate.get(field) is False, f"control permits {field} during planning")
    if data.get("planOnly") is True:
        require(data.get("productImplementationAllowed") is False and data.get("externalActionAllowed") is False,
                "planning scope permits product/external actions")


def report(data: dict) -> str:
    lines = [f"当前坐标：{data['currentProductCoordinate']} / {data['currentGateId']}",
             "| 子阶段 | 验收状态 | 已接受子项/计划子项 |", "| --- | --- | --- |"]
    for row in data["stages"]:
        progress = f"{len(row['acceptedSubphases'])}/{len(row['subphases'])}"
        if row["status"] in {"baseline", "limited", "unverified", "current"}:
            progress = f"未完全核实 / {len(row['subphases'])}（非代码进度）"
        lines.append(f"| {row['id']} {row['title']} | {data['statusVocabulary'][row['status']]} | {progress} |")
    lines.append(f"下一人工节点：{data['nextHumanGate']}；正式签署：{data['formalHumanGate']}。")
    return "\n".join(lines)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--report", action="store_true")
    args = parser.parse_args()
    try:
        data = json.loads((ROOT / DIRECTORY / "plan.json").read_text())
        control = json.loads((ROOT / "docs/active/project/design/v3-execution-control.json").read_text())
        validate(data, control=control)
    except (OSError, ValueError, TypeError, KeyError) as exc:
        raise SystemExit(str(exc)) from exc
    print(report(data) if args.report else f"V3 delivery plan OK: {len(data['stages'])} stages; planning checks only, no product PASS")


if __name__ == "__main__":
    main()
