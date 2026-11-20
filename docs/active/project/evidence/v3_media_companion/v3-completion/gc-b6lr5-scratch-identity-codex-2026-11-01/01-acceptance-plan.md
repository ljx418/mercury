# GC-B6L-R5 Acceptance Plan

| ID | Required proof |
|---|---|
| I1 | Every child marker is validated with the exact child-marker key set and exact batch/declaration run, registry, kind, child id, order, BVID and timestamp |
| I2 | Missing, extra or substituted child-marker identity fields make `validateBatchMarker()` non-positive |
| I3 | Lifecycle transition APIs require non-empty run and registry identities and compare them unconditionally before mutation |
| I4 | Missing, null, wrong or substituted transition identities leave the state bytes unchanged |
| I5 | Production preflight and source closeout still complete declared to closing to consumed with the exact identity |
| I6 | R2-R4 focused regressions and one consolidated offline Stage B suite remain green |

No public contract, schema, threshold, registry, review protocol or visible-run
scope may change.
