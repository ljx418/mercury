# GC-B6L-R4 Changed Files And Contract

Batch: `GC-B6L-R4 OFFLINE CORRECTIVE`
Date: 2026-11-01

## Contract change

**none.**

The public API, the event model, the data model, the adapter contracts, the
V2.1 artifact schema, the quality thresholds, the eight-request budget, the
frozen registry, the Provider policy, the review rubric and prompt, the
aggregate positivity rules, the public evidence schema, the relay scope and
the historical evidence are unchanged.

The only public-surface addition is the allowlisted terminal code
`B6_BROWSER_SCRATCH_TRANSITION_INVALID`, produced by the existing owner and
assembled into the publishable vocabulary by `lib/stable_failure_codes.mjs`.

## The changed files

| File | Change |
|---|---|
| `scripts/stage_b_b5_3/lib/browser_scratch.mjs` | The STRICT canonical UTC parser; the exact validation of the batch declarations against the seven frozen declarations and against the markers of the children on disk; the validation of the consumption state with the canonical instants, the exact declared child set, the kind and the consumption semantics; the EXCLUSIVE, atomic and settle-once lifecycle transition with the `declared` to `closing` to `consumed` rule; the ONE ACL path list builder with the transactional per-path application and re-inspection; the explicit owner of the Windows ACL. |
| `scripts/stage_b_b5_3/production_preflight.mjs` | The SCRATCH-AUTHORITY phase with the minimal private failed receipt and the immediate exit; the EIGHT process-level boundary counters; the lifecycle transition of the preflight child (`closing` before the removal, `consumed` only after the absence is proved). |
| `scripts/stage_b_b5_3/run_one_bvid.mjs` | The completion of the consumption is validated with the run and the registry of the source. |
| `scripts/stage_b_b5_3/test/_fixtures/b6lr4_scratch_adapters.mjs` | NEW. The doubled Windows boundary with the environment-selected ACL mutation. |
| `scripts/stage_b_b5_3/test/_fixtures/b6lr4_preflight_harness.mjs` | NEW. The production preflight harness with the LOCAL metadata double and the boundary reader. |
| `scripts/stage_b_b5_3/test/_fixtures/b6lr4_transition_race.mjs` | NEW. The lifecycle transition helper of a competing process. |
| `scripts/stage_b_b5_3/test/b6lr4_scratch_composition.node-test.mjs` | NEW. The 21 cases of the seven required groups. |

## The test-only seams

| Seam | Meaning |
|---|---|
| `NAVIA_B5_TEST_SCRATCH_ADAPTERS` | replaces the Windows ACL application, the Windows ACL inspection and the path conversion. The shape, the marker, the declarations, the lifecycle and the composition checks stay the production ones. |
| `NAVIA_B5_TEST_SCRATCH_CLEANUP_FAULT` | makes the owned removal of the preflight child fail, so the TERMINAL cleanup semantics of the preflight can be proved. |
| `NAVIA_B5_TEST_NO_RUNTIME` | skips the isolated Runtime of the preflight. It is a local verification, never a media action. |
| `NAVIA_B5_TEST_METADATA_BASE_URL` | replaces the public view endpoint of the preflight with a LOCAL double. No public metadata request ever leaves the machine. |
| `NAVIA_B6_TEST_ACL_MUTATION` | selects the ACL mutation of the doubled boundary: `reparse`, `deny`, `inherited` or `null`. |
| `NAVIA_B6_TEST_ACL_DIRECT_PATH` | names the path that keeps its direct rules in the `inherited` mutation. |

## The environment

| Variable | Meaning |
|---|---|
| `NAVIA_B6_BROWSER_SCRATCH` | the BATCH root |
| `NAVIA_B6_BROWSER_SCRATCH_DIGEST` | the batch identity digest: the parity token |
| `NAVIA_B6_BROWSER_SCRATCH_CHILD` | the ONE child id this process may use and may remove |
| `NAVIA_B6_RUN_ID` | the EXACT run id every child compares with the markers |
| `NAVIA_B6_REGISTRY_SHA256` | the EXACT registry digest every child compares with the markers |
