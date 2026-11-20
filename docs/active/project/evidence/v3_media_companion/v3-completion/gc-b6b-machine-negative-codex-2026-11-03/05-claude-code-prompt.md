# ClaudeCode Prompt: GC-B6W Stage A Activation Corrective

Run from the Navia repository root.

Read, in order:

1. `AGENTS.md`
2. `docs/active/project/design/v3-execution-control.json`
3. `docs/active/project/stage-packets/v3-stage-b-closeout-2026-10-31/stage-control.json`
4. `docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6b-fresh-sealed-gc-b6b-20261102T165747Z/`
5. `docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6b-machine-negative-codex-2026-11-03/`

Implement `GC-B6W`, an offline-only corrective for the Stage A activation path.

## Frozen Facts

- Run `gc-b6b-20261102T165747Z` is immutable and machine-negative.
- Orders 2 and 5 both resolved the product enable button as visible, enabled
  and stable, scrolled it into view, then timed out in `locator.click()`.
- Neither source produced a product authority row during the unchanged
  five-minute budget; both correctly ended with
  `B6_STAGE_A_AUTHORITY_TIMEOUT` and `controlState=click-failed`.
- Order 4 is honestly limited by
  `V3510B_EVIDENCE_CONFLICT_UNRESOLVED`. Do not change quality behavior.
- The authorization is consumed. Perform zero visible/private/external action.

## Required Architecture

1. Establish one production owner for Stage A activation. The runner may call
   it, but must not duplicate interaction rules.
2. Reproduce the observed post-scroll click timeout at a process or browser
   boundary double. The test must drive the production composition, not a
   reimplemented oracle.
3. Record only privacy-safe structural facts: bounded enums, booleans and
   counts. Do not persist locator text, page content, URLs, paths, Cookie data,
   Provider identity, exception text or screenshots.
4. A successful control action is not permission and not authority. Continue
   deriving permission and authority only from product-owned facts.
5. Do not add a candidate retry, repeated source attempt, reserve,
   substitution, force-click, DOM-event bypass, local authority fabrication or
   budget extension. Preserve the five-minute Stage A budget.
6. Unknown UI states and unknown diagnostics fail closed with an allowlisted
   stable harness code. Cleanup remains terminal and stronger than prior state.
7. Do not change public API, V2.1 schema, quality thresholds, request cap,
   registry, denominator, rubric, prompt, Provider policy or aggregate rules.

## Verification

- Add focused negative and positive tests for the exact activation owner.
- Re-run directly affected Stage A, runner, sequencer and public-evidence tests.
- Run `node scripts/stage_b_b5_3/test/run_offline_suite.mjs` once as the final
  consolidated gate.
- Run `python3 scripts/verify_v3_execution_control.py`,
  `python3 scripts/verify_v3_stage_packet.py`, `git diff --check`, privacy scan
  and cleanup audit.
- If production Python changes, run the complete Runtime pytest suite once;
  otherwise do not claim it was run.

## Handoff

Create a signed evidence package with changed files and hashes, contract
statement, exact commands and exits, case-to-production-owner mapping,
privacy/cleanup receipt, PRD coverage and remaining risks. Do not invoke
`prepare_candidate.mjs`, read the Cookie, launch Chrome, call a Provider,
consume an authorization, perform review, enter B-7 or Stage C, or claim Stage
B/V3 pass. Stop at `GC-B6W OFFLINE CORRECTIVE AWAITING CODEX CHECKPOINT`.
