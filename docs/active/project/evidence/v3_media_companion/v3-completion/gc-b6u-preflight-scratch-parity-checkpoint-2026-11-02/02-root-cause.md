# Root Cause and Corrective Boundary

## Deterministic Reproduction

The official preparation owner classifies browser transport from
`environment.NAVIA_BROWSER_EXECUTABLE`. With that value absent, preparation
classifies the host as the Linux Playwright transport and deliberately returns
no browser-scratch batch.

The snapshot production preflight then evaluates scratch authority
unconditionally. It receives no batch binding and stops with
`B6_BROWSER_SCRATCH_MISSING` before all eight guarded boundaries.

The same official flow therefore has two different answers to whether scratch
is required. This is an acceptance-harness composition defect. It does not
measure Stage A, product quality, capture closure, Provider behavior or review
quality.

## GC-B6U Scope

The next offline corrective must establish one launch-plan and scratch
requirement authority shared by preparation, preflight and every source child.
It must:

1. Resolve the selected browser transport once from a supported product owner.
2. Bind the redacted launch identity into the prepared candidate object.
3. Create a scratch batch exactly when that identity requires Windows CDP.
4. Make preflight compare its effective transport with the prepared identity
   before scratch evaluation.
5. Refuse missing, substituted or drifted browser identity before authorization,
   Cookie access, Runtime or Chrome.
6. Add process-level positive controls for both Linux Playwright and Windows CDP
   and the exact cross-transport mismatch reproduced here.

No threshold, registry, schema, review rule, retry budget or product behavior
may change in GC-B6U.
