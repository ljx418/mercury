# GC-B6Q Causal Accounting Corrective ClaudeCode Prompt

```text
Implement GC-B6Q as an OFFLINE-ONLY corrective in the current dirty worktree.

Coordinate: V3 / V3-5.10 / Stage B / B-6 / after GC-B6P MACHINE NEGATIVE and Codex NO-GO.

Read first:
- AGENTS.md and docs/active/project/design/v3-execution-control.json;
- docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6p-codex-decision-2026-11-01/00-decision.md;
- the sibling 01-findings.md;
- the GC-B6P public package and its manifest;
- the GC-B6O Codex-pass package;
- the Stage B closeout packet and its validator.

This workpack is strictly offline. Do not create or consume an authorization. Do not read the Cookie file. Do not launch Chrome, open a visible window, start a real media Runtime, download media, invoke SenseVoice/OCR/vision/comprehension Providers, execute a real BVID, build a review projection, run a host review or sentinel, enter B-7/Stage C, or claim Stage B/V3 PASS. Preserve all historical evidence and unrelated dirty changes. Do not commit, push, reset, clean, checkout or revert.

The frozen product semantics remain unchanged: Stage A authority budget, V2.1 schema, quality thresholds, eight-request cap, registry and denominator, Provider policy, rubric/prompt, upload hard-zero, privacy and aggregate positive thresholds may not be relaxed. Public product FailureCode contracts may not change. New stable codes, if required, belong only to the B6 harness owner and must enter its allowlist through that owner.

## Q1. Causal operation ownership

Create one explicit causal-operation owner for the runner. At minimum distinguish browser launch/establishment, Stage A authority, Runtime media task, Runtime synthesize transport, Provider result, capture/publication and cleanup. A plane-specific terminal code may come only from:

1. a failure code latched by that plane's owner; or
2. an exception thrown inside an explicit scoped operation boundary that records that operation before rethrowing.

Delete the false rule that any later exception is a browser failure merely because `browserLaunchAttempted` is true or the browser once reached `native-context-ready`. A ready browser plus a later Runtime synthesize fetch failure must produce a stable Runtime-synthesize transport code, never `B6_BROWSER_*`. Existing genuine browser startup/CDP/extension/context/mute/cleanup failures must retain their exact codes.

Persist only safe enums, stable codes, booleans and counts. Do not persist raw exception text, URL, path, argv, stderr, response body, Provider identity beyond the already-authorized identity fields, transcript/evidence text, Cookie or key.

## Q2. Durable outbound Provider attempt accounting

The production comprehension adapters must own a content-free, monotonic outbound HTTP attempt fact at the lowest common send boundary. Record the attempt immediately before every actual HTTP send, after the global request-budget guard. MiniMax and DeepSeek, initial synthesis, extraction, regeneration and repair must share the same adapter-instance count and the unchanged hard cap of eight.

Make the fact durable in the Runtime's existing private task diagnostic domain so it survives:
- Provider timeout or rejection;
- malformed response and bounded retry;
- the Runtime synthesize HTTP response being lost;
- Runtime process termination after an outbound send.

Use an injected/internal observer or equivalent production composition; do not add a public endpoint, public schema, response field, raw request/response, prompt, title, evidence id, local path or secret. The durable record must be atomic or append-only, run/task scoped, exact-shaped and monotonic. It must distinguish exact zero from unknown. It must not count budget checks, retries that never reached send, Runtime endpoint invocations or local validation as Provider HTTP attempts.

The runner must recover the durable count after both a normal Runtime rejection and a synthesize `fetch` failure, reconcile it into `provider.attempted.requestCount` and the `providerCall` action ledger exactly once, and never invent a count. Unknown remains fail-closed. If the Runtime never reached an outbound boundary, record exact zero only when the durable owner proves zero for that task/run.

Do not let cleanup erase the durable count. Do not double count when both a Runtime response diagnostic and the private durable journal exist; require them to agree or fail closed with a stable accounting-integrity code.

## Q3. Aggregate diagnostic precision

For an explicit frozen `attempted:false` / `not_attempted` row, do not emit `AGG_MISSING_EVIDENCE` for files that only an attempted source can create. Keep `AGG_INCOMPLETE_ATTEMPT_SET` and all machine-negative semantics. Missing evidence on an attempted row remains fatal. Six not-attempted rows, mixed incomplete rows and any unknown attempt state must remain non-positive.

## Q4. Required executable mutations

Add process-level tests that drive production owners, not duplicate rules in fixtures:

1. browser ready, then Runtime synthesize fetch throws: Runtime transport code, no browser code;
2. each real browser-plane failure still retains its browser code;
3. outbound send count is persisted before a timeout/rejection;
4. Runtime response lost after 1 and after N sends: runner recovers exactly 1/N and ledger matches;
5. Runtime dies before any send: durable zero, no providerCall event;
6. no durable fact: null/unknown and aggregate remains non-positive;
7. response diagnostic and durable journal agree: one count, no duplication;
8. they disagree, regress or exceed eight: stable integrity failure;
9. MiniMax and DeepSeek use the same lowest-boundary owner and cap;
10. not-attempted rows produce no missing-evidence noise but never become positive;
11. attempted rows missing mandatory evidence still fail;
12. the exact GC-B6P shape reproduces the corrected causal code and accounting behavior without external actions.

Use test-only boundary injection only at OS/network/Provider process boundaries. Tests must perform zero real Chrome, Cookie, Runtime media, Provider, download, BVID, review and authorization actions.

## Q5. Verification and evidence

Run in this order:

1. focused new tests;
2. all directly affected runner, accounting, finalizer, aggregate, sequencer and public-evidence suites;
3. focused Runtime comprehension tests; because production Python changes are expected, run the full Runtime pytest suite once;
4. one consolidated `node scripts/stage_b_b5_3/test/run_offline_suite.mjs` gate;
5. `python3 scripts/verify_v3_execution_control.py`;
6. `python3 scripts/verify_v3_stage_packet.py`;
7. `git diff --check` and privacy/cleanup scans.

Create `docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6q-causal-accounting-corrective-2026-11-01/` with: decision/status, exact changed-file hashes, contract statement, commands and exit codes, case-to-production-owner map, mutation receipts, zero-action receipt, privacy scan, cleanup audit, PRD/roadmap coverage and remaining risks. Generate `PAYLOAD_MANIFEST.sha256` last and verify it.

Update AGENTS.md, execution control and the Stage B packet only with append-only/current-coordinate facts. The current visible authorization remains consumed. Do not request or perform a fresh visible candidate in this workpack.

Stop exactly at:

GC-B6Q OFFLINE CORRECTIVE AWAITING CODEX CHECKPOINT

The handoff must report coordinate, changed files, contract change or none, exact commands/results, mutation-to-owner mapping, external-action counters, privacy/cleanup, evidence path, current roadmap coordinate, remaining work, next owner, next authorization state and exact stop reason.
```
