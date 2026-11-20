# Source Readiness Owner Composition

PROPOSAL / NOT IMPLEMENTATION ACTIVATION. Same source-readiness batch; all
source/tool/test writes and test commands are currently held. This replaces
repeated local-sampler repair with actual-owner composition, not a narrower T2
target or a relaxed cleanup rule. Historical real order2 first cause UNKNOWN.

## Actual Inputs

Static06 source11 is frozen, snapshot SHA-256
d0b29e26e23b8487d2a7c8459f66f499a68c66795fab3f1f2a9b1e75d3e344e1.
owner-positive-02 is actual3fail/2pass/48deselected85.57s, original1/wrapper1,
off mode; parser/D6 owner unit passed, all three S1 routes remain selected-
representations-missing. Source/tool identities stable and wrapper groups closed.
No F1/S5/full-gate/T2 acceptance is inferred. Earlier owner-positive-01 is retained.

Read-only causal advice01a1ca15-d73b-7a63-b78b-e683ce47f640 proves an actual
projection precedence defect but does NOT prove it caused all three failures.
Custody advice01a1ca15-d71a-7ff3-9e55-2f2faa3079ee identifies the actual detached
owner handoff gap; qualified wrapper group closure alone cannot close it.

## 1. Disjoint Projection Authority

Pinned yt-dlp traverse semantics produce [] for absent/null/empty requested_formats
in the existing selected-subformat projection. The SINGLE dictionary omits null
fields, so missing acodec is not an explicit audio-absence declaration. Current
parser incorrectly prefers ANY FORMATS list, including empty, over SINGLE.

Propose the minimal existing-parser correction:

- Bounded uniquely occurring strictly parsed FORMATS and SINGLE records.
- Nonempty FORMATS: validate it completely; wrong entry/cardinality/ID refuses,
  never fall back to SINGLE when a claimed nonempty selection is invalid.
- EXACT FORMATS:[]: consume one independently valid SINGLE projection, then
  require the unchanged authenticated selected-source ID/source/part binding.
- Missing, malformed or wrong-type FORMATS is not the pinned empty-list sentinel.
  Do not silently normalize or substitute arbitrary malformed projection bytes.
- Preserve original unknown versus explicit none through the existing approved
  exact private-v2 profile and ALL physical audio/WAV/time/hash qualification.
  No codec/ID/dimension invention, selector/download/probe/request change.

Add minimal actual-download-owner observations around the existing parser calls:
occurrence count, parse/type/list-count class, SINGLE object/audio-field class,
source record version/admission, ID agreement/profile boolean and chosen branch/
representation outcome. Only booleans/counts/fixed enums; no raw stdout, IDs,
codec values, paths, media reopen or extra request. Preserve per-call facts so
aggregate counters do not hide zero-length arrays or unrelated extraction calls.
This is private synthetic fixture evidence, not new public/producer-v3 fields.

Actual replay must still reach durable source, semantic/catalog and independent
workspace binding; honest explicit-none and multi-audio negatives remain. A fix
to a source-proved defect does not retroactively establish historical causality.

## 2. Compose The Existing Custody Owners

Remove the duplicate Node arbitrary-PID/sampled-PPID killer. Do NOT replace its
claims with wrapper-group-empty implying everything closed.

| Resource | Actual owner and proof |
| --- | --- |
| Node test / non-detached explicit carrier | Unchanged qualified wrapper's actual process-group receipt and child original exit/envelope/guard facts |
| Detached fixture transport roots | Existing successful Popen seam/_OwnedTransportProcess and production _run: captured ownership, stop/deadline, drain/reap/residual-group refusal/cleanup |
| Other actually reached fixture groups/listeners/workers/roots | Their existing reached owners' original terminal/cleanup evidence, not listener-registration as universal inventory |

The necessary addition is attempt-local CUSTODY DATA at those existing successful
spawn/terminal boundaries, outside carrier memory, under the already bound owned
root. Bind run/attempt plus original spawned PID/start identity and detached group;
preserve original exit, cleanup result and unknown state. No credentials, raw
argv, paths, user content or Provider response. Exact versioned private keys and
owner-only atomic/append semantics must be fixed in the implementation handoff.

Parent timeout first requests the EXISTING task/owner stop and waits boundedly
for existing _run/finally cleanup. Only then settle carrier/wrapper; forced death
before detached-owner closeout is NEGATIVE/UNKNOWN unless retained custody can
complete that exact owned cleanup. Missing/unreadable/incomplete custody is never
zero/closed, and must not enable a success or guessed-PID/group signal. Keep exact
root identity and unknown versus actual disappearance distinct. No process-name
kill, global unrelated discovery, new sampler, private-tool edit or install.

Fixture _owned_group_alive currently treats arbitrary OSError as absence; do not
reuse it as an acceptance oracle. Reuse the production conservative owner or
return unknown/failure. Successful same-run result requires all ACTUALLY reached
owners reconciled closed plus qualified wrapper closure, not only the direct
carrier PID. Sampling cannot be described as universal descendant observability.

An abrupt pre-handoff death is a concrete known gap, not an automatically passing
case. This proposal does not claim universal-fork containment or authorize such
an uncontained fault. If the bounded route cannot honestly reconcile resources,
stop with original failure/unknown and exact retained custody; obtain an owner
decision rather than extending a sampler or pretending cleanup passed.

### Exact Bounded Handoff Candidate

These are proposed PRIVATE TEST custody contracts, not product/public schemas.
Node creates a fresh0700 scope under its bound owned root and supplies exactly
attemptId/runId/inputBindingSha256/root via explicit test-only child environment.
Python verifies containment/no symlink and uses that scope only. The input binding
hash covers actual payload, interpreter/guard/carrier/app/fixture source hashes.
Do not embed a file's own hash back into its source or create a self-hash cycle.

One owner appends and fsyncs owner-custody.jsonl, with strict versioned records:

```text
{
  schemaVersion: "navia-s5-owner-custody/v1",
  attemptId, runId, inputBindingSha256,
  sequence, event, owner, identity,
  originalExitCode, cleanupState, reason
}
identity = null | {pid, startToken, pgid}
event = scope_opened | spawned | terminal | scope_closed
owner = scope | fixture_transport
cleanupState = pending | closed | failed | unknown
reason = none | identity_unreadable | custody_missing | custody_invalid
       | cleanup_failed | forced_before_closeout
```

Exact keys, finite integer sequence starting0/strictly increasing, positive pid/
pgid and canonical numeric-string startToken. Null startToken is allowed ONLY
as unknown evidence and can never authorize a signal or closed verdict.
originalExitCode is a real signed integer or null when unmeasured, not inferred0.
Scope events use null identity; spawned/terminal events bind the same captured
actual identity. No duplicate/conflicting terminal, gaps or changed bindings.

Capture detached group at the ACTUAL successful Popen(start_new_session=True)
boundary; never fetch an arbitrary new pgid. Emit terminal facts only AFTER
production _run's real success/exception cleanup, using its conservative owned-
group check, not merely communicate() or the permissive fixture helper. Parent
reconciles every spawned group with its own terminal record; missing/unreadable/
partial/unclosed scope is failure/unknown. Capture/mutation must delegate the
original owner without changing command, result, exceptions or stop behavior.

Stop request is a separate Node-owned atomic record with exact keys:
schemaVersion="navia-s5-stop/v1", attemptId, runId, inputBindingSha256,
requested=true. Child accepts ONLY matching scope and invokes the existing
task-stop/cleanup owner through the fixture's established controlled-stop path;
no replacement stop Event that the actual _run never consumes. Signal handlers
must not run store/network work or claim cleanup; use the existing controlled
thread/owner pattern and close that thread in finally.

Preserve the helper's SINGLE120-second envelope: request stop at110seconds,
settle by120seconds, not120plus a new grace budget. Outer F2/F5 deadline and
all inner product limits remain unchanged. On forced carrier death before all
detached closeouts, preserve unknown/negative; do not invent missing identities
or signal guessed groups. Root kill remains its bound ChildProcess owner, never
the removed global sampler. Qualified wrapper terminal group proof is separately
required. Existing capture bound remains; truncated output cannot pass.

Do not add other actually reached detached-owner types as unexamined enum
defaults. If this pinned route reaches one, identify its original owner and
propose the exact handoff before extending. Nondetached setup processes/threads
are covered only by their actual carrier/wrapper group lifecycle; listener
registration alone is never full inventory. Persist structural route result
before removing exact test work roots; retain custody/raw exits under the original
parent deadline, never a later wrapper default.

Bounded proof: actual normal S5 plus existing controlled-stop composition with
custody already published; missing/foreign/partial custody must refuse. No abrupt
pre-handoff forced-death fault is enabled by this packet. This explicit boundary
does not claim universal containment or excuse an actual cleanup failure.

### Stop Mapping And Scope Finality Decision

Actual production mapping is app.py execution route register_stop_signal(taskId,
lambda: media_processing_handoff_owner.request_stop(taskId, "task_cancel")) BEFORE
acquire_input. _run consumes that SAME owner's stop_event(taskId). The fixture
observes successful original registration/actual execution ordering, never seeds
a substitute Event or records callbackRegistered=true from intent alone.

The fixture's existing controlled-stop thread is bound to the ACTUAL created task
and acquisition tuple before execution. On matching Node request it calls actual
coordinator.cancel(taskId). Executing409 is only acknowledgement of in-progress
control; verify the real handoff event is set, not HTTP409 as cleanup proof.
If acquisition is already terminal, cancel returns without emitting stop: call
the SAME media_processing_handoff_owner.request_stop(taskId, "task_cancel") to
stop any later processing, and read that SAME event/reason. This is explicit
synthetic test cancellation, not natural credential expiry or a new stop policy.

Before task creation, retain stop pending and do not start acquisition after it;
no fabricated task/event acknowledgement. After route_finished, make no new work:
accept only already reconciled resource closure, never invent event delivery.
Any stop-requested normal positive is not PASS merely because the route later
returned200; classify the actual timeout/cancel outcome distinctly.

One PRIVATE atomic final owner-stop-ack.json has EXACT keys:
schemaVersion="navia-s5-stop-ack/v1", attemptId, runId, inputBindingSha256,
taskBinding, phase, callbackRegisteredBeforeExecution, stopRequested, eventSet,
stopReason, stopThreadJoined. taskBinding is null only before task creation,
otherwise exact taskId/acquisitionRecordId/sourceIdentity/dependencyGeneration
read from actual owners and cross-bound to the same returned route/context.
phase is before_task/executing_acquisition/after_acquisition/route_finished;
eventSet is actual boolean or null only without an actual task, stopReason is
the actual frozen task_cancel reason or null, never a custom inferred reason.
The joined flag is from actual thread termination, not assigned as intent. These
are PRIVATE synthetic task identities; no raw content/credentials/public payload.

Custody append/fsync failure latches qualification UNKNOWN/NEGATIVE. Allocate
sequence monotonically before attempted append; never rewind or repair a partial
line into a success. Preserve original product return/exception while separately
failing custody admission; no lost birth may become an empty closed scope.
scope_closed can declare closed ONLY after the route has ceased producing work,
every actual birth has exactly one real terminal closeout, control/stop thread
has actually joined, exact test work-root cleanup is known, and there is no
latched custody failure. Otherwise record failed/unknown or leave incomplete;
parent must reject, not default missing state to closed. No spawning after final
closure; an unexpected attempted late spawn independently fails qualification.

The110/120-second envelope is a bound, NOT a promise production cleanup will
finish within10seconds. Preserve actual nonzero/unknown if it does not. Do not
change real cleanup, request or observer budgets to make the qualification pass.

## 3. Remaining D6 Detail

Tag known invalid ObserverLimits/strict integer state checks at their actual
budget import/merge decision boundaries. Preserve every public code/detail,
threshold, math, timeout and remaining allowance. Unknown exceptions remain
unknown; a valid expired carried budget is real exhaustion, not malformed input.
Reuse existing diagnostic vocabulary, no new public or private-v3 enum widening.

## 4. Same-Batch Execution Plan

Review this bounded owner architecture, then original sole CLI only, existing11
maximum with actual static06 BEFORE, static checks only. No private-tool or
shared-tracker edits; if an extra owner is truly indispensable, report concrete
reason before expanding. Preserve old attempts and dirty unrelated work.

Bind exact current source/outputs, then one serial bounded real S1/negative/
projection/D6 replay and separately exact owned-assets S5 readiness composition.
Only after actual focused results and concentrated static closure run complete
F1/F3 and impact-required serial Runtime/whole Stage B, then independent I1.
No new macro stages, synthetic green substitute, user reauthorization loop,
live candidate or B7/C activation. H-preview remains the actual goal after B6,
independent semantic review and B7/C, not diagnostic-only completion.
