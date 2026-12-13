# H-PREVIEW v52 Stage A Blocked: Offline Diagnosis

Coordinate: V3 / V3-5.10 / Stage C / H-PREVIEW. Owner: Codex.

## Observed result

- Run `gc-b6b-20261204T083500Z` is consumed and terminal no-go. Do not retry or reuse its identity.
- Public terminal: `docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261204T083500Z/preview-terminal.json`.
- Order 5 ended `blocked` with `B6_STAGE_A_MEDIA_TASK_BLOCKED`; its public source request count is unknown and its attempt count is zero.
- The ledger is integrity-known: one source attempt, one browser launch, one visible window, one Runtime start, 28 Cookie injections, one focus event, one media task, zero synthesis, zero Provider calls, zero downloads/imports/audio/tab-capture, and zero source completions.
- The safe runner observation reported permission state `unknown`, policy `granted`, capability `available`, Runtime `connected`, acquisition `transcribing`, context `collected`, authority `pending`, and media-task state `blocked`. No private task/source identity or response text is copied here.
- Order 6 did not start. No preview window was delivered. The terminal has `stagePass=false` and `semanticReviewPerformed=false`.
- Cleanup passed: the owned root and browser scratch are absent, the Runtime process exited, port 17861 is free, and the public terminal manifest verifies.

## Offline-only scope

Trace the permission-state owner from the user-facing control/action through the extension/Runtime boundary to Stage A media-task admission. Determine whether `unknown` means a true missing/denied permission or a missing/incorrect observation/binding. Check the public terminal projection and existing L0/L1 tests against that owner. Identify the smallest product or harness correction, if any, without changing the frozen quality threshold, request budget, Provider, contracts, or user-consent requirement.

No private data/root/receipt from v52 or earlier disposed runs may be read. No browser, Runtime process, Cookie, Provider, media, download, grant, or new operation is allowed in this diagnosis. Add no tolerance for an unknown permission state. If the evidence does not identify a cause offline, record the uncertainty and prepare a new separately reviewed operation plan; do not replay v52.

## Exit

Produce a causal owner map, one bounded correction proposal with exact files and L0/L1 tests, or a precise statement that the cause is only observable in a newly authorized operation. Keep the active gate at zero external budgets. Do not claim preview, S5, Stage C, B6/B7, or V3 PASS.
