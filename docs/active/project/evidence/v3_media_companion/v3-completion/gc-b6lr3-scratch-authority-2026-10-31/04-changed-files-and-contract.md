# GC-B6L-R3 Changed Files And Contract

Batch: `GC-B6L-R3 OFFLINE CORRECTIVE`
Date: 2026-10-31

## Contract change

**none.**

The public API, the event model, the data model, the adapter contracts, the
V2.1 artifact schema, the quality thresholds, the eight-request budget, the
frozen registry, the Provider policy, the review rubric and prompt, the
aggregate positivity rules, the public evidence schema, the relay scope and
the historical evidence are unchanged.

The only public-surface additions are the ALLOWLISTED terminal codes that
the owners already publish:

* `B6_BROWSER_SCRATCH_STATE_INVALID`
* `B6_BROWSER_SCRATCH_ALREADY_CONSUMED`

They are produced by the existing owner and are assembled into the
publishable vocabulary by `lib/stable_failure_codes.mjs`, so no hand list
changed.

## The changed files

| File | Change |
|---|---|
| `scripts/stage_b_b5_3/lib/browser_scratch.mjs` | The four authorities of the scratch: the SHAPE authority (the exact filesystem shape by lifecycle phase, verified with `lstat`), the WINDOWS authority (the ACL and the reparse facts of the child root, the profile and the extension, inspected separately), the MARKER authority (exact key sets, exact values, a bounded UTC creation window, the refusal of a future, a stale and a replayed marker) and the LIFECYCLE authority (a declared, closing and consumed state). The inspector returns the exact structured ACL facts. |
| `scripts/stage_b_b5_3/lib/candidate_flow.mjs` | The settle-once owner of the ChildProcess (`error`, `exit`, signal and the startup timeout), the INDEPENDENT preflight receipt validator (the exact browser scratch shape with a bound, removed and successfully cleaned child), the unexpected-exception path that retains a cleanup receipt, the cleanup failure that is stronger than the preceding terminal state, and the prepare-only path that now runs the production preflight. |
| `scripts/stage_b_b5_3/lib/candidate_prepare.mjs` | The preparation accepts the doubled Windows ACL boundary, the candidate environment carries the EXACT run id and registry digest, and the sequencer launch accepts the node executable. |
| `scripts/stage_b_b5_3/prepare_candidate.mjs` | The operator entrypoint passes the doubled Windows ACL boundary to the preparation. |
| `scripts/stage_b_b5_3/production_preflight.mjs` | The EXACT run and registry authority is compared with the markers before any other local work, the removal of the preflight child is an ACTUAL CHECK, the receipt carries the stable cleanup code and the three doubled boundaries (the Windows ACL, the isolated Runtime and the public metadata endpoint) are named. |
| `scripts/stage_b_b5_3/run_one_bvid.mjs` | The child verification is bound to the creation window of the batch and to the declared creation instant, the child is validated against the exact shape of the declared generated subtree AFTER the fixture creation, and the consumption state moves to `closing` BEFORE the removal and to `consumed` after it. |
| `scripts/stage_b_b5_3/test/_fixtures/b6lr3_scratch_facts.mjs` | NEW. The EXACT ACL facts of the synthetic identity and the mutation helpers. |
| `scripts/stage_b_b5_3/test/_fixtures/b6lr2_scratch_adapters.mjs` | The doubled boundary now also replaces the ACL APPLICATION, so the offline suite never touches the Windows host. |
| `scripts/stage_b_b5_3/test/_fixtures/b6l_browser_scenario.mjs` | The scratch scenarios drive the exact ACL facts. |
| `scripts/stage_b_b5_3/test/_fixtures/b6lr2_runner_driver.mjs` | The driver creates the exact ACL facts. |
| `scripts/stage_b_b5_3/test/b6lr2_browser_scratch_lifecycle.node-test.mjs` | The ACL mutations and the green receipt use the exact facts and the exact browser scratch shape. |
| `scripts/stage_b_b5_3/test/b6lr3_scratch_authority.node-test.mjs` | NEW. The 26 cases of the seven required groups. |

## The test-only seams

Four seams exist so the PRODUCTION composition can be driven offline. They
are off unless the environment names them and they change no rule:

| Seam | Meaning |
|---|---|
| `NAVIA_B5_TEST_SCRATCH_ADAPTERS` | replaces the Windows ACL application, the Windows ACL inspection and the path conversion. The shape, the marker, the ownership and the lifecycle checks stay the production ones. |
| `NAVIA_B5_TEST_SCRATCH_CLEANUP_FAULT` | makes the owned removal of the preflight child fail, so the TERMINAL cleanup semantics of the preflight can be proved. |
| `NAVIA_B5_TEST_NO_RUNTIME` | skips the isolated Runtime of the preflight. It is a local verification, never a media action. |
| `NAVIA_B5_TEST_METADATA_BASE_URL` | replaces the public view endpoint of the preflight with a local double that answers the frozen six BVIDs. |

## The environment

| Variable | Meaning |
|---|---|
| `NAVIA_B6_BROWSER_SCRATCH` | the BATCH root |
| `NAVIA_B6_BROWSER_SCRATCH_DIGEST` | the batch identity digest: the parity token |
| `NAVIA_B6_BROWSER_SCRATCH_CHILD` | the ONE child id this process may use and may remove |
| `NAVIA_B6_BROWSER_SCRATCH_BASE` | the explicit dedicated base of the batch |
| `NAVIA_B6_RUN_ID` | the EXACT run id every child compares with the markers |
| `NAVIA_B6_REGISTRY_SHA256` | the EXACT registry digest every child compares with the markers |
