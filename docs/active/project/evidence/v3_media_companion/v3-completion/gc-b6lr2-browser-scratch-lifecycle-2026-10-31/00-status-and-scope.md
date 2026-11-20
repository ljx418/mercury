# GC-B6L-R2 Status And Scope

Batch: `GC-B6L-R2 OFFLINE CORRECTIVE`
Date: 2026-10-31

## Status

`GC-B6L-R2 OFFLINE CORRECTIVE AWAITING CODEX CHECKPOINT`

## What this batch is

The GC-B6L-R2 browser-scratch LIFECYCLE corrective. It closes the blocking
findings of the GC-B6L-R Codex checkpoint, which rejected the GC-B6L-R
package because the browser scratch was not yet a six-source-safe
authority.

| Finding | Closure |
|---|---|
| the preparation created ONE batch root and EVERY source runner deleted that same root, so source 2 had to fail after source 1 | the scratch owner is now a BATCH: six predeclared source children and one preflight child; a source runner binds and removes ONLY its own child; the preparation closes the batch root |
| the real PowerShell ACL helper received a WSL path and returned a false principal instead of inspecting the target | the ONE Windows path adapter converts the path BEFORE PowerShell; the inspector refuses a WSL path, a UNC path and a null-like value without starting a Windows process; the null-like principal is refused |
| the ACL state was not revalidated by the preflight and by the child | the preflight and every source revalidate the ACL, the reparse state, the marker, the owner and the exact shape BEFORE any private browser state is written |
| a cleanup failure did not change the source terminal disposition or the exit code | the cleanup decision has ONE owner (`scratchCleanupDisposition`): the disposition becomes `failed`, the code is `B6_BROWSER_SCRATCH_CLEANUP_FAILED`, the exit is non-zero and the cleanup evidence is retained |
| the separate production preflight was invoked BEFORE the official prepare entrypoint created the scratch it now requires | `prepare_candidate.mjs` is still the only operator entrypoint and it now owns the whole order: seal, scratch, preflight, sequencer, closeout |

## The frozen invariants

Nothing below changed.

* the public API, the event model, the data model and the adapter contracts;
* the V2.1 artifact schema and the quality thresholds;
* the eight-request Provider budget and the global request cap;
* the frozen six-source registry, its order and the reserve prohibition;
* the Provider policy, the review rubric and the review prompt;
* the aggregate positivity rules and the public evidence schema;
* the historical evidence and every published package.

The new public vocabulary is additive only: the scratch failure codes that
the batch owner owns are now part of the allowlisted terminal codes, and
`B6_BROWSER_EXTENSION_ROOT_INVALID` joins the browser-plane codes.

## The zero-action boundary

This batch is OFFLINE. It launched no Chrome, read no Cookie, started no
Runtime media work, called no Provider, downloaded no media, executed no
real BVID, performed no blind review, produced no sentinel and created or
consumed no authorization.

The only Windows host interaction that the suite can perform is a local ACL
query. The suite never performs one: every ACL boundary is doubled, and the
REAL adapter is exercised on paths only.
