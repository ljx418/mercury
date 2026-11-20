# ClaudeCode Prompt: GC-B6T Stage A Authority Convergence

You are implementing the next bounded offline corrective in `/mnt/c/workspace/navia`.
Work in the existing dirty tree. Do not commit, push, reset, clean, checkout,
revert, or overwrite unrelated concurrent changes.

## Coordinate and Stop

- Coordinate: `V3 / V3-5.10 / Stage B / B-6`.
- Last accepted gate: `GC-B6Q-R Codex PASS WITH MINOR`.
- Latest run: `gc-b6b-20261101T125512Z`, machine negative with two
  `B6_STAGE_A_AUTHORITY_TIMEOUT` rows and four not attempted rows.
- This is an OFFLINE corrective only.
- Do not invoke `prepare_candidate.mjs`, `sequencer.mjs`, or
  `run_one_bvid.mjs` as an operator entrypoint.
- External actions must remain zero: Cookie read/injection, visible Chrome,
  Runtime media task, real BVID, download, Provider call, blind review and
  sentinel.
- Stop with exactly one of:
  - `GC-B6T STAGE A AUTHORITY CORRECTIVE OFFLINE PASS AWAITING CODEX CHECKPOINT`
  - `GC-B6T STAGE A AUTHORITY CORRECTIVE OFFLINE NO-GO AWAITING CODEX CHECKPOINT`

Read first:

1. `AGENTS.md`
2. `docs/active/project/design/v3-execution-control.json`
3. `docs/active/project/design/project-stage-workflow.md`
4. this evidence directory, especially `00-decision.md`
5. latest public package
   `docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6b-fresh-sealed-gc-b6b-20261101T125512Z/`

## Frozen Facts

- Do not alter the V2.1 schema, quality rules, six-source registry, denominator,
  Provider policy, request cap of eight, five-minute Stage A authority budget,
  rubric/prompt bytes, upload hard-zero rule, machine gate or review threshold.
- Do not seed a granted policy in the candidate path and do not infer a grant
  from a click.
- The production sidepanel is the owner of the workflow. A test-only alternate
  orchestrator is not acceptable.
- The latest run proved browser launch, Runtime startup, Cookie injection,
  closure, dependencies, mute and cleanup. It did not prove the product
  permission/consent/acquisition chain.

## Required Architecture

### A. One production Stage A orchestration owner

Extract or define one narrowly scoped production owner for the state transition
currently spread through `entrypoints/sidepanel/main.tsx`:

1. request named and host permissions from the real `PortalPermissionClient`;
2. record grant or denial through the real session message contract;
3. re-read policy and inspect capability;
4. require the real Runtime-connected fact;
5. establish the configured or leased credential path;
6. collect the current media context;
7. call the real `MediaAcquisitionClient` resolve/execute path;
8. expose the resulting authoritative task identity/state to the existing UI.

The sidepanel must import and use this owner. The process-level composition
test must import and drive the same owner. Do not duplicate its transition
rules in the test or harness.

The owner must preserve the trusted user-gesture rule: initiate
`chrome.permissions.request` synchronously from the click callback before any
await that would lose activation.

### B. Exact structural observability

Publish a privacy-safe, exact-key product observation containing only:

- phase enum;
- permission named/host booleans or absent;
- policy enum;
- capability enum;
- Runtime enum;
- credential enum;
- acquisition enum;
- allowlisted stable failure code or null;
- transition counter.

No title, URL, BVID, task id, Cookie, token, key, Provider identity, response
body, free-form error, command, or path may enter the observation.

Unknown/missing/extra fields and unknown enums fail closed at the runner
sanitizer/finalizer boundary. Keep the existing GC-B6M facts compatible where
their meaning is unchanged.

### C. Runner convergence behavior

After the trusted click, the runner must observe the production phase result
before treating the database authority poll as the sole signal.

- A progressing phase continues under the existing frozen authority budget.
- A proved denial or stable product/message/capability failure stops early with
  an allowlisted Stage A terminal code and retains the exact structural facts.
- An absent or ambiguous product observation remains fail-closed and may still
  end as the existing timeout; do not invent a cause.
- Do not weaken, extend or reset the five-minute budget.
- Do not have the harness call resolve, seed policy, write authority rows or
  start acquisition on behalf of the product.

### D. Real composition tests

Replace the disconnected false-green coverage with tests that drive one causal
chain through the production owner. Double only explicit boundaries:

- `chrome.permissions`;
- service-worker message transport;
- Runtime/network routes;
- current-tab media context.

At minimum cover:

1. granted permission -> recorded grant -> capability available -> Runtime
   connected -> credential ready -> exactly one resolve and execute -> authority
   fact produced;
2. permission denied -> recorded denial -> zero credential/acquisition calls;
3. permission request failure;
4. grant-message failure;
5. policy refresh failure;
6. capability unavailable;
7. Runtime unavailable;
8. context unavailable;
9. resolve rejection;
10. duplicate React effects/callbacks do not duplicate acquisition;
11. stale tab epoch cannot publish a task from a prior page;
12. observation exact-key/enum privacy mutations;
13. runner early-stop classification and ambiguous-timeout control.

At least one test must render or invoke the actual sidepanel composition seam,
not just `MediaCompanionLaunchCard`. A source-string assertion is supplemental,
not primary proof.

### E. Close GC-B6Q-R residual minors

1. Make unreadable journal-parent handling semantically identical in Python and
   Node, with the same typed invalid state and stable terminal diagnosis. Do not
   collapse it to absent.
2. Make Python append verify the full byte count from `os.write()`; a short
   write must fail closed and must never permit an outbound Provider request.
3. Add shared parity vectors and process-level regressions for both cases.

## Validation

Run in this order:

1. focused extension Stage A production-composition tests;
2. focused runner/finalizer Stage A tests;
3. focused Python/Node journal parity tests;
4. affected extension suite and build/typecheck required by the repository;
5. Runtime full pytest if production Python changes;
6. one consolidated `node scripts/stage_b_b5_3/test/run_offline_suite.mjs`;
7. `python3 scripts/verify_v3_execution_control.py`;
8. `python3 scripts/verify_v3_stage_packet.py`;
9. `git diff --check`;
10. privacy and owned-resource cleanup scans.

Do not rerun a visible candidate.

## Evidence and Handoff

Create a new signed evidence package under
`docs/active/project/evidence/v3_media_companion/v3-completion/` containing:

- status and exact coordinate;
- changed files with hashes;
- contract statement (`none` unless you stop for a contract decision);
- command/exit receipts;
- case-to-production-owner map;
- process mutation receipts;
- zero-external-action receipt;
- privacy scan;
- cleanup audit;
- remaining risks;
- exact next gate and roadmap coordinate;
- final `PAYLOAD_MANIFEST.sha256` generated last and verified.

Report concise facts. Do not claim B-6, B-7, Stage B, Stage C or V3 complete.

