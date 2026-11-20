# C0-C4 Continuous Workpack: Current Source Delta

Status: READ-ONLY PREPARATION. No C0 freeze, implementation, test activation,
new API, upload permission or acceptance. B7 remains a predecessor. This card
applies the process supplement `../v3-process-optimization-2026-11-15.md` to
the existing C-01..16 cases; it does not create another matrix or denominator.

## 1. Evidence Scope

Read current product source, package scripts, PRD section18, completion
rebaseline section3.5 and lookahead00/02/04/06/07. No target imports, tests,
browser, Runtime, Provider, Cookie or user-media operations were performed.
Symbols below were freshly inspected, not inherited as implementation claims.
Hashes identify this planning observation only, not candidate acceptance pins.

| Observed source | SHA-256 |
| --- | --- |
| ComprehensionViews.tsx | 96a7391c59358d64c9e893ae858a4833439d225f55234c00b709127608646108 |
| MediaWorkspaceShell.tsx | 43e1b5af4dc69f40d0389c48f5d95e1b829f842379cc3cadcf836bbd59a1822f |
| MediaJumpbackController.ts | ccc462cb4d932aec16e8d42ffa53249410689de2985defe60abf79f02d8b297c |
| comprehension/service.py | d5d38779ccf41f7332ada85e12868968fd5de242998ca5d270315a6283117574 |
| comprehension/attempt_journal.py | 30ab2d56152561732dd9412c7eeb278e97afde0f2737838976f19985a78a39f7 |
| media_companion/task_store.py | a782056f443073c208f333e7858535802f1a77f3b173737b54691add99fe99a1 |
| chrome-extension/package.json | 27a89b82883f388d3b3a7cb0e64213f9aa68a231f54cf9cf848afe42d03ec020 |

Frontend files are under `apps/chrome-extension/src/modules/media_companion/product/`;
Python files under `services/local-runtime/navia_runtime/modules/media_companion/`.
These are inspected seams, not an exhaustive future writable-file allowlist.

## 2. Actual Delta And Owners

| Cases / stage | Existing owner and observed behavior | Minimal remaining work / decisive proof |
| --- | --- | --- |
| C-01..03 / C0 | Router/Shell; `currentSemanticProjection`, `manifestMatchesWorkspace`, cancellation and display-scope guards exist | Freeze canonical/legacy entry and selection/loading ownership; actual delayed A then B, reload/Back/reopen cannot replace B with A. Reuse TaskStore and routing. |
| C-04 / C1 | Views use authenticated thumbnails and chapter/display controls | Test real authenticated decoded PNG, chapter binding, placeholder/failure geometry on same build; no file-presence or image-count proof. |
| C-05..06 / C1-C2 | `InteractiveTimelineView` uses Date.UTC(2020,0,1), zoom/fit and an effect depending on thumbnailUrls; cleanup destroys renderer | Explicit video-relative axis format; stabilize renderer or deliberately restore range/selection on data changes. Actual wheel/drag/zoom/fit and thumbnail arrival must preserve intended state. Existing date origin is not proof of correct tick formatting. |
| C-07..08 / C2 | Ordinary `seek` awaits boundPortalTab, then sends seek/read without expectedSourceIdentity. Exact `seekToDisplayTarget` sends expected identity | Reuse the existing bridge identity fence on ordinary path; real source/part change during async lookup must reject. Keep exact display target and presented-frame proof separate from command acceptance/time readback. |
| C-09 / C3 | `service._mindmap` emits root/chapter/key_point with parentNodeId; UI renders this tree through React Flow | Genuine grounded concept edges require a separate producer/validator/artifact contract, not renaming tree links. Honest no-relation is not positive relation acceptance. |
| C-10 / C3 | ReactFlow receives derived nodes/edges and defaultViewport with nodesDraggable; inspected view has no position-save callback | Separate generation-bound layout record and update/reopen behavior; dragging alone does not prove persistence. Graph meaning and semantic head unchanged by layout. |
| C-11 / C3 | `ProviderAttemptJournal.ensure` creates an empty missing journal; bind_attempt_observer returnsFalse without binder; service invokes it | Before new graph sends, freeze trusted initialization/continuity anchor and mandatory observer binding. Same task/root ceiling8, no reset/new adapter allowance; missing/replaced/uncertain state refuses send. Do not silently patch original synthesis semantics without impact review. |
| C-12 / C3 | TaskStore has semantic publication and display commit/cancel transactions; inspected owner exposes no graph/layout transaction | Reuse transaction patterns, not semantic publication for graph. Freeze separate graph CAS, cancel/generation/authority ordering and crash cleanup; semantic/display heads cannot be incidentally cleared. |
| C-13..15 / C4 | Shell has pending, scope/cancel guards, display operations and evidence focus; other acquisition controls are existing reuse candidates | Compose official progress/cancel/reconnect and keyboard path; demonstrate real cancellation/no late publish, no hidden compute, 360/420/768/1280 geometry/pixels/Axe serious-critical0. |
| C-16 / H-preview | `AskVideoPanel` has requestGeneration fencing, existing task/revision API and citation rendering | Confirm same-task cross-chapter supported behavior and stale response rejection. Clearly disclose unsupported scope; human feedback must be actual user input. |

These are source findings and proposed corrections, not executed bug
reproductions or complete repository-wide absence proofs.

## 3. One C0 Decision, Then One Continuous Implementation Batch

After B7, make ONE concentrated contract/security decision covering:

1. Graph-purpose consent and locked Provider input scope, revocation and publish recheck.
2. Exact immutable concept schema, direction semantics, grounding/identity/hash rules.
3. Original task budget continuity and crash-safe charge anchor; no network under DB lock.
4. Graph CAS/cancel/stale/crash ownership plus independent layout CAS and retention.
5. One lawful same-build official task through C and H-preview, with real remaining
   request budget, journal and source/purpose authority; no bundle-to-DB injection.
6. Final exact production/test support paths, BEFORE hashes, argv/cwd/deadlines,
   negative cases, external-action scope, cleanup and independent reviewer ownership.

Reuse07 architecture candidate; do not choose unreviewed endpoint names, relation
vocabulary, limits or migration behavior in this planning card. The major product
gap is C3, not another tracing mechanism. Do not turn these future C concerns
into new B6/P1 prerequisites. No contract is declared changed or frozen here.

Implementation order inside the single approved pack:

| Slice | Dependency | Writer | Acceptance |
| --- | --- | --- | --- |
| C1 identity/semantic/frame surfaces | C0 identity and sample | One shared product writer | C-01..05 with route/PNG/state facts |
| C2 stable timeline and actual seek | C1 identity, bridge contract | Same writer | C-06..08; range and correct-source presented player facts |
| C3 concepts, budget, CAS, layout | C0 graph/security decision; reuse C1/C2 | Same writer across Runtime/client/UI | C-09..12, actual valid graph and node seek, real journal and immutable semantic bytes |
| C4 official state/focus/recovery | Above integration | Same writer | C-13..15 and C-16 supported Ask behavior |
| Batch closeout | Stable exact source/build/sample | Test operator then noncontributor review | Serial relevant full gates, four viewports, evidence/custody; no self-signoff |

Ordinary fixture/selector failures inside the declared support scope remain in
this pack. Security/contract changes or wider owners require a real decision,
not a new package merely because a correction gained a number. Two failures of
the same cause trigger one causal review, not automatic acceptance or cap growth.

## 4. Verification Plan, Not Execution Authority

Existing frontend scripts and seven test paths were verified present. Candidate
commands below have NOT run in this preparation; actual C0 must bind available
tools, exact inputs and budgets. No installation or new heavyweight command now.
Frontend cwd: `apps/chrome-extension`.

```sh
pnpm typecheck
pnpm exec vitest run src/modules/media_companion/product/MediaWorkspaceRouter.test.ts src/modules/media_companion/product/MediaWorkspaceShell.test.tsx src/modules/media_companion/product/MediaDisplayGeneration.test.tsx src/modules/media_companion/product/MediaAskRace.test.tsx src/modules/media_companion/tests/MediaJumpbackController.test.ts src/modules/media_companion/product/mediaDisplayTarget.test.ts src/modules/media_companion/product/evidenceReturn.test.ts
pnpm test
pnpm build:e2e
```

Production Runtime changes require applicable directed tests first, then one
stable-source complete Runtime gate according to the current qualified guard.
New graph tests and their exact names/commands must be specified at C0; this
card does not invent executable paths for unimplemented APIs.

Reuse and fix the existing browser entries rather than creating mock-only E2E:
`e2e/v3-5.1-production-candidate-e2e.mjs`,
`e2e/v3-media-ux-deep-acceptance.mjs`, `e2e/v3-b6ae-local-player.mjs`.
Their existence was checked, not their current fitness; stale selectors/weak
oracles must be corrected under the declared test scope. Exact argv/environment,
lawful sample and real OS/Provider actions require later admission. C-01..16
remain the requirement navigation, not sixteen independent full-suite runs.

## 5. Exit And Deferred Work

H-preview needs accepted C, runnable fixed build/task, safe access/recovery/stop
instructions and actual five-step user feedback. Not an Agent-authored human
signoff, Stage E or V3 PASS. Exports/long-form styles remain D; full R/K and
expanded real matrix remain on their original plan. Large fixture refactoring
and frozen-reference migration are post-preview candidates, not new C blockers.

P1 full Runtime is currently in flight; this document does not edit source,
input/claim, the THREE frozen AFTER controls or the operator task. P1 actual
result/custody, Node/S5 and independent I1 remain the next execution work.
