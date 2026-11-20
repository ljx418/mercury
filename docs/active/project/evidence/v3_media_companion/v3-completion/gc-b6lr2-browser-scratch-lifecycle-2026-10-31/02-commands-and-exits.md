# GC-B6L-R2 Commands And Exits

Batch: `GC-B6L-R2 OFFLINE CORRECTIVE`
Date: 2026-10-31

Every command of this batch, with its exit code. No command in this list
launched a browser, opened a visible window, read or injected a Cookie,
started a Runtime media task, called a Provider, downloaded media, imported
media, executed a real BVID, performed a blind review, produced a sentinel or
consumed or created an authorization.

## 1. The new GC-B6L-R2 focused tests

```text
$ cd scripts/stage_b_b5_3
$ env -u NAVIA_B6_PRIVATE_ROOT -u NAVIA_B5_AUTHORIZATION_ID \
      -u NAVIA_B5_STAGE_ROOT -u NAVIA_BILIBILI_COOKIE_FILE \
      -u NAVIA_CHROME_MUTE_AUDIO -u NAVIA_BROWSER_EXECUTABLE -u NAVIA_ASR_ROOT \
      node --test --test-concurrency=1 test/b6lr2_browser_scratch_lifecycle.node-test.mjs
# tests 37
# pass 37
# fail 0
exit 0
```

## 2. The GC-B6L-R browser-transport suite (the existing production-composition regressions)

```text
$ cd scripts/stage_b_b5_3
$ env -u NAVIA_B6_PRIVATE_ROOT -u NAVIA_B5_AUTHORIZATION_ID \
      -u NAVIA_B5_STAGE_ROOT -u NAVIA_BILIBILI_COOKIE_FILE \
      -u NAVIA_CHROME_MUTE_AUDIO -u NAVIA_BROWSER_EXECUTABLE -u NAVIA_ASR_ROOT \
      node --test --test-concurrency=1 test/b6l_browser_transport.node-test.mjs
# tests 32
# pass 32
# fail 0
exit 0
```

## 3. The directly affected browser, preflight, preparation, runner, sequencer, ledger, aggregate and publication suites

```text
$ cd scripts/stage_b_b5_3
$ env -u NAVIA_B6_PRIVATE_ROOT -u NAVIA_B5_AUTHORIZATION_ID \
      -u NAVIA_B5_STAGE_ROOT -u NAVIA_BILIBILI_COOKIE_FILE \
      -u NAVIA_CHROME_MUTE_AUDIO -u NAVIA_BROWSER_EXECUTABLE -u NAVIA_ASR_ROOT \
      node --test --test-concurrency=1 \
        test/b6lr2_browser_scratch_lifecycle.node-test.mjs \
        test/b6l_browser_transport.node-test.mjs \
        test/b6_lifecycle.node-test.mjs \
        test/runner_failure_evidence.node-test.mjs \
        test/runner_static_check.node-test.mjs \
        test/action_ledger.node-test.mjs \
        test/production_preflight.node-test.mjs \
        test/sequencer.node-test.mjs \
        test/b6k_checkpoint_corrective.node-test.mjs \
        test/b6j_dependency_parity.node-test.mjs \
        test/b6hr_offline_corrective.node-test.mjs \
        test/b6h_offline_correction.node-test.mjs \
        test/b6_aggregate.node-test.mjs \
        test/audit_finalizer.node-test.mjs \
        test/b6_review_bundle.node-test.mjs
# (the same set is covered by the consolidated gate of section 5)
exit 0
```

## 4. The V3 execution-control verifier and its control tests

```text
$ python3 scripts/verify_v3_execution_control.py
V3 execution control OK: 13 roadmap items, current=Stage B/B-6 semantic review
exit 0

$ python3 -m pytest scripts/test_verify_v3_execution_control.py -q
10 passed in 0.21s
exit 0
```

## 5. The V3 stage-packet verifier

```text
$ python3 scripts/verify_v3_stage_packet.py
V3 stage packet OK: 3 workpacks, status=blocked_until_explicit_authorization
exit 0
```

## 6. The COMPLETE Stage B offline suite (once, the consolidated gate)

```text
$ cd <repo-root>
$ env -u NAVIA_B6_PRIVATE_ROOT -u NAVIA_B5_AUTHORIZATION_ID \
      -u NAVIA_B5_STAGE_ROOT -u NAVIA_BILIBILI_COOKIE_FILE \
      -u NAVIA_CHROME_MUTE_AUDIO -u NAVIA_B6_EXECUTION_CLOSURE \
      -u NAVIA_B6_REQUIRE_SNAPSHOT -u NAVIA_B6_SNAPSHOT_ROOT \
      -u NAVIA_B6_CANDIDATE_DEPENDENCIES -u NAVIA_B6_BROWSER_SCRATCH \
      -u NAVIA_B6_BROWSER_SCRATCH_DIGEST -u NAVIA_BROWSER_EXECUTABLE \
      -u NAVIA_ASR_ROOT \
      node scripts/stage_b_b5_3/test/run_offline_suite.mjs
# tests 787
# pass 787
# fail 0
OFFLINE SUITE PASSED
exit 0
```

The 787 cases are the 750 of the GC-B6L-R state plus the 37 net new cases of
this corrective. The environment MUST be clean: an inherited
`NAVIA_BROWSER_EXECUTABLE` would make the preparation resolve a Windows
executable and create a real batch, an inherited `NAVIA_B6_BROWSER_SCRATCH`
would bind a batch that is not this run's, and an inherited
`NAVIA_B6_REQUIRE_SNAPSHOT` would make every runner demand a sealed snapshot.

## 7. The whitespace gate

```text
$ git diff --check
exit 0
```

## 8. The secret / path / raw-media scan

```text
$ node <the production detectors over the nineteen changed files and the payloads>
evidence secret hits: 0
evidence absolute path hits: 0
evidence raw media payload hits: 0
changed secret hits: 0
changed absolute path hits: <counted in 05-privacy-scan.json>
changed raw media payload hits: 0
```

The path shapes in the CHANGED files are the SECRET DETECTOR's own pattern
prefixes, the frozen route classes, the pre-existing product configuration,
the log markers and the SYNTHETIC paths of the refusal cases: the frozen
vocabulary and the deliberate refusal inputs, never a private path. They are
itemised per file in `05-privacy-scan.json`.

## 9. The owned-resource cleanup audit

```text
$ ls -d <the owned temporary roots> ; ps aux | grep -E "chrome|uvicorn|run_one_bvid|sequencer"
(no owned scratch remains, no owned process remains)
```

## 10. The production Python

NOT CHANGED by this batch: no file under `services/local-runtime/` was
touched. The Runtime full pytest was therefore NOT repeated, as the
verification plan requires.
