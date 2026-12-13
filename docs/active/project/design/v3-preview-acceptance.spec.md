# V3 Development And Preview Acceptance

Approved process change: USER request on 2026-11-21. This specification replaces
the development scheduling and preview dependency rules in older work cards.
It does not change public contracts, request limits, security boundaries, spent
authorizations, or historical acceptance results. It does not restore ClaudeCode
after429 or authorize a real browser/Provider/media operation.

## Outcome Execution Amendment (USER, 2026-11-27)

The goal is a usable H-PREVIEW, not completion of one internal P/card/review.
Follow the workflow's outcome-delivery/handback policy and durable project memory.
Design, ordinary corrections, actual review and eligible verification continue in
the same delivery package without generic USER reapproval. Internal action holds
remain safety barriers, not automatic turn endings. Complete a genuine material
decision package before a USER handback; an unfinished design is not a blocker
requiring USER intervention. This changes scheduling only: frozen gates, scoped
operations, no automatic retries, privacy and honest acceptance remain unchanged.

## 1. Product Critical Path

Deliver the existing-plugin vertical path: current Bilibili video -> authorized
subtitle/audio/visual acquisition -> grounded summary/chapters -> readable
workspace -> evidence/seek back to the same video. Do not build a new acceptance
platform as a prerequisite for iterating this user path.

| Step | Work and owner | Exit / status now |
| --- | --- | --- |
| P0/P1 | Preserve already accepted technical/custody scope | Scoped acceptance retained, not all-V3 acceptance |
| P2 | ClaudeCode completes core correctness and resource safety; Codex consolidates findings | Core handoff74: portable7/7 L1 and held bindings verified; full acceptance still outstanding |
| P4 development | Implement C0-C4 using existing Runtime/timeline/graph components | Ordinary implementations/readiness retained, C3 READY190; real graph/layout interaction and formal core acceptance still open |
| PREVIEW-FULL | Freeze one build, run complete automated acceptance and one concentrated independent review | Full205 negative retained; affected228/229, governance/S5/final232 proofs and explicit scope exclusions remain separate; no universal full PASS |
| P5 / H-PREVIEW | Show real behavior and known limitations; collect USER feedback | Actual240 neutral capability200;241 source ready but source qualification t169 refused;242 audio-only reproduction and negative cost guard ready; no usable H-PREVIEW; see242/current plan |
| P3 / formal Stage B | Frozen six-source candidate, independent review/sentinel and B7 | Still required for formal Stage B/release; not a prerequisite for writing Stage C UI |
| Remaining V3 | Feedback fixes, Stage D/E/E3, original V3-6 matrix, V3-7 and CLOSEOUT-R retrospective | Not complete; formal requirements retained |

This explicitly separates implementation dependency from formal acceptance.
An unaccepted Stage B is never relabeled passed to permit Stage C development.
The existing six-video denominator is retained for the formal six-source gate;
it is not a product limit and not a requirement for every developer smoke test.

## 2. Test Levels And Selection

The machine policy is `v3-test-policy.json`; the complete repository module
inventory is `v3-test-inventory.json`. Levels are execution/scheduling classes,
not severity labels and not substitutes for current execution authorization.

| Level | Contents | When |
| --- | --- | --- |
| L0 | Fast syntax/type/smoke and selector integrity; no real credentials or external resources | Changed component during development |
| L1 | Core positive path plus ordinary bad input, failure, consent, identity and same-task navigation boundaries using isolated fixtures | Changed owner and directly affected consumer during development |
| L2 | Complete regressions, process kill/race/watchdog matrices, exhaustive schema mutations, platform/ACL combinations, native/model integration and mixed files | Once after package freeze, before formal release; not per bug |
| L3 | Real browser/media/Provider and human/independent semantic evaluation | Separate actual authorization and operation budget; never silently included in an offline suite |

Classification is at COMPLETE FILE level, including all parameterized cases in
that file. No assertions have been removed or weakened. Mixed/unreviewed files
default to L2. The inventory is a full module census, NOT a claim that every
assertion has been independently inspected. Private external recorder tests and
standalone e2e collector commands are supplemental acceptance obligations, not
silently included in the repository module count.

The initial L0/L1 shortlist is deliberately small and explicitly source-reviewed.
It is NOT sufficient proof for every module. If a changed product owner has no
L1 core test, add or extract ONE core success and ONE ordinary failure control
in that same workpack. Leave exhaustive/race/fault variants in the original L2
file. Reclassification needs a short side-effect/prerequisite review, not another
USER gate. Do not promote a mixed process-heavy file just to get more L1 cases.

## 3. Development Loop

1. One work card describes the user-visible result, affected owners and L0/L1
   coverage. No exact command/file freeze, dual review or new packet per small bug.
2. One implementation writer fixes the whole package. Run changed-component
   syntax/type checks and selected L0/L1 only. Do not run full Runtime, Stage B,
   frontend or relay for each fix. Existing physical isolation and resource
   ownership requirements still apply to any process that is actually launched.
3. Ordinary failures stay in the same package. After two failures of one root
   cause, coordinator and writer choose a direct causal check; no new observer
   framework or unlimited threshold tuning. No independent review after every edit.
4. L2-only unknowns/defects are recorded in a compact debt table with owner and
   PREVIEW-FULL due date. They do not block unrelated implementation. Actual
   secret exposure, unauthorized uploads, destructive cleanup and known broken
   core paths remain immediate stop/fix issues regardless of test level.
5. For formal release, freeze once, then independently review and run
   PREVIEW-FULL. The bounded human-feedback preview instead uses §4A admission
   and its risk-based evidence; it does not wait for the full L2 batch. Failed
   tests remain failed; correct related causes together, rerun changed proofs
   and reuse unaffected results bound to the same build/inputs. Do not restart
   every full suite unless changes invalidate that full result.

## 4. PREVIEW-FULL Is The Formal-Release Acceptance Batch

PREVIEW-FULL is the consolidated full acceptance batch for formal release. It
is not a blanket prerequisite to the bounded feedback-only H-PREVIEW described
in §4A. The preview path must pass that section's risk-based admission checks;
formal release must pass the complete matrix below.

The coordinator declares one source/build identity and a complete command matrix
before the batch. Every row is PASS / FAIL / NOT RUN with actual exit and scope.
There is no percentage-based or selected-tests substitute for full acceptance.

| Domain | Complete gate on the frozen snapshot |
| --- | --- |
| Runtime | Entire `services/local-runtime/tests/` in the isolated existing environment, not split to hide failures |
| Frontend | Extension typecheck, complete configured Vitest suite, production build and same-build task/seek interaction |
| Stage B harness | Existing complete serial suite with `--phase=preview`, including isolated Runtime API phase; L3 canary excluded and explicitly NOT RUN |
| Other inventoried modules | Complete applicable extension e2e-lib Node, contract and governance suites; inventory-to-command coverage reconciliation prevents silent omission |
| Private recorder | Current qualification only if this recorder is in the preview execution path; bind actual private bytes and lawful guard once per batch, never stale pins |
| Security | Existing secret/raw-media checks and consent/credential isolation; owned process/profile/root cleanup for resources actually created |
| Product interaction | A lawful same-build real task can be opened, summary/chapters read and evidence seeks correctly; real operation needs actual scope/authorization, not a synthetic success claim |

All inventoried modules are dispositioned before formal release. Legacy/out-of-V3 or
environment-inapplicable tests may be NOT APPLICABLE only with explicit scope
reason and independent agreement; such a row is never reported as PASS. Known
failures are not turned into skips. If a frozen contract makes a currently
deferred requirement mandatory for preview, resolve that conflict explicitly;
do not silently waive it using this scheduling policy.

Full acceptance is scheduled after the complete development package, not after
each internal P. One heavy job at a time. L3 formal six-source/semantic evidence
remains separate and cannot be inferred from full offline success.

## 4A. USER-Approved Risk-Based Human Preview Admission (2026-12-02)

The USER explicitly authorized the project lead to remove the consolidated
qualification check as a blanket prerequisite to the next bounded human-feedback
preview. This is a scheduling/acceptance-scope amendment, not a test result or a
claim that the 411-module matrix passed. The original qualification receipts,
including FAIL, NOT_RUN, invalid-run and environment-setup facts, remain
immutable and must accompany the preview handout.

The following minimum admission checks remain mandatory for a human-feedback
preview: current source/build identity is pinned; focused L0/L1 checks for the
actual user path pass; source/task/revision binding and same-task navigation are
proved; actual media input is provenance-bound to the derived transcript/summary
and publication; if the preview uses an audio/S5 path whose model inference is
not qualified, that path remains explicitly unqualified and its output must not
be represented as verified model quality. Privacy, authorization, budget,
cancellation and owned-resource cleanup boundaries pass; no known broken
normal path or unresolved security/data-loss issue exists; the operation has a
fresh bounded identity/deadline and an exact cleanup owner. Any failed non-core
L2 or infrastructure-only qualification is
listed as `RISK_ACCEPTED` or `NOT_RUN`, with evidence, visible impact, mitigation
and owner. A failed core-path test, source-identity defect, unauthorized action,
secret/media exposure, or cleanup defect still blocks the preview.

This admission does not remove tests, alter their level, weaken assertions,
change product contracts/thresholds/budgets, revive spent authorization, or
authorize a Provider/media/browser operation by itself. It does not satisfy
formal B6/B7, independent semantic review, Stage B, Stage C, Stage D/E, V3-6,
V3-7 or V3 closeout requirements. No failure may be relabeled PASS. Full L2
acceptance remains due before formal release, not before a bounded feedback-only
preview.

For a bounded feedback preview, §4A replaces the older sequencing that placed
`PREVIEW-FULL` before every preview. It does not waive §4 for formal release or
turn the feedback window into formal acceptance.

## 5. Current Debt, Not New Development Gates

The13 mechanism/oracle groups in recovery64/65 remain recorded. On resumption,
triage them in the SAME package: current wrong-task/data leak/destructive cleanup
or broken normal path -> core repair; extra process fault timing and exhaustive
negative permutations -> L2 before PREVIEW-FULL. No unknown is a PASS, but an
auxiliary diagnostic UNKNOWN is not by itself a reason to stop unrelated UI work.
Do not require another full static-only audit cycle for each helper edit.

The original429 remains historical. USER restoration led to actual core/L1
returns72-74; the final portable task exited/released. Stage C card02/baseline03
now authorize the next sole original-chain UI writer. Held16/private files are
not reopened; dynamic execution-control records the actual dispatch.

## 6. Commands And Reporting

```bash
# Census/check and dry plans; these never import target tests.
node scripts/v3_test_plan.mjs --check
node scripts/v3_test_plan.mjs --phase=development
node scripts/v3_test_plan.mjs --phase=preview
node scripts/stage_b_b5_3/test/run_offline_suite.mjs --list
node scripts/stage_b_b5_3/test/run_offline_suite.mjs --phase=preview --list

# Development selection only, once the relevant execution scope permits it.
node scripts/stage_b_b5_3/test/run_offline_suite.mjs

# Full Stage B OFFLINE gate, only in the pre-preview admitted batch.
node scripts/stage_b_b5_3/test/run_offline_suite.mjs --phase=preview
```

The old no-argument Stage B command NOW MEANS DEVELOPMENT L0/L1, not full suite.
All future full-gate call sites must pass `--phase=preview`. Historical receipts
describe their original argv/semantics and remain immutable. A development pass
must never be published as OFFLINE SUITE PASSED or stage acceptance.

Use event-driven worker reporting. No repeated live-status polling or identical
status-only user messages. Report changed facts, actionable blockers or a stage
exit; a live worker is a wait, not a completed feature or a need for USER approval.

Every real stop states current phase, completed scope, remaining outline and next
owner. No giant evidence packet for an ordinary local edit: retain commands and
root-cause notes in the work card; generate one acceptance record per frozen batch.

## 7. This Maintenance Batch

- Repository census after the core L1 addition:371 complete modules,
  L0=2 / L1=6 / L2=360 / L3=3.
  These are module counts, not individual assertion/test-case counts.
- Selector self-tests:7 passed,0 failed, exit0. Covers default development,
  explicit preview, unknown/mixed deferral, inventory drift and real Provider
  exclusions. Independent read-only review found two legacy real Provider
  scripts; both were corrected to L3 and the same reviewer confirmed closure.
- Actual default Stage B development entry:39 passed,0 failed, exit0 across
  three complete pure test files.73 other Stage B modules were deferred, NOT
  counted passed. This was not the complete offline gate.
- Inventory check, execution-control, stage-packet, delivery-plan checks and
  diff whitespace check:exit0. These are maintenance checks, not product PASS.
- Entire Runtime, entire Stage B, relay, browser/media/Provider operations and
  private recorder qualification were NOT run. Stopped16 implementation hashes
  still match recovery68. No original writer restoration, Git commit or push.

## Current Planning Note (2026-11-24)

Actual190 accepts ordinary C3 source183. First full195 retains its native/fixture
reds; native197 is qualified by real16-case198, coherent fixture201 by L1_6 and
whole11-owner180. Current final source204/matrix205. Older133/135/136 are history,
not current dispatch.

Version/dependency metadata alone does not qualify a complete native batch:
first verify real descriptor capabilities, compatible parent/isolated-child ABI
and real isolated decode/PNG/cleanup with existing owners, without guard changes.
Full-suite deadlines cover the actual serial corpus; timeout is not product
failure or PASS. These environment prerequisites add no new platform or per-bug
full-suite gate.
