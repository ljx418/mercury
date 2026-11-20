# GC-B6L-R5 Codex Validation

## Independent reproductions

The four previously accepted child-marker mutations now fail with
`B6_BROWSER_SCRATCH_MARKER_INVALID`:

```text
runId false
registry false
childId false
extra false
```

The identity-free lifecycle mutation now fails with
`B6_BROWSER_SCRATCH_MISSING`, and the state bytes remain unchanged.

## Commands

| Command | Result |
|---|---|
| `node --test scripts/stage_b_b5_3/test/b6lr5_scratch_identity.node-test.mjs` | 7/7, exit 0 |
| Consolidated offline suite observed from the ClaudeCode run | 841/841, exit 0 |
| `python3 scripts/verify_v3_execution_control.py` | exit 0 |
| `python3 scripts/verify_v3_stage_packet.py` | exit 0 |
| `python3 -m pytest scripts/test_verify_v3_execution_control.py -q` | 10 passed, exit 0 |
| R5 implementation manifest | 8/8 OK |
| `git diff --check` | exit 0 |

The checkpoint launched no Chrome, visible window, Runtime media task,
Provider call, download, Cookie read/injection, real BVID, review or sentinel.
