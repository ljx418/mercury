# GC-B6L-R8 Mutation Receipts

Batch: `GC-B6L-R8 OFFLINE CORRECTIVE`
Date: 2026-11-01

Every receipt is a REAL mutation of a REAL input, driven against the
PRODUCTION owner.

## A. The environment identity

| Item | Value |
|---|---|
| Owner | `lib/candidate_dependencies.mjs :: runtimePythonEnvironmentIdentity` |
| Mutation | none: the prepared interpreter is asked for its own environment |
| Observed | the interpreter reports its implementation (`cpython`), its version (`3.12.3`), 69 installed distributions and no absent required distribution. The published identity carries the binary digest, the implementation, the version, the count and the digest: no path, no package location, no environment variable and no command output |
| Case | `R8.1: the Runtime identity binds the binary, the implementation and the distributions` |

## B. The determinism

| Item | Value |
|---|---|
| Owner | the same |
| Mutation | none: the object is resolved twice |
| Observed | the two identities are EQUAL and the drift comparison of the two resolutions is clean |
| Case | `R8.1: the environment identity is DETERMINISTIC` |

## C. The parity

| Item | Value |
|---|---|
| Owner | `candidateDependencyDefects` |
| Mutation | none: the prepared object and an independent child resolution |
| Observed | the parity holds and the environment digest is the same on both sides |
| Case | `R8.2: the prepared and the child side recompute the SAME identity` |

## D. The environment drift with an unchanged binary

| Item | Value |
|---|---|
| Owner | `candidateDependencyDefects` |
| Mutation | the binary digest is UNCHANGED and only the distribution digest and the count move |
| Observed | the parity refuses with `B6_DEPENDENCY_INPUT_DRIFTED`: a stable binary with drifted site packages can no longer pass |
| Case | `R8.5: an UNCHANGED binary with a CHANGED environment identity is rejected` |

## E. The missing package and the invocation failure

| Item | Value |
|---|---|
| Owner | `candidateDependencyDefects` |
| Mutation | a required distribution is absent; the environment probe returns nothing |
| Observed | `B6_DEPENDENCY_INPUT_MISSING` and `B6_DEPENDENCY_ENV_INCOMPLETE`: two existing stable codes, and the dependency parity runs BEFORE the authorization is consumed |
| Case | `R8.2: a missing required distribution and an invocation failure are stable refusals` |

## F. The real Runtime

| Item | Value |
|---|---|
| Owner | the production closure, the production dependency authority and the SNAPSHOT's own production preflight |
| Mutation | none: the real closure is materialized and the real prepared interpreter is bound. `NAVIA_B5_TEST_NO_RUNTIME` is NOT set |
| Observed | the boundary `runtimeSpawn` is entered EXACTLY once, the local Runtime really becomes healthy, issues a companion session, reports its four local dependencies with matching digests and answers the local Provider-metadata route; every external-action counter is zero; the Runtime process is gone, its port is free, the preflight root is removed and the browser scratch child is removed. The receipt is in `04-real-runtime-snapshot-receipt.json` |
| Case | `R8.3: the SEALED snapshot preflight starts the REAL local Runtime with the prepared interpreter` |
