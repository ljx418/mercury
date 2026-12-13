# C3 Evidence-Scoped Assertion Wire v4

Separate model-facing encoding, same grounded purpose and Provider profiles.
All three historical packages are immutable. Twelve product schemas are byte-identical to guided-v3; transport.schema.json intentionally changes MODEL encoding. Declaration inheritance is exact, not local semantic repair. See contract.md and the independently reviewed architecture. This package is not a real-operation grant. Prospective review is pending until freeze approval is recorded.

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
