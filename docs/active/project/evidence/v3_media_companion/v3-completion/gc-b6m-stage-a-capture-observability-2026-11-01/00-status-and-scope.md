# GC-B6M Status And Scope

Batch: `GC-B6M OFFLINE CORRECTIVE`
Date: 2026-11-01

## Status

`GC-B6M OFFLINE CORRECTIVE AWAITING CODEX CHECKPOINT`

## What this batch is

The GC-B6M Stage A and capture OBSERVABILITY corrective. The machine-negative
run `gc-b6b-20261101T075054Z` exposed two unresolved execution paths and one
closeout-cost risk:

1. orders 1 and 3 clicked the product enable control while the harness merely
   inferred `permissionState=granted`; no acquisition resolve response or
   authority row appeared within the frozen five-minute budget;
2. order 2 published a valid quality-complete derivative but the private
   capture failed `B6_CAPTURE_SEEK_UNCLOSED`, and the retained public facts
   could not identify whether the workspace lacked frame evidence, the
   thumbnails failed, or the chapter mapping had no PNG-backed representative;
3. the order-2 Windows scratch cleanup eventually closed but spent several
   minutes in filesystem I/O with no bounded phase timing in the receipt.

This batch makes every one of those transitions PRECISELY OBSERVABLE. It
reproduced no deterministic product wiring defect, so NO root cause was
changed: the closure rules, the budgets and the machine gate are untouched.

## The removed false statement

The harness recorded a CLICK as `permissionState=granted`. A click is not a
permission and a granted CONSENT POLICY is not a browser permission. The
permission is now derived ONLY from the product's own named and host
permission facts, which the visible product surface publishes as booleans.

## The preserved invariants

The GC-B6L-R2 batch and child owner, the six predeclared source children, the
preflight child, the GC-B6L-R3 exact filesystem shape, the GC-B6L-R4 early
stop and per-path ACL composition, the GC-B6L-R5 identity completeness, the
GC-B6L-R6 WSL ACL bridge, the GC-B6L-R7 settle-once Runtime owner and the
GC-B6L-R8 environment identity are all preserved.

## The frozen contract

Nothing below changed: the public API, the public schemas, the quality
thresholds, the eight-request cap, the registry, the six-source denominator,
the Provider and review policy, the relay scope and the historical evidence.

## The zero-action boundary

This batch is OFFLINE. It invoked no candidate entrypoint, launched no Chrome
and no Runtime, read no Cookie content, called no Provider, requested no
public metadata, downloaded no media, executed no real BVID, performed no
review or sentinel and created or consumed no authorization.
