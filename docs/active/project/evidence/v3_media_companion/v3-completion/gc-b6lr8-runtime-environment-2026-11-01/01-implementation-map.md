# GC-B6L-R8 Implementation Map (obligation -> production owner)

Every obligation maps to the ONE production owner that decides it and to the
case that drives it.

## E1 — the Runtime dependency identity binds the environment

Owner: `scripts/stage_b_b5_3/lib/candidate_dependencies.mjs ::
runtimePythonEnvironmentIdentity` and `runtimePythonIdentity`.

| Case | Production oracle |
|---|---|
| the identity | it carries the binary digest, the Python implementation and version, the distribution count and the digest of the normalized, sorted distribution set, and the number of absent required distributions |
| the safety | the public projection carries no path, no package location, no environment variable and no command output |
| the determinism | two independent resolutions of the SAME interpreter produce the SAME identity |

## E2 — the prepared and the child side recompute the identity

Owner: `candidate_dependencies.mjs :: candidateDependencyDefects` and
`verifyCandidateDependencies`.

| Case | Production oracle |
|---|---|
| the parity | the preparation and the child recompute the identity and a clean comparison passes |
| a missing required package | `B6_DEPENDENCY_INPUT_MISSING` |
| an invocation failure | `B6_DEPENDENCY_ENV_INCOMPLETE` |
| the order | the dependency parity is checked BEFORE the authorization is consumed |

## E3 / E4 — the real sealed-snapshot integration

Owner: the production closure, the production dependency authority and the
production preflight of the SNAPSHOT.

| Case | Production oracle |
|---|---|
| the real Runtime | `NAVIA_B5_TEST_NO_RUNTIME` is NOT set; the boundary `runtimeSpawn` is entered EXACTLY once and the local Runtime really starts with the prepared interpreter |
| the local routes | the health, the session, the local dependency and the local Provider-metadata route checks are green |
| the zero actions | every external-action counter is zero |
| the cleanup | the Runtime process is gone, the Runtime port is free, the preflight root is removed and the browser scratch child is removed |

## E5 — an unchanged binary with a changed environment is rejected

| Case | Production oracle |
|---|---|
| the environment drift | the binary digest is unchanged and only the distribution identity moves: the parity refuses with `B6_DEPENDENCY_INPUT_DRIFTED` |

## E6 — the existing regressions

The GC-B6L-R2 to GC-B6L-R7 focused suites and the consolidated offline
Stage B suite are re-run by the gate.
