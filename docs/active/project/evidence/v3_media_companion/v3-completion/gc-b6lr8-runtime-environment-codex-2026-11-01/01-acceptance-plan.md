# GC-B6L-R8 Acceptance Plan

| ID | Required proof |
|---|---|
| E1 | Runtime dependency identity binds binary, Python version/implementation and deterministic installed distribution identity |
| E2 | Prepared and child-side dependency checks recompute that identity and reject package/environment drift before authorization |
| E3 | Sealed-snapshot integration removes `TEST_NO_RUNTIME`, enters `runtimeSpawn` exactly once and starts the real local Runtime with the prepared interpreter |
| E4 | Integration proves health/session/dependency/provider-local routes and then exact Runtime/scratch/root cleanup, with zero media/Provider calls |
| E5 | A mutation that keeps the interpreter binary but changes the environment identity is rejected |
| E6 | R2-R7 focused regressions and the consolidated Stage B suite remain green |

Local isolated Runtime startup is permitted. Chrome, Cookie content, media,
external Provider calls, candidate entrypoints and authorization consumption
remain prohibited.
