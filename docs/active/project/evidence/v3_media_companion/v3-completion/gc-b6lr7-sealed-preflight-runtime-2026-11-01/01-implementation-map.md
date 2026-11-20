# GC-B6L-R7 Implementation Map (obligation -> production owner)

Every obligation maps to the ONE production owner that decides it and to the
case that drives it.

## P1 — the Runtime Python is a first-class sealed dependency

Owner: `scripts/stage_b_b5_3/lib/candidate_dependencies.mjs ::
resolveRuntimePython` and `resolveCandidateDependencies`.

| Case | Production oracle |
|---|---|
| the safe identity | the dependency carries `kind`, `present`, `executable` and the content digest of the RESOLVED binary; the public projection carries no path |
| the private path | the prepared object retains the resolved interpreter path and the child environment injects exactly ONE variable for it |
| an absent interpreter | the dependency is MISSING |
| a drifted interpreter | the identity comparison is DRIFTED |
| a mismatched interpreter | the resolution parity is MISMATCH |

## P2 — the snapshot preflight uses the prepared interpreter

Owner: `scripts/stage_b_b5_3/production_preflight.mjs`.

| Case | Production oracle |
|---|---|
| the resolution | the interpreter comes ONLY from the explicit prepared binding; the module never infers a virtual environment below its own root, never searches the PATH and never copies an environment into the snapshot |
| an absent binding | the Runtime is refused with `B6_PREFLIGHT_RUNTIME_INTERPRETER_MISSING` and the final receipt is written |

## P3 — one settle-once owner of the Runtime

Owner: `scripts/stage_b_b5_3/lib/preflight_runtime.mjs ::
startOwnedPreflightRuntime` and `stopOwnedPreflightRuntime`.

| Case | Production oracle |
|---|---|
| the asynchronous ENOENT | `B6_PREFLIGHT_RUNTIME_SPAWN_FAILED`; no uncaught child event may terminate the process |
| the early exit | `B6_PREFLIGHT_RUNTIME_EXITED` |
| the health timeout | `B6_PREFLIGHT_RUNTIME_HEALTH_TIMEOUT` |
| the first fact wins | the `error`, the `exit` and the health poll share ONE settle-once machine |

## P4 — every failure reaches the cleanup and the final receipt

Owner: `production_preflight.mjs` (the single exit path).

| Case | Production oracle |
|---|---|
| the authority early stop | the body is skipped, the finally still runs, the owned roots are removed and their absence is proved, the FINAL receipt is written and the exit happens once |
| the cleanup failure | the receipt is not green, the stable code is `B6_BROWSER_SCRATCH_CLEANUP_FAILED` and the cleanup failure is STRONGER than the failure that preceded it |

## P5 — the process mutations

| Case | Production oracle |
|---|---|
| an absent interpreter | a stable code, a final receipt, a non-zero exit and zero owned roots |
| a drifted interpreter | the dependency check refuses with a stable dependency code |
| the asynchronous ENOENT | the settle-once owner maps it to the stable spawn code |
| the authority early stop | the final receipt, the zero boundaries and no leaked owned root |
| the Runtime early exit | a stable code and a final receipt |
| the health timeout | a stable code and a final receipt |
| the cleanup failure | the terminal code and the retained evidence |

## P6 — the sealed-snapshot integration

Owner: the production closure, the production dependency authority and the
production preflight of the SNAPSHOT.

| Case | Production oracle |
|---|---|
| the integration | the real execution closure is materialized, the snapshot carries the product Runtime source and NOT the virtual environment, the snapshot's own production preflight runs with the REAL prepared interpreter and the real dependency object, and only the network, the Provider and the browser boundaries are doubled; the receipt is green, the preflight child is removed and the owned roots are removed |

## P7 — the existing regressions

The GC-B6L-R2 to GC-B6L-R6 focused suites and the consolidated offline
Stage B suite are re-run by the gate.
