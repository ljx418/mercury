# Codex Checkpoint Blocker

The first GC-B6T implementation cannot succeed on the real first-use product
flow.

`authorizeMediaSession()` calls the new composition owner, which records the
grant and capability and immediately checks `runtimeConnected()`. However,
`LocalRuntimeAccess` is rendered only after `mediaConsentPolicy` becomes
granted, while the implementation applies the policy record to React only
after the entire orchestrator call returns. A real first click therefore sees
Runtime disconnected and terminates as `V3_MEDIA_RUNTIME_UNAVAILABLE`. The
positive test pre-sets Runtime connected and is a false green for this path.

Required correction before PASS:

1. Apply the policy/capability records during the production transition.
2. Pause in an explicit non-terminal `waiting_runtime`/progress state.
3. Resume the same logical attempt when `LocalRuntimeAccess` reports connected,
   without re-requesting permission and without duplicating acquisition.
4. Add a production-composition regression that starts with no pre-granted
   policy and Runtime disconnected, performs the trusted grant, observes the
   waiting state, then reports Runtime connected and proves exactly one
   resolve/execute.
5. Prove the runner never classifies the waiting state as a terminal failure.

## Second review: logical-attempt identity

The first correction introduces a second deterministic identity defect:

- `#taskId` is cached on the `StageAOrchestrator` instance and is never reset,
  so a later independent acquisition can reuse the prior attempt's task id;
- each resumed `#run()` captures a new tab epoch, so a page switch while the
  attempt waits for Runtime can replace the stale-tab authority instead of
  invalidating the prior attempt.

Required correction before PASS:

1. Represent the paused work as one explicit logical-attempt state containing
   its task id, initial tab epoch, credential mode and lifecycle state.
2. Preserve that exact state only across `waiting_runtime` resume.
3. Clear it on every terminal outcome and after acquisition, so a later user
   action receives a fresh task id and fresh initial tab epoch.
4. Refuse or safely settle a resume whose mode or supplied task id conflicts
   with the paused attempt; never silently change its identity.
5. Add regressions proving: pause/resume keeps one task id and the initial tab
   epoch; switching the tab while paused cannot publish; and a subsequent
   independent acquisition uses a different task id.
6. Keep the first-use regression honest: it must begin with Runtime false and
   must replace the obsolete test that expects disconnected Runtime to be an
   immediate terminal failure.

## Third review: fresh-attempt state isolation

Clearing only the attempt pointer is insufficient. The orchestrator currently
retains the prior observation, acquisition and lease after settlement. A later
fresh attempt can therefore publish `phase: waiting_runtime` while still
carrying the prior attempt's `acquisition: input_acquired` and can return the
prior acquisition/lease in `StageAResult`.

Before PASS, a fresh logical attempt must atomically reset attempt-scoped
observation/result state (`observation`, `acquisition`, `lease`, and any other
attempt-owned mutable fact) before its first transition. A paused resume must
not reset it. Add a regression that completes one attempt, starts a second with
Runtime disconnected, and proves its waiting observation/result contains no
task outcome, lease, failure, or acquisition fact from the first attempt.

## Fourth review: credential-mode resume race

The sidepanel chooses `credentialMode()` again in `composition.resume()`. On
first use, the click necessarily occurs before `LocalRuntimeAccess` has
connected and before portal settings have been loaded, so the attempt can pause
as `leased`. When Runtime connects, the asynchronous settings read can switch
the current mode to `configured` before the resume effect runs. The identity
guard then correctly rejects the resume, but success depends on callback timing.

The composition seam must retain the credential mode of the paused logical
attempt and use that exact mode for its Runtime resume. It may read the current
mode only for a genuinely fresh attempt. Add a deterministic regression that
changes `credentialMode()` from leased to configured while waiting and proves
resume keeps the bound leased attempt, performs one acquisition and emits no
attempt-conflict code.

## Fifth review: lock the original causal seam

The first-use regression currently does not provide or assert the composition
seam's `onRecords` callback. It manually flips the Runtime double after seeing
`waiting_runtime`, so removal of the mid-transition record delivery would not
fail the test even though the real React surface would again never render
`LocalRuntimeAccess`.

The regression must capture `onRecords` from the real composition seam and
prove that the granted policy and available capability are delivered before
the waiting observation. Only after that proved delivery may it simulate the
Runtime connection and resume. This causal assertion must fail if
`setRecordSink`/`onRecords` wiring is removed.

## Sixth review: preserve lease cleanup on attached work

The previous sidepanel and the existing workspace composition revoke the
temporary credential lease when acquisition resolves to an already existing
task (`disposition !== created`). The new shared owner currently retains and
returns that lease, changing credential lifetime and leaving the UI with a
lease it no longer owns.

Preserve the established behavior in the shared owner: after an attached or
published acquisition, revoke the temporary lease through the production
message client, fail closed if revocation fails, clear the owner/result lease,
and publish the acquisition without exposing the released lease. Add a focused
regression for both successful revocation and revocation failure.

The observation must also remain truthful for these dispositions: do not map
the real `attached` or `published` acquisition state to `idle`. Extend the
internal exact enum and its sanitizer/tests, or use another exact representation
that preserves the real state without weakening validation.

## Seventh review: shared enum authority and failed-revocation state

The first six corrections still left two false-green paths. The harness read
the shared observation contract but retained a second hand-written acquisition
enum, so a future contract value could drift silently. In addition, a failed
lease revocation cleared the lease but retained the attached/published
acquisition as if the operation had settled successfully.

Required correction before PASS:

1. Validate every observation enum directly from the shared JSON contract.
2. Remove the stale acquisition-enum duplicate from the harness.
3. On attached/published revocation failure, clear both the uncertain lease and
   the acquisition result before returning the terminal failure.
4. Add regressions for an unknown enum and for both successful and failed
   attached/published revocation.

## Eighth review: stale result isolation and duplicate-click semantics

The final review found that stale-tab exits could leave a revoked lease or a
prior-page acquisition in the owner result, a duplicate click could re-request
browser permission while resuming a paused attempt, and the sidepanel applied a
lease only when it was non-null. Those paths could leak prior attempt state into
the visible surface.

Required correction before PASS:

1. Clear revoked lease and acquired result state on every stale-tab branch.
2. Revoke failure remains terminal and exposes neither lease nor acquisition.
3. A duplicate click that resolves the existing paused attempt must not request
   permission again.
4. The sidepanel must apply the owner's lease value unconditionally, including
   `null`, so an attached/published task cannot retain a prior lease.
5. Add production-composition regressions for each path.

## Resolution

All eight review rounds are closed in the final stable tree. The focused
production-composition matrix passes `23/23`, the exact harness matrix passes
`11/11`, the Runtime suite passes `1351` with `3` skips, the extension
typecheck and `build:e2e` both exit zero, and the consolidated Stage B offline
gate passes `963/963`. GC-B6T therefore passes the Codex offline checkpoint.
No visible action was performed, and this decision does not authorize a new
candidate run.

