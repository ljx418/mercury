# GC-B6L-R6 Status And Scope

Batch: `GC-B6L-R6 OFFLINE CORRECTIVE`
Date: 2026-11-01

## Status

`GC-B6L-R6 OFFLINE CORRECTIVE AWAITING CODEX CHECKPOINT`

## What this batch is

The GC-B6L-R6 WSL-to-Windows ACL BRIDGE corrective. It closes the one
blocking finding of the GC-B6B pre-machine-gate Codex decision: the sealed
preparation stopped with `B6_BROWSER_SCRATCH_ACL_INVALID` because the real
Windows host never received the ACL target.

WSL forwards a Linux environment variable to a Windows child ONLY when
`WSLENV` declares it. Both ACL helpers set the target variable only in the
Linux child environment, so PowerShell received a null target, `Set-Acl`
refused the null literal path, and the whole batch was rolled back.

This batch adds ONE production owner that builds the environment of a Windows
child and explicitly declares the target in `WSLENV`, and it makes both ACL
helpers use it.

## The preserved invariants

The GC-B6L-R2 batch and child owner, the six predeclared source children, the
preflight child, the GC-B6L-R3 exact filesystem shape, the GC-B6L-R4 early
stop and per-path ACL composition, the strict canonical UTC parser, the
batch declarations, the GC-B6L-R5 identity completeness, the settle-once
ChildProcess owner, the Windows CDP owner and the native and control context
split are all preserved.

The canonical drive-path validation, the exact ACL policy, the per-path apply
and re-inspection, the transactional rollback and the stable failure codes
are unchanged.

## The frozen contract

Nothing below changed.

* the public API, the event model, the data model and the adapter contracts;
* the V2.1 artifact schema and the quality thresholds;
* the eight-request Provider budget and the global request cap;
* the frozen six-source registry, the fixed denominator and the reserve
  prohibition;
* the Provider policy, the canonical review protocol and the relay scope;
* the historical evidence.

No new terminal code was added.

## The zero-action boundary

This batch is OFFLINE. It invoked no candidate entrypoint: neither
`prepare_candidate.mjs`, nor `sequencer.mjs`, nor `run_one_bvid.mjs`. It
launched no Chrome, read no Cookie content, started no Runtime, called no
Provider, downloaded no media, executed no BVID, performed no review or
sentinel and created or consumed no authorization.

The only Windows host interaction is the ACL helper of the REAL-HOST canary,
and it is applied to ONE newly created owned directory under the dedicated
browser-scratch base, which the canary then deletes and whose absence it
proves.
