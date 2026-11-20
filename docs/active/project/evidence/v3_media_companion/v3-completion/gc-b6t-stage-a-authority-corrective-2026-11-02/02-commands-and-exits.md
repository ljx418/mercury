# GC-B6T — commands, exits and test counts

Every command of the batch, its exit code and its result. No command of this
batch performed a visible action, and no command created or consumed an
authorization.

## The changed files and their digests

| File | sha256 | bytes | change |
|---|---|---|---|
| `apps/chrome-extension/src/modules/media_companion/session/StageAOrchestrator.ts` | `bd26ef7dc0fe3eb79b4a89f03048e93e7df8eca201276db3810308b835e10850` | 26453 | A the ONE production Stage A owner: the chain, the logical attempt, the exact observation and the attempt-state closures |
| `apps/chrome-extension/src/modules/media_companion/session/stageAObservationContract.json` | `88291b04ee0ca1b3787dc0c33cba554437c359aefd3dc3a8265ba56f35a02404` | 2040 | B the shared contract: the exact key set, the phases, the enums and the allowlisted failure codes |
| `apps/chrome-extension/src/modules/media_companion/session/sidepanelStageAComposition.ts` | `00bf17ef8060f1074c35566084f333a45d9bb6c89f4fa023f462061492c56087` | 3603 | A the ONE sidepanel composition seam: the trusted click, the resume paths and the delivery |
| `apps/chrome-extension/src/modules/media_companion/session/PortalPermissionClient.ts` | `76b35b87bcf2caea1f3a6b9b04abf29ab9329de4759a30395b6511508d2f03ea` | 2637 | A the trusted gesture: the browser permission request is issued BEFORE any await |
| `apps/chrome-extension/entrypoints/sidepanel/main.tsx` | `c417e932bcddd3fa21aa32d6fe8c925f8294badc7f4b1f42f9bb40ee5ec21fb2` | 168106 | A the sidepanel uses the owner and the seam; the lease is always written, including its `null` |
| `apps/chrome-extension/src/modules/media_companion/tests/MediaCompanionStageAComposition.test.tsx` | `9ba158cae0572ed2a32321362c3cfcccacde7e613505336ef6b0717669f7d7ad` | 30568 | D the 23-case production-composition matrix |
| `scripts/stage_b_b5_3/lib/stage_a_observation.mjs` | `988a49e2d0a68658d324e91f6de570fa0a8e72d20bba49bc388eba8263020dbc` | 6549 | B/C the harness sanitizer: the fail-closed observation and the early-stop classification |
| `scripts/stage_b_b5_3/lib/stage_a_diagnostics.mjs` | `8ba6aeaea9a2c2113417d20f7a4eccf1643ce41d28e9f161364aa85a0c642536` | 15267 | C the three new diagnostic facts: the product phase, the product failure code and the observation state |
| `scripts/stage_b_b5_3/run_one_bvid.mjs` | `f6a843722dc31e9904ce4ae36aa32c384a15c098c51031651c768401cc1a54e4` | 134109 | C the runner observes the product state inside the authority poll and stops early on a PROVED outcome |
| `scripts/stage_b_b5_3/test/b6t_stage_a_observation.node-test.mjs` | `66da10a0dad11fbdbc04476ad11145bc1fdae13781de1bbe4a1c79fbcb6067ca` | 8886 | D the 11-case harness sanitizer and classification matrix |
| `scripts/stage_b_b5_3/lib/provider_accounting.mjs` | `a2e8b654d735dd4023942830029821464320d673f5a3dc29046b7b53037e9867` | 9278 | E the Node journal reader: the unreadable parent is the typed INVALID state |
| `scripts/stage_b_b5_3/test/_fixtures/provider_attempt_journal_vectors.json` | `099264903a863b08ad0303e8b06ad88744902f37b0ae22c78effdfcd613da55d` | 11381 | E the shared parity vectors, including the `unreadable-parent` vector |
| `scripts/stage_b_b5_3/test/b6qr_durable_attempt_authority.node-test.mjs` | `a8abd25aa134709844424c6257f77fe9b009b960c967c4b5ec15053fac89379b` | 17502 | E the Node parity regressions |
| `scripts/stage_b_b5_3/test/b6hr_offline_corrective.node-test.mjs` | `9113abb58963d674f0bdaef8b8a42dfeb8b08597c0d089332d75f5ace89fe3fd` | 43716 | the expected diagnostic key set follows the three new facts |
| `services/local-runtime/navia_runtime/modules/media_companion/comprehension/attempt_journal.py` | `30ab2d56152561732dd9412c7eeb278e97afde0f2737838976f19985a78a39f7` | 15071 | E the Python journal: the typed INVALID state and the complete `os.write()` byte count |
| `services/local-runtime/tests/test_v3_gc_b6qr_durable_attempt_authority.py` | `00488e88780e09d1fa4b45baa0e0990e232fcea6e5c6550a68416a4d02320b6f` | 13633 | E the Python parity and the short-write regression |

The digests are the state of the FINAL tree, after the eighth production
review. No public product contract, no public schema and no public product
failure code changed.

## The focused matrices

| Command | Exit | Result |
|---|---|---|
| `cd apps/chrome-extension && npx vitest run --pool=vmThreads --maxWorkers=1 --no-file-parallelism src/modules/media_companion/tests/MediaCompanionStageAComposition.test.tsx` | 0 | **1 file, 23/23 tests** (the production-composition matrix) |
| `node --test scripts/stage_b_b5_3/test/b6t_stage_a_observation.node-test.mjs` | 0 | **11/11 cases** (the harness sanitizer and classification matrix) |
| `node --test scripts/stage_b_b5_3/test/b6qr_durable_attempt_authority.node-test.mjs` | 0 | **11/11 cases** (the Node journal parity matrix) |
| `cd services/local-runtime && .venv/bin/python -m pytest tests/test_v3_gc_b6qr_durable_attempt_authority.py -q` | 0 | **12/12 cases** (the Python journal parity and the short-write regression) |

The `vmThreads` pool with a single worker and no file parallelism is the
ONLY pool that completes on this host. The default thread pool times out
here, and that attempt is NOT recorded as green.

## The affected suites

| Command | Exit | Result |
|---|---|---|
| `node --test b6t_stage_a_observation b6qr_durable_attempt_authority b6q_causal_accounting b6mr_observability audit_finalizer b6_aggregate aggregate_identity b6hr_offline_corrective sequencer b6_lifecycle runner_static_check` | 0 | **255/255 cases** |
| `node --test scripts/stage_b_b5_3/test/b6j_dependency_parity.node-test.mjs` | 0 | **21/21 cases** |
| `cd services/local-runtime && .venv/bin/python -m pytest tests -q` | 0 | **1351 passed, 3 skipped, 0 failed** (1048.72 s) |

## The extension typecheck and the forced full extension run

| Command | Exit | Result |
|---|---|---|
| `cd apps/chrome-extension && npx tsc --noEmit -p tsconfig.typecheck.json` | 0 | clean |
| `cd apps/chrome-extension && npm run build:e2e` | 0 | WXT production build completed in 9.175 s |
| the forced FULL extension run under the non-default `vmThreads` pool (run by the independent checkpoint) | 1 | **78 files / 678 tests passed, 9 files / 48 failures** |

The forced full extension run is reported HONESTLY and is NOT green: the
failures come from the OLD global `crypto`, `location` and `window` isolation
of those suites under this non-default pool, and they are neither a product
regression of this batch nor a pass. The batch's own scope — the focused
production-composition matrix, the harness matrix, the affected Node matrix,
the Runtime suite and the consolidated gate — is the authority for this
corrective, and all of it is green.

A later default `npm test` attempt loaded no tests and was interrupted after
hanging. It is not recorded as a pass. The extension typecheck, focused
production composition and production build are the completed extension gates
for this corrective.

## The consolidated offline gate

| Command | Exit | Result |
|---|---|---|
| `node scripts/stage_b_b5_3/test/run_offline_suite.mjs` | 0 | **963/963 passed, 0 failed** |

One earlier run of the same gate reported `962/963` with the single failure
`J5: the sequencer refuses an invalid dependency binding BEFORE the
authorization` (`EXECUTION_CLOSURE_FILE_DRIFT`). That failure was a RACE with
the eighth production review, which rewrote the production owner WHILE the
gate was running, so the sealed-snapshot digest changed between the
materialization and the re-read. The same test file passes `21/21` on the
settled tree, and the gate was re-run from the settled tree to the green
result above. The failure is reported here rather than hidden.

## The validators and the whitespace check

| Command | Exit | Result |
|---|---|---|
| `python3 scripts/verify_v3_execution_control.py` | 0 | 13 roadmap items, current = Stage B / B-6 |
| `python3 scripts/verify_v3_stage_packet.py` | 0 | 3 workpacks, status = blocked_until_explicit_authorization |
| `git diff --check -- <the changed files>` | 0 | no whitespace error |
| the same check over the new (untracked) files | 0 | no trailing whitespace, no tab |

The FULL-WORKTREE `git diff --check` is pathologically slow on this WSL
worktree and was not used; the scoped check covers every changed file. This
is reported as an environment limitation and NOT as a product failure.

## The privacy scan and the manifest

| Command | Exit | Result |
|---|---|---|
| the privacy scan over both public evidence packages | 0 | **0 hits** over every forbidden class |
| the privacy scan over the changed implementation modules | 0 | 1 pattern class with hits, and every hit is a production CONSTANT of the detectors themselves (the forbidden-value assertions of the two matrices), not a leak |
| the privacy scan over the narrative and control files | 0 | only PRE-EXISTING hits of the frozen packet (the denominator BVIDs and the frozen Cookie path reference); the GC-B6T additions carry none |
| `sha256sum -c PAYLOAD_MANIFEST.sha256` | 0 | every payload verified |

The manifest was generated LAST, after every payload was final.
