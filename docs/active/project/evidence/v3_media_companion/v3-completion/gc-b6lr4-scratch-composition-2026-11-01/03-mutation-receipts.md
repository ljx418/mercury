# GC-B6L-R4 Mutation Receipts

Batch: `GC-B6L-R4 OFFLINE CORRECTIVE`
Date: 2026-11-01

Every receipt is a REAL mutation of a REAL input, driven against the
PRODUCTION owner. The Windows ACL, the Windows path, the OS and the network
boundaries are the ONLY doubled parts: the public view endpoint is answered
by a LOCAL double.

## A. The early stop

| Item | Value |
|---|---|
| Owner | `production_preflight.mjs :: evaluateScratchAuthority` and the boundary counters |
| Mutation | the binding is absent; the batch marker carries another run; the consumption state carries another registry; the profile of the preflight child is a regular file; the inspector returns a deny ACE; the inspector reports a reparse point |
| Observed | six different mutations, six identical outcomes: the exit is non-zero, the receipt is the minimal `scratch-authority` receipt, `passed` is false, `failedChecks` carries only `chrome.browserScratchAuthority` and ALL EIGHT boundary counters are zero |
| Case | `R4.1: ...` |

## B. The early stop is a REAL stop

| Item | Value |
|---|---|
| Owner | the boundary counters of the production preflight |
| Mutation | none: the authority is green |
| Observed | the later boundaries ARE entered: `dependencyProbe`, `metadataRequest`, `cookieResolution` and `fixtureWrite` are 1, while `browserProcess` and `authorizationAccess` stay 0. The counters therefore prove that the early stop is a real stop and not an artefact of an unused counter |
| Case | `R4.1: the boundaries ARE entered when the authority is green` |

## C. The parent-only inherited ACL

| Item | Value |
|---|---|
| Owner | `lib/browser_scratch.mjs :: createBrowserScratchBatch` with `scratchAclTargets`, `applyScratchAclTargets` and `inspectScratchAclTargets` |
| Mutation | the applier applies ONLY the batch root and the inspection reports the inherited entries of every other path |
| Observed | the creation is refused with `B6_BROWSER_SCRATCH_ACL_INVALID` and the whole batch is removed: the verification requires direct rules and a parent-only apply yields inherited ones |
| Case | `R4.2: a PARENT-ONLY apply yields inherited child rules and is REFUSED` |

## D. The per-path direct ACL

| Item | Value |
|---|---|
| Owner | the same |
| Mutation | the applier applies every target and every target reports its own direct rules |
| Observed | the creation is accepted and the application covered `1 + (7 x 3)` targets: the batch root, every child root, every profile and every extension |
| Case | `R4.2: a PER-PATH direct apply yields accepted facts` |

## E. The per-path failure points

| Item | Value |
|---|---|
| Owner | `createBrowserScratchBatch` |
| Mutation | the applier refuses the n-th target, and separately the inspector fails on the n-th target, for every n of the 22 targets |
| Observed | 44 refusals with `B6_BROWSER_SCRATCH_ACL_INVALID` and the WHOLE batch removed in every case. A conversion failure is refused with `B6_BROWSER_SCRATCH_PATH_CONVERSION_FAILED` and the batch removed |
| Case | `R4.3: ...` |

## F. The lifecycle mutations

| Item | Value |
|---|---|
| Owner | `lib/browser_scratch.mjs :: transitionScratchChild` |
| Mutation | the state carries another run, another registry, another kind, another child set and another timestamp; a direct `declared` to `consumed` completion; a duplicated begin; two competing PROCESSES; a repeated completion; a recreated directory after `closing` |
| Observed | every wrong state is refused with `B6_BROWSER_SCRATCH_STATE_INVALID`; the direct completion and the duplicated begin and the repeated completion are refused with `B6_BROWSER_SCRATCH_TRANSITION_INVALID`; exactly ONE of the two competing processes succeeds; the recreated directory is refused with `B6_BROWSER_SCRATCH_ALREADY_CONSUMED` |
| Case | `R4.4: ...` |

## G. The canonical UTC

| Item | Value |
|---|---|
| Owner | `lib/browser_scratch.mjs :: parseCanonicalUtc` |
| Mutation | `2026-02-30T00:00:00.000Z`, `11/1/2026`, `2026-11-01T00:00:00Z`, `2026-11-01T00:00:00.000+00:00`, `2026-11-01T00:00:00.000+01:00`, `2026-11-01T00:00:00.000`, a leading space, a trailing space, a lowercase separator, `2026-13-01T00:00:00.000Z`, `2026-11-32T00:00:00.000Z`, `2026-11-01T24:00:00.000Z`, an empty value and a number |
| Observed | thirteen refusals; only `2026-11-01T00:00:00.000Z` and `2026-11-01T12:34:56.789Z` are accepted and they round-trip exactly |
| Case | `R4.5: the canonical UTC parser accepts only the canonical form` |

## H. The batch declarations

| Item | Value |
|---|---|
| Owner | `lib/browser_scratch.mjs :: validateBatchMarker` |
| Mutation | a missing, a duplicated and an extra declaration; a substituted order, BVID, path digest and creation instant; a child marker that differs from its declaration |
| Observed | eight refusals: the declarations are compared with the exact seven and with the markers of the children on disk |
| Case | `R4.6: the batch declarations are the EXACT seven and they bind their markers` |
