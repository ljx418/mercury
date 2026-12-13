"""Planning regression tests; no product execution or external input."""

import copy
import json

import pytest

from verify_v3_delivery_plan import DIRECTORY, ROOT, report, validate as validate_plan


def planning_control():
    control = json.loads((ROOT / "docs/active/project/design/v3-execution-control.json").read_text())
    for field in ("implementationAllowed", "visibleActionAllowed", "semanticReviewAllowed"):
        control["nextClaudeCodeGate"][field] = False
    return control


def validate(plan, control=None):
    validate_plan(plan, control=planning_control() if control is None else control)


def model_after_stage_c(plan):
    # Keep the modeled transition coherent so acceptance-binding tests reach
    # their intended oracle instead of failing the unique-current-stage check.
    plan["current"] = "Stage-D"
    next(row for row in plan["stages"] if row["id"] == "Stage-D")["status"] = "current"


@pytest.fixture
def plan():
    data = json.loads((ROOT / DIRECTORY / "plan.json").read_text())
    data.update(planOnly=True, productImplementationAllowed=False, externalActionAllowed=False)
    for row in data["stages"]:
        row["implementationReady"] = False
    return data


def test_current_plan_and_control():
    plan = json.loads((ROOT / DIRECTORY / "plan.json").read_text())
    control = json.loads((ROOT / "docs/active/project/design/v3-execution-control.json").read_text())
    validate(plan, control=control)
    assert "V3-CLOSEOUT-R" in report(plan)
    assert "V3-4.1-5" in report(plan)
    assert "非代码进度" in report(plan)


@pytest.mark.parametrize("field,value", [
    ("primarySources", 5), ("finalBilibiliPages", 6), ("providerRequestBound", 9),
    ("retriesPerCandidate", 1), ("minimumReviewAxis", 3), ("criticalErrors", 1),
    ("child06Consumed", False), ("formalHumanCannotBeAutomated", False),
    ("criticalErrors", False),
])
def test_frozen_rules_cannot_drift(plan, field, value):
    plan["fixedRules"][field] = value
    with pytest.raises(ValueError, match="fixed rule drift"):
        validate(plan)


@pytest.mark.parametrize("case", ["missing_know", "duplicate", "cycle", "owner", "evidence", "false_pass", "ready", "human_bypass"])
def test_structural_false_green_paths(plan, case):
    rows = {r["id"]: r for r in plan["stages"]}
    if case == "missing_know":
        plan["stages"].remove(rows["V3-4.1-5"])
    elif case == "duplicate":
        plan["stages"].append(copy.deepcopy(plan["stages"][0]))
    elif case == "cycle":
        rows["V3-0X"]["dependsOn"] = ["V3-7"]
    elif case == "owner":
        rows["Stage-C"]["owner"] = ""
    elif case == "evidence":
        rows["Stage-C"]["evidence"] = "../outside"
    elif case == "false_pass":
        rows["Stage-C"]["status"] = "passed"
    elif case == "ready":
        rows["Stage-C"]["implementationReady"] = True
    else:
        rows["Stage-E"]["dependsOn"] = ["Stage-D"]
    with pytest.raises(ValueError):
        validate(plan)


def test_control_cannot_reenable_implementation(plan):
    control = planning_control()
    control["nextClaudeCodeGate"]["implementationAllowed"] = True
    with pytest.raises(ValueError, match="permission disagrees"):
        validate(plan, control=control)


def test_unknown_current_gate_refused(plan):
    control = planning_control()
    control["nextClaudeCodeGate"]["id"] = "GC-UNKNOWN"
    with pytest.raises(ValueError, match="current gate disagrees"):
        validate(plan, control=control)


def test_filled_subphases_do_not_override_blocked_machine_stage(plan):
    row = next(r for r in plan["stages"] if r["id"] == "Stage-C")
    row["status"] = "passed"
    row["acceptedSubphases"] = list(row["subphases"])
    model_after_stage_c(plan)
    with pytest.raises(ValueError, match="contradicts execution control"):
        validate(plan)


@pytest.mark.parametrize("permission", ["productImplementationAllowed", "externalActionAllowed"])
def test_plan_only_switch_cannot_bypass_control(plan, permission):
    plan["planOnly"] = False
    plan[permission] = True
    with pytest.raises(ValueError, match="permission disagrees"):
        validate(plan)


def test_readiness_cannot_bypass_control_without_plan_only(plan):
    plan["planOnly"] = False
    next(r for r in plan["stages"] if r["id"] == plan["current"])["implementationReady"] = True
    with pytest.raises(ValueError, match="readiness contradicts"):
        validate(plan)


def test_new_pass_needs_bound_acceptance_decision(plan):
    control = planning_control()
    next(r for r in control["roadmap"] if r["id"] == "Stage-C")["status"] = "passed"
    row = next(r for r in plan["stages"] if r["id"] == "Stage-C")
    row["status"] = "passed"
    row["acceptedSubphases"] = list(row["subphases"])
    model_after_stage_c(plan)
    with pytest.raises(ValueError, match="acceptance decision not bound"):
        validate(plan, control=control)


def test_plan_card_cannot_be_an_acceptance_decision(plan):
    control = planning_control()
    next(r for r in control["roadmap"] if r["id"] == "Stage-C")["status"] = "passed"
    row = next(r for r in plan["stages"] if r["id"] == "Stage-C")
    row["status"] = "passed"
    row["acceptedSubphases"] = list(row["subphases"])
    model_after_stage_c(plan)
    row["acceptanceDecision"] = {"path": row["evidence"], "sha256": "0" * 64}
    control.setdefault("planAcceptances", {})["Stage-C"] = row["acceptanceDecision"]
    with pytest.raises(ValueError, match="not a plan card"):
        validate(plan, control=control)
