# ClaudeCode Source Return (STATIC ONLY) — task_9880bce18bdf / ctx_079d5bb846cb

Data-only report. No raw private source, no private path content, no runtime
output. Written under the SAME recovery root; retention 2026-11-27.

## Authority actually used

- `20-user-exact-validator-authorization.md` (verbatim USER wording),
  `21-claudecode-owner-closure-correction.md`, `22-user-resumed-before-admission.json`,
  `25-user-quota-restoration-before.json`, `19-partial-confirmation-and-causal-decision.md`,
  `05-claudecode-workpack.md`, AGENTS.md.
- Official SAME-chain follow-up. Prior task_f487ba805c51 / ctx_91eb1a8fb9ff stays
  FAILED/PARTIAL; nothing here claims it succeeded. Prior refusals and the Edit
  method deviation stay historical facts.
- Phase: STATIC ONLY. No target import, no target test, no guard, no recorder,
  no prepare/preflight/runner/sequencer, no live/browser/Runtime/Provider/
  Cookie/key/model action. No PASS of any kind is claimed.
- Exactly the ELEVEN admitted paths were writable. The other nine repo paths
  and every doc/control/contract/schema/registry/quality file stayed READ-ONLY.
  The protected EIGHT matched BEFORE and AFTER (hashes in `24` and `25`).

## ELEVEN BEFORE / AFTER sha256

| path | BEFORE (22/25) | AFTER |
| --- | --- | --- |
| run_once.py | fbf5785c9aed2f435a96b21ae1f13e7414181cea3be8c163bc72471f2731bd29 | b2f4ff17e6bcb18785e5b6dabba5ce17f09c78aad3e05958134fd13d3b2cf5e7 |
| recorder_test.py | a9aa13a8acf9484fe9eaf7dd7164106cb1f59ad021be880c168bf833210ad1e6 | 7cc27cb973339c0287bc8f7b18fe4c40e7309ff4a485446d27a053aed9777ff2 |
| scripts/stage_b_b5_3/run_one_bvid.mjs | dd2c4d738ab83fab9d55ca7b6bf08565e1ac7dfc6d207103e476b3aa1828ecdd | 5f34c6b0caba44e2e51d60582e1e5f47d0bf7b6d62ee179a109a682aa5605d61 |
| scripts/stage_b_b5_3/lib/candidate_flow.mjs | 7ac753feb9311a549dbd7ad54d940ee48b00096d0b90549e8f2adbe40607c0fa | 1662f8af2e0ea2b45b671aa8022cfcb82354b97fe46bd5b507d6165fbb09bf5b |
| scripts/stage_b_b5_3/sequencer.mjs | a018e315fddfb6b485f892d447a960c8741cc5987835132492d47f704ab45a75 | UNCHANGED a018e315fddfb6b485f892d447a960c8741cc5987835132492d47f704ab45a75 |
| scripts/stage_b_b5_3/lib/display_capture.mjs | d48a46b24eef04eda67a1d4428ece41440c0a4cf8c311f9bd726133a9d4cbb32 | 1154cb87cc42793627ebb9024f445eb39ca6e7417a7740e0cbcd21093b80f8bf |
| scripts/stage_b_b5_3/lib/review_capture.mjs | e0098a05bf97686a76708e3bb58f109fb8ab564c2a8ea38cccd66f4b8c9c9661 | 73be6afcc01db869f2311170f36439a89c3a5df6cf7a9771526c3658b6b20827 |
| scripts/stage_b_b5_3/production_preflight.mjs | 6ae9ca00fb4766cdbdd8ae1713814ac9cb05cd1472009024b379b58696c115c2 | 58c58d6203da829cb871d502aa392037d6fd1f82a43bee838b56f9a12a947d93 |
| scripts/stage_b_b5_3/test/real_branches.node-test.mjs | 18fbab4ac5e37e16025152f48dff18cbcf4b0fac6613b88abd019c733a2c6753 | 949791951af1a935486391264f8ec90cab20ea3650cb8ffe23f7de3854acf2c9 |
| scripts/stage_b_b5_3/test/_fixtures/b6_runtime_double.mjs | 625d1e7070501937b7a40de15a425766e9cbdb2c1fef078f8a5e8ab627e2ca04 | UNCHANGED 625d1e7070501937b7a40de15a425766e9cbdb2c1fef078f8a5e8ab627e2ca04 |
| scripts/stage_b_b5_3/lib/schema_validator.mjs | b052e8b6e40766f549ebbf3aa0a2ce594db0a2e907efbff9113d036126442a63 | f7a068eac139eb284a7897c33f6783305f89c6e4ff5c54ad09e60dcf9900dc5d |

## Residual -> owner -> actual case map (19)

| residual | owner closed | actual case / oracle |
| --- | --- | --- |
| 1 owner session | run_once.py: an owner that is neither the pytest harness nor able to start its own session REFUSES before the child spawn (`owner_session_unproved`); the group-survival case now uses a short SUCCESSFUL child with a NAMED RELEASE, so the wall budget and the observed terminal are coherent | new `test_the_ineligible_owner_isolation_refuses_before_the_child_spawn`; rewritten `test_the_owner_session_survives_the_controller_process_group_death` (RELEASE_PAYLOAD); the descendant-wide kill case stays UNKNOWN |
| 2 stop | run_once.py: the stop is checked AGAIN between the durable spawn intent and the spawn; the receipt enrichment (provider binding, custody, log digest) now happens BEFORE the final reconciliation, so it can never replace a latched cause | new `after_spawn_intent` barrier in the worker; the first-cause assertions of the stop cases |
| 3 durability | run_once.py: a REQUIRED write that fails LATE reaches the terminal severity (the final reconciliation is the last boundary); the cleanup ledger carries the descriptor facts | `cleanup_result` now carries `cleanupDescriptorOk` + `cleanupFailureCode`; asserted in `test_owner_stop_signal_latches_the_first_cause_and_publishes_the_actual_terminal` |
| 4 identity | run_once.py: the owned tracker records the SESSION of every owned process and every signal checks a FRESH pid+birth+session; the escalation is followed by a POST-KILL observation; the tracker is created at the spawn so the worker ownership is RETAINED | `OwnedTracker.signal_owned` / `close_survivors`; `terminate_owned_children` in the suite still verifies birth+session before killing |
| 5 console | run_once.py: the official entry gained the OFFLINE qualification path (`main(qualification, qualification_argv, scope)`), so the ACTUAL main entry can be paired with its durable receipt | new `test_the_main_entry_publishes_the_receipt_and_exits_zero_on_a_closed_console_pipe` (closed console pipe, exit 0, durable receipt of the SAME invocation); the refuse-only-2 case is KEPT |
| 6 synchronization | recorder_test.py: the finalization case now uses an OTHERWISE SUCCESSFUL child and a SYNCHRONIZED barrier inside the owner (the stop is delivered exactly when the owner publishes `finalization_started`), so the case never relies on an adjacent signal timing; the fixed 15+15 s cleanup waits are gone and every wait shares the case deadline | rewritten `test_the_stop_at_the_finalization_boundary_never_reports_success` (child exit 0, stop prevents the success); `terminate_worker(worker, deadline)` |
| 7 preflight | production_preflight.mjs: stop checks before every public metadata request and before the cookie/HTTP boundaries, the metadata request is cancellable (the EXISTING timeout is combined, never replaced), the owned Runtime terminal is observed INDEPENDENTLY of the stop helper and the owned roots are NOT removed while that terminal is unobserved | `runtimeTerminal` fact in the receipt; `RUNTIME_TERMINAL_OBSERVATION_MS` (observation only) |
| 8 browser/action | run_one_bvid.mjs: the `after_navigation` check is on the side it names, the launcher startup wait is OWNED and cancellable, and the launcher click and the Stage A activation are behind their own stop checks | new `ack-browser_navigation` / `ack-browser_launcher_wait` / `ack-browser_launcher_click` / `ack-stage_a_activation` private acknowledgements; new case `the stop at the launcher wait prevents the launcher click and the Stage A activation` with the NAMED stage hold |
| 10 staging | display_capture.mjs + review_capture.mjs: the staging cleanup moved to the exported wrapper, the removal failure is EXPLICIT (`stagingCleanup.removed === false`) and it never masks the initiating cause | new case `the display capture refuses a foreign destination and leaves no owned staging` |
| 11 validator | schema_validator.mjs (the USER approved exact file): an OPTIONAL signal is threaded through, a pre-aborted signal never spawns a child, an active child is terminated and its ACTUAL close is awaited, and the terminal facts are published | new case `the schema validator cancels its owned child and observes the actual close`; the existing no-signal positive/negative behaviour is untouched |
| 12 operation | run_one_bvid.mjs: the cancellation of an accepted display operation is reconciled by ONE settle-once shutdown owner across EVERY stop window (before the browser cleanup, before the Runtime cleanup, after it); the request, the acknowledgement and the terminal stay three different facts and an unknown identity stays unknown | `reconcileDisplayCancellation`; the existing display-operation case keeps `requested !== acknowledged` |
| 14 custody | run_one_bvid.mjs + display_capture.mjs: the recoverable identity never replaces a destination that is not owned by THIS run, the persistence failure is IMMUTABLE (it is re-applied at the terminal and the completion publication is blocked), and the capture refuses an existing destination | new case `the display capture refuses a foreign destination and leaves no owned staging`; `custodyFailureCode` latch |
| 16 oracles | real_branches.node-test.mjs: the substituted preflight now answers with a VALID green receipt so the sequencer scenario really advances; the nonexistent Node `child.poll()` is gone (actual ChildProcess lifecycle facts); the SQLite barrier is the acknowledgement of the ACTUAL owned poll child; the browser case is a DOUBLED boundary with a stage acknowledgement and never a NO_BROWSER bypass; the validator cancellation case is new | 22 cases in the file; `ack-authority_poll.json` / `ack-media_task_poll.json` |

Static-closed 9, 13 and 15 were NOT reworked: the SQLite actual-close settle and
the 1 MiB bound, the post-cleanup stop normalization and the immutable sequencer
initiating cause were re-read and are unaffected by this delta. The candidate
flow row received one change (below); the sequencer row was re-read only.

## candidate_flow.mjs: one change

`settleChildProcess` no longer settles on the startup deadline itself: the
owned child is terminated and its ACTUAL close is AWAITED, so the flow never
deletes the owned batch resources while the child may still hold them, and the
timeout stays a negative fact (`timedOut: true`). The 3 s sequencer escalation
and every product limit are unchanged.

## Static commands and exits

- `node --check` on the nine changed MJS files: exit 0 for each.
- `ast.parse` (standard library, WITHOUT import and WITHOUT bytecode) on
  run_once.py and recorder_test.py: exit 0 for each; no `__pycache__` written.
- `git diff --check -- scripts/stage_b_b5_3/`: exit 0.
- No other command was run against the target: no import, no test, no wrapper,
  no prepare/preflight/runner/sequencer, no browser, no Runtime, no Provider,
  no Cookie, no key, no model.

## Module-level subprocess literal names and sha256 (guard binding)

| name | sha256 | note |
| --- | --- | --- |
| BENIGN_PAYLOAD | 1f0724203b74314344c129bce232607eaef5dd950de050537a50a300b924d48a | UNCHANGED by this delta; it does NOT match the older `89ae8de2...` recorded in the control file, so the fresh qualification binding must freeze the CURRENT hash |
| RELEASE_PAYLOAD | 75a5e8e0bb37d632f600f1902e74cba4b057d13d661f63d8c59fc56bac057701 | NEW; the group-survival case needs it in the allowlist |
| RECORDER_WORKER_PAYLOAD | 9816e37a1663c0724297df4a00b0639952277c7b550dbbb05e11707ad2f4a03f | CHANGED: the `group-leader`, `finalization` and `main` barriers |
| CONTROLLER_PAYLOAD | 83b2853195ffc1ff111617c78c41dc3f6bcd9a69417dc71172f726325d233082 | UNCHANGED |

## New seams and constants (bind them before the guarded runs)

- `schema_validator.mjs`: `SCHEMA_CANCEL_GRACE_MS = 2000` (exported). It
  belongs to the CANCELLATION only; the wall limit, the byte limits, the
  problem categories and the default (no signal) behaviour are unchanged.
- `production_preflight.mjs`: `RUNTIME_TERMINAL_OBSERVATION_MS = 5000`
  (module constant). It bounds the WAIT for the actual exit only; it is not a
  kill bound and it never replaces the bound of the existing stop helper.
- `run_one_bvid.mjs`: the TEST-ONLY stage hold `NAVIA_B5_TEST_HOLD_STAGE` (the
  doubled browser boundary holds the launcher until the case releases it) and
  the PRIVATE owner acknowledgements `ack-<stage>.json` in the private owned
  scope (`authority_poll`, `media_task_poll`, `browser_navigation`,
  `browser_launcher_wait`, `browser_launcher_click`, `stage_a_activation`).
- `run_once.py`: `QUALIFICATION_INHERITED_NAMES` and the OFFLINE entry
  `main(qualification, qualification_argv, scope)`. The live CLI entry is
  unchanged and still refuses without the live authority.

## Limits that stayed untouched

No product API, contract, schema, problem category, registry, rubric, prompt,
denominator, request/time/quality budget, failure vocabulary or guard was
changed, extended or relaxed. No new failure code was added: the cancelled
validation reuses `B6_SCHEMA_VALIDATOR_FAILED` and the capture refusals reuse
the existing `B6_DISPLAY_CAPTURE_*` codes. The 3 s sequencer escalation, the
20 s validator wall, the 30 s new-case whole watchdog and the 600 s focused
batch are unchanged; the new-case watchdogs are synthetic bounds only.

## What is NOT claimed and what is still open

- Nothing here is a PASS. No target test ran, no guard ran, no private
  qualification ran, no candidate was admitted, no visible candidate, host
  review, B7 or Stage C happened. The source is on HOLD for the coordinator's
  independent readiness and the separately bound guard/authority runs.
- The source is NOT proven by this return: every case named above is a case
  that was WRITTEN, not a case that was executed. The static checks prove
  parsing and identity only.
- The pre-existing `89ae8de2...` benign payload hash in the control file does
  not match the current `BENIGN_PAYLOAD` (`1f072420...`). The coordinator must
  freeze the CURRENT hash (and add `RELEASE_PAYLOAD`) in the fresh
  qualification binding, otherwise the qualification refuses by design.
- The v1 review capture validates the bundle BEFORE its transaction, and the
  v2 capture has no interrupt seam, so a NEW offline case that injects a
  STAGING-REMOVAL FAILURE was not written. The removal failure is EXPLICIT in
  the source (`stagingCleanup.removed === false`) and the removal of the exact
  owned staging IS covered by the new display-capture case; the injected
  removal-failure branch itself still needs its own case.
- The private recorder now REFUSES before the spawn when the owner cannot
  establish its own session and is not the pytest harness. That is a real
  behaviour change of the live entry: a live owner that is started as a
  process-group leader would refuse instead of starting the candidate. The
  live controller does not start it that way, but the coordinator should
  confirm this before the live candidate is admitted.
- The history is retained as history: the prior 429 stop, the two refused
  attempts, the Edit method deviation, the spent operation 313 and its
  UNKNOWN original exit, the old lateness/NONCOMPLIANT/negative records and
  the Nov-27 deadline are unchanged.
- The scope did not widen: no new source file, no competing transport, no
  commit, push, reset or clean, and the four pre-existing generated extension
  edits plus every doc/control edit that was already dirty were left alone.
- The report carries no raw private content. Its mode could not be tightened
  to 0600: this recovery root lives on a mounted filesystem that keeps the
  0777 mode of every sibling file. The content itself is data-only.
