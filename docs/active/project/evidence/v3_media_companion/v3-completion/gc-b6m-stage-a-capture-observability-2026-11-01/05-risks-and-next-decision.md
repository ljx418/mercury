# GC-B6M Risks And Next Decision

Batch: `GC-B6M OFFLINE CORRECTIVE`
Date: 2026-11-01

## Was a root cause fixed, or was it only made observable?

**Only made observable.** No deterministic product wiring defect was
reproduced offline, so no product behaviour, closure rule or budget was
changed. The one defect that WAS fixed is a harness defect: the harness
recorded a successful CLICK as a granted permission, and it derived the
permission from the consent policy. Both are corrected.

The two execution paths of the machine-negative run remain open:

* the Stage A authority timeout of orders 1 and 3 (the five-minute budget
  expired without an authority row). The durable diagnostic now states
  whether the control was reached, what the product's own permission,
  policy, capability, Runtime, credential, context and acquisition states
  were, and how the resolve request ended. A future run therefore names the
  transition that did not happen instead of reporting a bare timeout.
* the `B6_CAPTURE_SEEK_UNCLOSED` refusal of order 2. The capture diagnostic
  now distinguishes an absent catalog, a catalog without frame records, frames
  without declared thumbnails, declared thumbnails that are not valid PNGs
  and a chapter without a PNG-backed representative.

## The remaining risks

| Risk | Why it remains | What bounds it |
|---|---|---|
| the product still does not publish every state the harness needs | the capability is only present after the product inspected it | the ABSENT case is reported as `unknown`, never as a grant or a denial |
| the native permission prompt is not observable from the page | the harness cannot see the browser's native dialog | the product's own permission facts are the authority; the prompt's outcome is observable through them |
| the capture diagnostic counts only what was read | a failed read produces no count | the counts are the counts of the records that were read; nothing is invented for an input that was never read |
| the cleanup buckets are coarse | a five minute bucket cannot describe a phase precisely | the buckets are bounded enums and they never carry a path, an argv, a stderr or a process name |
| the batch-scratch duration is measured by the preparation | the source runner does not own the batch root | the official candidate flow measures it and binds it to the run; a source never claims it |
| the Stage A budget is still five minutes | the budget is a frozen runner contract | this batch changed no budget, no retry and no threshold |

| the coordinator's authorization receipt is not updated by the harness | the harness consumes the grant in its own stage root and never writes the public receipt | the consumption is proven by the RETAINED public package of the candidate run (three source attempts, three owned Chrome launches, eighty-four cookie injections and two Provider calls), while the recorded receipt still reads `issued_unconsumed`. This batch did not edit that package: the field belongs to the authorization owner |

## The next decision

The next decision belongs to the Codex checkpoint. The candidate is ready for
it: the Stage A observation, the capture diagnostic, the cleanup buckets and
the exact-key projection are implemented, proven offline and covered by the
consolidated gate.

B-6, B-7 and Stage C remain BLOCKED. No visible action is authorized by
this batch. Authorization `authorization-stageb-20261101T042445Z` was consumed
by run `gc-b6b-20261101T075054Z` and cannot be reused. A later visible
candidate requires a fresh run-bound child receipt under the user's Stage B
authorization and fresh run, stage, private and evidence roots.
