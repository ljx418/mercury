# Development Workflow Specification

Version: 2026-12-04. Owner: Codex delivery coordinator. Latest USER explicitly
requires durable memory/process revision and one outcome-oriented H-PREVIEW goal.
This process revision itself starts no product, Provider, media or CLI operation.

## Outcome Delivery And Handback Policy (USER, 2026-11-27)

## Efficiency Amendment (USER, 2026-12-02)

USER authorizes removing restrictions whose only effect is redundant scheduling
or unrelated qualification work. For one accepted delivery package, Codex must
carry design, implementation, focused verification, independent review, control
binding and eligible execution forward without turning each into a new USER
goal or asking for routine continuation. Run affected L0/L1 checks while
editing, then one consolidated package gate; preserve the 411-module matrix as
evidence and a later release/Stage closeout suite, not a preview-entry veto.
Reuse unchanged receipts only when source identity and digest still match.

This authority does not remove execution boundaries: fresh run and
authorization identities, exact source scope, request/time/resource ceilings,
zero retries/reserves/substitutions/concurrency, 429 and unknown-ledger stops,
source/Provider identity, privacy, independent review, actual process-exit
observation, cleanup certainty and human feedback remain binding. When a
boundary blocks an operation, finish useful eligible offline work and report
the exact cause; do not silently relax it or repeat the operation.

## No-Loop Delivery Amendment (USER, 2026-12-04)

The delivery target is one usable, complete Stage C human-preview package. Do
not create a new USER goal for each internal test, review, document, or ordinary
correction. At the same time, never convert an unavailable execution gate into
an implied permission: the current Execution Control remains the sole dynamic
authority for actual operations.

### Remove Redundant Budget Gates

- Do not impose project-level token, elapsed-time, test-count or review-count
  quotas on eligible offline development. Within an admitted work package,
  do not create per-fix budget approvals or separate continuation gates. Use
  affected L0/L1 checks during development and reserve unrelated L2 for release.
- For a new H-PREVIEW, use one reviewed operation envelope and one admission
  decision. Remove duplicate process-only caps that have no distinct owner or
  risk to control; derive projections from the controlling plan. Do not carry
  a spent operation's caps forward as defaults for a new operation.
- Zero on an inactive gate means execution is closed, not that an authorized
  workload was sized at zero. Do not edit an inactive record to open it. Keep
  frozen product limits, upper bounds on real effects, deadlines, request
  accounting, authorization, and resource cleanup. If a frozen cap is shown
  to obstruct the required user path, submit one versioned change with the
  failing evidence, minimum adequate replacement, and impact; do not substitute
  unlimited calls or retries. This amendment itself authorizes no operation.

### Package Admission And Parallel Ownership

- Treat the frozen package, not each corrective file or reviewer return, as
  the unit of offline admission. When a hard-coded scope-path registry forces
  repeated source edits, prefer one reviewed, fail-closed offline profile that
  binds the exact package manifest, file list, independent review digest and
  zero external budgets. Do not accept arbitrary paths or unreviewed proposals.
  Existing verifiers remain authoritative until that change is admitted and
  validated. Do not make a repeat of the same refusal a new work item.
- One writer means one owner of each overlapping write set, with Codex the sole
  production integrator and real-run operator. It does not serialize read-only
  work. At package start, dispatch independent critical-path support when it can
  run alongside local work: one read-only review of the boundary and one
  disjoint test/acceptance evidence inventory. Give each its inputs, allowed
  effects, output, and owner; integrate once instead of restarting reviews.
- Use an isolated worktree only for admitted, non-overlapping edits with a named
  integrator, exact base and path inventory. Never clear an existing dirty tree
  or duplicate large assets for routine reads. ClaudeCode/Orca workers require
  current dispatch authority and confirmed role; do not restore an old window by
  default. If a worker is unavailable or hits 429, stop that lane and keep other
  eligible work moving. No automatic retries, fallback keys, models or owners.
- For an explicitly delegated ClaudeCode lane, default to early dispatch of a
  small, independent read-only task (for example, causal review or acceptance
  evidence mapping) instead of waiting for a full implementation package.
  A single current execution-control record can admit that lane for the whole
  named package: exact input paths, no writes, no real operations, and a bounded
  deliverable. This does not open the normal implementation or live-operation
  gate. Prefer one read-only worker in the current worktree; require an isolated
  worktree and a declared, non-overlapping write set only for delegated edits.
  Stop ClaudeCode on 429 without retry; the coordinator continues eligible work.
- Keep one heavy suite or real operation at a time. Light read-only tasks may
  run alongside it. Track dispatched roles, artifacts and actual owners, not a
  target number of windows. If a task cannot be delegated, record the concrete
  dependency or permission that made it serial, rather than silently skipping it.

### Before Validation: One Admission Freeze

- A single user decision may cover a sequenced package: offline work and
  independent review, one local qualification, and a conditional real run with
  explicit targets, counts, stop rules, side effects and cleanup. Register it
  once. A passed internal gate advances automatically to the next covered
  action; review, source freeze, and record publication are not user handoffs.
  Report progress without waiting for a reply. Ask again only if the remaining
  path needs materially different authority (for example, another real
  attempt after an explicit no-retry limit), or a product/safety decision.
  For repeatable future work, accept an explicit standing envelope with a
  target set, expiry, aggregate ceiling, permitted recovery and exclusions;
  never infer unlimited retries or reuse a consumed one-shot identity.

  When the USER explicitly sets a time-bounded standing decision without an
  extra aggregate quota, do not invent a per-attempt approval or an aggregate
  policy ceiling. Keep one decision reference and account for every new run;
  preserve product per-run limits, actual stop and cleanup deadlines, and
  credential and ownership boundaries. Clean up and fix or classify the first
  failure before running again. Study repeated signatures before another live
  attempt; do not spend a retry to replace missing attribution. Apply expiry,
  revocation and out-of-scope stops; ordinary internal gates do not stop the
  goal for USER input.

- Keep three records separate: the USER decision (effects, targets, original
  window and aggregate/per-effect ceilings), the standing envelope bound to
  that decision, and each independently reviewed machine plan. Each run
  allocates a fresh identity and debits a durable slot before launching.
  Registration, checkout reconciliation and new source checks inside those
  bounds are internal; they are not user approvals. Serialize live runs
  behind proved predecessor closeout; a partly reserved slot stays spent.
  Ask once only when authority is absent, expired, exhausted, revoked or
  materially exceeded. Do not use a new envelope file to reset the same
  decision's spent allowance. See the
  [H-PREVIEW authority handoff](gc-stage-c-visual-workspace/242-hpreview-standing-authority-rollout.md).

- The Stage B/C Node runner consumes the test policy directly:
  `node scripts/stage_b_b5_3/test/run_offline_suite.mjs --phase=preview`
  runs the bounded H-PREVIEW owners and their named cases. For a known change
  set, add repeatable `--changed=<repo-relative-path>` for the affected
  rehearsal only; an undeclared path refuses rather than silently omitting
  coverage. The unfiltered bounded preview still runs at integration.
  `--phase=release` retains the complete offline Node matrix without real
  effects. Do not substitute the Stage B/C Node runner for other formal
  contract or Runtime qualification obligations. `v3_test_plan.mjs`
  and `--list` inspect the same selection without executing it.
- Record executed owners/cases, elapsed time and deferred items. An omitted
  check is not a reused pass; a reused receipt must independently bind the
  unchanged input and evidence scope. No test command activates a real gate.

- Freeze one source/build/dependency identity and one acceptance matrix for the
  whole package. Map every required row to its owner, direct oracle, command,
  budget, expected result, and evidence path.
- Prove the real producer -> persisted receipt -> consumer path offline with the
  smallest representative positive and negative composition tests. Do not use a
  live operation to discover missing fields, ambiguous failure codes, or a
  missing cleanup owner.
- Validate the exact downstream schema and execution envelope before creating
  or consuming a run identity. Run governance/preflight once after all required
  inputs are frozen; a failed prerequisite is fixed in the same package.
- Separate feedback-preview admission from formal Stage B/B7 and release
  acceptance. The preview policy may select its approved risk-based subset; it
  does not remove formal rows or relabel deferred checks as PASS.

### During Validation: One Causal Loop Per Failure

- On the first failure, preserve the original command, exit, failing assertion,
  source identity and truthful terminal. Classify it as product, fixture,
  harness, environment, or external service before editing.
- Never rerun an unchanged failing command or repeat a paid/external action to
  see whether it passes. Make one root-cause correction covering the affected
  producer, consumer and tests, then run the discriminating affected L0/L1 once.
- If the same failure signature recurs after that correction, stop that test
  lane and perform one owner/transition/root-cause review. Do not keep changing
  thresholds, add observer layers, or relaunch a fresh real operation to probe
  the same cause. A distinct new failure may be handled in the same frozen
  package if its scope and budget remain valid.
- After the package is stable, run one consolidated qualification batch for
  obligations that are actually required at that gate. An interrupted batch is
  NOT COMPLETE; completed subgroups cannot be summed into a suite PASS.

### After Validation: Impact-Based Deferral, Not Silent Waiver

- Block preview for a known defect in the primary user path, incorrect source or
  task binding, data loss/corruption, security/privacy/auth boundary, unsafe
  cleanup, crash, or any Fatal/Major obligation required by the active gate.
- A low-impact visual/polish issue may be recorded as deferred only when the
  core action remains usable, there is a clear workaround, no frozen contract or
  required acceptance row is violated, and the user impact, owner and revisit
  trigger are recorded. Do not spend another real run merely to polish such a
  non-blocking issue. User feedback may reprioritize it after preview.
- Keep FAIL, NOT RUN, RISK ACCEPTED and NOT APPLICABLE distinct. Risk acceptance
  can disposition only a gate-permitted non-mandatory item; it cannot waive a
  frozen requirement, security boundary, denominator, or formal exit criterion.

### Framework And Harness Cost Controls

- Keep one authority: `v3-execution-control.json`. Stage Packet and narrative
  documents are projections/navigation. Verify them against that authority;
  do not let copied status prose become a second permission source.
- The harness should exercise the smallest decisive production composition at
  L0/L1. Exhaustive mutation, platform permutations and unrelated environment
  probes remain L2 debt unless the changed boundary or formal gate requires
  them. Run consolidated L2 once at the appropriate package/release boundary,
  not per bug.
- Retain independent noncontributor review of the final changed package, but
  consolidate findings and corrections before the final review. Do not spend a
  separate review cycle on every ordinary intermediate edit.
- Current coordinate, blocker, test status and next owner are summarized in
  `AGENTS.md`, `agent-continuity-memory.md` and `v3-next-goal.md`. On each new
  outcome, update those current summaries together; historical evidence remains
  immutable and explicitly historical.

Workpack242 actual lessons (2026-11-30): HTTP200/nonempty SSE/done proves transport,
not model origin or semantic success. Original Runtime may emit typed local
deferred events without a fallback flag; observers must preserve that distinction
and validate attribution identity, not scan answer text or count admissions as
Provider HTTP calls. Keep raw false-green parser history plus an explicit semantic
correction. A model-shaped mock result is not proof a model stub was invoked.
Ad hoc TestClient/app imports must bind an isolated owned database and storage
environment BEFORE import; production stores are constructed at module load.
If isolation/impact is uncertain, do not erase original records or claim no change.
CLI429 preserves partial edits but halts that actor. Read-only coordinator audit
and owned planning can continue; no automatic owner takeover, session/key/model
reroute or live run of an unfinished producer/consumer version pair.

Qualification collection lesson: module-local test isolation must not rebind
process-global DB/storage variables after another test imported the shared app.
Canonical conftest owns an already-bound suite; standalone fixtures must bind
before first import without stealing that owner. Add one real collection-order
control when introducing app-importing test modules. Repeated common-fixture
errors justify a recorded bounded interruption and causal first-error run;
interrupted coverage stays NOT COMPLETE, never PASS. Repair the fixture owner,
not guard logic or assertions, then resume invalidated qualification together.

This is the current scheduling rule and supersedes older checkpoint-per-turn,
design-only-goal and CLI429-global-stop language below. It does not waive actual
execution prerequisites, frozen contracts, budgets or independent/human gates.
Durable USER preferences: `agent-continuity-memory.md`; active runnable prompt:
`v3-next-goal.md`. AGENTS is a short entry, not an append-only task transcript.

The delivery unit is a usable user path, currently H-PREVIEW. Design, review,
admitted implementation, focused checks, coherent qualification, eligible real
operation and preview preparation are phases INSIDE that package. A phase is not
a new USER goal. Do not finish an executing goal merely because a helper was
fixed, a test passed, a draft was written or an independent reviewer returned.

### Internal Barriers Are Not USER Handbacks

| Event | Coordinator action within the same package |
| --- | --- |
| Design or source scope incomplete | Complete the owner/consumer/oracle analysis and workcard; do not ask USER to resume design |
| Ordinary test failure or review NOT_READY | Consolidate related causes, fix the package, recheck affected proofs |
| Review READY or coherent checks complete | Activate the next eligible phase under existing authority and actual prerequisite proof |
| Internal HOLD/source freeze | Hold the affected unsafe action; perform eligible review, diagnosis or preparation; do not equate HOLD with waiting for USER |
| External429 or unavailable dependency | Stop that request/CLI lane without automatic retry; continue useful eligible offline work |
| Possible frozen-contract conflict | Finish the exact impact, alternatives and prospective technical review before deciding whether a genuine USER decision is required |
| Usable H-PREVIEW | Hand back the actual URL/window, steps, expected results and limitations for USER feedback |

Only these reasons justify ending an executing delivery goal:

1. A usable human preview/acceptance candidate is ready for actual USER feedback.
2. A concrete material scope, contract, security or spending decision genuinely
   exceeds existing authority. Supply the counterexample, minimum versioned delta,
   impacted owners/oracles, alternatives, cost and recommendation ONCE. An
   unfinished design or generic "may I continue?" is not such a decision.
3. An evidenced external incapability remains and useful safe in-scope work is
   exhausted. Name the exact condition that would permit resumption; do not
   invent backend recovery or keep retrying a paid request.
4. USER explicitly stops or pauses the work.

A USER request solely for a report, plan, prompt or process change can be answered
without starting delivery. That exception cannot be applied to internal artifacts
while an executing delivery goal remains active.

Before a final response, record the handback reason and check for useful eligible
next work. If that work exists, give a commentary update and continue. Coordinator
may update ordinary workcard/owner/file scope within the approved user purpose;
it must not treat that maintenance as new public-contract or live authority.
Existing mandatory-stop enums are ACTION BARRIERS, not automatic final responses.

One writer, one heavy job and concentrated noncontributor final review remain.
Two same-cause failures trigger one direct causal check inside the package, not
a new stage, observer platform, USER approval cycle or tolerance increase.
Measure routine USER reapprovals, per-bug full reruns and delivered user-path
steps; targets are zero, zero and increasing respectively, not asserted savings.

### Actual Owner And Decision-Wait Corrections (Workpack242)

For an external failure, classify from the existing typed upstream transport
fact, not a local wrapper503. An actual429 stops that paid lane without probes,
retry loops or key/model changes. A pre-graph synthesis failure proves nothing
about a newly qualified graph profile. Finish safe evidence/disposal/document
closeout before a genuine external-blocker handback; retain unknown recovery
time and do not turn capacity restoration into repeated ordinary authorization.
Keep qualification receipts small but scope-bearing: selector plus actual exit
and output digest. If old bare success receipts collide, preserve them and bind
the actual output in an explicitly post-completion descriptor, not a fake rerun.

An exact semantic refusal stops an unchanged paid lane. Same-purpose prompt
clarification with unchanged Provider, schemas, grounding, thresholds and budgets
is eligible OFFLINE under actual USER14 scope after independent prospective
review and a separate versioned freeze. Keep original bytes immutable; bind the
new profile through the actual loader, sealed data closure and outbound/input/
receipt hashes. A new version is not itself a new USER authorization gate.
Only a material change of purpose, witness semantics, budget or deliverable
needs a genuinely new decision. Do not use a core-only preview as the full goal.

USER has now approved revising the ZERO-error audio-time requirement toward
bounded engineering compatibility. Do not keep asking approval of the earlier
piecewise-only proposal as if it were the sole route. Separate exact identity/
authorization constraints from approximate time/quality dimensions. For time,
select an explicit whole-track and endpoint budget with distinct sub-budgets;
never reset tolerance per frame or tune the cap to a failed run. Use the bounded
audio compatibility spec's alternatives; USER now selected B and exact versioned freeze is recorded in242's current
implementation card. Implementation/native proof still is not a new live grant.

Before prospective contract review, check actual producer/storage/consumer facts:
a memory-only result is not an immutable file, a shape fixture is not an actual
consumption fact, and a helper is not the complete publication path. Include the
real persistence, restart and bound-snapshot handoff in the SAME workpack.
Check source-profile eligibility before paid synthesis when an authoritative
refusal is already available; missing diagnostics never grant qualification.

When a fully reviewed material decision is outstanding, keep one exact decision
package and await the actual USER answer. Do not reinterpret an automatic goal
continuation as approval or repeatedly generate status-only turns/new workcards.
Apply the goal's blocked-audit rule once useful eligible work is exhausted;
resume on the actual decision, retaining source pins and all negative evidence.

## Long-Running Delegation And Handback

- The stage outcome owns the schedule. Design, code, affected L0/L1, review,
  and same-scope fixes are tasks in one queue, not user gates. Start two lanes
  when separate work can finish before integration: product implementation and
  either a disjoint test deliverable or acceptance preparation. Record why if
  a package stays single-agent. Do not spawn merely to satisfy a quota.
- Codex owns scope registration, integration, resource scheduling and the
  final verdict. Prefer ClaudeCode for bounded implementation when eligible
  and quota is available, otherwise use a Codex child. A task card states
  owner, writable paths, baseline, effect limits, test oracle and output.
  Use a separate worktree for overlapping branches; in the same workspace
  enforce disjoint write sets. Heavy suites and real acceptance share one
  execution lane. Final review is by a noncontributor.
- Record the task and live handle at dispatch. While a child runs, work on
  another ready card; when none is ready, wait for completion on that handle
  or use the orchestration completion notification. A timeout is not failure
  and never warrants relaunch by itself. Close completed children. Do not
  use a shell polling loop or promise an always-on supervisor outside a live
  session; resume from the durable card and actual terminal state after an
  interruption. A 429 stops that worker, not unrelated eligible work.
- Stop only at the requested deliverable, explicit user stop, or a material
  decision/external failure after all eligible tasks are exhausted. Same
  failure after a targeted fix gets one causal review, not a fresh generic
  preflight. Defer nonblocking polish; do not waive real correctness, privacy,
  custody, or frozen contract gates. Report a single combined decision with
  its impact and next owner. Do not turn repeated unchanged authority checks
  into new paperwork or progress reports.

## Continuous Closeout Amendment (USER222, 2026-11-24)

Latest USER explicitly delegates Codex takeover while ClaudeCode quota is
exhausted and asks not to repeat authorization questions. Codex is the sole
writer/operator within existing V3 scope; no ClaudeCode restart or quota reroute.
Record fresh eligible bounded operations under standing authority; consumed
identities/budgets stay spent. Actual upstream429 is an external capacity blocker,
not permission for automatic repeated requests, model/key/session changes or
fabricated completion. No per-bug full suites: affected L0/L1, then coherent
final-delta review and necessary stage-level proof.

For Linux Chromium previews, use a fresh short owned root with TMPDIR at most
32 UTF-8 bytes (238 causal environment correction). Do not use global /tmp as
the shared private temp root, change Windows scratch authority, or repeat media
runs to diagnose browser-only startup. Read239 for actual negative/cleanup and
remaining roadmap; original233 cause remains UNKNOWN.

### Progress Reporting And Recovery (2026-11-27)

Use the dated actual observation: November24 product429 is not a November27
capacity test. One readiness operation must precede another expensive media
operation; no polling/retry loop. Preserve the implementation/offline/real/formal
distinction, and track open acceptance rows rather than an invented aggregate
completion percentage. Capacity loss does not reopen an accepted implementation.
Current stage/workpack and remaining roadmap appear at every stop. Before moving
on, reconcile active links/tables; do not amend immutable past evidence. Reuse one
current workpack for ordinary corrections, with affected L0/L1 and a concentrated
final review. Full suites are not per-bug gates. Disposal deadlines are independent
operational obligations, not reasons to extend or reuse expired private DATA.
See current delivery-plan review for gap owners, options and measurable targets.

### Ownership Integration And Qualification Windows

Admission dependencies must fail as control flow, not merely print a nonzero
receipt. Check each prerequisite exit before authorization consumption or child
launch; throwing synchronous subprocess calls are suitable for short admission
checks. A consumed parent stays spent even if no child started. Preserve actual
activation time and failed admission; any reviewed correction may only tighten
its original window, never retag time or enlarge a budget. Bind the complete
operator controller and its checks, not only a displayed prefix.

Check the actual operation envelope against its downstream frozen schema before
the expensive path, not merely schema examples at preparation. In particular,
validate the exact run/registry/order/BVID Source with the full existing schema
owner before grant consumption and immediately before launch. A noncandidate
operation still obeys that grammar; its scope marker is not an extra Source key.
Keep generic capture failures distinct from proven byte drift. A minimal authored
single-field negative/positive comparison can identify an ordinary wiring defect
without reopening contracts, expanding diagnostics or replaying a spent source.

Component green is not integration green. Compose real producer/callee/consumer
owners in one small L1 test, doubling only the external inference/OS boundary.
Do not mock cleanup or the post-consumption byte validator: input ownership and
the BEFORE -> inference -> AFTER -> caller-cleanup order must agree. Add one real
native generated-input qualification before a real media operation when needed;
model presence, process exit and no residual files do not prove this ordering.

Size administrative job deadlines from the measured COMPLETE serial corpus plus
margin, separately from frozen product request/observation budgets. Persist PID,
PGID and start identity before launch. Reserve at least120 seconds before asset
expiry for stop/reap/cleanup, and capture software identities before launch rather
than rereading expiring inputs during terminal handling. An interrupted file stays
NOT COMPLETE; progress dots cannot be assembled into a qualification PASS.

Choose a new root's bounded lease to cover preparation, coherent qualification,
the allowed preview and cleanup. Never extend an existing root's deadline or
migrate its DATA to renew it. Before rebuilding a snapshot for a changed file,
check actual execution-closure membership; unrelated operator/test metadata is
not automatically an executed product-byte change. These are process rules, not
contract/permission/quality relaxations or additional USER checkpoints.

## Historical Process Amendment (USER, 2026-11-21; superseded for preview scheduling)

The then-current schedule placed complete L2 regression before human preview.
The USER-approved 2026-12-02 risk-based preview policy and 2026-12-04 No-Loop
amendment supersede that sequencing: affected L0/L1 and preview-critical gates
admit bounded H-PREVIEW; complete L2 regression remains due before formal
release. L3 actual operations still require the exact current execution gate.
This amendment continues to supersede older per-delta static admission/dual
review and B7-before-Stage-C-coding scheduling, not security or formal release
requirements. ClaudeCode429 still stops that CLI; restoring quota does not
restore an old task or override current execution control.

## 1. Authority And One Current State

- Product requirements: PRD, versioned contracts and stage gates. No process
  change silently lowers a frozen threshold, denominator or security boundary.
- Dynamic permission/result authority: `v3-execution-control.json`. The stage
  packet and delivery-plan JSON are checked projections, not separate grants.
- Current human-readable roadmap: `v3-delivery-plan-2026-11-20.md`.
- AGENTS is a short navigation and safety entry, not an accumulating transcript.
- Historical decisions, failures and manifests remain immutable. Superseded
  prose is archived with hashes; old statements headed Current never activate work.
- Conflicting permissions fail closed; perform one bounded reconciliation, not
  a new product-design cycle. Explicit USER stop overrides standing permission.

## 2. Delivery Unit And Required Work Card

P0-P5 are near-term delivery milestones, NOT new product versions. A P may contain
ordered workpacks. Continue ordinary implementation/self-test within its admitted
scope; do not ask USER to approve each file, assertion or normal test correction.

One work card records: objective/user path, requirement IDs, current source and
dependency identities, owner/file boundary, exclusions, prerequisites, ordered
steps, exact commands/budgets, observable oracle, risks, retention/cleanup owner,
independent reviewer, completion criteria and real stop boundary. Reuse existing
accepted material by reference. Missing fields are filled in the SAME work card.
No new document/major gate for every ordinary correction.

## 3. Responsibility And Capacity

| Role | Owns | Must not do |
| --- | --- | --- |
| Codex delivery owner | Current sole writer/operator under USER takeover; scope, architecture, implementation, machine state and coherent verification | Self-sign independent acceptance or invent new authority |
| ClaudeCode delegated writer, only when explicitly restored/dispatched | Exact delegated package and actual handoff, never concurrently with Codex writing the same scope | Auto-restart after429, alter frozen requirements or sign its own exit |
| Independent Codex reviewer | Final actual delta and decisive evidence, concentrated findings | Contribute to code being reviewed or reopen unrelated accepted history |
| Read-only lookahead agent | Next-stage source gaps, cases and dependency plan | Write shared product files or run another heavy suite |
| USER | Material scope/security decisions, preview feedback, formal human signature | Carry CLI logs or repeat ordinary in-scope approvals |

At most ONE product writer and ONE heavy validation job. Read-only planning may
overlap a run. Separate architecture/test reviewers only when risks genuinely
span both domains or the frozen gate requires them; do not invent dual sign-off
for every cosmetic/internal change. Existing required independent gates stay.

Before handing work back to ClaudeCode, verify actual old task/terminal status,
preserve partial changes, close the old writer scope, bind one exact new task and
send one complete prompt. Quota restoration is a USER report, not proof of backend
success. NEW ClaudeCode429 stops new CLI work immediately; no retries, replacement
session/model/key or Codex takeover without explicit USER takeover authority.
The current explicit takeover permits Codex delivery work within admitted scope.
Without that authority, a CLI stop never creates takeover permission by itself.
Any later CLI dispatch must be recorded in dynamic authority; this specification
itself resumes no CLI and a quota report is not dispatch.

### Handover And Correction Loop

- Coordinator freezes one complete work card and exact writer paths. The writer
  returns actual changes, commands, failures and unresolved risks, not a PASS claim.
- Close source writes before qualification; bind actual returned bytes and review
  readiness once. Keep tests and implementation in distinct admitted phases when
  existing safety policy requires it; do not confuse static checks with execution.
- Send ordinary corrections to the SAME implementation task. A new workpack is
  needed only for a genuine owner/scope/contract change, not each failed assertion.
- Reviewer consolidates all blocking findings in one response. Recheck corrections
  and impacted consumers, not every unchanged historical acceptance package.
- Metadata, source readiness, actual environment readiness and actual runtime
  success are separate facts. Record the next missing fact and its owner explicitly.
- A fixed code whitelist also excludes temporary helper/source/invocation scripts
  outside it. Do not write report-assembly or CLI-body drafts to /tmp for
  convenience. Administrative computations may use in-memory standard-library
  expressions; the final DATA-only report is written directly to its admitted
  private root/mode/deadline. Code edits still use apply_patch. No executable bit
  does not prove a script was never interpreted. Disclose actual deviations and
  retain exact custody facts; do not use unapproved helpers as qualification inputs.
- Before declaring a consolidated repair implemented, audit ALL relevant signal,
  wait, cleanup/finalizer and publication call sites against the existing owner
  invariant, including assertion-failure paths. A new helper's presence is not
  proof every consumer uses it. Required cases must assert acquisition/barrier,
  actual or UNKNOWN terminal and cleanup severity; written names are insufficient.

## 4. Design -> Implement -> Validate -> Accept

### Stage-Level Delivery Rule (USER Goal, 2026-11-21)

Repair the entire admitted stage package before its separate acceptance. A bug,
failed assertion or correction message is not a new stage or USER gate. One
current requirement/owner/impact table covers the package; update it in place.
Development checks are syntax/type and affected L0/L1 ONLY,
within actual resource permissions. Do not run complete Runtime, Stage B,
frontend or relay per fix. Bind dangerous/private execution once per batch;
no source-freeze/readiness/USER cycle for routine L0/L1 edits. This does not
authorize a private tool or visible action.

Once all required corrections and decisive cases are implemented, freeze source.
Noncontributors conduct one concentrated acceptance using the impact matrix and
required complete gates on that snapshot. An inherited static readiness check
is an execution-safety check, not an additional product acceptance stage. If the
acceptance fails, consolidate corrections in the SAME package and requalify the
affected proofs; preserve the failed attempt and reuse unaffected evidence with
explicit source/requirement binding. Never claim a selected run is a full gate.

Missing external authority, a new owner or versioned contract decisions are one
consolidated decision list. Ordinary in-scope repairs are not USER decisions.
Formal Stage B still needs actual machine, independent content/sentinel and B7
gates. Stage C C0-C4 DEVELOPMENT no longer waits for those formal signatures;
actual owner/scope activation and core L0/L1 readiness are sufficient for
H-PREVIEW admission when the risk-based preview policy's required gates pass.
PREVIEW-FULL and the complete L2/regression matrix remain required at the
formal release boundary, not as a blanket feedback-preview prerequisite. No
automatic Stage D/E or V3 PASS.

1. Identify actual gap and smallest owner boundary; reuse valid accepted design.
2. Prove a production producer-to-consumer vertical path before expanding fixtures.
   Replace only declared OS/network/model boundaries, not the owner being proved.
3. Implement the admitted package continuously. Record failures by root cause,
   not test count. Routine failures stay inside the workpack, not new milestones.
4. Run affected L0/L1 only during development. After the whole package freezes,
   run the consolidated gate required by the current admission: PREVIEW-CORE for
   bounded human feedback, PREVIEW-FULL for formal release. Preserve every
   actual attempt; do not stitch subsets into a full-gate PASS.
5. Concentrated independent final-delta review. Consolidate findings and repair
   together; do not re-review unchanged accepted material without an impact reason.
6. Verify real exit/custody, update state and continue to the next admitted boundary.

Two unsuccessful corrections of the same root cause trigger ONE bounded causal
review: environment vs harness vs product, real prerequisite, alternative and
cost. This is an escalation target, never a quota to waive genuine Major defects.
No indefinite cap tuning, new observers or full-suite loops just to obtain green.

## 5. Validation And Stop Matrix

| Change | Minimum validation / stop |
| --- | --- |
| Docs, plan, navigation | Existing document/control/manifest checks; no product full rerun |
| One implementation owner | Affected L0/L1 core success/ordinary failure; L2 at formal PREVIEW-FULL |
| Shared Runtime/frontend behavior | Affected L0/L1 now; preview-critical integration at PREVIEW-CORE; complete matrix at formal PREVIEW-FULL |
| Process/control/evidence harness | L1 normal lifecycle now; preview-critical lifecycle at PREVIEW-CORE; exhaustive process fault matrix L2 at formal PREVIEW-FULL |
| No related drift | Reuse prior gate with scope/hash and written impact rationale |
| Public contract/security/denominator change | Explicit prospective decision/freeze before implementation |
| Privacy, identity, revocation, unknown critical proof, cleanup failure | Block acceptance; no fake PASS or hidden skip |
| USER stop | Halt the stopped scope; exact owned finality/safe cleanup only |
| ClaudeCode429 | Stop that CLI, no automatic retry/reroute; separately authorized Codex/offline work may continue |
| Unknown owner/concurrent source drift | Hold colliding actions, preserve work, reconcile ownership; continue unrelated safe admitted work |

Distinguish implementation complete, self-tests pass, independent accepted,
machine-positive, content-positive and human-signed. None implies the next.
Optional uncommitted platform/stress permutations and minor nonblocking polish
can be deferred with owner, impact and trigger; frozen obligations cannot.

## 6. Visible Jobs, Interruption And Retention

Each live operation needs an eligible actual USER scope, fresh identity/root,
budget and admission. Spent calls/grants/runs stay spent. No silent Provider or
source replacement. Bounded diagnostic runs must be separately declared and are
NEVER candidate evidence. Do not add a live diagnostic without its scope.

Before the next live admission, verify the existing execution owner can persist
invocation/identity, process handle, signal, terminal and cleanup receipts across
controller disconnect. If that property is not proved, admit a bounded lifecycle
repair with exact files/tests first; do not build another general-purpose runner.
Await the SAME process on observation timeout; no restart. USER stop halts scope
immediately and permits only owned shutdown. Lost original exit remains UNKNOWN.

Retention owner records exact roots, purpose, deadline, deletion requirement and
actual deletion receipt. Expiry is not an automatic extension. An expired root
requires scoped identity/ownership review and exact disposal, not prefix removal
or copying its contents into Git. Root existence alone is not proof of payload
contents or compliant deletion. Diagnostics cannot become fresh candidate inputs.

## 7. Repository Hygiene And Git

- Keep source/tests/contracts and reproducible fixtures. Keep signed evidence,
  negative results and references; archive superseded navigation rather than
  moving referenced payloads or breaking manifests.
- Remove only inventoried reproducible ignored caches and missing-worktree
  registrations; inspect ownership, tracked status, symlinks and active use first.
- Existing dirty worktrees, dependencies/models, product DBs, credentials, profiles
  and private runtime roots are not disposable build cache.
- Git synchronization uses an explicit path inventory, secret/raw-media checks,
  diff checks and a normal non-force push to the configured remote/branch.
  Exclude credentials, private roots, raw media and unreviewed binaries. Retain
  local changes that cannot safely be published and report exact exclusions.
- A checkpoint commit stores work; it does NOT assert product or stage PASS.
  Record previous product work separately from this process-only change.

## 8. Measure Outcomes And Report

Per workpack track: elapsed time to real acceptance/preview; active vs waiting
time where observed; root-cause corrections; redundant complete gates; live
attempts by outcome/cause; handoffs; unclosed risks and cleanup/deletion debt.
Unknown cost/time stays unknown. Test/document count is not delivery progress.
Aim for zero unrelated full reruns and one concentrated review round; do not
claim a percentage improvement without before/after measurements.

At every permitted handback report P0-P5 status, full V3 remaining outline,
current coordinate, last accepted scope, actual blocker and next owner/action.
State whether authority already exists; do not routinely ask for more. Supply a
complete copyable goal when requested, not a new goal per ordinary correction.
H-PREVIEW feedback is not Stage E/E3 signature. Stage D/E, expanded
V3-6 matrix, independent V3-7 exit and V3-CLOSEOUT-R retrospective remain required.

## 9. Repeated-Consumer Loop Reset (USER, 2026-11-24)

Current example/evidence: gc-stage-c-visual-workspace/136-v3-progress-gap-and-loop-reset.md.
A startup failure is environment blocking, not a product negative or a reason to
reopen source. Keep held bytes and retry only after its actual cause changes.
Each active package has ONE requirement -> transition -> producer -> ALL actual
consumers/old-path removal -> discriminating ordinary oracle -> evidence/debt matrix.
A helper/test name or healthy equality is not closure of refusal/retry/finality.
Known unwritten ordinary duties are PARTIAL; do not spend independent final review
before implementation is complete. Coordinator checks completeness, not self-signing
behavior; actual noncontributor acceptance remains required. No perbug full gates.
Repeated same-cause NOT_READY requires concrete current caller/transition causal
check and coherent repair before another writer; a prior causal card does not
authorize unlimited generic helper patches. Retain accepted controls, no new
platform/fault-matrix expansion without actual impact. Unknown identity/exit/
cleanup/budget facts and real destructive/ref-leak defects never become waivers.
Maintain one concise current summary; active narrative/preview routes must agree
with machine authority. Append-only history cannot become competing Current gates.
At next-stage admission instantiate exact commands/owners/oracles once, not rewrite
whole V3 per bug. Any architecture extraction waits until stable boundaries and
explicit impact decision; no large reorganization merely to obtain preview.
