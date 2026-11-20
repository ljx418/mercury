# Command Results

| Command | Result | Exit |
| --- | --- | ---: |
| `python3 scripts/verify_v3_execution_control.py` | execution control valid before the run | 0 |
| `python3 scripts/verify_v3_stage_packet.py` | Stage B packet valid before the run | 0 |
| `node scripts/stage_b_b5_3/test/run_offline_suite.mjs` | 975 passed, 0 failed | 0 |
| official `prepare_candidate.mjs` invocation | prepared and preflight green; sequencer machine-negative | 1 |
| deterministic public publisher | 8 payloads, scan 0/0/0, manifest verified | 0 |
| public `sha256sum -c PAYLOAD_MANIFEST.sha256` | 8 of 8 payloads OK | 0 |

The candidate entrypoint was invoked exactly once. Its nonzero exit is the
expected machine-negative branch, not a command crash.
