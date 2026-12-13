# V79 C2 seek offline workpack

Status: exact four-file offline implementation approved by USER and
registered as `v79SeekOfflineImplementation` in both controls. The generic
gate remains `offline_design_required`, without any live authority. No
retained private data from V79 is necessary. The exact V79 product refusal
remains unknown.

## Failure boundary

- The long-article chapter control uses `ComprehensionSeekButton`. Its fenced
  receipt belongs to the current task, revision, origin and target. The
  H-PREVIEW harness accepts only a fresh receipt for its single click and
  exact requested timestamp. V79 observed `blocked`, not fallback or timeout.
- Independent audit `ctx_0465e424a3e0` found three uses of the first document
  `video`: page-state duration, adapter seek, and readback. Page-level BVID,
  CID and part checks do not select the player element. This makes a leading
  unrelated video a specific user-path fault candidate, not V79 attribution.
- In V79 both source mapping and page capture passed. Do not rework the
  15 s mapping path, browser launch, qualification or graph because of this
  failure. Do not classify a nearby or unrelated player as a located result.

## Network-denied fault reproduction

An isolated JSDOM composition ran the production `MediaJumpbackController`,
`createPageContextMessageHandler`, adapter registry and Bilibili page-state
and adapter code through fake Chrome tabs/messages. Module loading used
the installed TypeScript transpiler in memory (presentation CSS only was
stubbed); no source edits, browser, site or Provider. This narrows the
failure mechanism before adding the full chapter-button test:

| DOM fixture | Returned receipt | Seek commands / readbacks | Physical effect |
| --- | --- | --- | --- |
| Only the main video | Located | 1 / 1 | Main moved |
| Unready video preceding valid main | Blocked / playback unavailable | 1 / 0 | Neither moved |
| Writable video preceding valid main | Located | 1 / 1 | Only the wrong video moved |
| Short video preceding valid main | Blocked / seek invalid | 0 / 0 | Neither moved |

This is a reproduced product defect and a false-green path for C2, not
evidence of which DOM state V79 had. The two loader attempts that failed
before module initialization supplied no product observations.

An in-memory prototype applied a unique anchored player selector in both
the page-state and adapter paths. The fixture supplied `#bilibili-player`
as a *synthetic* main root, not a verified current portal selector. The
single-video control and all three leading-video cases now located the
main player (one command, one readback, no decoy mutation). No anchor with
two videos and a root containing two videos both returned blocked with no
player mutation and zero readbacks. The controller still sent one bridge
request in those two cases; the adapter rejected it before assigning
`currentTime`. All six behavior checks passed. No production file changed.

The same four baseline cases also ran through the real `SemanticOutlineView`
after selecting its "知识长文" layout, clicking its first nonzero chapter seek,
and waiting with the real H-PREVIEW seek observer through synthetic locators.
It accepted the clean single-video control and the wrong-video false green,
and returned `B6_PREVIEW_SEEK_BLOCKED` on the unready and short leading
videos. Thus this is the actual C2 product path, not just an adapter unit
failure. The fixture did not run a browser or contact a real site.

The in-memory selector prototype also passed six end-to-end article/observer
fixture assertions. All three leading-video cases became `located` on the
main element with no decoy mutation; both ambiguous cases remained blocked
and did not write either player. This verifies the candidate behavior on the
historical layout shape, not the current live portal.

## Portal anchor evidence

Independent source audit `ctx_e969f5f9c87e` located the checked-in 2026-06-09
historical page snapshot `docs/active/project/evidence/a_v1_2_acceptance/chinese-visual/snapshots/cn_bilibili_video.html`
(SHA-256 `6c580e67f8e909806b23899bea69569d1477e9bdd89b6dc90e3fa41551d7ca0d`).
An independent local structural parse found one `video`, under both
`#bilibili-player` and the BPX video wrapper. The historical bootstrap
derived the selected part CID and passed it with that root to the player
constructor. Use only those sanitized facts as fixture shape; do not copy
the HTML, script payload or media URL to new evidence.

This supports an offline candidate for the historical portal layout.
The current page-state MAIN bridge still exports page-level metadata, not
an element-to-CID binding. Current production shape and whether that root
remains associated with the active part through ads, navigation and
remounts are not evidenced. Do not present historical selector evidence as
current live qualification or proof of V79's cause.

## Proposed change and acceptance

1. Keep playback selection in the Bilibili adapter owner. Use a proved portal
   player boundary, exactly one eligible element, and the same selection for
   duration and command/readback. Use an unambiguous single-player fallback
   only where the existing contract already supports it. Never use DOM order,
   duration similarity, or visibility alone as source proof when ambiguous.
   If the supported portal anchor cannot be established, fail closed and do
   not claim that this variant would recover the V79 page.
2. Add a composed, local-only long-article chapter-button test using the real
   `ComprehensionSeekButton`, `MediaJumpbackController`, registered content
   receiver and Bilibili adapter. Replace only Chrome tabs/messages and the
   DOM player boundary. Positive: exactly one seek affects the bound main
   player, the matching readback confirms it, and the inspected receipt is
   fresh. Negatives: short/unready/writable leading video; two possible main
   players; an in-flight source or part change; out-of-range target;
   command refusal, and accepted command followed by readback refusal. An
   ambiguous binding must produce no mutation. Keep baseline single-video
   behavior and the existing seek tolerance.
3. Add only the minimum closed seek diagnostics needed for the next real
   observation. Correlate them to the same fresh receipt. Distinguish missing
   context, range refusal, command rejection, unavailable readback and
   unknown. Carry command dispatch/ack and observed readback as separate
   facts, not guessed from text. No timestamp, raw text, URLs, IDs or
   exception messages enter public custody. Old receipts stay valid; a
   diagnostic never turns a blocked or fallback seek into C2 PASS.

Candidate ownership: `adapters/bilibili/BilibiliMediaPortalAdapter.ts` and
`adapters/bilibili/bilibiliPageState.ts` for player selection; real UI/bridge
composition tests near `src/contentBridge.test.ts` and the seek owner tests;
`MediaJumpbackController.ts` and the existing H-PREVIEW receipt/projection
only if the seek diagnostics need additional closed facts. Pin the precise
mutable files and agree on the stable portal selector before any product
source changes. No new grant, live probe, browser requalification, raw V79
capture access, broader regression gate, or Provider call is part of this
workpack. Only after a material correction may the separate exhausted real
envelope be addressed.

The [exact four-file proposal](242-hpreview-v79-seek-offline-scope.json)
separates that product change from optional later public reason projection.
The latter is not in the proposed write set.

## Independent scope review

Orca message `msg_51819b190e49` (`task_0f6b2b2973e6`, dispatch
`ctx_62fb1d7dc424`) returned `OFFLINE_SCOPE_READY` for scope SHA-256
`20f33cf9b1096772802742c00c9ac7471edc3892c9adf3b005e04a15de64ea6e`.
The reviewer checked the three existing file pins, new test absence, and
historical portal anchor. The review accepts the four-file proposal only;
it neither qualifies the current live player/CID binding nor attributes V79.
This was a scope review, not a live prelaunch review. USER subsequently
approved implementation of this exact scope, with zero external actions.

## Implementation And Work Split

- Codex owns the two selector files, adapter unit negatives, and final
  integration. Subagent `01a25521-2cc3-7862-ad31-15e3e887afdc` owned only
  the new long-article composition test. No worktree or dependency copies
  were needed for disjoint paths.
- Noncontributor `01a25522-2cad-7481-b7a1-7b9209f1ec74` found two
  issues. The immediate acknowledgement now revalidates duration on the
  same element, with a setter-driven negative. The subsequent separate
  readback still reselects after a remount; neither the existing source
  identity guard nor a fresh receipt proves element continuity.
- Actual network-namespace-isolated Vitest: the adapter/controller/bridge
  set passed 166 cases before the review fix. Final adapter + long-article
  set: 32 pass, one fails, exit 1. On the failing real composition, only the
  original element received the write; the replacement was already at the
  requested time, and the UI said `located` instead of `blocked`. This test
  remains red deliberately. The previous fixture setup failed before reaching
  product code and is not evidence. Neither this result nor the selector
  repair attributes V79's historical refusal.
- The original launcher/qualification route is pinned to the consumed V78
  predecessor and V79 mapping material. Do not attempt to make a new plan by
  editing old run IDs or approval bytes. The future successor must bind V79
  closeout and fresh material, enforce existing budgets, and pass the actual
  production entry before activation.

The [combined continuation design](242-hpreview-post-v79-continuity-and-admission.md)
keeps the product correction and admission work separate but prepares them
for one offline scope decision, not a fresh approval per correction.
