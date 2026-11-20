# GC-B6L-R4 Status And Scope

Batch: `GC-B6L-R4 OFFLINE CORRECTIVE`
Date: 2026-11-01

## Status

`GC-B6L-R4 OFFLINE CORRECTIVE AWAITING CODEX CHECKPOINT`

## What this batch is

The GC-B6L-R4 scratch-COMPOSITION corrective. It closes the five blocking
findings of the GC-B6L-R3 Codex checkpoint, which rejected the GC-B6L-R3
package because the real production composition still had deterministic
blockers.

| Finding | Closure |
|---|---|
| a failed authority did not stop the preflight work: the execution continued into the public metadata, the Cookie inspection and the isolated Runtime and the Provider metadata work | the production preflight is split into a SCRATCH-AUTHORITY phase and a later PREREQUISITE phase. A failure of the binding, the batch marker, the child marker, the lifecycle state, the shape, the ACL or the reparse facts writes a MINIMAL PRIVATE failed receipt and exits immediately |
| the ACL application and the verification could not agree on real Windows: only the batch root was applied, the children inherited it and the verification requires direct rules | ONE path list builder feeds ONE policy: the batch root, every child root, every profile and every extension directory receive their own PROTECTED DIRECT ACL, and the re-inspection uses the SAME list |
| the lifecycle transitions did not enforce their authority: the run and the registry were unused, the state was not validated and the completion did not require `closing` | the transition validates the EXACT state object with the supplied run and registry, requires the EXACT current state, and only `declared` to `closing` to `consumed` is legal. The transitions are atomic and settle once under an exclusive lock |
| the marker UTC validation was permissive: `Date.parse()` accepted an impossible date, a locale form and a non-canonical spelling | ONE strict canonical UTC parser: the exact `YYYY-MM-DDTHH:mm:ss.sssZ` form, a finite date and an exact `toISOString()` round trip. A rollover, a locale form, a missing millisecond and an offset are refused |
| the batch child declarations were shape-only | the declarations are compared with the exact SEVEN declarations and with the marker of every child on disk: the kind, the order, the BVID, the path digest and the creation instant must all agree |

## The preserved invariants

The GC-B6L-R2 batch and child owner, the six predeclared source children,
the preflight child, the GC-B6L-R3 exact filesystem shape, the preflight
cleanup receipt, the settle-once ChildProcess owner, the Windows CDP owner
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

The only public-surface addition is the allowlisted terminal code
`B6_BROWSER_SCRATCH_TRANSITION_INVALID`, produced by the existing owner.

## The zero-action boundary

This batch is OFFLINE. It launched no Chrome, read no Cookie, started no
Runtime, called no Provider, requested no public metadata, downloaded no
media, executed no real BVID, performed no blind review, produced no
sentinel and created or consumed no authorization. The public view endpoint
of the production preflight is answered by a LOCAL double in every case.
