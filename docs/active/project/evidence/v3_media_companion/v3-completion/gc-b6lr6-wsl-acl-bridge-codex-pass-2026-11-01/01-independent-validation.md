# Independent Validation

- R6 focused suite, including the real-host production ACL canary: `14/14`.
- Consolidated Stage B offline suite reported by the implementation gate:
  `855/855`, exit 0.
- Execution-control and Stage-packet verifiers: exit 0.
- Execution-control and Stage-packet regression tests: `20/20`.
- Implementation evidence manifest: `8/8`.
- R6 Codex checkpoint manifest: verified after final generation.
- Dedicated browser-scratch base contains no R6 canary child after validation.
- Authorization receipt remains `issued_unconsumed`, candidate run id `null`.

Codex also inspected the production bridge owner and confirmed that the target
is not interpolated into PowerShell source and that existing unrelated WSLENV
entries are retained.
