# Development Workflow Specification

Version: 2026-11-20. Owner: Codex coordinator. Approved by USER for process,
planning, bounded workspace organization and Git synchronization. This is NOT
permission to restart the spent P2 invocation, call a Provider or start media.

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
| Codex coordinator | Scope/architecture, critical path, impact decisions, machine state, evidence verification, Git | Self-sign independent acceptance of contributed implementation |
| ClaudeCode sole implementation writer | Admitted code/test/tool package, self-validation, actual handoff | Alter frozen requirements or sign its own exit |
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
Codex remains documentation/maintenance owner. Any later implementation dispatch
must be recorded in dynamic authority; this specification itself resumes no CLI.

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

## 4. Design -> Implement -> Validate -> Accept

1. Identify actual gap and smallest owner boundary; reuse valid accepted design.
2. Prove a production producer-to-consumer vertical path before expanding fixtures.
   Replace only declared OS/network/model boundaries, not the owner being proved.
3. Implement the admitted package continuously. Record failures by root cause,
   not test count. Routine failures stay inside the workpack, not new milestones.
4. Run focused cases, then affected consumer composition. Once stable, run the
   required complete gate ONCE for that source snapshot. Preserve every attempt.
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
| One implementation owner | Exact positive/negative plus actual consumer composition |
| Shared Runtime/frontend behavior | Required complete Runtime/frontend gate after stabilization |
| Process/control/evidence harness | Actual producer/consumer and process terminal, not string-only evidence |
| No related drift | Reuse prior gate with scope/hash and written impact rationale |
| Public contract/security/denominator change | Explicit prospective decision/freeze before implementation |
| Privacy, identity, revocation, unknown critical proof, cleanup failure | Block acceptance; no fake PASS or hidden skip |
| USER stop, ClaudeCode429, unknown owner/concurrent source drift | Stop new work; exact owned finality/safe cleanup only |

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

At every stop report P0-P5 status, full V3 remaining outline, current coordinate,
last accepted scope, actual blocker, next owner/action/permission and copyable
goal file. H-PREVIEW feedback is not Stage E/E3 signature. Stage D/E, expanded
V3-6 matrix, independent V3-7 exit and V3-CLOSEOUT-R retrospective remain required.
