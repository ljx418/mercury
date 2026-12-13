# H-PREVIEW Contract and Capacity Decision

Status: v5 scope preparation approved and frozen; this document records the remaining admission gates. No live operation is authorized by the v5 scope approval alone.

## Current Coordinate

V3 / Stage C / H-PREVIEW. The v5 operation-scope package is prepared and independently reviewed for its exact scope ceiling. No human-preview operation is admitted. The current control remains `offline_design_required`.

## Verified Blockers

1. V4 remains immutable and offline-only. The separately versioned v5 package pins the approved order-5 full/graph-1 and order-6 core/graph-0 scope, with shared request caps and zero retry/reserve/substitution/concurrency rules. Independent review is `READY_FOR_BOUNDED_VISIBLE_ACTION` for this scope ceiling only; `noLiveAuthorization=true` and no current-run authorization is granted. The current execution control therefore correctly remains closed.
2. A read at 2026-12-02T17:36:19Z observed 15,626,358,784 bytes free on the WSL root filesystem, below the reviewed 17,179,869,184-byte launch floor. The operation must keep at least 8 GiB free on the same filesystem during execution. This is a diagnostic observation, not a prelaunch capacity proof; remeasure on the exact selected filesystem immediately before any future operation.
3. Read-only inspection found no current Chromium/headless-shell process. The Navia-linked Playwright 1.60.0 cache uses revision 1223; its headless-shell binary has no missing dynamic libraries. Crash cause is unproven. The shared Playwright cache is about 4.66 GB across multiple linked projects. Two unlinked revisions (1187 and 1248) total about 1.55 GiB; removing them would leave only about 115 MiB above the launch floor. They are shared user cache, were not deleted, and would not provide robust reserve.

## V5 Scope Decision (Recorded)

The USER approved preparation of v5. The package was created without modifying v4, then independently reviewed. This approval does not authorize browser, Runtime, Cookie, media, or Provider actions; it does not create a run-specific harness grant or replace the product's authenticated per-operation confirmation. The v5 package and review are immutable inputs for a future fresh operation plan.

## Remaining Admission Gates

Keep the frozen v4 and v5 packages byte-for-byte immutable. Before any operation, independently review a fresh run-specific plan against v5, remeasure capacity on the exact selected filesystem, prove the product's authenticated per-operation confirmation is bound to exact input and recipient, and issue fresh run-bound harness authorization. The plan must not claim semantic review or full gates and must not change graph schemas, quality thresholds, Provider identity, request budget, retries, data handling, or public contracts.

The authority sources remain distinct: the pinned B selection grants only the order-5 C3/graph scope; the order-6 core source comes from the earlier USER-selected sequential two-video Route A, recorded in `242-sequential-core-route-A.md`, and is carried by the bounded plan. Neither source may expand the other. Until the remaining gates pass and execution control is deliberately updated by the admission procedure, no live operation is allowed.

## Exact Proposed Operation Scope

- Order 5: `BV1HTbi6LERi`, full preview; at most one graph completion.
- Order 5 synthesis and graph share at most 8 Provider requests.
- Order 6: `BV1qM9fB8Eb2`, core-only; graph 0, at most 8 synthesis requests.
- Exactly these two sources, sequentially; retries 0, reserves 0, substitutions 0, concurrency 0, blind review 0.
- Stop on source refusal, HTTP 429, unknown request ledger, identity/source drift, privacy failure, or uncertain cleanup. Preserve the actual failure and never auto-retry.
- S5 remains `asset_identity_only_inference_unqualified`; do not claim it was qualified.
- A human preview is delivered only if the published artifacts, workspace/seek behavior, source switching, and final cleanup predicates pass. Otherwise publish a verified no-go.

## Capacity Decision

Do not lower the reviewed 16 GiB prelaunch floor or 8 GiB runtime reserve without measured peak-write evidence and a new independent review. The current unlinked browser cache is insufficient to create a dependable margin. Recommended storage prerequisite: arrange at least 16 GiB free on the exact WSL filesystem used for operation roots, preferably at least 20 GiB before launch to absorb snapshot/runtime variation. Do not delete shared model/browser caches automatically.

An alternative is a separately designed Windows-local private operation root with verified ACL, reparse-point, ownership, and cleanup guarantees. At 2026-12-02T17:36:19Z, `/mnt/c` had 280,351,260,672 bytes free; this is volatile and must be remeasured before use. Its WSL mount is 9p without `metadata`, and the drive/workspace directories report mode `0777`. Current operation-root validation requires the root to be a direct child of `os.tmpdir()` and requires POSIX private-root permissions; the current implementation therefore rejects `/mnt/c` as a drop-in root. The existing browser-scratch ACL owner is not an operation-root owner. This alternative requires an offline implementation that protects the operation root before writing private content, verifies the exact ACL and reparse/identity facts of root/private/evidence/stage, supervises free space on that same filesystem, and proves exact cleanup; then independent review and focused tests before use. Do not create a test root or run Windows ACL commands as part of this decision packet.

## Decision Outcomes

- **V5 scope package approved:** completed. Next is a fresh run-specific plan and admission review; only after capacity, product confirmation, and fresh harness authorization are independently verified may execution control be considered for opening.
- **Do not approve a live C3 scope:** retain v4 and keep graph preview blocked. A graph-free core preview is a different product scope and must not be substituted into the selected full-C3 goal without an explicit scope decision.
- **Choose Windows-local roots:** start a separate offline storage-root implementation package; do not launch with the current code or current disk state.

## Work Already Verified

The bounded-operation focused suite previously passed 168/168. On 2026-12-03, execution-control validation, stage-packet validation, JSON parsing, `git diff --check`, and the v4 manifest verification passed. No browser, Runtime, Cookie, media, Provider, or live preview action was performed. No cache or historical data was deleted or reused.
