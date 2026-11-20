# GC-B6O ClaudeCode implementation prompt

Work in `/mnt/c/workspace/navia`.

Current coordinate:

`V3 / V3-5.10 / Stage B / B-6 / after GC-B6N machine-negative NO-GO`.

Implement **GC-B6O Runtime-Loaded Contract Closure Corrective**, then stop at a Codex checkpoint. This is an **offline-only acceptance-harness corrective**. The consumed GC-B6N run and its evidence are immutable; do not rerun or reinterpret it.

## Read first

1. `AGENTS.md`
2. `docs/active/project/design/v3-execution-control.json`
3. `docs/active/project/stage-packets/v3-stage-b-closeout-2026-10-31/stage-control.json`
4. `docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6n-snapshot-contract-no-go-codex-2026-11-01/00-decision.md`
5. `docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6n-snapshot-contract-no-go-codex-2026-11-01/01-review.md`
6. `scripts/stage_b_b5_3/lib/execution_closure.mjs`
7. `scripts/stage_b_b5_3/lib/v21_artifact.mjs`
8. `scripts/stage_b_b5_3/lib/candidate_prepare.mjs`
9. existing B6H/B6H-R closure tests and candidate-flow/preflight tests

Validate the execution control and Stage B packet before editing. Do not infer authorization from `AGENTS.md`.

## Fixed diagnosis

`v21_artifact.mjs` derives `V21_SCHEMA_PATH` from its module location and loads the frozen schema with `readFileSync`. The import-graph closure includes the validator module but cannot discover that data file. `EXECUTION_CLOSURE_FILES` omitted the schema, so the sealed snapshot lacked the contract bytes and four GC-B6N rows failed after Stage A readiness.

Do not change the frozen V2.1 schema, its hash semantics, validator rules, quality thresholds, request budget, registry, denominator, Provider policy, rubric, prompt, public product API, or any historical evidence.

## Required architecture

### O1. One canonical runtime-contract path owner

- Export a canonical repository-relative V2.1 schema path from the validator owner and derive its absolute `V21_SCHEMA_PATH` from that value.
- The execution closure must consume that exported relative path. Do not duplicate the path string in two modules.
- Keep the schema file itself as the only contract authority; do not create a reduced/copy schema.

### O2. Exact runtime-loaded contract declarations

- Add the V2.1 schema to the explicit closure file declarations as a contract input.
- Make `roots`, `contractFiles`, and `toolBindings` exact-shape declarations: reject missing, extra, duplicate, reordered when order is contractual, wrong key/relative/kind, outside-root, and symlink declarations.
- Every declared contract/config file must be represented exactly once in `manifest.files` with matching SHA-256 and byte count.
- Caller-supplied manifest metadata may not silently weaken the owner constants.

### O3. Source, snapshot, and path-parity verification

- Source verification must detect a missing or drifted schema after manifest creation.
- Materialization must copy the exact declared bytes into the matching snapshot-relative path.
- Snapshot verification must reject missing, drifted, relocated, symlinked, or extra contract bytes.
- Preserve existing tool-binding exceptions and post-source/closeout latch behavior.

### O4. Snapshot-native contract probe before any external/private action

- Add one production owner that launches a fresh local Node child from the sealed snapshot, imports the snapshot copy of `v21_artifact.mjs`, and invokes the real frozen-schema load/keyword-support path.
- The probe must prove the module and schema resolve from the snapshot execution root, not from the worktree or an ambient cwd.
- Run this probe in the official preparation flow after materialization/byte verification and before authorization marker access, Cookie resolution/read, browser scratch/preflight work, Chrome, Runtime media work, downloads, or Provider calls.
- Use explicit argv/env/cwd, a bounded timeout, settle-once process ownership, and privacy-safe output. Do not expose absolute paths, schema bytes, exception text, Provider identity, or private roots in public receipts.
- Missing/drift/path-parity/probe failures must fail closed with stable B6 execution-closure terminal codes. Do not reuse a browser failure code.

### O5. Tests against false greens

Add focused process-level and pure tests covering at least:

1. the frozen schema is present in the built manifest and materialized snapshot with exact bytes;
2. validator and closure use one canonical relative path owner;
3. missing source schema;
4. source schema drift between manifest build and materialization;
5. missing snapshot schema;
6. snapshot schema byte drift;
7. schema relocated to a wrong path;
8. schema replaced with a symlink;
9. extra undeclared contract byte;
10. contract declaration missing, extra, duplicated, wrong key, wrong kind, wrong relative path, or outside root;
11. malformed JSON and unsupported schema keyword are rejected by the snapshot-native real validator probe;
12. probe child timeout, spawn error, signal, and nonzero exit settle once and produce stable safe codes;
13. the probe cannot fall back to worktree bytes when the snapshot schema is absent;
14. official preparation stops before authorization, Cookie, browser, Runtime, metadata/network, and Provider boundaries when the probe fails; assert boundary counters and action ledger are zero;
15. valid snapshot probe passes and the existing preparation/candidate lock identities include a safe schema digest/count identity;
16. post-source schema drift remains fatal and latched even if restored later;
17. public evidence accepts the new safe closure facts and rejects unknown/raw error/path fields.

Tests must invoke production owners. Test seams may replace only OS/process timing boundaries and must default closed in production.

## Validation

Run in this order:

1. focused new GC-B6O tests;
2. existing B6H/B6H-R closure, candidate preparation, preflight, runner/sequencer, public-evidence, and failure-finalizer tests directly affected;
3. `python3 scripts/verify_v3_execution_control.py`;
4. `python3 scripts/verify_v3_stage_packet.py`;
5. the complete offline Stage B suite once as the consolidated gate;
6. targeted `git diff --check` for changed files; if the full WSL worktree check stalls on `p9_client_rpc`, report it honestly and do not loop;
7. privacy scan, cleanup/process/port audit, and final evidence manifest verification.

Production Python is not expected to change. If it does, explain why and run the relevant focused and full Runtime suites. Relay scope is not expected to change; prove unchanged bytes or run its required gates.

## Evidence and handoff

Create a new signed evidence package under:

`docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6o-runtime-contract-closure-2026-11-01/`

Include:

- status/coordinate and exact stop reason;
- changed files with hashes;
- contract statement (`none` expected);
- architecture and ownership map O1-O5;
- case-to-production-oracle map;
- exact commands, exits, and test counts;
- process-level mutation receipts;
- zero-external-action receipt;
- privacy scan;
- cleanup/process/port audit;
- PRD/stage coverage and remaining risks;
- handoff;
- `PAYLOAD_MANIFEST.sha256` generated last and verified.

Update execution control, the Stage B packet, and `AGENTS.md` truthfully. Do not claim B-6, B-7, Stage B, Stage C, or V3 PASS.

## Hard prohibitions

- No Cookie read or injection.
- No visible Chrome/window.
- No Runtime media task, download, import, ASR/OCR/vision/comprehension Provider call, real BVID, blind review, or sentinel.
- No new authorization and no reuse of consumed authorization/roots/artifacts.
- No direct sequencer or runner invocation except process-level offline test fixtures that prove pre-action refusal and perform zero external actions.
- No commit, push, reset, clean, checkout, or revert.
- Preserve unrelated worktree changes and all historical evidence.

Stop exactly at one of:

- `GC-B6O OFFLINE CORRECTIVE PASS AWAITING CODEX CHECKPOINT`
- `GC-B6O OFFLINE CORRECTIVE NO-GO AWAITING CODEX CHECKPOINT`

The handoff must state the current coordinate, completed work, last passed gate, current blocking gate, roadmap position, remaining work, next owner, next authorization requirement, and evidence path.
