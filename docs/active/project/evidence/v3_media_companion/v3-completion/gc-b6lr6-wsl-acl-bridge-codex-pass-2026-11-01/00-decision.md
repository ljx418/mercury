# GC-B6L-R6 Codex Decision

## Verdict

`GC-B6L-R6 CODEX CORRECTIVE PASS`

The production WSL-to-Windows ACL bridge now explicitly declares its target in
`WSLENV`; both ACL apply and inspect use that owner. Codex independently reran
the real-host production canary and confirmed exact ACL facts and exact cleanup.

No candidate entrypoint, Cookie, Chrome, Runtime, Provider, media source,
review, sentinel or authorization consumption occurred. The existing Stage B
authorization remains unconsumed and may return to its one-shot sealed
candidate gate.

Public contract change: **none**.
