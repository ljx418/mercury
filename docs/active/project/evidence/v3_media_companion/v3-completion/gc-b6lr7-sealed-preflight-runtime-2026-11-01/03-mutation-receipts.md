# GC-B6L-R7 Mutation Receipts

Batch: `GC-B6L-R7 OFFLINE CORRECTIVE`
Date: 2026-11-01

Every receipt is a REAL mutation of a REAL input, driven against the
PRODUCTION owner.

## A. The dependency authority

| Item | Value |
|---|---|
| Owner | `lib/candidate_dependencies.mjs :: resolveRuntimePython` and `resolveCandidateDependencies` |
| Mutation | none: the object is resolved from the original tool root |
| Observed | the dependency carries the safe identity (`kind`, `present`, `executable`, the content digest of the resolved binary), the private form retains the path, and the child environment injects exactly ONE variable for it |
| Case | `R7.1: the Runtime Python is a dependency with a SAFE identity and a private binding` |

## B. The absent, the drifted and the mismatched interpreter

| Item | Value |
|---|---|
| Owner | `candidateDependencyDefects` |
| Mutation | the interpreter is absent, its content digest changes, its resolved path changes |
| Observed | three distinct stable refusals: `B6_DEPENDENCY_INPUT_MISSING`, `B6_DEPENDENCY_INPUT_DRIFTED` and `B6_DEPENDENCY_INPUT_MISMATCH` |
| Case | `R7.1: an absent, a drifted and a mismatched interpreter are stable refusals` |

## C. The snapshot-local interpreter guess

| Item | Value |
|---|---|
| Owner | `production_preflight.mjs` |
| Mutation | none: the production source is inspected |
| Observed | the interpreter comes from the explicit prepared binding only; the module carries no `.venv/bin/python` inference and no PATH search |
| Case | `R7.2: the preflight NEVER infers a snapshot-local interpreter` |

## D. The absent prepared interpreter

| Item | Value |
|---|---|
| Owner | `production_preflight.mjs` and `lib/preflight_runtime.mjs` |
| Mutation | the prepared interpreter variable is empty |
| Observed | the Runtime boundary is entered, the refusal is `B6_PREFLIGHT_RUNTIME_INTERPRETER_MISSING`, the final receipt is written and the exit is non-zero; the browser and the authorization boundaries stay at zero |
| Case | `R7.2: an ABSENT prepared interpreter refuses the Runtime and writes a final receipt` |

## E. The settle-once owner

| Item | Value |
|---|---|
| Owner | `lib/preflight_runtime.mjs :: startOwnedPreflightRuntime` |
| Mutation | the command does not exist, the command exits immediately, the command never answers |
| Observed | three stable codes: `B6_PREFLIGHT_RUNTIME_SPAWN_FAILED`, `B6_PREFLIGHT_RUNTIME_EXITED` and `B6_PREFLIGHT_RUNTIME_HEALTH_TIMEOUT`. Every code is part of the publishable vocabulary |
| Case | `R7.3: the settle-once owner maps ENOENT, the early exit and the timeout to stable codes` |

## F. The authority early stop

| Item | Value |
|---|---|
| Owner | `production_preflight.mjs` |
| Mutation | the batch marker names another run |
| Observed | the receipt is the FINAL one with the phase `scratch-authority`, the failed check is only `chrome.browserScratchAuthority`, EVERY boundary counter is zero, the preflight leaks no owned root and the exit is non-zero |
| Case | `R7.4: the authority early stop reaches the cleanup, writes the FINAL receipt and leaves NO owned root` |

## G. The cleanup failure

| Item | Value |
|---|---|
| Owner | `production_preflight.mjs` |
| Mutation | the owned removal of the preflight child fails |
| Observed | the receipt is not green, the failed check is `chrome.browserScratchCleanup`, the stable code is `B6_BROWSER_SCRATCH_CLEANUP_FAILED` and the retained evidence carries `bound:true`, `removed:false` and `cleanupOk:false` |
| Case | `R7.5: a cleanup failure is TERMINAL and stronger than the preceding failure` |

## H. The Runtime early exit and the health timeout

| Item | Value |
|---|---|
| Owner | `lib/preflight_runtime.mjs` and `production_preflight.mjs` |
| Mutation | the prepared interpreter exits immediately, then the prepared interpreter never answers |
| Observed | a stable Runtime code, the failed check `runtime.healthy` and the FINAL receipt in both cases; no uncaught child event terminates the preflight |
| Case | `R7.5: ...` |

## I. The sealed-snapshot integration

| Item | Value |
|---|---|
| Owner | the production closure, the production dependency authority and the SNAPSHOT's own production preflight |
| Mutation | none: the real closure is materialized and the real prepared interpreter is bound |
| Observed | the snapshot carries the product Runtime source and NOT the virtual environment; the snapshot's preflight writes a GREEN receipt, the preflight child is removed with its absence proved and the owned roots are removed. The receipt is in `04-sealed-snapshot-receipt.json` |
| Case | `R7.6: the SEALED snapshot preflight runs with the REAL prepared interpreter` |
