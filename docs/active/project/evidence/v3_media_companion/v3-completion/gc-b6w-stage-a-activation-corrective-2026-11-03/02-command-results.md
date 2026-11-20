# Command Results

| Command | Result | Exit |
| --- | --- | ---: |
| focused GC-B6W Node test | 12 passed, 0 failed | 0 |
| first consolidated offline gate before self-review | 984 passed, 0 failed | 0 |
| final consolidated offline gate after enabled-state hardening | 987 passed, 0 failed | 0 |
| `python3 scripts/verify_v3_execution_control.py` | execution control valid | 0 |
| `python3 scripts/verify_v3_stage_packet.py` | Stage B packet valid | 0 |
| execution-control verifier tests | 12 passed | 0 |
| `git diff --check` | no whitespace errors | 0 |

Production Python was not changed, so the Runtime pytest suite was not
repeated. The final consolidated Node gate is the authoritative GC-B6W gate;
the 984-case run is retained as an intermediate result only.
