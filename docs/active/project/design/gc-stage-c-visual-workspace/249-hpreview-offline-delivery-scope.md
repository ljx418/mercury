# Stage C H-PREVIEW: Combined Offline Delivery Scope

Proposed, not active. Codex is sole integrator. No implementation, grant,
new operation identity, product Runtime, browser, Cookie, media or Provider
access is authorized by this document. Preserve v52 as consumed and no-go.

## One Scope, Two Corrections

1. Preserve the Stage A negative terminal classification and v1-v5
   compatibility from workcard 247 and proposal 248. The v52 root cause remains
   unknown. Preserve ordinary B6 receipt/projection shapes.
2. Prove that the full preview can be handed off before the runner exits.
   The successful graph response already proves exact scoped publication and
   `cleanupState=complete`; record that operation-level fact while the session
   is still open, before order 6 admission. Do not use it to claim browser,
   Runtime or session cleanup. Final shutdown must still recheck graph custody.

### Live Handoff Versus Final Closeout

- Before order 6, require the existing primary source, publication, display,
  graph terminal/layout and operation-cleanup facts and reconcile the shared
  request count. Freeze the primary synthesis outbound count before graph
  admission; use the existing durable operation-bound accounting for the graph
  outbound count, never the POST admission count. Reconcile their sum with the
  primary durable total and frozen cap before order 6, and carry the split
  unchanged through closeout. Missing, inconsistent, over-budget or late
  counts must not start order 6.
- Reuse the actual primary artifact and secondary publication verifier. Before
  the human wait, persist an owned preview-only observation for each task with
  independent run/registry/order/source/task/revision binding, artifact digest,
  disposition, exact synthesis attempts and outbound counts. The primary
  synthesis count and graph-attributed calls are separate facts; do not add
  graph calls twice. Bind secondary facts to its own validated artifact and
  durable request state, not to a copied primary receipt or view flags. Reuse
  the existing owned receipt writer/reader where the fields and phase match;
  do not create a second ledger or a fabricated final B6 receipt.
- Live watcher: require the observed child still running, both current bound
  views, A-B-A and seek evidence, successful graph/layout, the two persisted
  observations, known budgets/ledger and a live window inside its original
  deadline. Project a fresh `awaiting-human-media` observation from the owned
  runner with expiry no later than the operator deadline. Missing, foreign or
  stale facts fail closed. After emission, the guard must recheck binding,
  ledger and view availability and revoke on unexpected loss; distinguish a
  normal observed close from integrity loss. No late event is allowed from
  historical readiness. The operator must get the two verified workspace
  links, effective UTC expiry and owned stop method from that same bound live
  observation, via the private watcher event or its identity-bound private
  read. Producer prose or a disconnected readiness boolean is not a handoff.
  Do not include workspace links or private identities in the public terminal.
- Final v6 H-PREVIEW success uses the same independently bound publications,
  reconciled terminal ledger, actual child exit and observed cleanup, and
  verifies the recorded live handoff. It does not require a B6
  `sourceCompletion`, which the human-preview path deliberately does not
  produce. Preserve candidate accounting and v1-v5 terminal validators.

### Exact Proposed File Boundary

Use the eight `harnessFiles` and the `governanceFiles` from proposal 248, plus
`scripts/stage_b_b5_3/lib/human_preview.mjs` and its existing
`scripts/stage_b_b5_3/test/human_preview.node-test.mjs`. New binding/review
documents must record their exact paths and current digests. No product source,
contracts, release suite, Provider/request changes or other files are implied.
Retain proposal 248 as an inactive record; register only the reviewed combined
scope, not a wildcard profile. Use the same control and Stage Packet validators;
reject unknown scope, pin/review digest drift, nonzero or missing external
maxima (explicitly including `runtimeMaximum`), and any live flag. No separate
user gate between the two bounded corrections.

### Minimum Acceptance Before A Fresh Operation

- Focused production-composition positive: real preview producer through
  persisted artifacts/receipts and the actual watcher emits exactly one
  `H_PREVIEW_WINDOW_OPEN` while both views and child are live. Substitute only
  external effects. Verify delivery of both matching workspace links and
  effective expiry to the operator, with no links in the public output. Do not
  inject an already-ready closeout. Verify no early
  `sourceCompletion`; after observed exit and owned cleanup require an actual
  validated positive v6 preview terminal, still not a candidate or stage pass.
- Negative controls: graph cleanup pending blocks order 6 and handoff; wrong
  secondary binding or unknown request accounting blocks handoff even when UI
  flags are true; missing or mismatched graph counts and primary over-budget
  stop before order 6. Stale ready state with the child still running cannot
  emit; unexpected post-emission loss revokes readiness; normal owned close
  can finalize positively. A stopped/expired child never emits a late event.
- Stage A known and unknown reasons reach the v6 public derivative of the
  machine receipt without raw data. Literal `blocked` stops without waiting
  for timeout. Prove unchanged v1-v5 readers and ordinary B6 projection.
- Only then co-review actual code and the affected L0/L1 receipts, freeze the
  live source/build/closure pins, and prepare a single fresh order-5 full to
  conditional order-6 core operation. Actual window and user feedback remain
  unproved until the separately authorized operation occurs.
