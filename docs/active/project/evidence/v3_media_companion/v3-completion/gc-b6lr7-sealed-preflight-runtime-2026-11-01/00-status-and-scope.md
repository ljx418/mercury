# GC-B6L-R7 Status And Scope

Batch: `GC-B6L-R7 OFFLINE CORRECTIVE`
Date: 2026-11-01

## Status

`GC-B6L-R7 OFFLINE CORRECTIVE AWAITING CODEX CHECKPOINT`

## What this batch is

The GC-B6L-R7 sealed-preflight Runtime corrective. It closes the ownership
gap that stopped the fresh sealed candidate before its machine gate.

The sealed snapshot carries the product Runtime SOURCE and deliberately
excludes the tool-root virtual environment. The production preflight derived
the Runtime interpreter below its own module root, so it resolved an
interpreter that does not exist inside the snapshot. The `spawn` of that
interpreter failed asynchronously with `ENOENT`; no `error` listener owned the
event, so Node terminated the preflight before the receipt and before the
preflight-child cleanup.

Two adjacent ownership defects belonged to the same boundary and are closed
here as well: the Runtime `spawn` had no asynchronous error owner, and the
preflight early exits bypassed the cleanup and the final receipt.

## The preserved invariants

The GC-B6L-R2 batch and child owner, the six predeclared source children,
the preflight child, the GC-B6L-R3 exact filesystem shape, the GC-B6L-R4 early
stop and per-path ACL composition, the GC-B6L-R5 identity completeness, the
GC-B6L-R6 WSL ACL bridge, the settle-once ChildProcess owner, the Windows
CDP owner and the native and control context split are all preserved.

## The frozen contract

Nothing below changed.

* the public API, the schemas, the quality thresholds, the request cap;
* the frozen registry, the fixed denominator and the reserve prohibition;
* the Provider policy, the canonical review protocol and the relay scope;
* the historical evidence.

The dependency authority gained ONE dependency kind and ONE child environment
variable: the Runtime interpreter. The public identity of a dependency is a
count, a boolean and a digest: no path, no credential and no Provider
identity entered it.

## The zero-action boundary

This batch is OFFLINE. It invoked no candidate entrypoint: neither
`prepare_candidate.mjs`, nor `sequencer.mjs`, nor `run_one_bvid.mjs`. It
launched no Chrome, read no Cookie content, started no visible candidate
Runtime, called no Provider, downloaded no media, executed no real BVID,
performed no review or sentinel and created or consumed no authorization.

The only child processes of this batch are the LOCAL isolated Runtime of the
sealed-snapshot integration (a local verification of the product's own
preflight, never a candidate media Runtime) and the short-lived Node helpers
of the process cases.
