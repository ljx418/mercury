# GC-B6L-R5 Changed Files And Contract

Batch: `GC-B6L-R5 OFFLINE CORRECTIVE`
Date: 2026-11-01

## Contract change

**none.**

The public API, the event model, the data model, the adapter contracts, the
V2.1 artifact schema, the quality thresholds, the eight-request budget, the
frozen registry, the Provider policy, the review rubric and prompt, the
aggregate positivity rules, the public evidence schema, the relay scope and
the historical evidence are unchanged.

No new terminal code was added: the refusals use the codes that the owners
already publish (`B6_BROWSER_SCRATCH_MARKER_INVALID`,
`B6_BROWSER_SCRATCH_MISSING`, `B6_BROWSER_SCRATCH_STATE_INVALID` and
`B6_BROWSER_SCRATCH_TRANSITION_INVALID`).

## The changed files

| File | Change |
|---|---|
| `scripts/stage_b_b5_3/lib/browser_scratch.mjs` | The child marker is validated by the ONE owner of the marker contract with the EXACT key set and is bound unconditionally to the batch marker and to its declaration: schema, run, registry, kind, child id, order, BVID and creation instant. The lifecycle transitions REQUIRE a non-empty run id and a non-empty registry digest and refuse BEFORE the lock and BEFORE any write; inside the lock the batch marker is validated against the same identity and the marker and the state must agree. A child that was already consumed has no marker on disk and the batch validation learns it from the lifecycle state. |
| `scripts/stage_b_b5_3/production_preflight.mjs` | The lifecycle state is read BEFORE the batch validation, so the batch validation knows which children were already removed. |
| `scripts/stage_b_b5_3/test/_fixtures/b6lr2_runner_driver.mjs` | The driver returns the consumption state of the batch, so the closeout evidence is observable after the driver removed its own roots. |
| `scripts/stage_b_b5_3/test/b6lr2_browser_scratch_lifecycle.node-test.mjs` | The six-source lifecycle case mirrors the PRODUCTION source closeout: the lifecycle transition happens before the removal and the completion only after the absence is proved. |
| `scripts/stage_b_b5_3/test/b6lr3_scratch_authority.node-test.mjs` | The recreation case restores the OWN marker of the child, so the only reason to refuse it is the lifecycle state; the completion passes the exact identity. |
| `scripts/stage_b_b5_3/test/b6lr5_scratch_identity.node-test.mjs` | NEW. The 7 cases of the identity groups. |

## The test-only seams

Unchanged from GC-B6L-R4: `NAVIA_B5_TEST_SCRATCH_ADAPTERS`,
`NAVIA_B5_TEST_SCRATCH_CLEANUP_FAULT`, `NAVIA_B5_TEST_NO_RUNTIME`,
`NAVIA_B5_TEST_METADATA_BASE_URL`, `NAVIA_B6_TEST_ACL_MUTATION` and
`NAVIA_B6_TEST_ACL_DIRECT_PATH`.

## The environment

Unchanged: `NAVIA_B6_BROWSER_SCRATCH`, `NAVIA_B6_BROWSER_SCRATCH_DIGEST`,
`NAVIA_B6_BROWSER_SCRATCH_CHILD`, `NAVIA_B6_RUN_ID` and
`NAVIA_B6_REGISTRY_SHA256`.
