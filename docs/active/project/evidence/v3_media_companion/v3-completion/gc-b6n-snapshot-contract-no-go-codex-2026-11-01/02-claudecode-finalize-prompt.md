# GC-B6N consumed-run closeout prompt

You are working in `/mnt/c/workspace/navia` at:

`V3 / V3-5.10 / Stage B / B-6 / GC-B6N consumed fresh sealed candidate closeout`.

The single authorized run is complete. Its authorization and roots are consumed. **Do not rerun any source, create another authorization, repair code, invoke Chrome/Runtime/Provider, or start blind review in this task.** This task only closes the immutable facts of that run and returns to a Codex checkpoint.

## Fixed run facts

- run id: `gc-b6b-20261101T095027Z`
- authorization id: `authorization-stageb-20261101T094853Z`
- authorization status: consumed
- official entrypoint: `prepare_candidate.mjs`
- machine gate: negative
- aggregate: `0 complete / 0 limited / 2 blocked / 4 failed`
- no blind projection, review row, score, sentinel, B-7, or Stage C action is permitted

Frozen rows:

1. `BV11t8w6oEtP`: `failed`; Stage A reached ready; subsequent acceptance validation could not load `docs/active/project/contracts/v3_media_grounded_comprehension_v2_1.schema.json` from the sealed snapshot. The product quality observation before that harness failure was `limited` and must not be promoted.
2. `BV1QcYx6VEAj`: `blocked`; Stage A authority timeout at the frozen five-minute budget. Preserve the GC-B6M structural diagnostic exactly: control clicked, while permission/policy/capability/runtime/credential/acquisition/context authority remained absent or unknown. Do not infer authorization from the click.
3. `BV1v58B6GEan`: `failed`; Stage A ready; same missing frozen V2.1 schema in the sealed snapshot. The pre-failure product quality observation was `complete`, but the row remains failed.
4. `BV1M5tJ6kEvw`: `failed`; Stage A ready; same missing schema; pre-failure quality observation `complete`, row remains failed.
5. `BV1HTbi6LERi`: `failed`; Stage A ready; same missing schema; pre-failure quality observation `complete`, row remains failed.
6. `BV1qM9fB8Eb2`: `blocked`; same frozen Stage A authority timeout and GC-B6M structural diagnostic shape as order 2.

The deterministic root cause for four failed rows is an acceptance-harness execution-closure defect: the frozen V2.1 contract schema is required by the validator at runtime, but the sealed snapshot omitted it while resolution was relative to the snapshot root. Treat this as **not a product-quality measurement** and do not reinterpret any row.

## Required work

1. Read the actual private machine receipts, sequencer summary, action ledger, preflight receipt, process audit, cleanup receipts, and `/tmp/gc_b6n_candidate.log`. Derive every public fact from machine evidence. Do not manually invent missing counts or identities.
2. Publish a deterministic privacy-safe GC-B6N machine-negative NO-GO evidence package under `docs/active/project/evidence/v3_media_companion/v3-completion/`. Use the production public-evidence builder where applicable. If the builder refuses, retain that refusal as evidence and correct only packaging inputs, never the consumed run.
3. The package must include: coordinate and stop reason; exact authorization/run consumption; six frozen rows; aggregate failures; action-ledger reconciliation; upload counters; GC-B6M Stage A diagnostics; execution closure/dependency facts; browser/scratch cleanup; owned-process audit; privacy scan; retention projection; contract statement `none`; commands and exit codes; remaining risks; and a handoff.
4. Machine-negative means: `machineGatePositive:false`, `reviewAuthorized:false`, `blindReviewPerformed:false`, zero projections/review rows/scores/sentinel receipts. Validate these facts.
5. Scan the public package for secrets, Cookie values, Provider identity/response, absolute private paths, raw media, transcript/OCR/caption/brief/claim text, evidence ids, PNG bytes/names, and private roots. Fail closed on any hit.
6. Generate `PAYLOAD_MANIFEST.sha256` last and run `sha256sum -c` successfully.
7. Verify no owned candidate/runner/Runtime/Chrome process remains, port 17861 is not owned/listening, browser scratch and transient sealed snapshot roots are closed, and only policy-governed private retained evidence remains. Do not delete unrelated historical roots.
8. Update `docs/active/project/design/v3-execution-control.json`, the current Stage B packet state, and `AGENTS.md` only with truthful append-only/current-coordinate facts: GC-B6N authorization consumed, machine-negative NO-GO, current blocker is the missing frozen schema in the sealed execution closure, next owner Codex, B-6 remains current, and B-7/Stage C remain blocked. Preserve historical evidence.
9. Run the execution-control and stage-packet validators, relevant evidence validators, `git diff --check`, and manifest verification. Do not rerun the 890-test offline suite unless a source file is changed; this task should change only evidence/control narrative files.

## Hard limits

- No visible action and no new authorization.
- No source retry, reserve, substitution, or historical artifact reuse.
- No code correction in this closeout.
- No blind review or semantic score.
- No public API/schema/threshold/request-budget/registry/rubric/prompt change.
- No commit, push, reset, clean, checkout, or revert.
- Preserve unrelated dirty worktree changes.

## Handoff format

Report:

- exact coordinate and stop reason;
- changed files;
- contract changes (`none` expected);
- commands and exit codes;
- exact six rows and aggregate;
- authorization consumption;
- action ledger/upload totals;
- cleanup/process/retention results;
- privacy scan;
- evidence package path and manifest result;
- next corrective scope, without implementing it: seal and verify every runtime-loaded frozen contract file before authorization/Cookie/Chrome, with missing/drift/path-parity mutations.

Stop exactly at:

`GC-B6N MACHINE NEGATIVE NO-GO AWAITING CODEX CHECKPOINT`
