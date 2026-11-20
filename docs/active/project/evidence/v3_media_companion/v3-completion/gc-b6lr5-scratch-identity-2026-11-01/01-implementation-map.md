# GC-B6L-R5 Implementation Map (obligation -> production owner)

Every obligation maps to the ONE production owner that decides it and to the
case that drives it. No case re-implements a rule and no rule is only
compared in a test.

## I1 / I2 — the child-marker identity completeness

Owner: `scripts/stage_b_b5_3/lib/browser_scratch.mjs ::
validateScratchMarker` (the ONE owner of the marker contract) and
`validateBatchMarker` (the ONE owner of the batch contract).

| Case | Mutation | Production oracle |
|---|---|---|
| the run is substituted | the child marker carries another run | `validateBatchMarker()` is non-positive with `B6_BROWSER_SCRATCH_MARKER_INVALID` |
| the registry is substituted | the child marker carries another registry | the same |
| the child id is substituted | the child marker names another child | the same |
| the kind is substituted | the child marker carries another kind | the same |
| the order is substituted | the child marker carries another order | the same |
| the BVID is substituted | the child marker carries another BVID | the same |
| the timestamp is substituted | the child marker carries another instant | the same |
| a missing key | the schema version is removed | the same |
| an extra key | an unknown key is added | the same |
| a malformed value | a field carries an object | the same |
| a missing marker | the marker of a DECLARED child is removed | the same |
| a duplicated declaration | the declaration appears twice | the same |

The child marker is NOT compared by a second, partial rule: the batch
validator calls the SAME `validateScratchMarker()` owner with the EXACT
`CHILD_MARKER_KEYS`, and it compares the order, the BVID and the creation
instant with the declaration UNCONDITIONALLY, so a null declaration field
must match a null marker field.

A child that was already consumed or that is closing has no marker on disk:
that absence is legitimate and the batch validator learns it from the
LIFECYCLE state.

## I3 / I4 — the lifecycle identity completeness

Owner: `lib/browser_scratch.mjs :: transitionScratchChild`,
`beginScratchChildConsumption` and `completeScratchChildConsumption`.

| Case | Mutation | Production oracle |
|---|---|---|
| a missing, a null, an empty and a blank run or registry | the identity argument is absent | the transition is refused with `B6_BROWSER_SCRATCH_MISSING` BEFORE the lock and BEFORE any write: the state file is byte-for-byte unchanged |
| a wrong run or registry | the identity names another run | the transition is refused and the state file is byte-for-byte unchanged |
| a repeated or a concurrent transition | the second attempt | the transition is refused and the state file is byte-for-byte unchanged |
| the exact identity | none | the transition succeeds and the state moves declared to closing to consumed |

Inside the locked transition the BATCH MARKER is validated against the SAME
identity and the state and the marker must AGREE: the caller, the marker and
the state name the same run and the same registry.

## I5 — the positive controls

Owner: `production_preflight.mjs` and `run_one_bvid.mjs`.

| Case | Production oracle |
|---|---|
| the production preflight | the receipt is green and the preflight child reaches `consumed` with a recorded instant after its removal was proved |
| the source closeout | the row is `complete` and the source child reaches `consumed` with a recorded instant after its removal was proved |

## I6 — the existing regressions

The GC-B6L-R2, GC-B6L-R3 and GC-B6L-R4 focused suites and the consolidated
offline Stage B suite are re-run by the gate.
