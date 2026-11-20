"""Read-only JUnit navigation, never a semantic-duty or I1 certification.

Attempt paths are private inputs. Public output contains hashes and registered
source declarations, not raw commands, parameter values, messages or paths.
The historical static crosswalk is read unchanged. Node/script evidence stays
unresolved here rather than being inferred from an adjacent Python result.
"""

from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import xml.etree.ElementTree as ET


def digest(data):
    return hashlib.sha256(data).hexdigest()


def canonical(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()


def load_attempt(root, repo):
    receipt_bytes = (root / "exit.json").read_bytes()
    receipt = json.loads(receipt_bytes)
    log_bytes = (root / "output.log").read_bytes()
    if digest(log_bytes) != receipt["logSha256"]:
        raise ValueError("attempt log does not match its original receipt")
    before, after = receipt["sourceBefore"], receipt["sourceAfter"]
    stable = before == after and receipt["sourceStable"] is True
    mismatches = []
    for relative, expected in after.items():
        source = (repo / relative).resolve()
        if not source.is_relative_to(repo) or not source.is_file() or digest(source.read_bytes()) != expected:
            mismatches.append(relative)
    xml_bytes = (root / "junit.xml").read_bytes()
    xml = ET.fromstring(xml_bytes)
    records = []
    interrupted_placeholders = 0
    for case in xml.iter("testcase"):
        if not case.attrib.get("classname") or not case.attrib.get("name"):
            # Pytest may leave the interrupted active case as an empty node.
            # It is neither a pass nor an identifiable declaration observation.
            if receipt["originalExit"] != 2 or set(case.attrib) != {"time"} or list(case):
                raise ValueError("unattributed JUnit entry outside an interrupted attempt")
            interrupted_placeholders += 1
            continue
        outcome = next((tag for tag in ("error", "failure", "skipped") if case.find(tag) is not None), "passed")
        classname, name = case.attrib["classname"], case.attrib["name"]
        records.append({
            "classname": classname, "name": name, "outcome": outcome,
            "privateNodeIdentitySha256": digest(canonical([classname, name])),
        })
    declared = sum(int(suite.attrib["tests"]) for suite in xml.iter("testsuite"))
    if declared != len(records):
        raise ValueError("JUnit declared and observed testcase counts disagree")
    counts = {outcome: sum(record["outcome"] == outcome for record in records)
              for outcome in ("passed", "failure", "error", "skipped")}
    if receipt["originalExit"] == 0 and (counts["failure"] or counts["error"]):
        raise ValueError("successful process receipt contradicts its JUnit failures")
    public = {
        "attemptReceiptSha256": digest(receipt_bytes), "logSha256": digest(log_bytes),
        "junitSha256": digest(xml_bytes), "originalProcessExit": receipt["originalExit"],
        "signal": receipt.get("signal"), "recordedSourceStable": stable,
        "currentRecordedInputsMatch": not mismatches, "currentRecordedInputMismatchCount": len(mismatches),
        "recordedInputCount": len(after), "testcases": len(records), "outcomes": counts,
        "interruptedUnattributedNodes": interrupted_placeholders,
    }
    return public, records


def build_report(repo, index, roots):
    if len(index["originalDuties"]) != 75 or len(index["encodingRequirements"]) != 25:
        raise ValueError("the supplied original navigation denominator changed")
    attempts, observed = [], []
    for root in roots:
        facts, cases = load_attempt(root.resolve(), repo)
        attempts.append(facts)
        observed.append(cases)
    declarations = []
    for registered in index["caseRegistry"]:
        matches = []
        if registered["framework"] == "pytest":
            relative = Path(registered["path"]).relative_to("services/local-runtime")
            module = ".".join(relative.with_suffix("").parts)
            for position, records in enumerate(observed):
                for case in records:
                    if (case["classname"] == module or case["classname"].startswith(module + ".")) and (
                        case["name"].split("[", 1)[0] == registered["declarationName"]
                    ):
                        matches.append({
                            "attemptIndex": position, "outcome": case["outcome"],
                            "privateNodeIdentitySha256": case["privateNodeIdentitySha256"],
                        })
        declarations.append({
            "id": registered["id"], "path": registered["path"],
            "declarationName": registered["declarationName"], "observations": matches,
            "interpretation": "OBSERVED_TESTCASES_ONLY" if matches else "NO_JUNIT_OBSERVATION",
        })
    return {
        "schemaVersion": "navia-gc-b6ae-observed-junit-navigation/v1",
        "status": "NOT_DUTY_CERTIFICATION", "all75PassedClaim": False,
        "originalDutyCount": 75, "encodingNavigationCount": 25,
        "limitations": [
            "A testcase result is not an independent process exit or semantic duty closure.",
            "A focused success never replaces an earlier failed whole-suite exit.",
            "Current input mismatches prevent treating an attempt as a current whole-source seal.",
            "Input scope is driver-defined; matching recorded inputs does not certify unrecorded files or additions.",
            "Static case-index references may be partial; new declarations need explicit additional mapping.",
            "Node, frontend, player, independent review and external candidate evidence are not inferred.",
        ],
        "attempts": attempts, "registeredDeclarations": declarations,
        "duties": [{"id": row["id"], "positiveCaseRefs": row["positiveCaseRefs"],
                    "negativeCaseRefs": row["negativeCaseRefs"], "closure": "NOT_EVALUATED"}
                   for row in index["originalDuties"]],
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo-root", required=True, type=Path)
    parser.add_argument("--case-index", required=True, type=Path)
    parser.add_argument("--attempt", required=True, action="append", type=Path)
    args = parser.parse_args()
    result = build_report(args.repo_root.resolve(), json.loads(args.case_index.read_bytes()), args.attempt)
    print(json.dumps(result, ensure_ascii=True, indent=2))
