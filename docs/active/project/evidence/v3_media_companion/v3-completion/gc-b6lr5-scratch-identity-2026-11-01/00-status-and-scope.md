# GC-B6L-R5 Status And Scope

Batch: `GC-B6L-R5 OFFLINE CORRECTIVE`
Date: 2026-11-01

## Status

`GC-B6L-R5 OFFLINE CORRECTIVE AWAITING CODEX CHECKPOINT`

## What this batch is

The GC-B6L-R5 scratch-IDENTITY corrective. It closes the two blocking
findings of the GC-B6L-R4 Codex checkpoint, which rejected the GC-B6L-R4
package because two exact-identity bypasses remained.

| Finding | Closure |
|---|---|
| the child-marker cross-binding was incomplete: `validateBatchMarker()` accepted a child marker whose run, registry or child id was replaced, and it accepted an extra key | the child marker is validated by the ONE owner of the marker contract with the EXACT key set, and it is bound UNCONDITIONALLY to the batch marker and to its declaration: schema, run, registry, kind, child id, order, BVID and creation instant |
| the lifecycle transitions did not require identity arguments: a transition without a run or a registry succeeded, because null expectations disabled both comparisons | the transition APIs REQUIRE a non-empty run id and a non-empty registry digest. The refusal happens BEFORE the lock and BEFORE any write, so the state file stays byte-for-byte unchanged |

## The preserved invariants

The GC-B6L-R2 batch and child owner, the six predeclared source children, the
preflight child, the GC-B6L-R3 exact filesystem shape, the GC-B6L-R4 early
stop, the per-path ACL composition, the strict canonical UTC parser, the
batch declarations, the settle-once ChildProcess owner, the Windows CDP owner
and the native and control context split are all preserved.

## The frozen contract

Nothing below changed.

* the public API, the event model, the data model and the adapter contracts;
* the V2.1 artifact schema and the quality thresholds;
* the eight-request Provider budget and the global request cap;
* the frozen six-source registry, its order and the reserve prohibition;
* the Provider policy, the review rubric and the review prompt;
* the aggregate positivity rules and the public evidence schema;
* the relay scope and the historical evidence.

No new terminal code was added: the refusals use the codes that the owners
already publish.

## The zero-action boundary

This batch is OFFLINE. It launched no Chrome, read no Cookie, started no
Runtime, called no Provider, requested no public metadata, downloaded no
media, executed no real BVID, performed no blind review, produced no
sentinel and created or consumed no authorization. The public view endpoint
of the production preflight is answered by a LOCAL double in every case.
