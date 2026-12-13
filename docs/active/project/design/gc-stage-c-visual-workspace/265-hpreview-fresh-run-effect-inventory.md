# H-PREVIEW fresh-run effect inventory

Read-only preparation for the final live admission after
[263](263-hpreview-single-cookie-read-offline-scope.json).
This inventory is not an active authorization and does not modify the
independently reviewed [262 draft](262-hpreview-fresh-admission-draft.md).

| Planned step | What the final admission must explicitly cover | Evidence owner |
| --- | --- | --- |
| Owned startup | One fresh attempt, one reviewed bridge and one operator, no old identity or root reuse. No effectful preflight before live gate, source/identity binding and start cutoff. | Bounded operator and attempt store |
| Cookie intake | One physical file read attempt, for the one expressly approved input. Derived inspection facts only in preflight; parsed values in memory for one injection into the owned profile. No read after refusal, reopen on failure, persisted values or second read for order 6. | 263 regression at the file-reader boundary, then the exact live plan |
| Production preflight | Up to six public metadata fetch invocations, one per frozen registry entry, with no Cookie header at that call site. This checks metadata only; it is not six media tasks or a Provider allowance. One isolated preflight Runtime process may be started and must close before the runner is admitted. | `production_preflight.mjs` metadata loop and Runtime terminal receipt |
| Owned runner | At most one headed browser and one runtime start on the runner path. The order-6 core task stays in that same runner session. Plan for two sequential Runtime launches total including preflight, not two simultaneously live Runtime instances. | Owned browser and Runtime shutdown receipts, action ledger |
| Media and Provider | Only order 5 full, then conditional order 6 core. Existing task/download ceilings and Provider budget stay intact: 8 synthesis-family requests including at most one graph completion for order 5, 8 synthesis requests and no graph for order 6, maximum 16 total. No retry, reserve, substitution or extra media tasks. Product graph confirmation remains user-owned. | Runner, separate graph consent and reconciled ledger |
| Finish | Timely actual exit, exact owned cleanup, then closed or retained-no-go disposition. Only two usable views qualify for handoff with deadline, close instructions and C0-C4 feedback. | Operator, bridge, user |

Source-derived ceilings are not measured results. The existing preflight
`metadataRequest` increments once before its loop, so it is not a count of
fetches or wire requests. Do not turn six fetch call sites into a claim about
redirects, retries within a transport, or total network traffic. Keep public
metadata, Runtime process starts, credential file reads, Provider calls and
media tasks separate in the authorization wording and closeout.

The current design gate still forbids source changes and real actions.
No Cookie was inspected, no preflight ran, and no attempt or grant was created
while preparing this inventory.
