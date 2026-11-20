# GC-B6L-R4 Acceptance Plan

| ID | Required proof |
|---|---|
| C1 | Scratch authority failure exits production preflight before dependency probe, metadata, Cookie resolution, Runtime creation or fixture write |
| C2 | ACL applier and validator share one per-path policy for batch, every child, profile and extension; real returned inheritance semantics match expectation |
| C3 | ACL creation is transactional: any per-path apply/reinspection failure removes the whole batch |
| C4 | Lifecycle transition validates exact state object, run, registry, child kind and current state; only declared→closing→consumed is legal |
| C5 | Preflight child uses the same lifecycle transition and cannot be recreated/rebound after successful or failed closeout |
| C6 | State updates are settle-once/atomic and concurrent or repeated transition attempts cannot both succeed |
| C7 | UTC parser accepts only canonical `YYYY-MM-DDTHH:mm:ss.sssZ`, round-trips exactly and rejects calendar rollovers |
| C8 | Batch declarations are compared with the exact frozen seven declarations and corresponding child markers |
| C9 | Process mutations assert zero dependency probe, metadata request, Cookie read, Runtime start and fixture write after authority failure |
| C10 | R2/R3 shape, preflight cleanup, ChildProcess, CDP and six-source isolation regressions remain green |

