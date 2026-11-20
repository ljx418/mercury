# GC-B6T — architecture, ownership and the case-to-owner map

## The ownership map (A - E)

| Requirement | Owner (file) | What it owns | What it refuses |
|---|---|---|---|
| A the Stage A chain | `apps/chrome-extension/src/modules/media_companion/session/StageAOrchestrator.ts` | the permissions, the grant or denial, the policy and the capability, the Runtime fact, the credential, the context, the acquisition and the authoritative task identity; the exact observation; the idempotence of the chain | a duplicated chain, a second implementation of a transition rule, a raw error, a content value |
| A the sidepanel seam | `apps/chrome-extension/src/modules/media_companion/session/sidepanelStageAComposition.ts` | the trusted click, the resume paths and the delivery of the result | a permission request outside the click, a duplicate acquisition |
| A the sidepanel | `apps/chrome-extension/entrypoints/sidepanel/main.tsx` | the import and the use of the owner and the seam; the UI state; the lease write, which ALWAYS writes `result.lease`, including the `null` of a released attached or published lease | a chain of its own; a retained prior UI lease or task authority |
| B the observation contract | `apps/chrome-extension/src/modules/media_companion/session/stageAObservationContract.json` | the EXACT key set, the phases, the enums and the allowlisted failure codes | a drift between the product and the harness |
| B the product observation | `session/StageAOrchestrator.ts` (`isExactStageAObservation`) | the publication of an observation that satisfies the contract | an unknown field, an unknown enum, an unknown failure code |
| B the harness sanitizer | `scripts/stage_b_b5_3/lib/stage_a_observation.mjs` | the fail-closed sanitization of the observed attribute | a repaired, defaulted or invented observation |
| C the runner convergence | `scripts/stage_b_b5_3/run_one_bvid.mjs` | the observation of the product state inside the authority poll, the early stop and the exact facts | a weakened, extended or reset budget; an invented cause |
| C the diagnostic facts | `scripts/stage_b_b5_3/lib/stage_a_diagnostics.mjs` | the `productPhase`, the `productFailureCode` and the `observationState` fields | an unknown phase, an unknown code |
| D the composition matrix | `apps/chrome-extension/src/modules/media_companion/tests/MediaCompanionStageAComposition.test.tsx` | the **23** production-composition cases | a disconnected unit test, a real external action |
| D the harness matrix | `scripts/stage_b_b5_3/test/b6t_stage_a_observation.node-test.mjs` | the **11** sanitizer and classification cases | a repaired or defaulted observation |
| E the journal parity | `services/local-runtime/navia_runtime/modules/media_companion/comprehension/attempt_journal.py` and `scripts/stage_b_b5_3/lib/provider_accounting.mjs` | the typed `absent` / `valid` / `invalid` state, the task binding, the monotonic sequence, the cap and the complete write | a corrupt journal that reads as absent; a short write |

## The chain of the ONE owner

```text
authorize()            the trusted click
  |
  +-- 1. permissionClient.request(adapterId)      the REAL PortalPermissionClient
  |      the browser permission request is issued BEFORE any await
  +-- 2. recordGrant / recordDenial               the REAL session message contract
  +-- 3. getPolicy + inspectCapability            the REAL session message contract
  |      the policy and the capability RECORDS are delivered HERE
  +-- 4. runtimeConnected()                       the REAL Runtime-connected fact
  |      a DISCONNECTED Runtime PAUSES here (non-terminal) and the SAME
  |      logical attempt resumes when it connects
  +-- 5. credential                               the configured or the leased path
  |      the mode is BOUND to the logical attempt
  +-- 6. collect the current media context        the REAL MediaAcquisitionClient
  +-- 7. resolve + execute                        the REAL MediaAcquisitionClient
  |      an ATTACHED or a PUBLISHED task revokes the temporary lease
  +-- 8. the authoritative task identity and state
```

The chain is IDEMPOTENT: a duplicate React effect or a duplicate click returns
the SAME in-flight run and never duplicates the acquisition.

## The logical attempt

One attempt is ONE identity: `(taskId, tabEpoch, mode)`. The task id is
created ONCE and the tab epoch is captured ONCE, at the first click. A
`waiting_runtime` pause keeps the attempt; the resume continues the SAME task
id and the SAME epoch. A resume that supplies another task id, or whose mode
differs from the bound mode, is REFUSED with
`V3_MEDIA_STAGE_A_ATTEMPT_CONFLICT` — the attempt is never silently
re-identified. A later attempt gets a NEW task id and resets the
attempt-scoped state atomically, so no task outcome, lease, failure or
acquisition of a prior attempt survives into it.

## The observation

```json
{
  "phase": "permission_requested",
  "permissionNamed": null,
  "permissionHost": null,
  "policy": "absent",
  "capability": "absent",
  "runtime": "absent",
  "credential": "absent",
  "acquisition": "absent",
  "failureCode": null,
  "transitionCount": 0
}
```

Ten keys, no more and no less. The contract is ONE shared JSON document that
the product owner and the harness sanitizer both read, so the two can never
drift apart. It carries the sixteen phases (including the non-terminal
`waiting_runtime`), the five state enums and the allowlisted failure codes.

The acquisition enum carries `attached` and `published` in addition to the
pre-existing values, because the two dispositions are the truth of the
acquisition and the harness must be able to see them.

## The runner convergence

```text
the trusted click
   |
   +-- read the product observation and SANITIZE it
   |     valid   -> the structural facts are recorded
   |     absent  -> the observation state is "absent"
   |     invalid -> the observation state is "invalid" (never repaired)
   |
   +-- the authority poll (the FROZEN five-minute budget)
         |
         +-- a PROVED denial      -> B6_STAGE_A_PRODUCT_DENIED  (early stop)
         +-- a PROVED failure     -> B6_STAGE_A_PRODUCT_FAILED    (early stop)
         +-- absent or ambiguous  -> the budget decides, no cause is invented
```

The harness never calls resolve, never seeds a policy, never writes an
authority row and never starts an acquisition on behalf of the product.

## The case-to-production-owner map

| # | Required case | Production owner | Focused test |
|---|---|---|---|
| 1 | granted permission, recorded grant, available capability, connected Runtime, ready credential, exactly one resolve and execute, one authority fact | the Stage A owner | the composition case "runs the whole chain and produces exactly one authority fact" |
| 2 | a denied permission, a recorded denial and zero credential and acquisition calls | the Stage A owner | the composition case "records a DENIAL and performs no credential and no acquisition call" |
| 3 | a failed permission request | the Stage A owner | the composition case "fails closed when the permission request itself fails" |
| 4 | a failed grant message | the Stage A owner | the composition case "fails closed when the grant message fails" |
| 5 | a failed policy refresh | the Stage A owner | the composition case "fails closed when the policy refresh fails" |
| 6 | an unavailable capability | the Stage A owner | the composition case "ends at denied when the capability is unavailable and retains the structural fact" — the chain ends at **`denied`** and `capability=unavailable` is RETAINED in the observation |
| 7 | a disconnected Runtime | the Stage A owner | the composition case "pauses for the Runtime, delivers the records and resumes the SAME attempt" — the chain **PAUSES** at the non-terminal `waiting_runtime`, the policy and the capability records are DELIVERED before the pause, and the SAME attempt resumes when the Runtime connects with exactly one resolve, one execute and NO second permission request |
| 8 | an unavailable context | the Stage A owner | the composition case "fails closed when the current media context is unavailable" |
| 9 | a rejected resolve | the Stage A owner | the composition case "fails closed when the resolve is rejected" |
| 10 | a duplicate effect or callback never duplicates the acquisition | the Stage A owner | the composition case "never duplicates the acquisition when the chain is started twice" |
| 11 | a stale tab epoch never publishes the task of a prior page | the Stage A owner | the composition case "never publishes the task of a prior page" |
| 12 | the exact-key and enum privacy mutations | the product validator | the composition case "publishes an EXACT observation that carries no content" and the harness cases of the sanitizer |
| 13 | the runner early-stop classification and the ambiguous-timeout control | the harness sanitizer and the runner | the harness cases "a PROVED denial or a PROVED failure stops early with an allowlisted code" and "an absent or an AMBIGUOUS observation NEVER stops early" |
| 14 | the unreadable journal parent is the typed invalid state in both readers | both journal owners | the parity vector "unreadable-parent" |
| 15 | a short write fails closed and never permits an outbound send | the Python journal | the Runtime case "a short write fails closed and never sends" |
| 16 | a resume keeps the BOUND credential mode even when the surface setting changes | the composition seam and the owner | the composition case "keeps the BOUND credential mode across a pause and a resume" |
| 17 | a resume with ANOTHER task id is refused | the Stage A owner | the composition case "refuses a resume that CONFLICTS with the paused attempt identity" |
| 18 | a fresh attempt carries NO state of a prior attempt | the Stage A owner | the composition case "never carries the task outcome, the lease or the acquisition of a PRIOR attempt into a fresh attempt" |
| 19 | an ATTACHED acquisition revokes the temporary lease | the Stage A owner | the composition case "REVOKES the temporary lease when the acquisition is attached to an existing task" |
| 20 | a PUBLISHED acquisition whose revocation FAILS ends fail-closed and clears the lease | the Stage A owner | the composition case "fails closed when the lease revocation of a published acquisition fails" |
| 21 | the exact `attached` and `published` observations are accepted and an unknown value is refused | the product validator | the composition case "accepts the exact ATTACHED and PUBLISHED observations and rejects an unknown value" |
| 22 | the mid-transition record delivery is asserted at the REAL seam | the composition seam | the composition case "delivers the policy and the capability records BEFORE the waiting observation" |
| 23 | a DUPLICATE click that resumes a waiting attempt never re-requests the browser permission | the Stage A owner | the composition case "never requests permission twice when a duplicate click resumes a waiting attempt" |
| 24 | a stale tab clears the revoked lease and the acquired prior-page result | the Stage A owner | the composition case "never publishes the task of a prior page" — the result carries a `null` lease and a `null` acquisition |

## The doubled boundaries

Only these are doubled: `chrome.permissions`, the service-worker message
transport, the Runtime and network routes, and the current-tab media context.
The cookie read inside the capability inspection is doubled with the capability
inspection itself. There is no real Chrome, Cookie, media Runtime, Provider,
download, BVID, review, sentinel or authorization in any case.
