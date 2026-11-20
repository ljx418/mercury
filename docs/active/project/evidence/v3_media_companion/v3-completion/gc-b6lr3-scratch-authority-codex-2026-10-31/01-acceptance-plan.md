# GC-B6L-R3 Acceptance Plan

| ID | Required proof |
|---|---|
| A1 | Child root, marker, profile and extension are exact expected filesystem types; unknown entries fail before fixture creation |
| A2 | Profile/extension Windows ACL and reparse state are independently inspected, not inferred from the child root |
| A3 | ACL equals the applied set: current user plus SYSTEM, unique, no deny/unexpected ACE, exact owner and inheritance/protection facts |
| A4 | Batch and child markers have exact key sets, valid bounded timestamps, exact run/registry/kind/order/BVID and one-use lifecycle state |
| A5 | Production preflight receives expected run/registry and refuses marker mutations before other local preflight work |
| A6 | Preflight-child cleanup failure makes receipt `passed:false`, official flow non-zero and retains stable cleanup evidence |
| A7 | Receipt validator independently requires a bound and successfully removed preflight child |
| A8 | Sequencer ChildProcess `error`, `exit`, signal and timeout have one settle-once owner; every path closes the batch |
| A9 | Official entrypoint process tests drive production prepare/preflight/launch composition, not only injected substitutes/static scans |
| A10 | Existing six-child isolation, CDP transport, native/control context, accounting and terminal source cleanup remain green |

All mutations must assert zero authorization consumption and zero Cookie, Chrome,
Runtime, Provider, download, media-task, review and sentinel actions.

