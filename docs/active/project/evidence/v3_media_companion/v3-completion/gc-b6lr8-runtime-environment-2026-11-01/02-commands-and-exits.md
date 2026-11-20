# GC-B6L-R8 Commands And Exits

Batch: `GC-B6L-R8 OFFLINE CORRECTIVE`
Date: 2026-11-01

Every command of this batch, with its exit code. No command in this list
invoked a candidate entrypoint, launched a browser, opened a visible window,
read real Cookie content, called an external Provider, downloaded media,
executed a real BVID, performed a blind review, produced a sentinel or
created or consumed an authorization.

## 1. The new GC-B6L-R8 focused tests

```text
$ cd scripts/stage_b_b5_3
$ env -u NAVIA_B6_PRIVATE_ROOT -u NAVIA_B5_AUTHORIZATION_ID \
      -u NAVIA_B5_STAGE_ROOT -u NAVIA_BILIBILI_COOKIE_FILE \
      -u NAVIA_CHROME_MUTE_AUDIO -u NAVIA_BROWSER_EXECUTABLE -u NAVIA_ASR_ROOT \
      node --test --test-concurrency=1 test/b6lr8_runtime_environment.node-test.mjs
# tests 9
# pass 9
# fail 0
exit 0
```

## 2. The GC-B6L-R2 to GC-B6L-R8 focused regressions

```text
$ cd scripts/stage_b_b5_3
$ env -u NAVIA_B6_PRIVATE_ROOT -u NAVIA_B5_AUTHORIZATION_ID \
      -u NAVIA_B5_STAGE_ROOT -u NAVIA_BILIBILI_COOKIE_FILE \
      -u NAVIA_CHROME_MUTE_AUDIO -u NAVIA_BROWSER_EXECUTABLE -u NAVIA_ASR_ROOT \
      node --test --test-concurrency=1 \
        test/b6lr8_runtime_environment.node-test.mjs \
        test/b6lr7_sealed_preflight_runtime.node-test.mjs \
        test/b6lr6_wsl_acl_bridge.node-test.mjs \
        test/b6lr5_scratch_identity.node-test.mjs \
        test/b6lr4_scratch_composition.node-test.mjs \
        test/b6lr3_scratch_authority.node-test.mjs \
        test/b6lr2_browser_scratch_lifecycle.node-test.mjs \
        test/b6l_browser_transport.node-test.mjs \
        test/b6_lifecycle.node-test.mjs \
        test/production_preflight.node-test.mjs \
        test/sequencer.node-test.mjs \
        test/runner_static_check.node-test.mjs \
        test/action_ledger.node-test.mjs \
        test/audit_finalizer.node-test.mjs \
        test/b6j_dependency_parity.node-test.mjs \
        test/b6h_offline_correction.node-test.mjs \
        test/b6hr_offline_corrective.node-test.mjs \
        test/b6k_checkpoint_corrective.node-test.mjs
# tests 369
# pass 369
# fail 0
exit 0
```

## 3. The execution-control and Stage packet verifiers and their tests

```text
$ python3 scripts/verify_v3_execution_control.py
V3 execution control OK: 13 roadmap items, current=Stage B/B-6 semantic review
exit 0

$ python3 scripts/verify_v3_stage_packet.py
V3 stage packet OK: 3 workpacks, status=authorized_awaiting_claudecode
exit 0

$ python3 -m pytest scripts/test_verify_v3_execution_control.py -q
12 passed
exit 0
```

## 4. The COMPLETE Stage B offline suite (once, the consolidated gate)

```text
$ cd <repo-root>
$ node scripts/stage_b_b5_3/test/run_offline_suite.mjs
# tests 875
# pass 875
# fail 0
OFFLINE SUITE PASSED
exit 0
```

The 875 cases are the 867 of the GC-B6L-R7 state plus the 9 net new cases
of this corrective and MINUS the false-green integration case that this batch
removed. The GC-B6L-R7 suite lost its false-green integration
case: the real integration now lives in the GC-B6L-R8 suite.

## 5. The whitespace gate, the privacy scan and the cleanup audit

```text
$ git diff --check
exit 0
```

```text
$ node <the production detectors over the changed files and the payloads>
evidence secret hits: 0
evidence absolute path hits: 0
evidence raw media payload hits: 0
changed secret hits: 0
changed raw media payload hits: 0
```

```text
$ ls -A .navia/owned-browser-scratch ; ls -d <the owned preflight scratch roots>
(the dedicated base is empty, no preflight scratch leaked)
```

## 6. The production Python

NOT CHANGED by this batch: no file under `services/local-runtime/` was
touched. The Runtime full pytest was therefore NOT repeated, as the
verification plan requires.
