# 278 H-PREVIEW delegated graph approval

Status: PROPOSED, not executable. Coordinate: V3 / V3-5.10 / Stage C / H-PREVIEW.
This proposal replaces the in-product personal click only for a reviewed isolated
H-PREVIEW test operation. It does not amend 274 retrospectively, release the run,
change the production graph contract, or authorize automatic future runs.

## Decision to approve

Allow Codex to implement and independently verify one explicit delegated
confirmation profile, then use it for one fresh order-5 full and conditional
order-6 core run with existing budgets. Approval is recorded in this conversation
with the proposal ID. The HTML's local controls do not grant any permission.
The previously approved 274 operation is unspent; 278 would replace its
confirmation method for the same single live attempt, not add a second run.

## Authority and sequence

1. After approval, bind an exact offline write set and use existing execution control.
   The likely harness owners are `bounded_human_preview_operation.mjs`,
   `run_one_bvid.mjs`, and `lib/human_preview.mjs`, their affected tests and the
   current Execution Control/Stage Packet validators and projections. Work outside
   the exact admitted set, changes to product contract files, and new public routes
   are excluded. No external effects during implementation or review.
2. At launch, bind the review and approval to fresh run/authorization IDs, isolated
   profile and Runtime, source/order, frozen provider authority, and exact budget.
   The original personal-click profile stays the default. The delegated profile
   must be positively selected by reviewed operation authority; an environment
   flag, event.isTrusted, or visible HTML cannot select it.
3. After order-5 publication, bind the actual task ID/revision, source identity,
   published derivative, graph input digest and recipient configuration digest
   to the one operation. Before the UI confirmation, block unless every runtime
   value matches the approved scope. The approval covers one graph for this
   approved source, existing locked recipient and product-derived input only;
   it does not cover arbitrary future inputs or recipient changes.
4. Let Codex press the existing product confirmation in the exact owned page,
   preserve the normal Product POST plus existing checks and budget accounting,
   and record separately: consent source = approved delegation, action actor =
   Codex, human product click = false. Latch one use before the request can
   leave; transport failures, duplicates and ambiguous exits never refund it.
   No direct graph API call or fabricated personal input event.
5. Only after order 5 publication, graph/layout, request accounting and required
   cleanup close, run order 6 core. Export only reviewed and approved redacted media
   UI evidence to the Desktop; do not retain browser access, raw media or credentials.

## Verification before activation

- Positive: one reviewed matching test operation can admit one normal UI graph
  request and records delegated attribution rather than a human click.
- Negative: forged approval HTML or environment flag, expired/foreign run,
  different task/revision/source/input/recipient, graph click before the bound
  publication, duplicate click, or missing terminal accounting does not admit
  another request or order 6. The ordinary user flow still requires its own
  confirmation; an actual product contract change is outside this proposal.
- Reuse unchanged 277 evidence. Run affected L0/L1 and one independent delta
  review; construct fresh plan and absolute deadlines when ready to run.

Retain 8 requests for order 5 including at most one graph completion, 8 for
order 6 and graph zero, one Cookie read, two media tasks/two downloads, 8 GiB free
space, active session maximum 30 minutes, and owned cleanup. Retry, substitute,
reserve, concurrency, import, tab capture, upload, and scope expansion are zero.
An unrun case stays not verified; no formal Stage C or V3 PASS.
