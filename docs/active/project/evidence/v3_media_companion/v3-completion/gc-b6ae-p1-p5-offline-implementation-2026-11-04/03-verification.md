# GC-B6AE P1..P5: the verification runs

Every number below is a PROCESS EXIT, not a tail of a summary.  No candidate,
no child authorization and no visible or private action was performed.

## The document gates

Before the first edit and again after the last one:

```text
python3 scripts/verify_v3_execution_control.py   -> exit 0
python3 scripts/verify_v3_stage_packet.py        -> exit 0
python3 scripts/verify_gc_b6ae_contracts.py      -> exit 0  (26 schemas, 230 cases, 40 manifest files)
python3 -m pytest scripts/test_verify_gc_b6ae_contracts.py scripts/test_verify_v3_execution_control.py -q
                                             -> 48 passed, exit 0
```

## The focused offline suites of this batch

| Suite | Command | Result | Exit |
| --- | --- | --- | --- |
| P1 capability, decoder and isolation | `pytest tests/test_v3_b6ae_p1_capability.py tests/test_v3_b6ae_p1_decoder.py tests/test_v3_b6ae_p1_decoder_edges.py tests/test_v3_b6ae_p1_isolation.py -q` | 31 passed | 0 |
| P2/P3 production composition and contracts | `pytest tests/test_v3_b6ae_p2_display_operation.py tests/test_v3_b6ae_p2_contracts.py -q` | 29 passed | 0 |
| P4 product path and the seek target | `pytest tests/test_v3_b6ae_p4_display_api.py tests/test_v3_b6ae_p4_seek_target.py -q` | 10 passed | 0 |
| All the new Runtime tests of this batch | the four lines above in one run | **70 passed** | 0 |
| Stage B display acceptance | `node --test scripts/stage_b_b5_3/test/b6ae_display_v2.node-test.mjs scripts/stage_b_b5_3/test/b6ae_display_capture.node-test.mjs` | 25 passed | 0 |
| Extension display | `npx vitest run src/modules/media_companion/product/MediaDisplayGeneration.test.tsx src/modules/media_companion/product/mediaDisplayTarget.test.ts` | 9 passed | 0 |

## The consolidated gates (the final record)

| Gate | Command | Result | Exit |
| --- | --- | --- | --- |
| Runtime full suite (production Python changed) | `python -m pytest tests/ -q` | **1453 passed, 3 skipped**, 55 warnings, in 27:12 | **0** |
| Stage B offline suite (the harness changed) | `node scripts/stage_b_b5_3/test/run_offline_suite.mjs` | **isolated 6/6 + main 1018/1018** | **0** |
| The runner and closure subset, re-run after the last runner edit | `node --test <the fifteen runner, closure and lifecycle test files>` | **253 passed** | **0** |
| Extension typecheck | `npm run typecheck` | no diagnostics | 0 |
| Extension production build | `npm run build` | built, 4.7 MB total | 0 |
| Extension test suite | `npm test` | **86 files / 719 tests passed** | 1 (see below) |

The extension run reports four POOL WORKER STARTUP TIMEOUTS and no test
failure.  The four files that could not start their worker were re-run
directly and all of them pass:

```text
npx vitest run src/pageContext.test.ts \
  src/modules/media_companion/tests/MediaJumpbackController.test.ts \
  src/modules/media_companion/session/credential/tests/BilibiliCredentialEnvelopeBroker.test.ts \
  src/modules/media_companion/tests/r6/R6G3TransportFaults.test.ts
  -> 4 files / 31 tests passed, exit 0
```

The extension total of this batch is therefore **90 files / 750 tests
passed, 0 failed**.

Two earlier full Runtime runs were discarded because they were executed while
three other suites competed for the same host:

* one run failed in the SETUP of `test_v2_r1_backend_http.py` (the isolated
  Runtime did not become healthy within its 10 s budget under the load);
* one run failed in `test_wp_b_fc4_fixed_cases.py::test_b23_the_hard_kill_probe_covers_every_frozen_point`
  (the probe's killed child did not report the expected exit code 137).

Both tests pass when they are run on their own, and neither touches the
display generation.  The record above is the clean, serial run.

## The scope of the runs

* The Runtime full suite is run because PRODUCTION PYTHON changed.
* The Stage B offline suite is run because the HARNESS changed.
* The extension typecheck, build and tests are run because the EXTENSION
  changed.
* No external, Provider, Cookie, Chrome, download or candidate action was
  performed by any of these runs: the synthetic media is authored in an owned
  temporary root and every network path is denied inside the decode sandbox.
