# GC-B6O — Runtime-Loaded Contract Closure Corrective (implementation evidence)

## Status and coordinate

- **Status**: implementation complete, OFFLINE ONLY, awaiting the Codex checkpoint.
- **Coordinate**: `V3 / V3-5.10 / Stage B / B-6 / GC-B6O runtime-loaded contract closure corrective`.
- **Stop reason**: `GC-B6O OFFLINE CORRECTIVE PASS AWAITING CODEX CHECKPOINT`.

## The Codex checkpoint on the first submission: NO-GO

The first submission of this package was returned **NO-GO** with **two Major
false-green closures** in `lib/public_evidence.mjs`, both reproduced from the
production code:

1. `validateCandidateLock` accepted `executionClosure.contractProbe === null`,
   because it validated the probe only when it was not null: a lock could
   therefore omit the proof that the snapshot loaded its own frozen contract.
2. `contractInputDefects` accepted an EMPTY identity set and an ARBITRARY
   unknown key set, because it checked only the per-entry shape and never the
   mandatory owner key set; it also never bound the contract identities of a
   machine row to the identities of the candidate lock.

The corrective below closes both, narrowly, and the mutation matrix proves
each refusal. Nothing else of the first submission changed.
- **Entry point of the batch**: none. The candidate entrypoint
  (`scripts/stage_b_b5_3/prepare_candidate.mjs`), the sequencer and the runner
  were NOT invoked as a visible action. The only process-level executions are
  the offline test fixtures and the offline suite.
- **Prior coordinate**: `GC-B6N machine-negative NO-GO` (run
  `gc-b6b-20261101T095027Z`, authorization `authorization-stageb-20261101T094853Z`,
  consumed). The GC-B6N run and its evidence are immutable and were not
  re-run or reinterpreted.

## What the batch fixes

`v21_artifact.mjs` derives the frozen V2.1 contract path from its own module
root and loads it with `readFileSync`. The import-graph closure therefore
sealed the validator but not the contract bytes it reads, and four GC-B6N rows
failed after Stage A readiness with `ENOENT` on the frozen schema.

GC-B6O closes the whole chain in one offline corrective:

1. **O1** — ONE canonical repository-relative owner of the contract path
   (`V21_SCHEMA_RELATIVE` in `v21_artifact.mjs`); the closure consumes that
   exported value, so the path literal exists in exactly one module.
2. **O2** — the roots, the contract files and the tool bindings are EXACT-SHAPE
   declarations, and every declared contract file must be represented exactly
   once in the manifest files with a digest and a byte count. A caller-supplied
   manifest may not weaken the owner constants.
3. **O3** — the source verification detects a missing or drifted schema, the
   materialization copies the declared bytes, and the snapshot verification
   rejects missing, drifted, relocated, symlinked and extra contract bytes.
   The tool-binding exception and the post-source/closeout latch are unchanged.
4. **O4** — ONE production owner launches a fresh local Node child FROM the
   sealed snapshot, imports the snapshot copy of the validator and invokes the
   real frozen-schema load and keyword-support path. It runs in the official
   preparation flow after the materialization and the byte verification and
   BEFORE the authorization marker, the Cookie, the browser scratch, the
   preflight, the Chrome, the Runtime, the download and the Provider.
5. **O5** — the focused matrix drives the production owners against real
   mutations (missing, drift, relocation, symlink, extra byte, malformed
   schema, unsupported keyword, child timeout, spawn error, signal, non-zero
   exit) and against the official preparation flow.
6. **The Codex Major corrective** — the candidate lock carries the contract
   probe MANDATORYLY and exactly (`ok`, `underSnapshot`, `keywordSupport`,
   `exitCode`), the contract identity set is the EXACT owner key set derived
   from the production owner `EXECUTION_CLOSURE_FILES` (one identity per
   declared contract, no missing, no extra, no unknown, no duplicate), and
   every ATTEMPTED machine row carries the SAME identities as the lock, with
   the same digest and the same byte count. The NOT-ATTEMPTED rows keep the
   null semantics.

The secondary Codex finding (a browser-plane terminal code for a harness-side
cause) is addressed by the stable `B6_EXECUTION_CLOSURE_*` codes of the probe
owner: a closure or probe refusal never borrows a browser failure code.

## Contract statement

**Public contract change: none.**

The frozen V2.1 schema, its hash semantics, the validator rules, the quality
thresholds, the request budget, the registry, the denominator, the Provider
policy, the rubric, the prompt and the public product API are unchanged. The
candidate lock and the public machine row carry two ADDITIONAL, exact-key
validated, safe facts (the contract identities and the probe booleans); no
existing field changed its meaning, and the schema file itself is untouched.

## Changed files

| File | sha256 | bytes | change |
|---|---|---|---|
| `scripts/stage_b_b5_3/lib/v21_artifact.mjs` | `8ffeb692fddc75c91929d8d2a12da6af9e7b790fe970bcc0e19414a66978d800` | 14311 | O1 canonical relative path owner |
| `scripts/stage_b_b5_3/lib/execution_closure.mjs` | `64cc2640cea8d4129a72707cc6fe49a0ee83b614c46bdd279054bdb0753e3d4b` | 42440 | O2/O3 declarations, contract representation, contract facts |
| `scripts/stage_b_b5_3/lib/contract_probe.mjs` | `175cfcaedf6cb920218938094519fd2f4faf41ce072067a394d3cf0ca322a673` | 13381 | O4 the probe owner, its boundary and its stable codes |
| `scripts/stage_b_b5_3/lib/contract_probe_child.mjs` | `3916c82485656e9ba1994831dfd4d7fcdd34a237bcd4cb0716de03439905e5ed` | 3795 | O4 the snapshot-native child |
| `scripts/stage_b_b5_3/lib/candidate_prepare.mjs` | `d3d1c53a2e827ce23fd157dc7318661594a48d9d2340562bf2ce0a89de468b6d` | 20350 | O4 the bounded probe in the official preparation, the private-root binding, the lock facts |
| `scripts/stage_b_b5_3/lib/candidate_flow.mjs` | `604abf482d22a7e40012815d3fe56c9486b95b024030d9534b45bf9e1141bec3` | 20511 | the private-root binding, the causal preparation failure code |
| `scripts/stage_b_b5_3/lib/stable_failure_codes.mjs` | `9467ccbf1957703c61de2d5ef1eef3a39080d599aa4d30df44c802f906924856` | 2802 | publish the probe codes |
| `scripts/stage_b_b5_3/lib/public_evidence.mjs` | `92e01702dcf4a5b4479fdbd9b95a9360b6214b26a5b2188977d7542283c7099c` | 43157 | the new safe closure facts, the MANDATORY probe, the owner key set and the row-to-lock binding |
| `scripts/stage_b_b5_3/run_one_bvid.mjs` | `fb67d92b8e996999fb1700e04fe422fcd577fdc60544a5ec68b412f89dd8a56f` | 127341 | the per-row contract identities |
| `scripts/stage_b_b5_3/sequencer.mjs` | `9264e810c1d0d2e96e7e22011b11ce8b7916190f27c2e37ddb3ec411efcc0960` | 39082 | the bounded pre-authorization probe and the lock facts |
| `scripts/stage_b_b5_3/prepare_candidate.mjs` | `804653da77a73d4412dfc08e7a1f057501c55ee6730782767b4182f3633dfc1d` | 7041 | the lock carries the probe facts |
| `scripts/stage_b_b5_3/test/_fixtures/b6hr_public_evidence.mjs` | `0cf823b97700c5af917e95f55f4c2941c4c42b2bd17e3f1ab0c818c212ecf97a` | 10589 | the PRODUCTION-SHAPED exact contract identities of the lock and the rows |
| `scripts/stage_b_b5_3/test/b6hr_offline_corrective.node-test.mjs` | `a120b28889a65127b93e30d07359d5d1f6b3ea5f7b09e652348ec65d2332a147` | 43583 | the exact closure key set of the receipt |
| `scripts/stage_b_b5_3/test/b6j_dependency_parity.node-test.mjs` | `aec28816bb4793801c5e81bfc083e0b2564f5e4213cd79b7a1207ffbe260dcd1` | 26419 | the explicit private root of the sequencer fixture |
| `scripts/stage_b_b5_3/test/b6lr6_wsl_acl_bridge.node-test.mjs` | `fa2e292edad86c8e29c3101eabeaacfb656ab23fadfcb4aaa3ae2773878b3cfe` | 18620 | the stage-root OWNERSHIP correction (R6.6, R6.7) |
| `scripts/stage_b_b5_3/test/b6lr7_sealed_preflight_runtime.node-test.mjs` | `a57673c8f67bd32a6f6b338e78a3187ff6a45688343fbba9686f431ae0716131` | 20406 | the stage-root OWNERSHIP correction (R7.7, R7.8) |
| `scripts/stage_b_b5_3/test/b6o_runtime_contract_closure.node-test.mjs` | `fdb4d4faaa8e96c9c97f6aad5e9472defb62545587679060b555707864551483` | 44321 | the new focused matrix, including the Codex Major mutations |

Production Python: unchanged. The relay scope (the capture relay of the
extension): unchanged. No historical evidence package was edited.
