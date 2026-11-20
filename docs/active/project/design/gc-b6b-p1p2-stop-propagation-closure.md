# P1/P2 Actual Consumer Stop Closure

Same P1/P2 implementation batch, existing R1/R4/R6 and F2-F5 duties. Not a
new stage, user grant, policy freeze, test denominator or threshold change.
Source17 remains UNACCEPTED. Its consolidated pre-execution correction below
supersedes the initial source16 dispatch; activation follows current control.

## Evidence And Exact Gaps

- Frozen three-file Runtime focus16:73 passed, original/wrapper0,153.42s.
- All181 actual Runtime12 negatives replay16:180 passed,1 failed, original/
  wrapper1,574.43s. No timeout, source/tool drift or owned process residue.
  Remaining API fixture expects200 but gets403 and has no selected access owner;
  retain that observed result, verify its actual safe error code during correction.
- Actual source15 composition43 and source16 startup failure cleanup and both
  Node modes7/7 are separate bounded proofs, not complete Runtime acceptance.
- Runtime reviewer Lovelace `01a1bd88-9a0e-7633-9e2a-71c78bd25799` found two
  real Majors: primary has a different Event than handoff, and downloading
  processes have no cancellation propagation. Event-only owner tests cannot
  prove actual inference/process stop. Final success publication also needs
  serialization with stop, not an unprotected check followed by publish.
- Frontend Planck `01a1bd8a-0e04-7a80-8a21-b8f25c147bdb` identified three
  existing dynamic proof omissions, not new production defects or a new matrix.

Design inputs: Runtime `01a1bd91-604e-7cf3-912b-bb53c6d539b7`, OS test-boundary
inventory `01a1bd91-6074-73a0-9e41-e290873d507b`, security constraints
`01a1bd91-60a8-7112-a80b-1a128d6fdaea`.
Correction to the initial inventory hypothesis: the shared fixture actually
replaces downloader `_run`, NOT global subprocess.run. It was a thin boundary;
once cancellation is added there, leaving that replacement would bypass the
owner under test. The replacement MUST move down to physical process spawn.

## Architecture Decision

### One Task Stop Owner

`ProcessingHandoffOwner` remains the single monotonic task latch. The same
actual Event is observed by acquisition processes, auxiliary ASR and primary
ASR; no mirrored Event, polling relay, second stop registry or lifetime token.
Every stop writer uses its owner, including primary cancellation; no direct
shared Event.set that bypasses publication serialization. Normal completion is
still NOT a stop. Stop-first cannot be cleared by complete/mark_consumed/commit.

Add a narrow early-acquisition binding on this owner. Under the EXISTING
selected authority guard: verify exact task/context and not stopped, register
its callback and CONSUME the boolean return, then release locks BEFORE any
credential copy or network/process work. False refuses before work. Bind once
to that selected context; never reselect or switch authority after error/expiry.
Do NOT write a committed handoff or consumed marker at early registration.

Actual handoff commit still follows credential-material release, verified local
input, current source/epoch/generation transaction and active selected authority.
Commit must also hold the same task stop/publication gate and recheck the latch
before its visible row/consumed changes. A request_stop whose memory latch won
cannot be overwritten while its database stopped update is still pending.

### Primary Enrollment And Publication

Bind the actual owner when the production app starts a credentialed primary
transcript. A private optional create/enrollment keyword or constructor-bound
resolver is acceptable; choose ONE, do not build two APIs. Legacy direct service
calls and explicit local-import behavior keep their original default behavior;
the production credentialed path must never silently fall back to a new Event.
`AcquisitionAudioRef` has NO route field: do not invent one or alter public DTOs.
The app already knows its exact selected route. Verify owner task/source/
acquisition identity, retain the actual owner for that task and feed its actual
Event to provider.transcribe/NativeAsrProcessHost.

Final private result, consumption receipt and succeeded status are committed
inside one short `publication_guard(task_id)` shared with request_stop. No
inference, staging, provider.close, process wait or cleanup under this gate.
Provider.close and cleanup finish before entering it; stop during either must
still refuse publication. Publication-first is a legitimate completed-before-
stop ordering; stop-first cannot publish. Never manufacture a success receipt.

Close the authority-change/callback scheduling window as well: final visibility
must bind the original non-secret selected identity under an authority lock.
For a consumed task lease, a narrow local-processing guard may allow natural
expiry but requires the actual in-memory consumed marker, exact task/lease and
not revoked. It must NOT resolve credentials, renew expiry, reconstruct a grant
from the handoff audit or issue a new token. Persistent generation can use the
existing generation guard (metadata only, no secret read). Missing runtime
context or changed generation refuses. Runtime restart does not resume work.

Lock order is ONE WAY: selected authority -> task publication/stop gate ->
service lock -> store. Never take authority while already holding task/service
locks. Read a retained context briefly, release the task map lock, then acquire
in this order and revalidate. Stop callbacks latch without blocking on service
locks. Primary cancel snapshots under service lock, releases it before asking
the stop owner, and performs cleanup outside the publication gate/service lock.
Queued-cancel must still own its cleanup exactly once: for example claim the
existing cleaning state under service lock; start/run only enter queued work.
Do not let a worker and queued-cancel both delete the same input. No extra
public states or callbacks that synchronously wait for inference under locks.

### Acquisition Signal Versus Cleanup

Executing-cancel may preserve the existing409 and worker-owned cleanup. It
must first emit the dedicated idempotent stop signal OUTSIDE coordinator lock.
Do not invoke arbitrary cleanup hooks before a worker exits. Keep signal-only
registrations distinct from existing cleanup hooks; these are callback wiring,
not another stop-state owner. Callback/cleanup failure is observable, not success.
Only after the actual child/group exits may the original owner remove its
cookie/temp/sandbox and publish terminal cleanup. No broad PID/name/root kills.

### Real Cancellable Process Owner And Test Boundary

Downloader `_run` becomes the real owned process lifecycle, not a synchronous
subprocess.run hidden behind a green fixture. Use real Popen with exact argv/
env/stdin/output typing, an owned process group and bounded communicate polling.
Preserve the same total deadline; do not reset it per poll. Check stop before
spawn, during work and before successful return. Timeout/stop/other failure
terminate/kill the exact owned group, drain/reap and close pipes. Cleanup failure
is stronger than the earlier failure. Preserve current nonzero/timeout semantics
and stable existing FailureCodes; no error text/paths in public observations.

Propagate the task signal to the actual acquisition, extraction/probe operations
that this downloader owns, not only a late commit check. A credential-dependent
download uses its remaining authority deadline; local work after a REAL handoff
must NOT inherit the expired60-second lease deadline. No handoff grants access
to new network work or permits raw-media retention beyond existing rules.

Expose ONE thin physical-spawn seam: a default-real Popen factory or private
`_spawn_process` boundary, not another lifecycle implementation. The shared
fixture moves its `_run` replacement to this seam and returns a REAL process
or thin delegating handle with real pid/streams/communicate/signals/wait. The
production `_run` must execute unchanged. Translate only the existing exact
pinned-tool/selected-download command to the owned transport child; unknown
download commands refuse, never fall through to real transport. Known local
ffmpeg/ffprobe still use the captured guarded Popen with original constraints.
Preserve original child stdout/stderr/exit and on_download exactly once AFTER
successful completion but BEFORE handoff commit, including controlled expiry.
If returning a thin handle, preserve its context-manager behavior too; returning
the underlying process from __enter__ must not bypass the completion observer.
Release only this selected task's temporary credential containers/references on
failure as well as success; do not remove cookiefiles before the child exits or
defer the successful pre-commit release until after local work.
Restore actual entry objects on setup failure and teardown.

Inventory all affected private call signatures and existing test doubles BEFORE
editing. Existing higher-level `_run` unit doubles may remain unit tests, never
claimed as cancellation proof; adapt optional signature without weakening their
byte/argv/cleanup oracles. No production test detector, global Popen interception,
subprocess.run inside a fake Popen or silently unguarded native/download process.

## Decisive Existing-Owner Proof

Use existing cases/fixtures and real owned synthetic inputs, not a new matrix:

1. Real primary early handoff then active revoke, original-token revoke after
   natural expiry, and persistent disable. Actual inference gets the same Event;
   actual owned work stops and no new primary result/consumption/success appears.
   Natural expiry alone retains the existing successful primary positive.
2. Actual primary close/cleanup barrier with stop-first ordering: no late publish.
3. Actual downloading child has started; revoke/cancel/expiry stop and reap its
   owned group, cookie/temp close, no handoff/consumption. Executing cancel keeps
   its existing409 and does not delete a worker's live input in the request.
4. Early registration false: no credential copy/spawn/consumed marker. Stop-first
   commit and delayed authority callback cannot overwrite the latch. Existing
   source epoch/generation, budget/cleanup and post-expiry positives stay intact.
5. Repair ONLY the missed legacy API positive with its real selected access
   composition, current profile where required, true original expectation200
   and exact task/reference assertions. Do not default/relax coordinator access.
6. Frontend existing three proof changes are fully specified in
   `gc-b6b-p1p2-production-event-proof.md`: false release, actual StageA/client/
   guard activation during deferred execute, and actual Background listeners.

## Single Writer Scope And Commands

When control activates, the original ClaudeCode may continuously edit ONLY:

```text
services/local-runtime/navia_runtime/app.py
services/local-runtime/navia_runtime/modules/media_companion/credential_transport.py
services/local-runtime/navia_runtime/modules/media_companion/processing_handoff.py
services/local-runtime/navia_runtime/modules/media_companion/acquisition/coordinator.py
services/local-runtime/navia_runtime/modules/media_companion/acquisition/transcript_service.py
services/local-runtime/navia_runtime/modules/media_companion/acquisition/downloaders/yt_dlp.py
services/local-runtime/tests/binding_acquisition_fixture.py
services/local-runtime/tests/test_v3_b6b_subtitle_source_proof.py
services/local-runtime/tests/test_v3_b6b_processing_handoff.py
services/local-runtime/tests/test_v3_b6b_binding_acquisition_diagnosis.py
services/local-runtime/tests/test_v3_media_acquisition_core.py
services/local-runtime/tests/test_v3_yt_dlp_downloader.py
services/local-runtime/tests/test_v3_b6ae_c_acquisition_lineage.py
apps/chrome-extension/src/modules/media_companion/tests/PortalProcessingOwnerComposition.test.ts
apps/chrome-extension/src/modules/media_companion/tests/MediaCompanionStageAComposition.test.tsx
apps/chrome-extension/src/modules/media_companion/tests/PortalProcessingOwnerGuard.test.ts
```

All16 are existing support77 members; no new source files, production frontend
changes, public DTO, Provider/adapter registry, policy/schema/protocol, quality,
request/native limits or fixed denominator changes. Current contributor draft
00/01/02/03/SHA256SUMS may reconcile actual source/status only; no historic package.
Original full Runtime12/replay14/16/Node15 failures and all valid positives remain.

Writer: no tests/probes/builds/dependency install (old debug3/3 remains spent),
no private tool writes, network/real Cookie/user media/Provider/browser/candidate/
grant/review/sentinel/B7/C, or git commit/push/reset/clean/checkout/revert. Static
syntax only. Report actual paths/hashes and WRITTEN_NOT_EXECUTED then idle.
Do not mark any implementation or stage PASS, invent effects or erase failures.

Codex: bind final stable input; bounded actual stop/OS-boundary and frontend
compositions, concentrated noncontributor delta review, then existing required
three-file focus1200, complete Runtime7200, frontend typecheck/Vitest/build:e2e
1200 each and StageB7200, all serial. No heavy suite per small file and no extra
candidate to diagnose source defects. Real capability missing means a genuine
blocker, not skipped-as-pass or threshold relaxation. Private raw evidence stays
under its original retention/deletion duty. A fresh child remains disabled until
the complete implementation gate is genuinely accepted.

## Copyable Operator Prompt

```text
Continue SAME P1/P2 batch in ORIGINAL CLI only after current control activates.
Read THIS ENTIRE gc-b6b-p1p2-stop-propagation-closure.md architecture/task and its
linked production-event-proof.md (three exact frontend changes). Implement the
existing R1/R4/R6 actual-consumer stop closure and F2-F5 missing dynamic proofs
continuously in the exact16-file scope above. The actual73 focus and180/181
replay are source16 bounded results, NOT product acceptance. Two real production
Majors remain; do not just add owner-Event assertions or replace new_run in tests.
Honor the single Event, actual process stop, publication/authority lock order,
early-registration-not-consumed, normal-expiry versus revoke, legacy/default
compatibility and true physical-spawn test boundary. Inventory signatures once.
No validation execution, private tools, external action, frozen/public changes
or git operations. Current draft evidence only. Return exact source hashes,
actual oracles/changes and honest unexecuted residuals, then idle. No new stage,
extra user permission, child/candidate or PASS claim. Codex verifies and reviews.
```

## Source17 Consolidated Pre-Execution Correction

Same batch, same16 writable files, same77 support paths and unchanged external
boundary. Source17 inventory SHA256 is
`60acb86208bf7b78a2482c17285ce31834733f1eb4fd9685c1a2dc75da52ff5b`.
Its actual typecheck17 passed with original exit0; no new Python process proof
or full gate ran. This compilation result is not implementation acceptance.
Noncontributor reviews: Runtime `01a1bdb0-3969-7310-9304-29ed8b382b1d`,
process `01a1bdb0-3947-7b52-90bc-26e9bc523b46`, frontend
`01a1bdb0-399c-7153-a5a8-67add253be08`. Overlapping findings below are one
correction, not additional stages or an expanded test matrix.

### Runtime And Process Closure

1. Extraction must check stop before spawn, during stderr processing AND the
   EOF-to-wait interval, and immediately before successful return. Replace the
   uncancellable remaining-time wait with bounded polling under the SAME total
   deadline. Preserve bounded stderr behavior. Both extraction and `_run` must
   evaluate the recorded owned PGID even after launcher exit/reap, including
   successful-return paths. An owned residual group cannot be success; drain,
   reap and classify cleanup failure without ever targeting the parent group.
   Final17 already uses isolated sessions; no observed parent-group kill is
   claimed, and that corrected ownership must remain.
2. Downloader process tests assign an unbound function containing `self` to an
   instance `_spawn_process`; fix its actual call signature/binding. Capture
   PGID at spawn. Prove an actual child was launched and the entire owned group
   is gone; `getpgid(reaped_pid)` failure alone is not that proof. Keep real
   `_run` executing, replace only the physical spawn/network boundary.
3. Shared fixture `on_download` currently fires before Popen. Keep credential
   observation separate; completion fires once AFTER actual process success,
   BEFORE handoff commit, never on cancellation/failure. A delegating context
   manager returns its wrapper so completion cannot be bypassed by `__enter__`.
   Unknown download commands already refuse; retain this, no live fallback.
4. Consume the boolean of commit's second `register_stop` as well as early
   registration. Failure must refuse before a visible grant/consumed change.
   Exercise real false registration, not merely an already-stopped owner;
   assert zero credential resolution/copy/spawn/handoff/consumption.
5. BD07's genuine store starts at source epoch1, while its pinned access helper
   defaults to0. Allow the helper to accept the actual epoch callback and pass
   `store.source_authority_epoch`; do not relax the production fence or use a
   constant. Preserve the real late-close stop proof and assert no consumption;
   it does not substitute for active authority-revocation tests.
6. Finish the already specified actual primary consumer cases: active revoke,
   original-token revoke after natural expiry, persistent disable, and retained
   natural-expiry success. Reuse real early-handoff composition and the actual
   provider transcribe barrier with the SAME Event. No real model is needed at
   the named provider boundary. Assert actual work stop and absence of private
   result/consumption/success, not only an owner-latch change.
7. Compose actual acquisition with a running owned child and real selected
   authority revoke/executing cancel/expiry. Prove signal propagation, owned
   group exit, worker-owned cookie/temp cleanup and no handoff/consumption.
   Existing direct `_run` Event and coordinator409 unit tests remain useful
   but cannot alone prove this integration. Executing cancel still returns409.
8. The delayed-callback test is currently synchronous revocation. Introduce an
   ordered barrier delaying the actually registered callback AFTER real
   credential mutation. While the Event is still unset, the local-processing
   authority guard must reject publication. Release/join in finally. Preserve
   authority -> task gate -> service -> store lock order and all expiry positives.

### Frontend Existing Proof Closure

1. Bind each actual Chrome event name to its listener collector. The current
   curried factory was assigned unbound to `addListener`, leaving the map empty.
   Import real Background and drive the captured production listeners.
2. Runtime mocks must match actual runtimeClient contracts, not permissive200.
   Bootstrap requires `navia-companion-session/v1`, `runtime_<32hex>`,
   `comp_session_<32hex>`, persisted:false and a43..86 URL-safe token. Use the
   complete existing fixture in runtimeClient.test.ts. Route by BOTH exact
   method and path: GET task projection is not DELETE cancellation. Return
   genuine acquisition/source-authority/task shapes; refuse unknown transport.
3. Drive actual onMessage `revoke_policy` and prove sendResponse remains pending
   until real cancellation settles. Chrome permissions.onRemoved returns void;
   Promise.allSettled of that return is NOT an await proof. Exercise actual
   tabs.onRemoved during deferred registration, and genuine harmless reload
   with status:"loading". No production frontend edits are permitted.
4. Snapshot and restore entry global property descriptors assigned directly by
   Background, not just vi.stubGlobal state. Settle/drain every owned deferred
   cancellation and final retry; restore modules/mocks/timers/globals even on
   setup/assertion failure. Do not leave unresolved task gates behind.
5. The real StageA/client/guard case is retained. Before genuine source change,
   additionally assert actual counters.revocations===0. Preserve the already
   corrected resolved-false release branch AND throwing-release coverage.

### Copyable Consolidated Correction Prompt

```text
Continue SAME P1/P2 batch in ORIGINAL ClaudeCode CLI only when current control
activates. Read this entire stop-propagation-closure.md, especially Source17
Consolidated Pre-Execution Correction, and linked production-event-proof.md.
Fix ALL eight Runtime/process and five frontend items as one coherent delta in
the existing exact16 writable files. Do not reset working source or redo closed
owners. Source17 typecheck is an actual compilation pass only; new real process
tests are NOT yet safe to execute. Inventory actual signatures/DTOs first.
No tests/probes/builds, private tool edits, install, external actions, real
Cookie/media/Provider/browser, child/candidate/review, frozen/public changes or
git commit/push/reset/clean/revert. Static AST/syntax inspection only. Current
unsealed contributor evidence may reconcile true facts, never historical raw
receipts or sealed evidence. Keep the single Event, exact authority fences,
bounded owned process cleanup and original deadlines/budgets. Return exact
changed paths/hashes and actual intended consumer oracles, mark WRITTEN_NOT_EXECUTED,
then idle. Codex performs safety review and serial verification; no stage PASS
or additional user authorization request for this same bounded correction.
```

## Source18 Consumer Proof Completion

Final18 input77 SHA `43fb2c1fd4fffa3e3e21e7797c149d9c1581a26056d0a0528a845ba973e6da79`;
broad1986 SHA `57f05844c4d3aa0968be29b422c2638b25ecf85b3e32bb1d8f25d6c920e66444`.
Original CLI idle after8m27s. Nine existing files changed from17; no other
selected source changed. Actual typecheck18 exit0, receipt SHA
`570f29dafb64ed35b2faf025732d1bf5b608f71cf57a639af92cd10155da6528`;
log hash checked, owned group1770211 and all preparation groups closed.

Three independent delta submissions `01a1bdc1-3c30-7c53-8121-b8b7dd0ffe59`,
`01a1bdc1-3c75-7701-9712-95e0620be889`,
`01a1bdc1-3cb8-7733-82e9-6463a57e8709` found production repairs statically
closed and scoped process tests safe, but the following decisive proof gaps
remain. This is completion of the SAME duties, not another product architecture
or stage. Keep all closed production owners unless actual execution proves a
specific defect. Do not replace the same requirements with owner-only tests.

1. Persistent-primary: reuse `_drive_sr9_asr` with genuine
   `app.media_portal_settings_store`; prove this actual acquisition/handoff
   selected `persistent_session` and its generation. At real primary transcribe
   barrier, call that store's `set_enabled(False)`. Assert same Event, actual
   consumer stop and no result/consumption/success. A task-lease consumer plus
   unrelated persistent owner-latch test does not satisfy the duty.
2. Delayed callback: early registration alone is not consumed. First commit
   actual verified input, then prove local-processing guard can enter BEFORE
   revoke. Revoke with the registered callback held behind the barrier; while
   Event remains unset, assert authority refusal. Keep finally release/join;
   do not weaken consumed checks or change production error precedence.
3. Actual acquisition: wait for the spawned child to signal ready and retain
   its PGID, NOT the before-spawn download counter. Keep the transport blocked
   after cancellation until stop actually terminates the group and worker.
   A release file must ONLY be failure/finally fallback, not the happy path.
   Reuse the helper for already-required revoke and expiry triggers. Assert
   actual `.cookie_*` under the selected cache and staging residual counts,
   no handoff/consumption; preserve executing-cancel409. BD07 also explicitly
   asserts no consumption after late-close stop.
4. Frontend policy: import the production `PORTAL_SESSION_MESSAGE_TYPE`
   (`navia.mediaSession`), not the invented `navia.portalSession/v1`. Drive
   successful revoke_policy; its actual response is pending until cancellation
   settles. Assert actual successful policy response after release.
5. Frontend terminal evidence: use the COMPLETE `MediaTranscriptProjection`
   type from runtimeClient.ts: schemaVersion, task/source/adapter/revision/
   updatedAt, legal state/route, progressPercent, failureCode, terminal,
   cleanupStatus, canCancel/canRetry, failures and segments. `ready` is NOT a
   projection state. Add the actual acquisition GET required by Background's
   verifyTerminalEvidence. Match exact method AND exact task/source route,
   not startsWith that accepts other tasks. False complete must refuse because
   genuine well-shaped evidence is insufficient, NOT because a mocked fetch
   throws or misses its route. Inspect actual client DTOs and Background
   consumer before editing; no made-up schema or arbitrary200 fallback.
6. Frontend race/teardown: wait for the deferred authority request to ENTER
   before tabs.onRemoved and releaseAuthority; currently release runs while
   still a no-op. Snapshot every directly assigned Background global descriptor
   BEFORE module import, including bridge diagnostic/relay markers, and restore
   in finally. Await complete fetch/guard/revocation operations or actual
   completion diagnostics, not only resolved gate promises. Failed retry must
   reach completion before restoring globals/modules. Preserve current actual
   listeners, valid bootstrap, harmless loading reload, StageA revocations0
   and both false/throwing release coverage.

This six-item completion has the SAME exact16-file capacity and no validation
execution for the writer. Activate only after the currently running Codex
bounded source18 command reaches a recorded terminal; no concurrent source
writes. Its original exit and findings, including any real defects, remain
separate from static review and must be included before dispatch. No full gate
or fresh candidate is enabled by this text.

Codex bounded command18 subsequently terminated: downloader file plus the two
actual primary revoke cases **10 passed,43.16s, original/wrapper0**. Receipt
SHA `08a83e708370f98995b03b6f7320bc9f8922d007c417fa829521f095cb559e30`,
log SHA `4ae7e0bec4b22f78708e1dd9f04f7c51e2d65a94fbdc7352038a1b6ded99d293`.
Log verified, group1783909 and all preparation groups proven empty;77 and1986
selected sources stable. This establishes the tested actual owners only, not
complete Runtime or the six outstanding proof items. Do not rerun these
unchanged cases merely to refresh numbers before completing the remaining delta.

## Source19 Exact Test-Wiring Delta

Input77 SHA `5cf3c5af61bd832ae28cd027b450689d90784b93d612ede2d182e9b40c743d3a`,
broad1986 SHA `2ba4eea2ef502cf109cb3e5307d98d37909e7d16034fd9505b8953c787d9a2e8`.
Only five existing test files changed; production is unchanged from18. Source19
actual typecheck exit0. Three-file frontend execution: **65pass2fail,23.12s,
original/wrapper1**, receipt SHA
`2649f211391e9394998a95fa20e7f448ec2adab562e12b3eaa5bdf42f863a5b1`.
Both command logs verified, preparation and owned groups closed,77/1986 stable.
Independent reviews: Runtime `01a1bdcb-9032-7c91-9b54-858f1eb0c24e`, process
`01a1bdcb-906a-7160-8068-7b3aebbb793b`, frontend
`01a1bdcb-90a5-71e1-bd3f-6893e2e98cb0`. All earlier closed production and
consumer improvements stay closed. Complete ONLY these concrete existing gaps:

1. In `_drive_acquire_cancel`, bind the ACTUAL lease from this invocation's
   `leased` response; current revoke/expiry branches reference undefined
   `lease`. Put the entire after-worker-spawn region in real try/finally with
   fallback release/join and owned-group closure, even when trigger raises.
   Preserve pre-fallback observations so emergency release cannot make PASS.
2. Acquisition expiry is NOT post-handoff token revoke. No consumed handoff
   exists while this child is downloading. Exercise the existing bounded
   credential-dependent download deadline, no revoke call or invented consumed
   marker. Prove deadline failure, actual group cleanup and no handoff/receipt.
   Do not require a revoke latch on the expiry-only path. For cancel/revoke,
   assert the actual cancellation failure code AND exit before the original
   download deadline; otherwise natural timeout could falsely pass. Assert the
   existing ownedGroupExited observation, cookie and staging cleanup. Keep
   real child-ready and no happy-path release.
3. Frontend harness copies `state.authorityRequests` as a number: expose a
   getter/shared state or explicit entered promise so the actual increment is
   observable. Await it BEFORE emitting tab removal; this caused one actual
   failure, not a production race regression.
4. Every cancellation oracle uses exact DELETE plus task path, never substring
   containing task-projections: required evidence GET already satisfies the
   negative wait and necessarily breaks the positive no-cancel assertion.
   Preserve genuine valid projection/acquisition DTOs and production constant.
5. Drain actual enclosing operations, not gate promises. In the failed-retry
   case await the actual diagnostic/guard completion of that final retry BEFORE
   teardown. In teardown use try/finally for descriptor/module restoration,
   including assertion failures. Keep direct global snapshots and all prior
   closed StageA/false-release/listener proofs. No timer delay as sole proof.

Same16 capacity; expected repair is existing test wiring, not another production
architecture. No writer execution, external/private-tool/frozen changes. After
writing, return exact changed paths/hashes and idle; Codex verifies the remaining
actual paths, then one required complete batch gate. Keep actual19 failure.
