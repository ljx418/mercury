# Command Results

| Command | Result | Exit |
|---|---:|---:|
| focused GC-B6U test | 11 passed | 0 |
| directly affected public-evidence and authority tests | 46 passed | 0 |
| runner static check plus authority tests | 15 passed | 0 |
| consolidated Stage B offline suite | 974 passed, 0 failed | 0 |
| execution-control verifier | 13 roadmap items, current Stage B/B-6 | 0 |
| Stage packet verifier | 3 workpacks | 0 |
| execution-control and packet verifier tests | 20 passed | 0 |
| `git diff --check` | no diagnostics | 0 |

The first consolidated run exposed one undefined identifier and was correctly
non-positive. After the explicit import fix, a second full run passed 973/973.
Independent Codex review then found that candidate-lock exact validation had
not yet admitted the new authority. Candidate-lock v3 and its production
publisher regression were added, and the final full run passed 974/974. Only
the final run is the checkpoint gate.

Production Python was not changed by GC-B6U, so no additional Runtime pytest
run was required by this batch.
