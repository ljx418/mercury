# GC-B6L-R6 Commands And Exits

Batch: `GC-B6L-R6 OFFLINE CORRECTIVE`
Date: 2026-11-01

Every command of this batch, with its exit code. No command in this list
invoked a candidate entrypoint, launched a browser, opened a visible window,
read or injected a Cookie, started a Runtime, called a Provider, requested
the public metadata endpoint, downloaded media, executed a real BVID,
performed a blind review, produced a sentinel or created or consumed an
authorization.

## 1. The new GC-B6L-R6 focused tests and the real-host canary

```text
$ cd scripts/stage_b_b5_3
$ env -u NAVIA_B6_PRIVATE_ROOT -u NAVIA_B5_AUTHORIZATION_ID \
      -u NAVIA_B5_STAGE_ROOT -u NAVIA_BILIBILI_COOKIE_FILE \
      -u NAVIA_CHROME_MUTE_AUDIO -u NAVIA_BROWSER_EXECUTABLE -u NAVIA_ASR_ROOT \
      node --test --test-concurrency=1 test/b6lr6_wsl_acl_bridge.node-test.mjs
# tests 14
# pass 14
# fail 0
exit 0
```

The real-host canary is one of those 14 cases: it applies and re-reads the
PRODUCTION ACL on the actual host and it FAILS the case when the host cannot
execute it. It is never marked skipped.

## 2. The GC-B6L-R2 to GC-B6L-R6 focused regressions

```text
$ cd scripts/stage_b_b5_3
$ env -u NAVIA_B6_PRIVATE_ROOT -u NAVIA_B5_AUTHORIZATION_ID \
      -u NAVIA_B5_STAGE_ROOT -u NAVIA_BILIBILI_COOKIE_FILE \
      -u NAVIA_CHROME_MUTE_AUDIO -u NAVIA_BROWSER_EXECUTABLE -u NAVIA_ASR_ROOT \
      node --test --test-concurrency=1 \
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
        test/audit_finalizer.node-test.mjs
# tests 261
# pass 261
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
12 passed in 0.22s
exit 0
```

## 4. The COMPLETE Stage B offline suite (once, the consolidated gate)

```text
$ cd <repo-root>
$ node scripts/stage_b_b5_3/test/run_offline_suite.mjs
# tests 855
# pass 855
# fail 0
OFFLINE SUITE PASSED
exit 0
```

The 855 cases are the 841 of the GC-B6L-R5 state plus the 14 net new cases of
this corrective.

## 5. The whitespace gate, the privacy scan and the cleanup audit

```text
$ git diff --check
exit 0
```

```text
$ node <the production detectors over the five changed files and the payloads>
evidence secret hits: 0
evidence absolute path hits: 0
evidence raw media payload hits: 0
changed secret hits: 0
changed raw media payload hits: 0
```

```text
$ ls -A .navia/owned-browser-scratch ; ps aux | grep -E "chrome|uvicorn|run_one_bvid|sequencer"
(the dedicated base is empty, no owned process remains)
```

## 6. The production Python

NOT CHANGED by this batch: no file under `services/local-runtime/` was
touched. The Runtime full pytest was therefore NOT repeated, as the
verification plan requires.
