# GC-B6N Codex decision

**Decision:** the consumed GC-B6N run is accepted as an honest machine-negative NO-GO. It is not accepted as a product-quality measurement and does not pass B-6.

**Coordinate:** `V3 / V3-5.10 / Stage B / B-6 / GC-B6N NO-GO -> GC-B6O offline closure corrective`.

The run-bound authorization `authorization-stageb-20261101T094853Z` was consumed by run `gc-b6b-20261101T095027Z` and cannot be reused. The exact machine result is `0 complete / 0 limited / 2 blocked / 4 failed`; no blind review or sentinel was permitted or performed.

## Findings

### Major 1: runtime-loaded frozen contract omitted from sealed execution closure

`scripts/stage_b_b5_3/lib/v21_artifact.mjs` loads the frozen V2.1 schema by a path derived from its own module root. The closure resolver follows code imports and explicit closure declarations, but the schema was absent from `EXECUTION_CLOSURE_FILES`. The snapshot therefore contained the validator but not the contract bytes it requires. Four rows failed after Stage A readiness for this deterministic harness reason.

This is a closure-authority defect, not evidence that the four product outputs failed V2.1 validation. Their pre-failure quality observations remain observations only and cannot promote the failed row dispositions.

### Minor 1: terminal classification is not causal

The four rows retain a browser-plane terminal failure code even though the durable cause is a missing harness contract file. GC-B6O must preserve stable fail-closed classification for closure/probe failures so public evidence reports the causal harness boundary without leaking paths or exception text.

## Next gate

GC-B6O is an offline-only acceptance-harness corrective. It requires no new visible authorization and may not invoke `prepare_candidate.mjs`, the sequencer, the runner, Chrome, Runtime media work, Cookie access, Provider calls, downloads, BVID execution, blind review, or sentinel.

Success returns to a Codex checkpoint. A future visible candidate still requires a new run-bound child authorization and fresh roots.
