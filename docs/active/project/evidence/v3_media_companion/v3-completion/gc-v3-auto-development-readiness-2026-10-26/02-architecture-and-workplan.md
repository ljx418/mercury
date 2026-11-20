# Architecture And Workplan

## Control Plane

```text
PRD + Stage Gate
        |
        v
v3-execution-control.json --validator--> one coordinate / one next gate
        |
        v
continuous stage plan
        |
        v
stage packet -> ClaudeCode workpack receipts -> Codex stage checkpoint
        |                                           |
        +-- hard stop: external/human/independent <-+
```

The control plane contains no product data and owns no Runtime behavior. Its
job is to make scope, sequence, authorization and stops deterministic.

## Remaining Route

```text
B-6 sealed candidate
-> independent host semantic review + sentinel
-> B-7 independent exit
-> C0 freeze -> C1..C4 implementation batch -> Stage C acceptance
-> D0 freeze -> D1..D4 implementation batch -> Stage D acceptance
-> E0 freeze -> E1..E4 integrated acceptance/human signoff
-> V3-6 sealed full matrix
-> V3-7 independent final audit
-> V3-CLOSEOUT-R retrospective
```

The economical unit is a Stage batch, not an individual edit. The safety unit
is still the workpack receipt. No batch crosses an authorization, independent
review, human signoff or Stage boundary.

## Role Split

- Codex: authority, architecture, stage packet, consolidated checkpoint,
  contract decisions and final status.
- ClaudeCode: implementation and self-verification inside the frozen batch;
  machine candidate execution only when explicitly authorized.
- Independent evaluator: blind semantic review, B-7 and V3-7; no implementation.
- Human: external/private authorization and H01-H10/final UX judgments.

This split prevents the same session from implementing, choosing evidence and
signing its own exit.
