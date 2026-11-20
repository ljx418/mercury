# GC-B6M Commands And Exits

Batch: `GC-B6M OFFLINE CORRECTIVE`
Date: 2026-11-01

Every command of this batch, with its exit code. No command in this list
invoked a candidate entrypoint, launched Chrome or a Runtime, read the real
Cookie file, called a Provider, requested the public metadata endpoint,
downloaded media, executed a real BVID, performed a blind review, produced a
sentinel or created or consumed an authorization.

## 1. The new GC-B6M focused suite

```text
$ cd scripts/stage_b_b5_3
$ env -u NAVIA_B6_PRIVATE_ROOT -u NAVIA_B5_AUTHORIZATION_ID \
      -u NAVIA_B5_STAGE_ROOT -u NAVIA_BILIBILI_COOKIE_FILE \
      -u NAVIA_CHROME_MUTE_AUDIO -u NAVIA_BROWSER_EXECUTABLE -u NAVIA_ASR_ROOT \
      node --test --test-concurrency=1 test/b6mr_observability.node-test.mjs
# tests 15
# pass 15
# fail 0
exit 0
```

## 2. The Stage A PRODUCTION-COMPOSITION test

```text
$ cd apps/chrome-extension
$ npx vitest run src/modules/media_companion/tests/MediaCompanionStageAComposition.test.tsx
# Test Files  1 passed (1)
# Tests  5 passed (5)
exit 0
```

The REAL launch card, the REAL permission client, the REAL session registry
and the REAL acquisition client compose in that test; only the browser
(`chrome.permissions`) and the network (the Runtime resolve and execute
routes) boundaries are doubled.

## 3. Every directly affected suite

```text
$ cd scripts/stage_b_b5_3
$ env -u NAVIA_B6_PRIVATE_ROOT -u NAVIA_B5_AUTHORIZATION_ID \
      -u NAVIA_B5_STAGE_ROOT -u NAVIA_BILIBILI_COOKIE_FILE \
      -u NAVIA_CHROME_MUTE_AUDIO -u NAVIA_BROWSER_EXECUTABLE -u NAVIA_ASR_ROOT \
      node --test --test-concurrency=1 \
        test/runner_static_check.node-test.mjs \
        test/b6_lifecycle.node-test.mjs \
        test/b6h_offline_correction.node-test.mjs \
        test/b6hr_offline_corrective.node-test.mjs \
        test/b6k_checkpoint_corrective.node-test.mjs \
        test/audit_finalizer.node-test.mjs \
        test/b6_seek_closure.node-test.mjs \
        test/b6_thumbnail_seek.node-test.mjs \
        test/b6_capture_filesystem.node-test.mjs \
        test/production_preflight.node-test.mjs
# tests 141
# pass 141
# fail 0
exit 0
```

```text
$ node --test --test-concurrency=1 \
    test/b6lr8_runtime_environment.node-test.mjs \
    test/b6lr7_sealed_preflight_runtime.node-test.mjs \
    test/b6lr6_wsl_acl_bridge.node-test.mjs \
    test/b6lr5_scratch_identity.node-test.mjs \
    test/b6lr4_scratch_composition.node-test.mjs \
    test/b6lr3_scratch_authority.node-test.mjs \
    test/b6lr2_browser_scratch_lifecycle.node-test.mjs \
    test/b6l_browser_transport.node-test.mjs \
    test/b6j_dependency_parity.node-test.mjs \
    test/b6_aggregate.node-test.mjs \
    test/b6_review_bundle.node-test.mjs \
    test/sequencer.node-test.mjs \
    test/action_ledger.node-test.mjs
# tests 328
# pass 328
# fail 0
exit 0
```

## 4. The execution-control and Stage packet verifiers and their tests

```text
$ python3 scripts/verify_v3_execution_control.py
V3 execution control OK: 13 roadmap items, current=Stage B/B-6 semantic review
exit 0

$ python3 scripts/verify_v3_stage_packet.py
V3 stage packet OK: 3 workpacks, status=blocked_until_explicit_authorization
exit 0

$ python3 -m pytest scripts/test_verify_v3_execution_control.py -q
12 passed in 0.36s
exit 0
```

## 5. The COMPLETE Stage B offline suite (once, the consolidated gate)

```text
$ cd <repo-root>
$ node scripts/stage_b_b5_3/test/run_offline_suite.mjs
# tests 890
# pass 890
# fail 0
OFFLINE SUITE PASSED
exit 0
```

The suite was run EXACTLY ONCE, after every focused suite was green. The
new `test/b6mr_observability.node-test.mjs` is registered by the
discovered-file rule of the suite.

## 6. The whitespace gate, the privacy scan and the cleanup audit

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
$ ls -A .navia/owned-browser-scratch ; ps aux | grep -E "chrome|uvicorn|navia_runtime"
(the dedicated base is empty, no owned process remains)
```

## 7. The production Python

NOT CHANGED by this batch: no file under `services/local-runtime/` was
touched. The Runtime full pytest was therefore NOT repeated, as the
verification plan requires.
