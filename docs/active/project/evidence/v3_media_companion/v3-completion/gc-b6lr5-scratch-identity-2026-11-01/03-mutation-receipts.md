# GC-B6L-R5 Mutation Receipts

Batch: `GC-B6L-R5 OFFLINE CORRECTIVE`
Date: 2026-11-01

Every receipt is a REAL mutation of a REAL input, driven against the
PRODUCTION owner. The Windows ACL and the Windows path are the ONLY doubled
boundaries.

## A. The child-marker identity substitutions

| Item | Value |
|---|---|
| Owner | `lib/browser_scratch.mjs :: validateBatchMarker` with `validateScratchMarker` |
| Mutation | the run, the registry, the child id, the kind, the order, the BVID, the timestamp, a non-canonical timestamp, a missing key, an extra key and a malformed value of ONE child marker |
| Observed | eleven mutations, eleven non-positive verdicts with the code `B6_BROWSER_SCRATCH_MARKER_INVALID`. Before this batch the run, the registry, the child id and the extra key were accepted |
| Case | `R5.1: every child marker is bound to the batch marker and to its declaration` |

## B. The absent marker and the duplicated declaration

| Item | Value |
|---|---|
| Owner | `validateBatchMarker` |
| Mutation | the marker of a DECLARED child is removed; a declaration is duplicated |
| Observed | both are non-positive. A child that was already consumed has no marker and that absence is legitimate: the batch validator learns it from the LIFECYCLE state |
| Case | `R5.1: a MISSING child marker and a duplicated declaration are refused` |

## C. The identity-free transition

| Item | Value |
|---|---|
| Owner | `lib/browser_scratch.mjs :: transitionScratchChild` |
| Mutation | a missing, a null, an empty, a blank and a wrong run id and registry digest, for the begin and for the completion |
| Observed | every transition is refused with `B6_BROWSER_SCRATCH_MISSING` (absent identity) or with the state code (wrong identity), and the state file is BYTE-FOR-BYTE UNCHANGED in every case. Before this batch `beginScratchChildConsumption({batchRoot, childId})` succeeded |
| Case | `R5.2: a transition without an identity leaves the state byte-for-byte unchanged` |

## D. The repeated and the concurrent transition

| Item | Value |
|---|---|
| Owner | `transitionScratchChild` |
| Mutation | the second begin and the second completion of the same child |
| Observed | both are refused and the state file is byte-for-byte unchanged; the state stays `closing` and then `consumed` exactly once |
| Case | `R5.2: a REPEATED and a CONCURRENT transition leave the state byte-for-byte unchanged` |

## E. The positive controls

| Item | Value |
|---|---|
| Owner | `production_preflight.mjs` and `run_one_bvid.mjs` |
| Mutation | none: the exact prepared identity is passed |
| Observed | the production preflight receipt is green and the preflight child reaches `consumed` with a recorded instant after its removal was proved; the source row is `complete` and the source child reaches `consumed` with a recorded instant after its removal was proved |
| Case | `R5.3: ...` |

## F. The consumed child has no marker

| Item | Value |
|---|---|
| Owner | `validateBatchMarker` with the LIFECYCLE state |
| Mutation | the child is consumed and its directory is removed |
| Observed | the batch validation accepts the absent marker of the consumed child, and the binding of the child is refused by the LIFECYCLE state with `B6_BROWSER_SCRATCH_ALREADY_CONSUMED`. The sibling bindings of the remaining sources keep succeeding |
| Case | the GC-B6L-R2 lifecycle case and the GC-B6L-R3 recreation case |
