# Validation

| Check | Result | Exit |
|---|---:|---:|
| `python3 scripts/verify_v3_execution_control.py` | 13 roadmap items; exactly one current item | 0 |
| `python3 scripts/test_verify_v3_execution_control.py` | 6/6 | 0 |
| Python compile for validator and tests | passed | 0 |
| JSON parse | passed | 0 |
| Changed-file `git diff --check` | clean | 0 |

Negative tests reject:

- removal of explicit authorization from the external gate;
- two current roadmap items;
- an unknown dependency;
- removal of a mandatory stop;
- a missing authority file.

External action count: Chrome 0, Cookie access 0, Runtime media task 0,
Provider 0, download 0, private media 0, real BVID 0, blind review 0, human
signoff 0, authorization consumption 0.
