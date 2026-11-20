# Verification

- R8 focused suite independently rerun: `9/9`, exit `0`.
- Consolidated Stage B offline suite: `875/875`, exit `0`.
- Real sealed-snapshot receipt: `runtimeSpawn=1`, receipt passed, seven local
  Runtime route checks green, all external-action counters zero.
- R8 evidence manifest: all eight payloads verified.
- Execution-control and Stage-packet verifiers: exit `0`.
- Scratch base empty, port `17861` free, no owned Runtime or harness process.
- `git diff --check`: exit `0`.

Reviewed production properties:

1. Runtime environment identity is exact-shape and path-free in the public
   projection.
2. Full normalized distribution identity is hashed; it is not reduced to the
   two required-package checks.
3. Prepared and child identities are compared before authorization use.
4. The real integration contains no `NAVIA_B5_TEST_NO_RUNTIME` override.
5. Runtime spawn and local routes are production paths; only public metadata
   and the Windows ACL boundary are doubled.
6. Candidate entrypoints were not invoked and authorization was not consumed.

