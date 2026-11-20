# GC-B6Q-R — commands, exits and test counts

Every command of the batch, its exit code and its result. No command of this
batch performed a visible action.

## The changed files and their digests

| File | sha256 | bytes | change |
|---|---|---|---|
| `scripts/stage_b_b5_3/lib/provider_accounting.mjs` | `d326f104cd1bf6ac86f67248d532f5e0390512c434d6b62e40f5a341eafc73ef` | 9004 | R1/R3 the typed durable state, the five reconciliation semantics and the stable codes |
| `scripts/stage_b_b5_3/run_one_bvid.mjs` | `a9be2ff473cf38fe3f14a700ac6d9e7e3c1f6491ac164ddd842d6031ad270620` | 131480 | R3 the runner reads the TYPED durable state |
| `scripts/stage_b_b5_3/test/_fixtures/provider_attempt_journal_vectors.json` | `691817cba424ae659c127f2e9531fab0540ca438271c7a98bc1aeda4f04ce14c` | 9085 | R1 the SHARED parity vectors |
| `scripts/stage_b_b5_3/test/_fixtures/b6_runtime_double.mjs` | `f7421e081de84136dcaaaa67de0cfe25a0cb29a7e749884e774382d49050387b` | 9412 | the Runtime double writes the durable journal, like the production Runtime |
| `scripts/stage_b_b5_3/test/_fixtures/attempt_harness.mjs` | `652672c9227fa57926fa260e8ff8386296a30fac83d5812e923abea7b9e26f42` | 10524 | the attempt double writes the durable journal, like the production Runtime |
| `scripts/stage_b_b5_3/test/b6qr_durable_attempt_authority.node-test.mjs` | `0f852255369e141a6435b957861e7631666a5a2fa946a3979a3b1673b781e62d` | 17128 | R4 the Node matrix (11 cases) |
| `scripts/stage_b_b5_3/test/b6q_causal_accounting.node-test.mjs` | `12c4bcd88f8280b5f5f1e958e1672d02ae0df57c6d2c2b70502b10ba1c1e97fa` | 21396 | the GC-B6Q matrix now uses the typed state |
| `scripts/stage_b_b5_3/test/structured_failure_evidence.node-test.mjs` | `30fc11b810f2e2f265544ab0a09b919ad61b226b6dd5b54dc5aabfe4ca5efd51` | 17146 | the FC3 double writes the durable journal and binds the private task root |
| `services/local-runtime/navia_runtime/modules/media_companion/comprehension/attempt_journal.py` | `263906e2998cca9196f84501a4c396e3ffe49ab5405e5489b8b26ae2b33de51f` | 14198 | R1/R2 the exact task authority, the task-scoped lock and the atomic append |
| `services/local-runtime/navia_runtime/modules/media_companion/comprehension/synthesis.py` | `e4bee64f0aa7e78623a2b0d61f3119c33ce28f069930922c490d5d4b62c1b64b` | 81491 | R2 the task-wide cap and the fail-closed observer |
| `services/local-runtime/navia_runtime/modules/media_companion/comprehension/service.py` | `7c8def740963186bbf240f7ff68046d50ee119e84567fbda071d7cf74c30e668` | 48005 | R2 the fail-closed journal creation and the binding of the VALID baseline |
| `services/local-runtime/tests/test_v3_gc_b6q_provider_attempt_journal.py` | `7f79dd49a48bc8fe1bec06ac326c3a1e2730e15f7a7f28a7ae5fe86f82bd9b80` | 9776 | the GC-B6Q Runtime matrix now uses the typed state |
| `services/local-runtime/tests/test_v3_gc_b6qr_durable_attempt_authority.py` | `cc6bf82f24771170f15f2e3beffbeeccfd2e9f8c74f69792016357baf4bee757` | 11879 | R4 the Runtime matrix (11 cases) |

The RELAY scope (the WP0 capture relay, its Runtime harness and its injection
tests) is BYTE-IDENTICAL: the working tree reports no change under
`services/local-runtime/navia_runtime/modules/media_companion/capture`,
`services/local-runtime/tests/wp0_r4_harness.py` and
`services/local-runtime/tests/test_wp0_r4_injection_points.py`.

## The focused matrices

| Command | Exit | Result |
|---|---|---|
| `node --test scripts/stage_b_b5_3/test/b6qr_durable_attempt_authority.node-test.mjs` | 0 | **11/11 cases** |
| `cd services/local-runtime && .venv/bin/python -m pytest tests/test_v3_gc_b6qr_durable_attempt_authority.py -q` | 0 | **11/11 cases** |
| `cd services/local-runtime && .venv/bin/python -m pytest tests/test_v3_gc_b6q_provider_attempt_journal.py tests/test_v3_gc_b6qr_durable_attempt_authority.py -q` | 0 | **20/20 cases** |
| `node --test scripts/stage_b_b5_3/test/b6q_causal_accounting.node-test.mjs` | 0 | **12/12 cases** (the GC-B6Q behavior is unchanged) |

## The affected suites

| Command | Exit | Result |
|---|---|---|
| `node --test b6qr_durable_attempt_authority b6q_causal_accounting b6hr_offline_corrective b6_aggregate aggregate_identity audit_finalizer sequencer b6_lifecycle structured_failure_evidence runner_failure_evidence b6mr_observability b6o_runtime_contract_closure b6j_dependency_parity runner_static_check action_ledger machine_identity privacy_scan` | 0 | **356/356 cases** |
| `cd services/local-runtime && .venv/bin/python -m pytest tests/test_v3_media_comprehension.py tests/test_v3_grounded_comprehension_v2.py tests/test_v3_grounded_comprehension_b5_1.py tests/test_v3_grounded_comprehension_b5_2.py tests/test_v3_gc_b5r_final_offline_correction.py tests/test_v3_gc_b5r_chapter_diagnostics.py tests/test_v3_gc_b6d_chapter_balance.py tests/test_v3_gc_b6f_candidate_invariants.py tests/test_v3_gc_b6q_provider_attempt_journal.py tests/test_v3_gc_b6qr_durable_attempt_authority.py -q` | 0 | **204/204 cases** |

Two affected suites failed on the FIRST affected run and were corrected
WITHOUT weakening a rule:

* `B6 lifecycle 6/6` and `FC3` counted the attempts from the Runtime
  diagnostic alone. Under the frozen semantics an ABSENT journal is UNKNOWN
  and the reported value is never a replacement, so the Runtime doubles now
  create and retain the durable journal, exactly like the production Runtime
  does before the first send. The two doubles are the only fixtures that
  changed, and they changed to be PRODUCTION-SHAPED.

## The Runtime suite

| Command | Exit | Result |
|---|---|---|
| `cd services/local-runtime && .venv/bin/python -m pytest tests -q` | 0 | **1351 passed, 3 skipped, 0 failed** (1048.72 s) |

The final count is one case higher than the batch count of `1350`: the
GC-B6Q-R residual minor about the partial `os.write()` gained its own
regression in the GC-B6T batch, and the FINAL tree state is the one recorded
here.

The GC-B6Q run of the same suite ended `1338 passed / 3 skipped / 1 failed`
with a WP0 port-acceptance flake that passed when rerun alone. This run is
GREEN and the flake did not recur. Both results are reported: the GC-B6Q one
is in its own package and this one is here.

## The consolidated offline gate

| Command | Exit | Result |
|---|---|---|
| `node scripts/stage_b_b5_3/test/run_offline_suite.mjs` | 0 | **952/952 passed, 0 failed** ("OFFLINE SUITE PASSED", 646626 ms) |

## The validators

| Command | Exit | Result |
|---|---|---|
| `python3 scripts/verify_v3_execution_control.py` | 0 | 13 roadmap items, current = Stage B / B-6 |
| `python3 scripts/verify_v3_stage_packet.py` | 0 | 3 workpacks, status = blocked_until_explicit_authorization |

## The whitespace check

| Command | Exit | Result |
|---|---|---|
| `git diff --check -- <the changed files>` | 0 | no whitespace error |
| the same check over the new (untracked) files | 0 | no trailing whitespace, no tab |

The FULL-WORKTREE `git diff --check` is pathologically slow on this WSL
worktree and was stopped; it is reported as an environment limitation and
NOT as a product failure.

## The final re-verification of the FINAL tree state

The GC-B6T batch closed the two residual minors of this package and added the
Stage A authority convergence corrective on top of it. The FINAL tree state was
re-verified once, and these are the receipts of that final state. The batch
receipts above stay as they were measured in their own batch; the rows below
are the state the repository is in at the GC-B6T closeout.

| Command | Exit | Result |
|---|---|---|
| `cd apps/chrome-extension && npx tsc --noEmit -p tsconfig.typecheck.json` | 0 | the typecheck is clean |
| `cd apps/chrome-extension && npx vitest run --pool=vmThreads --maxWorkers=1 --no-file-parallelism src/modules/media_companion/tests/MediaCompanionStageAComposition.test.tsx` | 0 | **1 file, 23/23 tests** |
| `node --test b6t_stage_a_observation b6qr_durable_attempt_authority b6q_causal_accounting b6mr_observability audit_finalizer b6_aggregate aggregate_identity b6hr_offline_corrective sequencer b6_lifecycle runner_static_check` | 0 | **255/255 cases** |
| `node --test scripts/stage_b_b5_3/test/b6j_dependency_parity.node-test.mjs` | 0 | **21/21 cases** |
| `cd services/local-runtime && .venv/bin/python -m pytest tests -q` | 0 | **1351 passed, 3 skipped, 0 failed** (1048.72 s) |
| `node scripts/stage_b_b5_3/test/run_offline_suite.mjs` | 0 | **963/963 passed, 0 failed** |
| `python3 scripts/verify_v3_execution_control.py` | 0 | 13 roadmap items, current = Stage B / B-6 |
| `python3 scripts/verify_v3_stage_packet.py` | 0 | 3 workpacks, status = blocked_until_explicit_authorization |

The two GC-B6Q-R minors are therefore covered by the final state: the
unreadable journal parent is the typed INVALID state in BOTH readers and the
Python append verifies the complete byte count of `os.write()`.

## The privacy scan and the manifest

| Command | Exit | Result |
|---|---|---|
| the privacy scan over the package, the changed modules and the narrative files | 0 | 0 hits over the public package |
| `sha256sum -c PAYLOAD_MANIFEST.sha256` | 0 | every payload verified |

## The production Python and the relay scope

The production Python changed only by ADDITION and by the fail-closed order:
the journal module was rewritten as an exact authority, the observer at the
existing send boundary no longer swallows a failure, the task-wide cap counts
the durable baseline, and the service refuses a synthesis whose journal is
invalid or missing. No public endpoint, public schema or response field was
added, and the frozen contract of the provider adapters is unchanged. The
relay scope is byte-identical, so its gate is the Runtime suite above.
