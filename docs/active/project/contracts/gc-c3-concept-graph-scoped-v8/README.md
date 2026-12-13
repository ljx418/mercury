# C3 Evidence-Scoped Node-Row Wire v8

Offline-only model wire refreeze. Each node is a fixed four-slot row. The
published graph, candidate, request, receipt, and layout schemas and quality
rules are unchanged from scoped-v6. The guided tool path does not imply
hosted enforcement. See the normative v8 override in contract.md.
No live operation is activated.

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
