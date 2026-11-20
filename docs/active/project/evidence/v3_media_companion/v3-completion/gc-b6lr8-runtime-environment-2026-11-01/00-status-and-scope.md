# GC-B6L-R8 Status And Scope

Batch: `GC-B6L-R8 OFFLINE CORRECTIVE`
Date: 2026-11-01

## Status

`GC-B6L-R8 OFFLINE CORRECTIVE AWAITING CODEX CHECKPOINT`

## What this batch is

The GC-B6L-R8 Runtime-ENVIRONMENT corrective. It closes the two blocking
findings of the GC-B6L-R7 Codex checkpoint, which rejected the GC-B6L-R7
package because it did not close the executed-path proof.

1. **The R7.6 integration was a false green.** It set
   `NAVIA_B5_TEST_NO_RUNTIME=1`, so the signed receipt stated
   `runtimeSpawn: 0` while the handoff claimed that the real prepared
   interpreter had been exercised. The test proved only the file presence and
   the binary digest.
2. **The interpreter identity omitted its executable environment.** A stable
   binary with drifted site packages could pass the dependency parity and
   then fail or execute different code.

This batch therefore binds the interpreter's ENVIRONMENT into the dependency
identity and replaces the false-green integration with a REAL one.

## What the identity binds now

The prepared interpreter ITSELF reports its implementation, its version and
the installed distribution set. The names are normalized (the PEP 503 form),
the set is sorted and the result is hashed. The published identity is:

* the content digest of the resolved binary;
* the Python implementation and version;
* the number of installed distributions and the digest of their normalized
  set;
* the number of required distributions that are absent.

No path, no package location, no environment variable and no command output
is ever published. The private interpreter path stays in the prepared object
only.

## The preserved invariants

The GC-B6L-R2 batch and child owner, the six predeclared source children, the
preflight child, the GC-B6L-R3 exact filesystem shape, the GC-B6L-R4 early
stop and per-path ACL composition, the GC-B6L-R5 identity completeness, the
GC-B6L-R6 WSL ACL bridge, the GC-B6L-R7 settle-once Runtime owner and the
single preflight exit path are all preserved. The R7 settle-once and cleanup
behaviour is unchanged and green.

## The frozen contract

Nothing below changed.

* the public API, the schemas, the quality thresholds, the request cap;
* the frozen registry, the fixed denominator and the reserve prohibition;
* the Provider policy, the canonical review protocol and the relay scope;
* the historical evidence.

## The zero-action boundary

This batch is OFFLINE. It invoked no candidate entrypoint: neither
`prepare_candidate.mjs`, nor `sequencer.mjs`, nor `run_one_bvid.mjs`. It
launched no Chrome, read no real Cookie content, called no external
Provider, downloaded no media, executed no real BVID, performed no review or
sentinel and created or consumed no authorization.

ONE owned isolated local Runtime is started, and only inside the
sealed-snapshot integration. It is the product's own preflight Runtime: a
local verification process with an owned database, an owned task root and an
owned log root. It never performs media work and never calls a Provider.
