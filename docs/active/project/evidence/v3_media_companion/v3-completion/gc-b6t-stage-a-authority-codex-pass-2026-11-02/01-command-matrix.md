# GC-B6T Final Verification Matrix

| Gate | Result |
|---|---|
| extension typecheck | exit 0 |
| extension `build:e2e` | exit 0; WXT production build completed |
| focused production composition | 23/23 |
| Stage A harness sanitizer | 11/11 |
| Node journal parity | 11/11 |
| Python journal parity | 12/12 |
| affected Node matrix | 255/255 |
| dependency parity | 21/21 |
| Runtime full suite | 1351 passed, 3 skipped |
| consolidated Stage B offline suite | 963/963, exit 0 |
| execution-control validator | exit 0 |
| Stage B packet validator | exit 0 |

One earlier consolidated run raced with a production-file edit and honestly
failed the sealed closure check at `962/963`. The targeted dependency test then
passed `21/21`, and the complete gate was rerun on the settled tree and passed
`963/963`.

The forced full extension run under non-default `vmThreads` is not claimed as
green: 78 files / 678 tests passed and 9 files / 48 tests failed because old
tests depend on shared `crypto`, `location` and `window` globals under their
default pool. A subsequent default `npm test` attempt loaded no tests and was
interrupted after hanging. These are recorded as residual test-infrastructure
limits, not hidden or promoted to passes.

No candidate entrypoint, Cookie read, visible Chrome, media task, Provider
request, download, real BVID, blind review, sentinel or authorization
consumption occurred in this checkpoint.
