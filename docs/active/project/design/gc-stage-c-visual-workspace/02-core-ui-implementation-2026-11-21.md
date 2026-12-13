# Stage C Core UI: Continuous Implementation

USER restored ClaudeCode and approved the product-first development process.
This is the next product package after the P2 core/L1 handoff, NOT a declaration
of formal P2/B6/B7 acceptance. Old private and process fault matrices stay L2 due
before PREVIEW-FULL. Stage C development does not wait for formal B7 sign-off.

## Goal And Architecture

Make the current task usable: open its chapters and authenticated frames, browse
a video-relative timeline, navigate with pointer/keyboard, seek the same source,
and retain correct selection across query/view changes without stale results.

Existing Runtime TaskStore/projections -> runtimeClient authenticated reads ->
MediaWorkspaceShell current task/revision/generation -> ComprehensionViews ->
existing vis-timeline and MediaJumpbackController -> existing portal messages.
Router owns URL/query selection; views own transient range/selection; Runtime
remains the fact source. Never create another TaskStore, infer concept relations
in the renderer, fabricate images, or auto-generate content on a read/reconnect.

## Implementation Steps: One Package, No Per-Step Acceptance

1. C0 identity and route: separate true task changes from same-task view/query
   changes. Honor chapter query-only navigation, Back and reload; validate the
   selected chapter against the current projection. Reject stale async reads,
   frame blobs, playback and seek results after task/revision/generation changes.
2. C1 frame/relative axis: keep authenticated real frames and semantic references
   distinct. Stable thumbnail loading/error dimensions, release stale URLs and
   clear old images. Vis may retain an internal Date origin, but every visible
   axis/tooltip must format elapsed video time, including zero and over1hour.
3. C2 timeline: preserve window/selection when thumbnails arrive; do not rebuild
   the whole Timeline for each blob update. Bound wheel/drag/zoom/fit to duration,
   add keyboard equivalents and playback cursor/active chapter. Keep listeners
   and timers owned/disarmed on unmount and task switch. Do not capture page-wide
   scrolling or keystrokes from inputs.
4. Ordinary playback read/seek: send existing expectedSourceIdentity at the final
   content-bridge boundary, reuse the current portal binding. Preserve the exact
   display target checks. A command accepted or time read-back is not proof of
   presented frame pixels. Show honest blocked/fallback/error results.
5. C4 affected integration: direct-open/reload/Back/reopen, safe evidence return,
   disconnected/loading/empty/error states and keyboard focus. Use current view
   components and restrained responsive CSS, no landing page or explanatory hero.
   Remove redundant on-screen shortcut/tutorial prose from changed surfaces;
   controls keep accessible names/tooltips. Do not redesign unrelated Chat/Know.

C3 real concept relations and versioned graph/layout are a parallel DESIGN item;
their public contract is not activated here. Keep the existing chapter tree
truthful, never relabel its synthetic chapter-chain edges as a concept graph.
Do not add Runtime APIs, graph generation, Provider calls or storage contracts
to work around C3. Coordinator prepares that bounded decision while UI proceeds.

## Scope

Paths relative to repo, prefix P = apps/chrome-extension/src/modules/media_companion/product:

- P/ComprehensionViews.tsx
- P/MediaWorkspaceShell.tsx
- P/MediaWorkspaceRouter.ts
- P/MediaJumpbackController.ts
- P/evidenceReturn.ts
- apps/chrome-extension/src/runtimeClient.ts (existing-client compatibility only)
- apps/chrome-extension/entrypoints/workspace/style.css
- Optional P/mediaTimelineState.ts if it removes actual shared range/formatter
  complexity; do not create a helper per assertion.
- Existing P/MediaWorkspaceRouter.test.ts, P/evidenceReturn.test.ts and
  P/mediaDisplayTarget.test.ts may receive core assertions.
- New focused P/MediaWorkspaceCore.test.tsx, P/MediaTimelineCore.test.tsx and
  P/MediaSeekCore.test.ts are allowed as needed. Real owners, fake browser/Runtime
  boundaries only. Register complete new files L1 in v3-test-policy.json and
  update v3-test-inventory.json with the existing builder.

Baseline03 records starting bytes, not a per-edit freeze. Preserve unrelated
dirty files and old tests. No original P2 sixteen paths, private tools, Runtime
Python, contentBridge/relay, frozen contracts, package/lockfile or generated
extension output edits. Ask coordinator once if a genuinely necessary owner
outside this scope is discovered; ordinary corrections require no USER stop.

## Development Checks And Limits

Only scoped L0/L1: installed local Vitest with explicit new core file argv,
--maxWorkers=1, no installation/download, fake timers where needed. Reuse the
existing evidenceReturn/mediaDisplayTarget core tests. Existing mixed Shell,
AskRace, DisplayGeneration and full frontend/Runtime/StageB/relay remain L2.
Do not import a whole test file as a fixture or silently promote it L1.

Run extension typecheck as a development L0 check after meaningful TS changes;
do not rebuild the entire extension or execute all Vitest after each edit.
If the existing compiler reports unrelated errors, retain the diagnostic and
tell coordinator; do not expand scope or suppress errors. No full build/UI
screenshots/native/browser/media/Provider/Cookie/key/network/ASR operation here.
Real visual/seek and four-viewport/Axe checks remain due PREVIEW-FULL, not PASS.

Use apply_patch for manual edits. Genuine test fixture data may use exactly owned
temporary data with finally cleanup; no throwaway executable/helper/body scripts.
No real user profile/DB/private evidence input. No Git mutation. New429 immediately
stop/report; no retry, model/key change or Codex takeover.

## Return

Continue all steps in this package before worker_done; no per-component review
or USER confirmation. Return changed files, actual L0/L1 results and coverage,
core gaps and L2/C3 debt. A compact Markdown result in the orchestration return
is enough; no new private root or oversized evidence packet is required.
Do not claim Stage C/P2/B6/B7/V3 PASS. worker_done is the final tool call.
Coordinator consolidates any ordinary corrections in the SAME package and
continues C3 design; one full acceptance batch happens only before human preview.

## Actual Return And Same-Package Core Corrections (2026-11-22)

Actual worker_done msg_91f39781b63b / task_ed8aeb77d695 reports typecheck0,
six core files41/41 and inventory374. These are development results, not final
acceptance. Keep all improvements; no full rerun or new USER gate. Coordinator
source inspection found the following ordinary gaps. Complete them together
in the SAME admitted paths; do not reimplement the package or expand scope.

1. Installed vis-timeline TimeStep.getLabelMinor/getLabelMajor first converts
   Date to its moment object and invokes the formatter with that object
   (esnext/esm/vis-timeline-graph2d.js lines9616-9661). The new helper calls
   getTime(), which Moment does not implement. Use the real numeric epoch
   interface supported by the installed library, with accurate typing. Exercise
   the configured production callbacks with the actual installed moment object,
   including0/90seconds/1hour, not only a Date-only helper fixture. No dependency
   download or native rendering. Ensure the thumbnail preservation assertion
   first proves a non-null initialized Timeline DOM/instance; null===null is
   not evidence. Use existing jsdom and owned dimension doubles if necessary.
2. Timeline select callbacks publish seek receipts after the old effect is
   destroyed. The three seek actions also retain receipts/busy state across
   task/revision/generation/target changes and lack disarming of late results.
   Fence the existing async operations by their current identity and cleanup;
   include the Timeline instance identity/task in lifecycle dependencies. Test
   an in-flight seek -> task/target switch -> old resolve, asserting no old
   receipt/active state is shown in the new task. This is normal navigation,
   not an exhaustive race matrix. Preserve current source-bound bridge messages
   and frozen receipt semantics; do not add a public cancellation API.
3. Arrow/Home/End currently alter the displayed playback position without a
   player seek or observation, and the next playback poll overwrites it. Keep
   keyboard inspection distinct from observed playback, expose honest labels
   and a keyboard activation for seek to that inspected position. Ignore text
   inputs and do not hijack child button activation. Test navigation alone does
   not claim observed playback, activation carries expectedSourceIdentity, and
   task switch clears the inspected cursor. Stay inside existing controller/API.

Run only affected core L1 and typecheckL0. Reuse unchanged development results;
do not run full Vitest/Runtime/StageB/relay/build/native/live or private suites.
Return actual failures and corrections together, remaining L2/C3 debt and the
compact result. Alternate actual codex apply_patch executable is still the
required manual patch mechanism; preserve the disclosed path change, not a
claim that the old removed executable was used.
