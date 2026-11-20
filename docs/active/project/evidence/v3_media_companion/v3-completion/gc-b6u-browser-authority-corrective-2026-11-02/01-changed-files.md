# Changed Files And Owners

## Production owners

- `lib/browser_launch.mjs` owns resolution, exact validation, child parity and
  privacy-safe projection of the browser transport authority.
- `lib/candidate_prepare.mjs` seals the authority before snapshot/scratch work,
  creates scratch only when required, injects the authority and binds it into
  candidate-lock v3.
- `lib/candidate_flow.mjs` injects conditional preflight scratch and validates
  the transport-dependent receipt shape.
- `production_preflight.mjs` verifies the prepared authority before scratch and
  before every guarded prerequisite boundary.
- `run_one_bvid.mjs` verifies the same authority before grant, Cookie, Runtime
  and browser work and enforces exact scratch-presence parity.
- `lib/public_evidence.mjs` validates candidate-lock v3 and its privacy-safe
  authority before deterministic publication.
- `prepare_candidate.mjs` passes the authority into the generated lock.

## Test and fixture owners

- `test/b6u_browser_authority.node-test.mjs` contains 11 focused pure,
  process-level and publisher-composition cases.
- Existing browser scratch, signal, runner, sealed-Runtime and public-evidence
  fixtures were upgraded to carry the explicit authority. The signal test now
  uses a readiness handshake instead of a fixed sleep.

## Final SHA-256

```text
96b512052eaa98c2785e8750b97cb058be3570fc9b07ec603b5d2a02d0e8888f  lib/browser_launch.mjs
ba9693468455900d43b67249449fe9989f84e9aaa4613a0bc765e04efd994d30  lib/candidate_prepare.mjs
c905a15f8e7f7a1980ce70dd4bb110308f122bfbf8d5e0e98366d5542c6b6142  lib/candidate_flow.mjs
1987972e422f926f81049afa781974f2b8840e9d73fb159a638733fadedd1b9d  lib/public_evidence.mjs
24198f6ecdb2646dd5d712710afa4a37fbbb19ab9b53042ba79828f413613fd5  prepare_candidate.mjs
34dad33fbc84050c5019053404e18ae797e2c83ba1cbd17bcce6dcda6de9f990  production_preflight.mjs
356624747b1ea50a064732e3ce45f67cbbf661a754efa675600374cac3623068  run_one_bvid.mjs
b7d73374d113f8b726459235afd7ab6cebdb49cf51df39e9543faf953ba344d0  test/b6u_browser_authority.node-test.mjs
```

Paths in this table are relative to `scripts/stage_b_b5_3/`.
