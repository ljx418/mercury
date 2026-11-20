# GC-B6Q — commands, exits and test counts

Every command of the batch, its exit code and its result. No command of this
batch performed a visible action.

## The changed files and their digests

| File | sha256 | bytes | change |
|---|---|---|---|
| `scripts/stage_b_b5_3/lib/causal_operations.mjs` | `ca3b8165c8c1a9e22236106d42dc4e3f2e851902f07f83bf540e749822b27f85` | 7678 | Q1 the causal operation owner and the stable plane codes |
| `scripts/stage_b_b5_3/lib/provider_accounting.mjs` | `7d92447b6dd81df22b53b68f7d7658bbf8baf2a765f60cf0deaf24465bb3abb8` | 5096 | Q2 the durable journal reader, the reconciliation and the exactly-once accounting |
| `scripts/stage_b_b5_3/lib/stable_failure_codes.mjs` | `22287a9f77d8126db876954773e0a10cb9501c1dec9de1e95ac7bb958546fc80` | 3032 | the new codes enter the allowlist through their own owners |
| `scripts/stage_b_b5_3/lib/aggregate.mjs` | `b1ed7f0c382fa33a3ec6cfe7ffd0dbc2e26a34b3436a3229db52ef9a73f3242e` | 37268 | Q3 the not-attempted disposition, the count and the scoped evidence checks |
| `scripts/stage_b_b5_3/run_one_bvid.mjs` | `583fd00f9c45d7acc9654672dd215dbbe96df78bb9ca7c203b986ecfdabd3c18` | 131293 | Q1 the scoped boundaries and the causal resolution; Q2 the durable recovery |
| `scripts/stage_b_b5_3/test/b6q_causal_accounting.node-test.mjs` | `3a079540b57ced61af2e0ec63360f75043f1e640d0c5af090ca0369d92ae89b4` | 20981 | Q4 the focused matrix (12 cases) |
| `services/local-runtime/navia_runtime/modules/media_companion/comprehension/attempt_journal.py` | `c897c39456bb22755a9ca905a2229b93b3a963df174e2b6b58eb420ae68132e6` | 6584 | Q2 the durable attempt journal |
| `services/local-runtime/navia_runtime/modules/media_companion/comprehension/synthesis.py` | `df66793c5b0815e68f1d53875cab3fbed2fd35d1400605f2693e151e494b15a0` | 80705 | Q2 the observer at the lowest outbound send boundary of both adapters |
| `services/local-runtime/navia_runtime/modules/media_companion/comprehension/service.py` | `8707e93f922dd1ed06b45079a02bc8dbfa471820afe1f8aff19faffac533e593` | 47172 | Q2 the journal creation and the observer binding |
| `services/local-runtime/tests/test_v3_gc_b6q_provider_attempt_journal.py` | `b3e85d1250b9d3f26fc3389ee6f197d0bdba3d6226a00d428bf872ee17895973` | 9287 | Q4 the Runtime matrix (9 cases) |

The RELAY scope (the WP0 capture relay, its Runtime harness and its injection
tests) is BYTE-IDENTICAL: the working tree reports no change under
`services/local-runtime/navia_runtime/modules/media_companion/capture`,
`services/local-runtime/tests/wp0_r4_harness.py` and
`services/local-runtime/tests/test_wp0_r4_injection_points.py`.

## The focused matrices

| Command | Exit | Result |
|---|---|---|
| `node --test scripts/stage_b_b5_3/test/b6q_causal_accounting.node-test.mjs` | 0 | 12/12 cases |
| `cd services/local-runtime && .venv/bin/python -m pytest tests/test_v3_gc_b6q_provider_attempt_journal.py -q` | 0 | 9/9 cases |

## The affected suites

| Command | Exit | Result |
|---|---|---|
| `node --test b6q_causal_accounting b6hr_offline_corrective b6_aggregate aggregate_identity audit_finalizer sequencer b6_lifecycle structured_failure_evidence runner_failure_evidence b6mr_observability b6o_runtime_contract_closure b6j_dependency_parity action_ledger machine_identity privacy_scan` | 0 | **341/341 cases** |

## The Runtime suites

| Command | Exit | Result |
|---|---|---|
| `cd services/local-runtime && .venv/bin/python -m pytest tests -q` | 1 | **1338 passed, 3 skipped, 1 failed** (19m45s) |
| `cd services/local-runtime && .venv/bin/python -m pytest tests/test_wp0_r4_injection_points.py::test_injection_point_abandons_and_composite_cleanup_leaves_no_residual -q` | 0 | **5/5 passed** (the isolated re-run of the one failure) |

The single failure of the full Runtime run is
`tests/test_wp0_r4_injection_points.py::test_injection_point_abandons_and_composite_cleanup_leaves_no_residual[handoff_completed_frame_send]`,
and its message is `owned Runtime did not accept connections on port 47193;
stderr=''`: the owned Runtime subprocess did not accept a connection under the
full-suite load. It is a LAUNCH RACE, not a product failure:

- the case is the WP0 RELAY scope, which this batch did not change (the
  bytes are identical ✓);
- the case PASSES in isolation (5/5 ✓);
- the failure is in the harness' connection wait, not in an assertion about
  the capture, the receipt or the cleanup.

## The consolidated offline gate

| Command | Exit | Result |
|---|---|---|
| `node scripts/stage_b_b5_3/test/run_offline_suite.mjs` | 1 | **the FIRST gate: 941 tests, 939 passed, 2 failed** |
| `node scripts/stage_b_b5_3/test/run_offline_suite.mjs` | 0 | **the CORRECTED gate: 941/941 passed, 0 failed** ("OFFLINE SUITE PASSED") |

The two failures of the FIRST gate were the runner's own static checks:

* `the runner sources resolve every identifier they use` — the durable
  accounting helper referenced the BLOCK-SCOPED `synthesizeTaskId` at module
  level, which the static check refuses;
* `no module-level function reads a block-scoped declaration` — the same
  defect, seen by the second static check.

The defect was REAL and it was fixed by using the OBSERVED task id
(`observed.taskId`) instead of the block-scoped synthesis id. The focused
matrix, the runner static checks and the runner-related affected suites were
re-run after the fix (119/119 ✓) and the corrected consolidated gate is
green. The first gate is recorded because it happened.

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

## The privacy scan and the manifest

| Command | Exit | Result |
|---|---|---|
| the privacy scan over the package, the changed modules and the narrative files | 0 | 0 hits over the public package |
| `sha256sum -c PAYLOAD_MANIFEST.sha256` | 0 | every payload verified |

## The production Python and the relay scope

The production Python changed only by ADDITION: a new private journal module,
the observer at the existing send boundary and the binding in the existing
service composition. No public endpoint, public schema or response field was
added, and the frozen contract of the provider adapters is unchanged. The
relay scope is byte-identical, so its gate is the Runtime suite above.
