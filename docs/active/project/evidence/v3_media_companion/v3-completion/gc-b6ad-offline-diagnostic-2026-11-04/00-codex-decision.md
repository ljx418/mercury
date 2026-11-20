# GC-B6AD Codex Diagnostic Decision

Coordinate: V3 / V3-5.10 / Stage B / B-6. Child-06 remains NO-GO.
Scope unlocked: bounded offline semantic-citation/display-separation corrective.
No new visible candidate, authorization child, review, B7 or Stage C.

## Confirmed

The retained structural diagnostics contain 33 temporal-repair stages with
valid known increasing anchors and both required boundary flags. The sealed
predicate's additional cited-frame condition is the remaining failing term
on those stages. Whether a particular rejected candidate omitted a usable
frame citation or actually had an unrepresented window cannot be recovered.

Codex independently ran the production-function reproduction stored in this
package: two windows, one available frame each, valid anchors and boundaries,
but coverage false because frames are not cited. Exit 0 confirms the defect,
not a corrected product. The first script invocation lacked the module search
root and exited 1; after adding the relative runtime root it reproduced with
exit 0. No product code was changed by that reproduction.

## Investigator Report Corrections

- The report is not an independent acceptance or a complete reproduction
  matrix. Its synthetic matrix was not executed by the investigator.
- Historical source 1 has available frame counts [1,1,1,1,1,3], not exactly
  one per chapter. All six windows are represented and all six omit frame
  citations. Its maximum evidence end is 1878880 ms.
- A last frame ending at the catalog end can still be in the window when its
  start is less than its end. Report case G's claim of unavoidable exclusion
  is false. End-exclusive exclusion applies to a frame START at the window
  end. Existing positive fixture ends with a nonzero-duration frame.
- An instantaneous frame alone may not satisfy the validator's interval
  overlap test, but another cited interval can; do not generalize failure to
  every candidate containing an instantaneous frame.
- Source-byte comparison does not prove identical model output or isolate
  every run-time cause. Provider responses differ. The predicate-level
  inference is narrower and is supported by the diagnostic facts.
- The evidence index lacks content, but chunk extraction and trusted repair
  context carry derived semantic content. Do not claim the Provider receives
  no semantic frame context merely from the index shape.
- A diff that reports changed bytes normally exits 1; the report's blanket
  all-commands-exit-0 assertion is not an accepted command receipt.

## Decision

Remove only B6AC's additional product citation predicate and prompt sentence.
Do not substitute another product-level sampled-frame gate. Preserve the
in-window PNG and exact seek oracle in capture and independent bundle checks.
This restores semantic acceptance while preserving honest capture NO-GO for
sparse frames. The plan and full ClaudeCode prompt are in
docs/active/project/design/gc-b6ad-representation-coverage-plan.md.

The original NO-GO package remains unchanged. This supplementary package
records diagnosis-only retention until 2026-11-30, with deletion receipt
required; the owned child-06 transient snapshot has been removed. Runtime
port 17861 is unbound. Standing authorization remains active, child-06 spent.

Execution-control verifier passes; stage-packet verifier passes after active
coordinate/prompt refresh. Execution-control tests: 13 passed, exit 0.
No production code or visible action in this diagnostic checkpoint.
