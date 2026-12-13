# H-PREVIEW launcher, custody and fresh admission

Status: **OFFLINE PROBE PASS / LIVE NOT READY**. Coordinate: V3 / V3-5.10 /
Stage C / H-PREVIEW. This workcard changes no source, execution gate, budget,
authorization or contract. The v52 run stays consumed; its historical outcome
and unknown cause are unchanged.

## What was verified

- The actual bounded CLI, launched as a detached Node IPC child against the
  actual closed control and packet, returned gate refusal (exit 1). Action
  counters were zero and the test's fresh target root was not created.
- A local controller pipe was closed without sending a signal. The bridge
  disconnected its still-running IPC worker; the worker used production
  `bindPreviewController` and `startOperationDiskReserveWatchdog` to report
  `controller_disconnect` and exited 0. Observe the child's `exit` event, not
  the bridge's IPC or stdio close, as process terminal evidence. The first probe
  waiting on the worker's `close` event hit its synthetic watchdog despite
  observing disconnect. The corrected probe drained output and observed exit.
- The disconnect probe used an inert worker, not production preflight, runner or
  browser. It does not prove actual controlling-session integration, stop of a
  live descendant, retention handoff, or runtime/model qualification.
- Independent read-only review (Dirac, `01a2446d-57e3-7712-98ed-520c2a7fbf7a`):
  narrow baseline matches; live admission remains NOT READY pending the actual
  bridge, cross-root replay refusal, and exact disposal ownership.
- Current static inventory: 23 historical direct pins checked, 7 changed
  relative to r9; all 11 files in 257 match. Closure 761 files, 0 unresolved,
  SHA-256 `99eaf9fd41e1391f3610b4f870ba99c83acbd7f3720d7e0c4e2e7e413a45bcbb`.
  Build 99 files, SHA-256 `50fdbdd3d89f9730ed184995e139650d9b0adba4d22598f129860a8c0f6e6f4c`
  (unchanged). This is not a final candidate freeze. Temporary filesystem
  available at observation: 25387929600 bytes, to be rechecked at activation.
- No real preflight, browser, Runtime, Cookie/key access, Provider, media,
  candidate or grant action. No disposed private root accessed.

## One bounded implementation and review package

| Boundary | Owner and acceptance |
| --- | --- |
| Session bridge | Codex builds one bridge for the actual supported controlling session. It starts the existing bounded CLI as its exact Node IPC child, isolated from terminal signals/output lifetime; control EOF closes IPC, not the operator process. Drain the child output and independently record `exit`. Exercise actual bridge and operator with inert child processes across preflight and runner phases, plus direct/no-IPC refusal. No direct preflight or alternate runner entry. |
| Durable no-replay | Bind both the run ID and authorization ID separately to the reviewed plan in a protected attempt record outside the disposable root. Claim both exclusively before first effectful preflight; any partial/ambiguous claim is terminal, not rolled back for retry. Keep attempt reservation distinct from actual grant consumption and persist no grant payload. Enforce at the operator boundary: reject reused run with new auth, reused auth with new run, and either reuse after private removal even if terminal publication failed. |
| Cleanup authority | Existing operator owns normal stop and removal. Name the surviving bridge as sole fallback via an explicit, one-way handoff; no duplicate deletion. Capture exact owner and root identity at allocation, including batch scratch and preflight's separate Runtime root. Observe actual terminal or positive non-dispatch before any removal. Stop and reconcile inside existing deadlines; unknown exit retains custody and yields no-go, never cleanup success or deadline extension. Test missing terminal, successful handoff, wrong ownership and expiry. Unrelated roots/processes must survive. |
| Review | One writer, independent noncontributor, focused process/governance tests only before package freeze. Bind exact touched paths and zero external budgets before editing. Do not rerun the broad suite for this change or bundle policy/threshold refactors into it. |

## Fresh admission and user handoff

After the package passes, bind the actual bridge, current source, closure,
build, tools and headed browser, fresh non-reused identities and absolute UTC
cutoffs into one independently reviewed plan. Bind the live gate explicitly
before production preflight; it reads Cookie input and starts Runtime. Until
then do not reserve an actual identity, issue grants, or open a window.

The proposed shape remains order 5 full (including trusted user graph
confirmation, layout and cleanup), then order 6 core only after primary
publication, graph and accounting close. Existing limits stay unchanged:
8 synthesis-family requests including graph for order 5, at most one graph
completion, 8 synthesis requests and no graph for order 6, no retries,
reserves, substitution or concurrent sources. This is a proposed shape, not
permission. Handoff only after both bound views are actually accessible:
share expiry, close procedure and [C0-C4 feedback](hpreview-human-feedback-template.md).
A preview is not formal B6/B7, Stage C, or V3 PASS.
