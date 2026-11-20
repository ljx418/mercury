# GC-B6O — commands, exits and test counts

Every command of the batch, its exit code and its result. No command of this
batch performed a visible action.

## The focused matrix

| Command | Exit | Result |
|---|---|---|
| `node --test scripts/stage_b_b5_3/test/b6o_runtime_contract_closure.node-test.mjs` | 0 | 34/34 cases (first submission) |
| `node --test scripts/stage_b_b5_3/test/b6o_runtime_contract_closure.node-test.mjs` | 0 | **37/37 cases** (after the Codex Major corrective) |
| `node --test --test-name-pattern="J5" scripts/stage_b_b5_3/test/b6j_dependency_parity.node-test.mjs` | 0 | 2/2 cases |

## The affected suites

| Command | Exit | Result |
|---|---|---|
| `node --test schema_keywords contracts b6mr_observability audit_finalizer runner_static_check` | 0 | 92/92 cases |
| `node --test b6hr_offline_corrective b6j_dependency_parity production_preflight sequencer b6_lifecycle` | 0 | 153/153 cases |
| `node --test b6lr6_wsl_acl_bridge b6lr7_sealed_preflight_runtime` | 0 | 27/27 cases (after the ownership correction) |
| `node --test b6hr_offline_corrective b6j_dependency_parity production_preflight sequencer b6_lifecycle b6lr6_wsl_acl_bridge b6lr7_sealed_preflight_runtime` | 0 | 180/180 cases (after the ownership correction) |

## The affected suites of the Codex Major corrective

| Command | Exit | Result |
|---|---|---|
| `node --test b6hr_offline_corrective b6_lifecycle sequencer b6_aggregate aggregate_identity b6mr_observability audit_finalizer artifact_integrity machine_identity b6j_dependency_parity production_preflight b6_runner_capture_gate runner_failure_evidence structured_failure_evidence` | 0 | **303/303 cases** |

## The consolidated offline gate — the FIRST run (FAILED)

| Command | Exit | Result |
|---|---|---|
| `node scripts/stage_b_b5_3/test/run_offline_suite.mjs` | 1 | **922/924 passed, 2 failed** |

The two failures were `R6.6` and `R7.7` ("no candidate entrypoint was
invoked by this batch"). Their assertion was a GLOBAL environment assertion:
every stage root of the candidate pattern in the temporary directory had to be
EMPTY. The consumed GC-B6N run INTENTIONALLY retained its stage root under
the retention policy, so the assertion tripped on a HISTORICAL,
policy-governed root that no batch of this corrective created. The two
failures are a deterministic TEST OWNERSHIP bug, not a product failure and not
a GC-B6O defect.

## The ownership correction

Both tests were corrected NARROWLY and in the same shape:

- the names of the pre-existing matching stage roots are snapshotted when the
  module is loaded;
- the ownership assertion is now "this module created NO NEW matching stage
  root", and the static source checks are retained;
- a root that this module does not own is NEVER inspected and is NEVER
  required to be empty;
- the retained GC-B6N stage root was NOT deleted and NOT mutated;
- a focused case proves that a NEWLY created matching root WOULD be
  detected: an owned synthetic root is created, detected and removed exactly
  (`R6.7`, `R7.8`).

## The consolidated offline gate — the run of the first submission

| Command | Exit | Result |
|---|---|---|
| `node scripts/stage_b_b5_3/test/run_offline_suite.mjs` | 0 | **926/926 passed, 0 failed** ("OFFLINE SUITE PASSED", 815796 ms) |

That gate was GREEN, and the Codex checkpoint still returned **NO-GO**: the two
Major false-green closures were semantic, and no offline test of that
submission had reached them.

## The consolidated offline gate — the run of the Codex Major corrective

| Command | Exit | Result |
|---|---|---|
| `node scripts/stage_b_b5_3/test/run_offline_suite.mjs` | 0 | **929/929 passed, 0 failed** ("OFFLINE SUITE PASSED", 920268 ms) |

The gate has three more cases than the run of the first submission (929
against 926), because the focused matrix gained the three Codex Major
mutation cases.

The corrected gate ran with the retained GC-B6N stage root PRESENT, in the
ordinary environment, and with the corrected ownership assertions. The suite
has two more cases than the first run (926 against 924), because the two
ownership files each gained their focused "a NEW stage root WOULD be
detected" case.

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

## Production Python and the relay scope

Production Python: UNCHANGED (no `.py` file of the product or of the Runtime
was touched), so no Runtime suite was required. The relay scope (the capture
relay of the extension): UNCHANGED (the working tree reports no change under
the relay paths), so its gates were not re-run.
