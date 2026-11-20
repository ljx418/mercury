# Tests And Exit Codes

| Command | Result | Exit |
|---|---:|---:|
| `python3 scripts/verify_v3_execution_control.py` | 13 roadmap items; current Stage B/B-6 | 0 |
| `python3 scripts/verify_v3_stage_packet.py` | 3 ordered workpacks; authorization blocked | 0 |
| packet manifest verification in packet directory | 9/9 payloads OK | 0 |
| `python3 -m pytest scripts/tests/test_verify_v3_stage_packet.py -q` | 8 passed | 0 |
| `node scripts/stage_b_b5_3/test/run_offline_suite.mjs` | 718 passed; 0 failed | 0 |
| `git diff --check` | no whitespace error | 0 |

The packet mutation tests reject manifest drift, a ready-without-authorization
state, retry budget, review after machine-negative, direct sequencer entry,
ClaudeCode self-review and placeholder commands.

External actions: Chrome 0, Runtime 0, Cookie read/injection 0, Provider 0,
download/import 0, real BVID 0, review 0, sentinel 0, authorization consumption
0.
