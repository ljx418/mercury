# GC-B6T — mutation receipts and the zero-action receipt

## The process-level mutation receipts

Every receipt is produced by a focused case that drives a PRODUCTION owner
with a REAL mutation. None of them asserts a constant in place of a
behaviour. The focused production-composition matrix has **23 cases**.

| # | Mutation (real input) | Production owner | Observed result |
|---|---|---|---|
| M1 | the browser permission is granted | the Stage A owner | the chain reaches `acquired`; one permission request, one recorded grant, one resolve and one execute |
| M2 | the browser permission is denied | the Stage A owner | the chain stops at `denied`; one recorded denial and ZERO credential, resolve or execute calls |
| M3 | the permission request itself throws | the Stage A owner | the chain stops; no resolve, no execute |
| M4 | the grant message fails | the Stage A owner | the chain stops at `failed` with `V3_MEDIA_SESSION_READ_FAILED` |
| M5 | the policy refresh fails | the Stage A owner | the chain stops at `failed` with `V3_MEDIA_SESSION_READ_FAILED` |
| M6 | the capability is UNAVAILABLE | the Stage A owner | the chain stops at **`denied`** while the structural fact `capability=unavailable` is retained |
| M7 | the Runtime is NOT connected | the Stage A owner | the chain **PAUSES** at the non-terminal `waiting_runtime`; the policy and the capability records are DELIVERED before the pause; the SAME logical attempt resumes when the Runtime reports connected, with exactly one resolve and one execute and NO second permission request |
| M8 | the current media context throws | the Stage A owner | the chain stops; zero execute calls |
| M9 | the resolve is rejected | the Stage A owner | the chain stops at `failed` with `V3_MEDIA_TASK_INVALID` |
| M10 | the chain is started TWICE (a duplicate effect and a duplicate click) | the Stage A owner | exactly one resolve and one execute; the second call joins the same in-flight run |
| M11 | the tab epoch changes WHILE the chain runs | the Stage A owner | the chain ends at `denied`; the task of the prior page is never published; the temporary lease is REVOKED and CLEARED and the acquired prior-page result is CLEARED, so no prior-page credential or task survives in the result; a FAILED revocation stays terminal and clears BOTH |
| M12 | the observation carries an extra field, an unknown phase, a non-boolean permission, an unknown failure code or a missing key | the product validator | the observation is refused |
| M13 | the observed attribute is empty, malformed or not an object | the harness sanitizer | `absent` and `invalid` are DISTINCT states; neither is repaired |
| M14 | the observed phase is `denied` or `failed` with a stable code | the harness sanitizer | the early-stop code is `B6_STAGE_A_PRODUCT_DENIED` / `B6_STAGE_A_PRODUCT_FAILED` |
| M15 | the observed phase is `permission_requested`, `policy_refreshed`, `resolving` or `waiting_runtime`, or it is absent | the harness sanitizer | NO early stop: the frozen authority budget decides and no cause is invented |
| M16 | the journal parent is NOT a directory (an unreadable parent) | BOTH journal owners | the typed `invalid` state with the `unreadable` reason; it NEVER reads as absent |
| M17 | `os.write()` returns fewer bytes than the record | the Python journal | the commit fails closed with the internal accounting-integrity failure and ZERO outbound sends |
| M18 | the credential mode changes while the attempt waits for the Runtime | the composition seam and the owner | the resume keeps the BOUND mode of the paused attempt, performs one acquisition and emits NO attempt-conflict code |
| M19 | a resume supplies ANOTHER task id | the owner | the resume is REFUSED with `V3_MEDIA_STAGE_A_ATTEMPT_CONFLICT`; the attempt is never silently re-identified |
| M20 | a FIRST attempt completes and a SECOND attempt starts with the Runtime disconnected | the owner | the fresh attempt resets the attempt-scoped state atomically: the waiting observation and the result carry NO task outcome, NO lease, NO failure and NO acquisition of the first attempt; the later attempt receives a DIFFERENT task id |
| M21 | the acquisition resolves to an ATTACHED task | the owner | the temporary credential lease is REVOKED through the production message client; the released lease is not exposed by the result; the observation reports `attached` exactly |
| M22 | the acquisition resolves to a PUBLISHED task and the revocation FAILS | the owner | the chain fails closed with `V3_MEDIA_CREDENTIAL_TRANSPORT_FAILED` and the uncertain credential is cleared; the observation reports `published` exactly |
| M23 | a DUPLICATE click arrives while the attempt waits for the Runtime | the owner | the paused attempt is RESUMED and the browser permission is NEVER requested a second time: the permission request counter stays at one, and no acquisition is started before the Runtime connects |

## The review-8 causal regressions

The eighth production review found two attempt-state leaks and closed them
in the production owner. Their causal regressions are the receipts M11 and
M23 above:

1. **The stale-tab branches now clear the attempt state.** A page switch
   while the chain runs revoked the temporary lease but left the revoked
   lease or the acquired prior-page result in the result. Both branches now
   revoke the lease, CLEAR the lease and CLEAR the acquired prior-page
   result, and a FAILED revocation stays terminal and clears BOTH. The result
   of a stale attempt therefore carries no lease and no acquisition.
2. **A duplicate click that resumes a waiting attempt never re-requests the
   browser permission.** The permission step belongs to the trusted click of
   the attempt; a resume reads the permission state and never asks for it
   again. The permission request counter stays at one across the pause and
   the resume.

The visible surface follows the same rule: the result owns the
attempt-scoped lease state and the surface always writes it, including the
`null` of a released attached or published lease, so a released lease can
never leave a prior UI lease or task authority behind.

## The zero-external-action receipt

| Boundary | Count in this batch |
|---|---|
| candidate entrypoint invocations (`prepare_candidate.mjs`) | 0 |
| sequencer invocations | 0 |
| runner invocations as a candidate | 0 |
| owned Chrome launches | 0 |
| visible windows | 0 |
| media Runtime starts | 0 |
| media tasks | 0 |
| downloads | 0 |
| imports | 0 |
| Cookie resolutions, reads or injections | 0 (the offline cases use a SYNTHETIC cookie file with a fabricated value) |
| Provider calls (speech recognition, image text, vision, comprehension) | 0 (the Provider boundary is doubled with an in-process transport) |
| real BVID executions | 0 |
| blind projections, review rows, semantic scores, sentinel receipts | 0 |
| authorizations created or consumed | 0 |
| stage grants written outside a synthetic stage root | 0 |
| durable journals written outside an owned temporary root | 0 |

The only processes started by the batch are the offline test runners, the
driven runner child processes and the in-process doubles. No case contacts a
Provider, a browser, a media Runtime, a download or a real authorization.
