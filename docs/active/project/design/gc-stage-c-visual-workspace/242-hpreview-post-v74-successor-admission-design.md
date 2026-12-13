# Post-V74 H-PREVIEW successor

Status: offline design, no authorization, run identity unallocated. The V74
grant remains consumed. This design does not request launch of a browser.

## Basis and smallest material difference

- Cancellation correction and 72 extension / 7 isolated Runtime tests:
  [offline result](242-hpreview-post-v74-cancellation-result.json), SHA-256
  `0eea59b4bb72d99bcb1f414356725543c0dc674414603f451841538cfedd5105`.
- Clean network-namespace build: 99 files. Comparison to the qualified V66
  static build rehashed both full trees: the only changed compiled file is
  `background.js`. Build digest `f450d51e9737dd36af6d166db026a3d88e114700339532f221bd25ff94ac89fb`.
  Do not replace the host build or identify these bytes as V66-qualified.
- No new Runtime media source code, launch transport, ASR or Provider policy
  change. Reuse the existing 10-second / 16 MiB source-proof evidence only
  after its exact unchanged source/dependency checks pass. Do not redo the
  code/asset qualification matrix.

## Exact entry and one conditional decision

The existing `isPreflightSuccessor()` in the bounded operator and its
Python verification counterpart accept V66 extension bytes only. The
changed background cannot use that branch as an unchanged build. Add a
distinct exact successor profile that composes the existing custody, proposal,
one-shot authorization and recipient identity checks; keep old profiles and
spent records unchanged. Bind the sole changed compiled file and the entire
new read-only mount tree, V74 terminal/controller/cancellation digests, the
current runner and passive trace helper, and the independently reviewed plan.
Do not accept a caller-defined build digest without an independent authority
binding, and do not map the fresh profile to either of the old build digests.

Keep the prior Chromium qualification as transport evidence only. Test the
changed worker boundary once with the supplied Chromium and exact read-only
build in an isolated, muted local context before real effects. Local qualification
uses no Cookie, real page, media or Provider. Its receipt must bind the new tree
and worker, require real process exit and cleanup, expire with this plan, and
be consumed only for this successor. Determine whether the existing production
preflight can collect this fact using the same owned launcher without a second
launch lane; do not add a separate human checkpoint either way. Present the
local verification and the subsequent conditional real run in one decision.

Offline admission controls must reject drifted tree/worker, writable mount,
old or unrelated browser receipt, old run or grant, any limits mismatch,
and absent or spent conditional approval before Cookie, browser, or a claim.
Check those controls via the actual entry, then approve/freeze the single
operation only after independent review; this file is not a plan or grant.

## Run and user delivery

On successful admission, preserve the existing budgets: one fresh sequential
pair, order 5 full with at most one graph in its eight requests, then order 6
core only if primary publication, seek, graph, accounting and graph cleanup
qualify. Never retry or substitute. Collect C0-C4 in that run, export the
Chinese HTML and redacted frames only after verified cleanup, and preserve real
negative or unknown results without interpreting H-PREVIEW as Stage C or V3
PASS. Notify before potential focus interruption; use authorized delegated
confirmation rather than requiring the user's real-time attendance.
