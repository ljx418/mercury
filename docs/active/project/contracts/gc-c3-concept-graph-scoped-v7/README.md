# C3 Evidence-Scoped Assertion Wire v5

This is a separately versioned, tightly bounded operation-scope package layered
over the unchanged v4 model-facing encoding and product policy. All product
schemas, Provider profiles, request budgets, retry limits, prompts and final
validators remain byte-identical to v4. The operation scope permits only the
exact sequential order-5 C3 plus order-6 core scope; it does not itself authorize
a live run. `visibleActionAllowed` is only the ceiling for this exact operation
class; it does not authorize a current run. A fresh operation plan and
independent review, run-specific harness grant, and authenticated product
per-operation confirmation bound to run/source/recipient/input hash remain
independently required. No semantic review, full gates, Stage C PASS or V3 PASS
is authorized.

See `operation-scope.json` and `contract.md` for its exact binding and stop
rules. The approved v4 package remains byte-for-byte immutable.

## Directed Relation Semantics (Unchanged Normative Table)

| Relation | Source -> target meaning; independent semantic quality still due |
| --- | --- |
| supports | Source supports target; cited text must actually support the assertion. |
| contradicts | Source conflicts with target according to cited text. |
| causes | Source explicitly causes target; sequence alone is insufficient. |
| precedes | Source concept occurs before target in cited text, not chapter order. |
| co_occurs_with | Shared cited interval contains both; no causal claim. |
| generalizes | Source is broader, target is its instance. |
| specializes | Source is narrower, target is broader. |
| qualifies | Source narrows or conditions target. |
