# GC-B6L-R6 Acceptance Plan

| ID | Required proof |
|---|---|
| B1 | ACL apply and inspect use one explicit WSL-to-Windows argument bridge owner |
| B2 | The bridge works when ambient `WSLENV` is absent and preserves unrelated existing entries when present |
| B3 | No path is interpolated into PowerShell source or logged; canonical Windows path validation remains fail-closed |
| B4 | A real-host canary creates only an owned temporary scratch tree, applies and re-reads the production ACL, validates exact facts and deletes the tree |
| B5 | Bridge/apply/inspect failure remains transactional and leaves no owned scratch root |
| B6 | Existing R2-R5 suites and one consolidated offline Stage B suite remain green |

The corrective may invoke PowerShell only against its explicitly owned temporary
canary directory. It may not launch Chrome, read Cookie content, start Runtime,
call Providers, execute BVIDs, consume authorization or rerun the candidate.
