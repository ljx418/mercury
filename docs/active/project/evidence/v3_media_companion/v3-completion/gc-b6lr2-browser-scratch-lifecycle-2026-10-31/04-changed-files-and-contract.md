# GC-B6L-R2 Changed Files And Contract

Batch: `GC-B6L-R2 OFFLINE CORRECTIVE`
Date: 2026-10-31

## Contract change

**none.**

The public API, the event model, the data model, the adapter contracts, the
V2.1 artifact schema, the quality thresholds, the eight-request budget, the
frozen registry, the Provider policy, the review rubric and prompt, the
aggregate positivity rules and the public evidence schema are unchanged.

The only public-surface additions are the ALLOWLISTED terminal codes that the
owners already publish:

* `B6_BROWSER_SCRATCH_UNKNOWN_CHILD`
* `B6_BROWSER_SCRATCH_CROSS_SOURCE`
* `B6_BROWSER_SCRATCH_MARKER_INVALID`
* `B6_BROWSER_SCRATCH_SHAPE_INVALID`
* `B6_BROWSER_SCRATCH_PATH_CONVERSION_FAILED`
* `B6_BROWSER_EXTENSION_ROOT_INVALID`

They are produced by the existing owners and are assembled into the
publishable vocabulary by `lib/stable_failure_codes.mjs`, so no hand list
changed.

## The changed files

| File | Change |
|---|---|
| `apps/chrome-extension/e2e/lib/v3WpBVisibleSession/windowsPath.mjs` | NEW. The ONE Windows path adapter: `toWindowsPath` and `isCanonicalWindowsDrivePath`. Side-effect free, so the acceptance harness may use it OFFLINE. |
| `apps/chrome-extension/e2e/lib/v3WpBVisibleSession/realAdapters.mjs` | `toWindowsPath` now delegates to the adapter instead of repeating the `wslpath` call. Its `HarnessError` shape is unchanged. |
| `scripts/stage_b_b5_3/lib/browser_scratch.mjs` | The scratch owner is now the BATCH owner: six predeclared source children and one preflight child, an explicit dedicated base, a transactional creation, the marker authority, the exact ACL authority, the child verification, the per-child removal, the batch closeout and the terminal cleanup decision. |
| `scripts/stage_b_b5_3/lib/browser_launch.mjs` | The Windows branch carries the REAL, EXTANT extension root and refuses an extension root outside the scratch with `B6_BROWSER_EXTENSION_ROOT_INVALID`. |
| `scripts/stage_b_b5_3/lib/candidate_prepare.mjs` | The preparation creates the BATCH, uses the INJECTED environment instead of the ambient `process.env`, and the candidate environment carries the batch binding instead of a single scratch root. |
| `scripts/stage_b_b5_3/lib/candidate_flow.mjs` | NEW. The OFFICIAL candidate flow: seal, scratch, production preflight with the preflight child, sequencer, batch closeout on every exit path, and the preflight receipt validation. |
| `scripts/stage_b_b5_3/lib/audit_finalizer.mjs` | The machine receipt carries the retained browser-scratch cleanup facts (booleans only). |
| `scripts/stage_b_b5_3/prepare_candidate.mjs` | The operator entrypoint now runs the official flow and writes the validated preflight receipt projection. |
| `scripts/stage_b_b5_3/production_preflight.mjs` | The preflight binds and revalidates the PREFLIGHT child, builds the real fixture under it, resolves the launch plan while that fixture still exists, and removes only its own child. |
| `scripts/stage_b_b5_3/run_one_bvid.mjs` | The runner binds and revalidates its OWN child, removes ONLY that child, and a cleanup failure forces the `failed` disposition, the canonical code and a non-zero exit. |
| `scripts/stage_b_b5_3/sequencer.mjs` | The sequencer injects ONLY the matching child id into each source process. |
| `scripts/stage_b_b5_3/test/_fixtures/b6_runtime_double.mjs` | NEW. The SHARED Runtime double, extracted from the lifecycle test so the lifecycle cases and the cleanup cases may never disagree. |
| `scripts/stage_b_b5_3/test/b6_lifecycle.node-test.mjs` | Uses the shared double. Its behaviour is unchanged. |
| `scripts/stage_b_b5_3/test/_fixtures/b6l_browser_scenario.mjs` | The scratch scenarios drive the batch owner. |
| `scripts/stage_b_b5_3/test/b6l_browser_transport.node-test.mjs` | The scratch expectations are the batch expectations. |
| `scripts/stage_b_b5_3/test/_fixtures/b6lr2_flow_scenario.mjs` | NEW. The signal case: the official flow in its own process. |
| `scripts/stage_b_b5_3/test/_fixtures/b6lr2_runner_driver.mjs` | NEW. The REAL runner with an official batch and one source child. |
| `scripts/stage_b_b5_3/test/_fixtures/b6lr2_scratch_adapters.mjs` | NEW. The test-only Windows ACL and path boundary doubles. |
| `scripts/stage_b_b5_3/test/b6lr2_browser_scratch_lifecycle.node-test.mjs` | NEW. The 37 cases of the eight required groups. |

## The test-only seams

Three seams exist so the PRODUCTION composition can be driven offline. They
are off unless the environment names them and they change no rule:

| Seam | Meaning |
|---|---|
| `NAVIA_B5_TEST_SCRATCH_ADAPTERS` | replaces the Windows ACL inspection and the path conversion of the runner's child verification. The binding, the marker, the shape and the ownership checks stay the production ones. |
| `NAVIA_B5_TEST_SCRATCH_CLEANUP_FAULT` | makes the owned removal of the source child fail, so the TERMINAL cleanup semantics can be proved. |
| `NAVIA_B5_TEST_BROWSER_ADAPTERS` | the pre-existing GC-B6L-R seam. Unchanged. |

## The environment

| Variable | Meaning |
|---|---|
| `NAVIA_B6_BROWSER_SCRATCH` | the BATCH root |
| `NAVIA_B6_BROWSER_SCRATCH_DIGEST` | the batch identity digest: the parity token |
| `NAVIA_B6_BROWSER_SCRATCH_CHILD` | the ONE child id this process may use and may remove |
| `NAVIA_B6_BROWSER_SCRATCH_BASE` | the explicit dedicated base of the batch |
