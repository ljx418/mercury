# GC-B6L-R4 Implementation Map (obligation -> production owner)

Every obligation maps to the ONE production owner that decides it, to the
process-level case that drives it, and to the mutation that proves the
refusal.

## C1 / C9 — the early stop and the boundary proof

Owner: `scripts/stage_b_b5_3/production_preflight.mjs ::
evaluateScratchAuthority` and the boundary counters.

| Case | Mutation | Production oracle |
|---|---|---|
| the binding is absent | the scratch variables are not bound | the exit is non-zero, the receipt is the minimal `scratch-authority` receipt, it is not green and EVERY boundary counter is zero |
| the marker is of another run | the batch marker carries another run | the same, with `chrome.browserScratchAuthority` as the failed check |
| the state is of another registry | the consumption state carries another registry | the same |
| the shape is broken | the profile of the preflight child is a regular file | the same |
| the ACL is wrong | the inspector returns a deny ACE | the same |
| the path is a reparse point | the inspector reports the reparse state | the same |
| the authority is GREEN | no mutation | the later boundaries ARE entered: the counters prove that the early stop is a real stop and not an artefact of the counter |

The counters are `dependencyProbe`, `metadataRequest`, `cookieResolution`,
`runtimeSpawn`, `fixtureWrite`, `providerMetadataRead`, `browserProcess` and
`authorizationAccess`. They record whether a boundary was ENTERED, so the
proof is not merely that the final action counters are zero.

## C2 — one ACL policy

Owner: `lib/browser_scratch.mjs :: scratchAclTargets`,
`applyScratchAclTargets` and `inspectScratchAclTargets`.

| Case | Mutation | Production oracle |
|---|---|---|
| a parent-only apply | the applier applies only the batch root and the inspection reports the inherited entries of the other paths | the creation is REFUSED with `B6_BROWSER_SCRATCH_ACL_INVALID`: the verification requires direct rules and the parent-only apply yields inherited ones |
| a per-path direct apply | the applier applies every target and every target reports its own direct rules | the creation is accepted and the application covered every target of the ONE list |

## C3 — the transactional creation

Owner: `lib/browser_scratch.mjs :: createBrowserScratchBatch`.

| Case | Mutation | Production oracle |
|---|---|---|
| an apply failure at every per-path point | the applier refuses the n-th target | the creation is refused and the WHOLE batch root is removed |
| an inspection failure at every per-path point | the inspector fails on the n-th target | the same |
| a conversion failure | the adapter returns a UNC path | the same with `B6_BROWSER_SCRATCH_PATH_CONVERSION_FAILED` |

## C4 / C6 — the lifecycle authority

Owner: `lib/browser_scratch.mjs :: validateScratchState`,
`transitionScratchChild`, `beginScratchChildConsumption` and
`completeScratchChildConsumption`.

| Case | Mutation | Production oracle |
|---|---|---|
| another run, another registry, another kind, another child set, another timestamp | the state object is mutated | the transition is refused with `B6_BROWSER_SCRATCH_STATE_INVALID` |
| a direct completion | `declared` to `consumed` | refused with `B6_BROWSER_SCRATCH_TRANSITION_INVALID`: the state stays `declared` |
| a duplicated begin | the second begin | refused: the state is already `closing` |
| a competing process | two PROCESSES begin the same child at the same time | exactly ONE succeeds: the exclusive lock and the exact current state settle the race once |
| a repeated completion | the second completion | refused: the state is already `consumed` |
| a recreated directory | the child directory is recreated after `closing` | the binding is refused with `B6_BROWSER_SCRATCH_ALREADY_CONSUMED` |

## C5 — the preflight child

Owner: `production_preflight.mjs` and `lib/browser_scratch.mjs`.

| Case | Mutation | Production oracle |
|---|---|---|
| the preflight child | the removal of the preflight child | the state moves to `closing` BEFORE the removal and to `consumed` ONLY after the absence is proved |
| the removal fails | the owned removal fails | the child STAYS `closing` and the receipt is not green with the stable code `B6_BROWSER_SCRATCH_CLEANUP_FAILED` |

## C7 — the canonical UTC

Owner: `lib/browser_scratch.mjs :: parseCanonicalUtc`.

| Case | Mutation | Production oracle |
|---|---|---|
| the positive control | `2026-11-01T00:00:00.000Z` | the exact epoch milliseconds and an exact round trip |
| an impossible date | `2026-02-30T00:00:00.000Z` | refused |
| a locale form | `11/1/2026` | refused |
| a missing millisecond | `2026-11-01T00:00:00Z` | refused |
| an offset | `2026-11-01T00:00:00.000+00:00` | refused |
| a future and a stale instant | outside the creation window | refused by the marker validation |
| a normalization | a leading or a trailing space, a lowercase separator | refused |

## C8 — the batch declarations

Owner: `lib/browser_scratch.mjs :: validateBatchMarker`.

| Case | Mutation | Production oracle |
|---|---|---|
| a missing, a duplicated and an extra declaration | the children array of the batch marker | refused |
| a substituted declaration | another order, another BVID, another path digest and another creation instant | refused |
| the child-marker cross-binding | the marker of a child differs from its declaration | refused |

## C10 — the existing regressions

The GC-B6L-R2 and GC-B6L-R3 suites, the GC-B6L transport suite, the
lifecycle suite, the preflight, the sequencer, the static, the ledger and
the finalizer suites are re-run by the consolidated gate.
