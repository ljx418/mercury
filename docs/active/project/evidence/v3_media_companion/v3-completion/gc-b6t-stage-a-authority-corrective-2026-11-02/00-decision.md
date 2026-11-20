# GC-B6T — Stage A authority convergence corrective

## Status and coordinate

- **Status**: implementation complete, OFFLINE ONLY, awaiting the Codex checkpoint.
- **Coordinate**: `V3 / V3-5.10 / Stage B / B-6 / GC-B6T Stage A authority convergence corrective`.
- **Stop reason**: `GC-B6T STAGE A AUTHORITY CORRECTIVE OFFLINE PASS AWAITING CODEX CHECKPOINT`.
- **Prior coordinate**: `V3 / V3-5.10 / Stage B / B-6 / after GC-B6P MACHINE NEGATIVE and Codex NO-GO`.
- **External actions**: zero. No candidate entrypoint, no Cookie read or
  injection, no visible Chrome, no media Runtime task, no Provider call, no
  download, no real BVID, no blind review and no sentinel.

## What the Codex checkpoint found in GC-B6P

1. Both attempted sources clicked the production control, but the product
   remained at absent/unknown permission, policy, capability, Runtime,
   credential, context and acquisition states for the full frozen authority
   budget, and the Runtime observed only knowledge-status polling and no media
   resolve route.
2. The composition test did not execute the production sidepanel composition:
   it exercised the launch card, the permission client and the acquisition
   client as three disconnected units, so it could not prove that the
   sidepanel callback advances permission, consent, capability, Runtime,
   credential and acquisition in one causal chain.
3. The runner clicked once and immediately entered the five-minute authority
   poll, so a denied permission, a failed service-worker message, a stale
   adapter or a failed capability refresh was collapsed into
   `B6_STAGE_A_AUTHORITY_TIMEOUT` instead of stopping on a stable product-side
   phase result.
4. Two GC-B6Q-R closeout minors remained: the unreadable journal parent was
   classified differently by the Python and the Node readers, and the Python
   append did not reject a partial `os.write()`.

## What GC-B6T closes

| Requirement | Closure |
|---|---|
| **A** one production Stage A orchestration owner | `session/StageAOrchestrator.ts` owns the whole chain: the permissions, the grant or denial, the policy and the capability, the Runtime fact, the credential, the context, the acquisition and the authoritative task identity. `session/sidepanelStageAComposition.ts` is the ONE sidepanel composition seam, and the sidepanel uses both. The process-level composition test drives the SAME owner through the SAME seam. The trusted user gesture is preserved: the browser permission request is issued from the click callback before any await. |
| **B** exact structural observability | The observation carries the phase enum, the named and host permission booleans, the policy, capability, Runtime, credential and acquisition enums, an allowlisted stable failure code and a transition counter — and nothing else. The exact key set and the enums live in ONE shared JSON contract that the product owner and the harness sanitizer both read. |
| **C** the runner convergence behaviour | After the trusted click the runner observes the product observation before treating the authority poll as the only signal. A proved denial or a proved product failure stops the source early with an allowlisted Stage A code and retains the exact structural facts. An absent or ambiguous observation stays fail-closed and may still end as the existing timeout. The five-minute budget is neither weakened, extended nor reset. |
| **D** real composition tests | **23** production-composition cases drive the real chain through the REAL sidepanel composition seam with only the four allowed boundary doubles, and **11** harness cases cover the sanitizer and the early-stop classification. |
| **E** the two GC-B6Q-R minors | The unreadable journal parent is the typed INVALID state in BOTH readers and never collapses into absent. The Python append verifies the complete byte count of `os.write()` and a short write fails closed before any outbound send. The shared parity vectors and the process-level regressions cover both. |

## The Codex review rounds on this implementation

The first submission was NO-GO, and the independent review found six further
defects (eight rounds in total). Each one is closed and each one has its own
regression:

| Review | Finding | Closure |
|---|---|---|
| 1 | the first click cannot succeed: the Runtime access surface is rendered from the GRANTED policy, but the policy reached React only AFTER the whole chain returned, so the chain terminated with `V3_MEDIA_RUNTIME_UNAVAILABLE` | the records are delivered DURING the transition, the chain PAUSES in the non-terminal `waiting_runtime` state, and the same logical attempt resumes when the Runtime reports connected |
| 2 | the logical-attempt identity: the cached task id was never reset and every resume captured a new tab epoch | ONE explicit logical attempt (the task id, the initial tab epoch, the credential mode and the lifecycle); it survives ONLY a `waiting_runtime` resume and it is cleared on every terminal outcome and after the acquisition |
| 3 | a resume that conflicts with the paused attempt | the resume is REFUSED with `V3_MEDIA_STAGE_A_ATTEMPT_CONFLICT` and the attempt is never silently re-identified |
| 4 | settling the attempt only cleared the pointer, so the prior observation, acquisition and lease survived into the next attempt | a FRESH attempt resets the attempt-scoped observation, acquisition and lease ATOMICALLY before its first transition; a resumed attempt never resets them |
| 5 | the resume re-read the CURRENT credential mode, so an asynchronous settings read could turn a paused attempt into a conflict | the composition seam resumes with the PAUSED attempt's mode; the current mode is read only for a genuinely fresh attempt |
| 6 | the temporary credential lease survived an attached or published acquisition, and the observation reported `idle` for both | the lease is REVOKED through the production message client, a failed revocation fails the chain closed and clears the lease, and the observation preserves `attached` and `published` exactly |
| 7 | the exact validator still carried its own copy of the enums, so it could drift from the shared contract | `isExactStageAObservation` reads EVERY enum from the shared contract, so the product validator and the harness sanitizer can no longer disagree |
| 8 | two attempt-state leaks: a stale-tab branch revoked the temporary lease but left the revoked lease or the acquired prior-page result in the result, and the visible surface could retain a prior UI lease when a released attached or published lease wrote its `null` | both stale-tab branches now revoke the lease and CLEAR the lease and the acquired prior-page result, and a FAILED revocation stays terminal and clears BOTH; the visible surface always writes `result.lease`, including the `null` of a released lease. A duplicate click that resumes a waiting attempt NEVER re-requests the browser permission. |

The first-use regression now captures the REAL composition seam's `onRecords`
callback and proves that the granted policy and the available capability are
DELIVERED BEFORE the waiting observation; only then does it simulate the
Runtime connection. Removing the record delivery fails the test.

## The frozen facts

Nothing in the frozen list moved: the V2.1 schema, the quality rules, the
six-source registry, the denominator, the Provider policy, the request cap of
eight, the five-minute Stage A authority budget, the rubric and prompt bytes,
the upload hard-zero rule, the machine gate and the review threshold are
unchanged. The harness never seeds a granted policy in the candidate path and
never infers a grant from a click.

## Contract statement

**none** for the public product contracts. The new Stage A terminal codes
(`B6_STAGE_A_PRODUCT_DENIED`, `B6_STAGE_A_PRODUCT_FAILED`) and the new
observation codes (`B6_STAGE_A_OBSERVATION_ABSENT`,
`B6_STAGE_A_OBSERVATION_INVALID`) belong to the B6 harness owner and they
enter the public allowlist through that owner. No public API, schema or
product failure code changed.

## Changed files

See `02-commands-and-exits.md` for the exact digests and byte counts.
