# Post-V79: prove player continuity, then admit one preview

Exact offline implementation approved by USER and registered as
`postV79OfflineImplementation` in both current control records. The generic
live gate stays closed, with all external effects at zero. V79 remains
closed, with the actual seek refusal unknown and all of its slots spent.

The [pinned scope](242-hpreview-post-v79-offline-scope.json) is one decision:
lane A owns product continuity and fixture redaction; lane B owns only the
successor admission and its focused tests. Codex owns the paired registration,
integration and final run. The two writable sets are disjoint; the existing
bridge wrapper, media runner, ledger, and desktop publisher stay protected.

Independent noncontributor `01a2555b-3eab-7b13-b8ac-f400d0bd5436` returned
`OFFLINE_SCOPE_READY` for SHA-256
`dc65f28d2c44aa2573eea8eaa7902e2690655bafd7b969ca2bec4233a8f4c933`.
All 32 baseline pins and the new-file absence matched before registration.
The current work is limited to the approved exact scope, not activation of
an external run.

## Dispatch

| Lane | Child handle | Write ownership |
| --- | --- | --- |
| A | `01a25567-b39a-7532-a0fe-8227ebd7d20d` | Product continuity, focused Vitest and trace redaction |
| B | `01a25567-b40b-7e71-932d-03af4174e41a` | Qualification and successor entry, mirrored validators and focused tests |
| Integration | Codex | Control registration, validation scheduling, isolated build and final review |

This records dispatch, not completion or proof of liveness. After an
interruption check the actual handles and source state before reassigning.
The B JavaScript writer released its files before the Python validator
sub-lane was assigned to `01a25575-33cd-78e0-950c-5fec65b6f35e`.

## Product follow-up

Use the existing Bilibili selection owner. The content receiver issues an
opaque per-command capability bound to the exact written element and its
seek generation, then fences each observation with that capability. A
later accepted command supersedes the earlier one even on the same element
and at the same timestamp. Do not use a document-wide last-seek pointer
without per-call correlation. Missing, expired, wrong-document, replaced
player or superseded observations fail closed. Reuse an existing refusal
code; no identifiers leave the private bridge. Ordinary reads, exact source
checks, one command per click, polling duration and tolerance stay unchanged.
Apply the same correlation to the display-target observation.

The command token is not a source authority or a seek grant. The content
handler must first enforce the existing current tab/BVID/CID/part and then
compare the token to the current element and generation before reading.
Use bounded in-memory state, not storage, globals from the portal page,
or a side channel. Never accept a missing command token by falling back
to a passive playback read. A blocked observation must not trigger a
second write, even if the element returns later.

The local player fixture currently copies bridge requests and replies into a
diagnostic trace before serialization. Project only the existing non-token
fields at that boundary. Keep the 3 s chapter observation deadline, 100 ms
poll interval, 2 s located tolerance and 150 ms display read delay; distinguish
a proven continuity refusal from a transport deadline with a prior sample.
Treat a write that may have moved playback before failing its acknowledgement
as invalidating any previous command.

The independent design review `01a25524-1789-7da3-b8e6-3b385da32104`
identified two additional production owners: `src/contentBridge.ts` and
`src/modules/media_companion/product/MediaJumpbackController.ts` (under
`apps/chrome-extension/`). Update their affected fixtures: `src/contentBridge.test.ts`
if directly exercised, and `MediaJumpbackController.test.ts`,
`MediaSeekCore.test.ts`, `MediaTimelineCore.test.tsx` where the mock replies
must mirror the bridge. Extend the already approved composition for a remount
before and between reads, same-target interleaved seeks, missing or replayed
correlation, and one stable player. No new public schema or runner changes
for this product fix. Pin only the required files before authorizing writes.

## Real entry and delivery

The current entry returns `HPREVIEW_OPERATION_GATE_CLOSED` before plan read.
Opening a generic gate would not be sufficient: `approvedStandingAttempt`
admits ordinal 14 against V76 or ordinal 15 against V78 plus V79 mapping
material; the build is also pinned to the old extension tree. Prepare the
smallest successor in the existing admission owner and its matching control
validators, binding immutable V79 terminal/controller and the new reviewed
build. Retain the existing bridge-visible standing delivery profile, which
selects release-before-capture and post-controller desktop commit. The new
successor basis must be distinguished inside the existing admission owners,
without making the historical ordinal checks permissive. Prove negative
admission on old IDs, changed bytes, stale qualification,
absent approval, and misbound order or budget. Do not add another global
preflight or reuse old claims. Reuse browser executable/transport proof where
still equivalent; any changed build-specific fact needs its own matching proof.

Only after the source delta and production entry are reviewed, present one
exact real authorization (fresh window, identities, and owned roots) for one
build-specific local qualification and one conditional dual preview, counted
separately. The old mount was removed; a fresh build, verified offline and
held unchanged through local qualification and preview, is required. The
qualification must have no Cookie, Provider, user media or public site. This
is not a generic browser requalification. Current instruction allows no
external effects. Future authorized order 5 includes graph, shared family
maximum eight; only on success start order 6 core, no retries or substitutions.
Publish same-run Chinese HTML, C0-C4 outcomes, redacted captures and cleanup,
or an honest no-go with unattempted rows.

## Consolidated acceptance

| Check | Production evidence |
| --- | --- |
| Stable anchored and unambiguous legacy video | Real long-article control, registered content bridge, exact command, and one matching readback |
| Remount, same-target interleaving, stale source | Real composition receives no false `located`; replacement is never written |
| Still offline or no fresh exact decision | Production operator stops before roots, claims, Cookie and browser |
| New reviewed build and V79 predecessor | Typed prelaunch controls, actual operator plus watchdog, local build proof and exact ledger claim agree; mutated inputs refused |
| Human deliverable | Existing publisher requires same-run C0-C4 captures and post-cleanup receipt; no fabricated rows |

Current baseline only: a network-namespace-denied production-entry
closed-gate test passed 1/1 and the unchanged desktop publisher suite passed
7/7. The latter covers missing captures, no export on failed terminal, and
handoff only after the controller receipt; it does not verify a real preview.

Implementation validation so far: A's final targeted Vitest batch passed
97/97 and typecheck passed. After the final product edits, an isolated WXT
0.20.26 build with `NAVIA_E2E_BRIDGE=1` succeeded (99 files; production
manifest `f06927f555e2f852da67073dff612a4ea91da546ab5009dcb36c209c37a69c85`,
background `bc06e8502c167bc4cb377f7dbf7582c46e8181daec8ee90bace852c128fd0835`).
The disposable compilation root was removed. No mount or browser receipt
exists for those bytes. The initial B JavaScript-focused run passed 8/8.

Final A recheck `01a25570-cd8e-73a3-b9ce-fdb53fb884a5` confirmed
detach-and-restore refusal and fail-closed live route handling. Frame-button
automation remains unverified: its separate display status attribute can say
`located` without a readback, although the visible text says not located.
This is outside the approved write set and not a C2 oracle: the current
preview requires a new, located receipt from the clicked chapter control.

Final B validation: 8 focused Node cases, 7 focused Python cases, and 4
existing debit/claim/receipt and grant-boundary cases passed. Both actual
control validators passed; the real registered offline control refused
before allocation. The dispatch callbacks now recheck the V79 successor
debit and mounted build at preflight, Cookie handoff and grant admission;
the local qualifier rechecks its debit and build at spawn, watchdog and
worker launch. New root names derive from the new run identity. The dual
intent uses whole-second UTC for all four deadlines, matching the operator
before a local slot can be spent.

Independent B recheck `01a25575-b3d6-74a1-8b4b-86d7710aabb3` confirmed
the effect-boundary checks and found no circular digest. Its timestamp
test caveat was then addressed by calling the successor intent parser
directly with rebound malformed bytes; the focused test passed.

The offline tests cover those checks separately. No complete new durable
local receipt exists, and the post-V79 full operator has not passed a
positive admission using such a receipt. Never convert a synthetic approval
or a build digest into a browser qualification or live gate. The staged
build was removed; any later authorized plan must stage the reviewed bytes,
bind its owned read-only mount, qualify that exact build and retain it through
the one conditional dual launch. Reuse existing C0-C4 delivery without
changing the publisher. No other external scope is needed.
