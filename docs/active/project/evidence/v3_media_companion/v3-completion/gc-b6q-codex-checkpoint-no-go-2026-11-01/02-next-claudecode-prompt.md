# GC-B6Q-R Durable Attempt Authority Corrective ClaudeCode Prompt

```text
Implement GC-B6Q-R as an OFFLINE-ONLY corrective in the current dirty worktree.

Coordinate: V3 / V3-5.10 / Stage B / B-6 / after GC-B6Q Codex NO-GO.

Read first:
- AGENTS.md;
- docs/active/project/design/v3-execution-control.json;
- docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6q-codex-checkpoint-no-go-2026-11-01/00-decision.md;
- the sibling 01-findings.md;
- the GC-B6Q implementation package and manifest;
- the GC-B6P Codex decision package;
- the Stage B closeout packet and validators.

This workpack is strictly offline. Do not create or consume an authorization.
Do not read the user's Cookie file. Do not launch Chrome, open a visible
window, start a real media Runtime, download media, invoke SenseVoice/OCR/
vision/comprehension Providers, execute a real BVID, build a review projection,
run host review or sentinel, enter B-7/Stage C, or claim B-6/Stage B/V3 PASS.
Preserve every historical evidence package and all unrelated dirty changes.
Do not commit, push, reset, clean, checkout or revert.

The frozen product semantics remain unchanged: V2.1 schema, quality rules,
global task request cap of eight, registry and denominator, Provider policy,
rubric/prompt, upload hard-zero and aggregate thresholds may not be relaxed.
No public product FailureCode or public API/schema may change. New codes, if
needed, belong only to the B6 harness owner and must enter its allowlist through
that owner.

## R1. Make the durable journal an exact task authority

Replace count-or-null parsing with an explicit result that distinguishes:

1. `absent` - no journal exists;
2. `valid` - exact count, including valid empty journal = zero;
3. `invalid` - an existing journal failed any integrity rule.

An invalid journal is terminal and may never be treated as absent or replaced
by the Runtime response diagnostic.

For every non-empty record require all of the following:
- exact key set and exact schema version;
- record `taskId` exactly equals the task whose journal is being read;
- integer sequence is exactly the next value in one canonical sequence,
  starting at 1 and continuing without duplicate, regression or gap;
- total records never exceeds the frozen cap of eight;
- no malformed/truncated JSON or unsupported record;
- bounded file and line sizes so a corrupted private file cannot cause
  unbounded parsing.

Python and Node readers must have identical decisions. Avoid two drifting
rule implementations: use shared fixture vectors and parity tests, or another
mechanism that proves the exact same matrix in both languages.

## R2. Make append atomic, monotonic and fail-closed before send

The task journal must serialize competing appenders with a production-safe
task-scoped lock. Under that lock, validate the existing journal, enforce the
next sequence and cap, append exactly one record, flush and fsync, and return
the committed sequence. Do not derive a sequence from an invalid count.

The lowest Provider send boundary order must be:

1. validate task-wide durable state;
2. enforce `durable baseline + current pending attempts < 8`;
3. durably commit the next record;
4. require commit success;
5. only then perform the outbound HTTP send.

If validation, locking, append, flush or fsync fails, raise an internal stable
accounting-integrity failure and DO NOT send. Delete the current behavior that
swallows observer failures or lets a `None` append result proceed to HTTP.
Do not count a request refused before send.

The hard cap is task-wide across adapter instances and service re-entry. An
adapter bound to a valid baseline of eight must refuse before journaling and
before HTTP. A baseline of seven permits exactly one final send. The adapter's
reported task total must never exceed eight.

## R3. Reconciliation semantics

Reconcile typed durable state with the Runtime diagnostic exactly once:
- valid durable + equal reported = accepted exact count;
- valid durable + no response = accepted exact count (lost response path);
- valid durable + unequal reported = stable mismatch failure;
- invalid durable = stable journal-integrity failure regardless of reported;
- absent durable after a synthesis path that should have created it = unknown
  and machine-negative; never accept a reported value as a replacement;
- no synthesis entry may remain a separately proven zero only when the owner
  created and retained a valid empty journal for that task.

Ledger `providerCall` and machine receipt `requestCount` must use the same one
accepted count and be recorded exactly once. Cleanup must not erase it.

Keep the accepted GC-B6Q causal-operation and not-attempted aggregate behavior
unchanged.

## R4. Required executable mutations

Drive production owners and add at least these mutations:

1. foreign `taskId` in an otherwise valid record -> journal integrity failure;
2. duplicate, regressed, gapped and non-1 first sequence -> integrity failure;
3. malformed/truncated JSON and extra blank record -> integrity failure;
4. nine records -> integrity failure and no accepted count;
5. invalid existing journal plus matching Runtime-reported count -> still fail;
6. absent journal plus reported count -> not accepted as durable authority;
7. baseline 8 plus a new adapter -> no journal append and no HTTP send;
8. baseline 7 plus one send -> exactly sequence 8; next send refused;
9. append/lock/fsync failure -> zero outbound sends and stable failure;
10. two competing appenders -> unique contiguous sequences, never duplicate;
11. lost Runtime response after a valid committed send -> exact durable count;
12. normal response and journal agree -> one ledger event/count, no duplicate;
13. Python/Node fixture parity for every valid and invalid shape;
14. existing GC-B6Q causal classification and aggregate precision remain green.

Use only local doubles at the Provider/OS boundary. Tests must perform zero
real Chrome, Cookie, media Runtime, Provider, download, BVID, review, sentinel
or authorization actions.

## R5. Verification

Run in this order:

1. focused new Python and Node tests;
2. all directly affected comprehension, runner, accounting, finalizer,
   aggregate, sequencer and public-evidence suites;
3. one full Runtime pytest suite because production Python changes;
4. one consolidated `node scripts/stage_b_b5_3/test/run_offline_suite.mjs`;
5. `python3 scripts/verify_v3_execution_control.py`;
6. `python3 scripts/verify_v3_stage_packet.py`;
7. `git diff --check`, privacy scan and cleanup/process/port audit.

Do not call a failed full suite green because a single rerun passed. Record
every command and exit honestly. If an environmental flake occurs, preserve the
first result, run the smallest diagnostic rerun, and still report both.

## R6. Evidence and handoff

Create:

`docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6qr-durable-attempt-authority-2026-11-01/`

Include status/decision, exact changed-file hashes, explicit contract statement,
commands and exits, case-to-production-owner map, process mutation receipts,
Python/Node parity matrix, zero-action receipt, privacy scan, cleanup audit,
PRD/roadmap coverage and remaining risks. Generate
`PAYLOAD_MANIFEST.sha256` last and verify it.

Update AGENTS.md, execution control and Stage B packet only with current facts.
Do not edit prior packages. No visible run is allowed in this workpack.

Stop exactly at:

GC-B6Q-R OFFLINE CORRECTIVE AWAITING CODEX CHECKPOINT

The handoff must state the coordinate, changed files, contract change or none,
exact test results, mutation-to-owner mapping, external-action counts, privacy
and cleanup result, evidence path, last passed gate, current blocking gate,
roadmap position, remaining work, next owner, authorization state and exact
stop reason.
```
