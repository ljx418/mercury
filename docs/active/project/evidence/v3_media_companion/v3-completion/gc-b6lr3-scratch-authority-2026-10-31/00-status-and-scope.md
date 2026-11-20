# GC-B6L-R3 Status And Scope

Batch: `GC-B6L-R3 OFFLINE CORRECTIVE`
Date: 2026-10-31

## Status

`GC-B6L-R3 OFFLINE CORRECTIVE AWAITING CODEX CHECKPOINT`

## What this batch is

The GC-B6L-R3 scratch-AUTHORITY corrective. It closes the seven blocking
findings of the GC-B6L-R2 Codex checkpoint, which rejected the GC-B6L-R2
package because the browser scratch still had deterministic false-green
paths.

| Finding | Closure |
|---|---|
| the exact directory shape was not enforced: `existsSync` accepted a regular file in place of the profile directory and unknown entries were not rejected | the SHAPE authority: the exact filesystem shape of a child, by lifecycle phase, verified with `lstat`; a regular file, a FIFO or an unsupported type is a refusal and an unknown entry is a refusal |
| the preflight was not bound to the run and the registry authority | the preflight receives the EXACT run id and registry digest and compares them with the batch marker and the child marker UNCONDITIONALLY, before the fixture creation and before any other local work |
| a preflight child cleanup failure could publish a green preflight | the removal of the preflight child is an ACTUAL CHECK: the receipt is not green, the stable code is `B6_BROWSER_SCRATCH_CLEANUP_FAILED`, the official flow exits non-zero and the cleanup evidence is retained |
| an asynchronous sequencer spawn failure could bypass the owned closeout | ONE settle-once owner for the `error`, `exit`, signal and startup timeout of the ChildProcess; a real asynchronous spawn failure returns a stable failure, closes the batch root and leaves no unhandled event |
| the ACL validation was not exact | the EXACT applied set: the current user and SYSTEM, unique, ALLOW only, no inherited entry, the exact owner, the inheritance disabled and the canonical protection flags; the inspector returns these structured facts |
| the marker freshness and exact shape were asserted but not implemented | the MARKER authority: exact key sets, exact values, a bounded UTC creation window and the refusal of a future, a stale and a replayed marker; the LIFECYCLE authority: a declared, closing and consumed state that prevents the recreation of a removed child |
| the Windows reparse verification covered the child root only | the child root, the profile directory and the extension directory are inspected SEPARATELY, each on its own canonical drive path; a reparse point at ANY level is fatal |

## The preserved invariants

The GC-B6L-R2 batch owner, the six predeclared source children, the preflight
child, the Windows CDP owner, the dynamic `DevToolsActivePort` discovery,
the native and control context split and the per-source cleanup are all
preserved. The offline suite of the GC-B6L, GC-B6L-R and GC-B6L-R2 batches
remains green.

## The frozen contract

Nothing below changed.

* the public API, the event model, the data model and the adapter contracts;
* the V2.1 artifact schema and the quality thresholds;
* the eight-request Provider budget and the global request cap;
* the frozen six-source registry, its order and the reserve prohibition;
* the Provider policy, the review rubric and the review prompt;
* the aggregate positivity rules and the public evidence schema;
* the relay scope and the historical evidence.

The new public vocabulary is additive only: the scratch failure codes that
the owner publishes (`B6_BROWSER_SCRATCH_STATE_INVALID` and
`B6_BROWSER_SCRATCH_ALREADY_CONSUMED`) join the allowlisted terminal codes
through the existing owner.

## The zero-action boundary

This batch is OFFLINE. It launched no Chrome, read no Cookie, started no
Runtime media work, called no Provider, downloaded no media, executed no
real BVID, performed no blind review, produced no sentinel and created or
consumed no authorization.
