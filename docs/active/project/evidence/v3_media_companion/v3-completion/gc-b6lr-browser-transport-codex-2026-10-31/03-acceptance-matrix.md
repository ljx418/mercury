# GC-B6L-R Acceptance Matrix

| ID | Requirement | Required production oracle |
|---|---|---|
| LR1 | Existing Chrome owner | Windows branch calls `launchOwnedChrome`; mutation bypassing it fails |
| LR2 | Dynamic endpoint | Port zero uses `DevToolsActivePort`; fixed-port polling never receives zero |
| LR3 | Context shapes | Native runner context and control wrapper are both bound and cannot be swapped |
| LR4 | Browser scratch | Official prepare path creates a fresh Windows-local, ACL-restricted, run-bound root |
| LR5 | Preflight parity | Preflight validates the same root identity and a real fixture location before Cookie/grant |
| LR6 | Snapshot parity | Snapshot child receives the exact browser-root binding; drift/missing/reuse fails closed |
| LR7 | Stable phase codes | Startup, CDP, extension, context, mute and cleanup failures retain distinct codes |
| LR8 | Ledger migration | New writer schema is explicit; v1 history remains readable; attempt totals project exactly |
| LR9 | Cleanup | Success and every injected failure delete only the owned browser root and process tree |
| LR10 | Composition test | Real runner path reaches native `pages/newPage/on` with OS/CDP boundary doubles only |
| LR11 | Privacy | Profile, fixture, path, argv, stderr and ACL identity never enter public evidence |
| LR12 | Consolidated gate | Focused regressions and one full Stage B offline suite pass with zero external actions |
