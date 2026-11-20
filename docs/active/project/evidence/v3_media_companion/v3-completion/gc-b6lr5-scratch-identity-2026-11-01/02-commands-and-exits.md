# GC-B6L-R5 Commands And Exits

Batch: `GC-B6L-R5 OFFLINE CORRECTIVE`
Date: 2026-11-01

Every command of this batch, with its exit code. No command in this list
launched a browser, opened a visible window, read or injected a Cookie,
started a Runtime, called a Provider, requested the public metadata
endpoint, downloaded media, imported media, executed a real BVID, performed a
blind review, produced a sentinel or consumed or created an authorization.

## 1. The new GC-B6L-R5 focused tests

```text
$ cd scripts/stage_b_b5_3
$ env -u NAVIA_B6_PRIVATE_ROOT -u NAVIA_B5_AUTHORIZATION_ID \
      -u NAVIA_B5_STAGE_ROOT -u NAVIA_BILIBILI_COOKIE_FILE \
      -u NAVIA_CHROME_MUTE_AUDIO -u NAVIA_BROWSER_EXECUTABLE -u NAVIA_ASR_ROOT \
      node --test --test-concurrency=1 test/b6lr5_scratch_identity.node-test.mjs
# tests 7
# pass 7
# fail 0
exit 0
```

## 2. Every directly affected scratch, preflight, prepare, runner, sequencer, ledger and finalizer suite

```text
$ cd scripts/stage_b_b5_3
$ env -u NAVIA_B6_PRIVATE_ROOT -u NAVIA_B5_AUTHORIZATION_ID \
      -u NAVIA_B5_STAGE_ROOT -u NAVIA_BILIBILI_COOKIE_FILE \
      -u NAVIA_CHROME_MUTE_AUDIO -u NAVIA_BROWSER_EXECUTABLE -u NAVIA_ASR_ROOT \
      node --test --test-concurrency=1 \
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
# tests 247
# pass 247
# fail 0
exit 0
```

The GC-B6L-R2 (37), GC-B6L-R3 (26) and GC-B6L-R4 (21) focused suites are
part of that set: the existing regressions stay green.

## 3. The V3 execution-control verifier and its control tests

```text
$ python3 scripts/verify_v3_execution_control.py
V3 execution control OK: 13 roadmap items, current=Stage B/B-6 semantic review
exit 0

$ python3 -m pytest scripts/test_verify_v3_execution_control.py -q
10 passed
exit 0
```

## 4. The V3 stage-packet verifier

```text
$ python3 scripts/verify_v3_stage_packet.py
V3 stage packet OK: 3 workpacks, status=blocked_until_explicit_authorization
exit 0
```

## 5. The COMPLETE Stage B offline suite (once, the consolidated gate)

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
# tests 841
# pass 841
# fail 0
OFFLINE SUITE PASSED
exit 0
```

The 841 cases are the 834 of the GC-B6L-R4 state plus the 7 net new cases of
this corrective. The environment MUST be clean: an inherited
`NAVIA_BROWSER_EXECUTABLE` would make the preparation resolve a Windows
executable and create a real batch, an inherited `NAVIA_B6_BROWSER_SCRATCH`
would bind a batch that is not this run's, and an inherited
`NAVIA_B6_REQUIRE_SNAPSHOT` would make every runner demand a sealed snapshot.

## 6. The whitespace gate

```text
$ git diff --check
exit 0
```

## 7. The secret / path / raw-media scan

```text
$ node <the production detectors over the six changed files and the payloads>
evidence secret hits: 0
evidence absolute path hits: 0
evidence raw media payload hits: 0
changed secret hits: 0
changed raw media payload hits: 0
```

The path shapes in the CHANGED files are the SECRET DETECTOR's own pattern
prefixes, the frozen route classes, the pre-existing product configuration
and the SYNTHETIC paths of the refusal cases: the frozen vocabulary and the
deliberate refusal inputs, never a private path. They are itemised per file
in `05-privacy-scan.json`.

## 8. The process and root cleanup audit

```text
$ ls -A .navia/owned-browser-scratch ; ps aux | grep -E "chrome|uvicorn|run_one_bvid|sequencer"
(the dedicated base is empty, no owned process remains)
```

## 9. The production Python

NOT CHANGED by this batch: no file under `services/local-runtime/` was
touched. The Runtime full pytest was therefore NOT repeated, as the
verification plan requires.
