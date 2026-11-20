# GC-B6O — handoff

## Current coordinate

`V3 / V3-5.10 / Stage B / B-6 / GC-B6O runtime-loaded contract closure
corrective` — implemented OFFLINE, awaiting the Codex checkpoint.

## Completed work in this batch

1. **O1** — ONE canonical repository-relative owner of the frozen V2.1
   contract path (`V21_SCHEMA_RELATIVE` in `lib/v21_artifact.mjs`); the
   closure consumes that exported value, and the path literal exists in
   exactly one harness module (proved by a source scan over the harness).
2. **O2** — the roots, the contract files and the tool bindings are an
   EXACT-SHAPE declaration (missing, extra, duplicated, reordered, re-keyed,
   re-kinded, outside-root and extra-key declarations are refused), and
   every declared contract must be represented exactly once in the manifest
   files with a digest and a byte count.
3. **O3** — the source verification detects a missing or a drifted schema,
   the materialization copies the declared bytes, and the snapshot
   verification refuses missing, drifted, relocated, symlinked and extra
   contract bytes. The tool-binding exception and the post-source latch are
   unchanged.
4. **O4** — ONE production owner launches a fresh local Node child FROM the
   sealed snapshot, imports the snapshot copy of the validator and runs the
   real frozen-schema load and keyword-support path. It runs in the official
   preparation flow after the materialization and the byte verification and
   BEFORE the authorization marker, the Cookie, the browser scratch, the
   preflight, the Chrome, the Runtime, the download and the Provider. The
   probe is BOUNDED (canonical real paths, a strict descendant of the
   explicit trusted private root, never the worktree, never a repository
   child, never an alias), it inherits nothing, and every refusal is a
   stable `B6_EXECUTION_CLOSURE_*` code.
5. **O5** — the focused matrix (37 cases) drives the production owners
   against real mutations, and the official flow proves the pre-action stop.
6. **The Codex Major corrective** — the candidate lock carries the contract
   probe MANDATORYLY and exactly, the contract identity set is the EXACT
   owner key set derived from the production owner `EXECUTION_CLOSURE_FILES`
   (one identity per declared contract, no missing, no extra, no unknown, no
   duplicate), and every ATTEMPTED machine row carries the SAME identities as
   the lock, with the same digest and the same byte count. A NOT-ATTEMPTED
   row keeps the null semantics.

The first submission of this package was returned **NO-GO** by the Codex
checkpoint with two Major false-green closures in the public evidence (a
nullable contract probe and an unbound identity set). Both are closed above
and each refusal has its own mutation case.

## Last passed gate

`GC-B6M` — the Stage A and capture observability corrective (Codex pass).
It is unchanged by this batch.

## Current blocking gate

`GC-B6O` — the Codex checkpoint on this offline corrective, for the second
time: the first submission was NO-GO with two Major false-green closures and
this submission closes them. The GC-B6N blocker (the frozen V2.1 contract
missing from the sealed execution closure) is addressed OFFLINE by this
batch, but no visible candidate has proven it yet.

## Roadmap position

`Stage-B-B6` is CURRENT. `Stage-B-B7` stays BLOCKED by B-6. `Stage-C` stays
BLOCKED by B-7. B-6, B-7, Stage B, Stage C and V3 are NOT claimed as passed.

## Remaining work

- the Codex checkpoint on GC-B6O;
- after a positive checkpoint, a NEW run-specific authorization and fresh
  roots for the next visible candidate, which must show the machine gate,
  the six rows, the action ledger and the zero-upload counters;
- the blind review and the sentinel remain conditional on a machine-positive
  gate and stay forbidden here.

## Next owner

Codex.

## Next authorization requirement

No authorization is unconsumed. The GC-B6N authorization
`authorization-stageb-20261101T094853Z` is consumed and may not be reused. A
future visible candidate requires a NEW explicit run-specific authorization
naming the Cookie input, the owned muted Chrome, the Provider/network
actions and the fresh roots, entered only through
`scripts/stage_b_b5_3/prepare_candidate.mjs`.

## Contract changes

**none** (the public product contract, the frozen V2.1 schema, the quality
thresholds, the request budget, the registry, the denominator, the Provider
policy, the rubric and the prompt are unchanged; the candidate lock and the
machine row carry two ADDITIONAL, exact-key-validated, safe facts).

## Evidence path

`docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6o-runtime-contract-closure-2026-11-01/`
