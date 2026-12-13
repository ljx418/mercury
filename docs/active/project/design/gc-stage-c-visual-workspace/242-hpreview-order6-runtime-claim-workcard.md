# Order 6 Runtime claim after environment isolation

Status: offline corrective design only. The [real projection result](242-hpreview-order6-public-view-projection-live-result.json) is spent; no repeat dispatch or second diagnostic slot is granted here.

## Observed boundary

- Public identity accepted; one browser, Runtime, broker request, Cookie read attempt and private claim were accounted. Ready, browser isolation and same-Runtime binding were observed.
- Runtime returned admission_refused before a diagnostic result; native request counts are unknown. Do not infer any media send, successful user flow or dual preview.
- Node and keeper exited; Runtime exit by SIGINT was observed. Task cleanup proof was null. The controller therefore did not authorize root release. This is conservative retention, not evidence of a live leak or proof of absence. Do not inspect, reuse or delete by directory prefix. Exact root identity, no mounts or references, and owned process termination are required before any metadata-only disposal.

## Reproducible source defect

The real supervisor verifies its inherited plan at Runtime startup. The diagnostic owner then deliberately clears the environment before importing the App, and its allowlist excludes both launcher plan pins. The real claim callback calls the same startup function again, which still requires those two keys from the now-cleared environment. That code path throws before coordinator acquisition, and the Runtime maps the exception to admission_refused. The receipt does not separately record other short-circuit predicates; do not turn this necessary correction into a claim that browser liveness or every other predicate was established at the later instant.

## Minimal offline package

- Owner: the real claim in scripts/stage_b_b5_3/order6_local_qualification.py. Preserve the exact plan reference and digest verified at startup in a private closure. Claim must still re-read and validate the active gate, reviewed plan, time bound and exact v2 debit against that initial binding. Do not restore or forward the environment keys or relax browser, parent, lease, identity or one-shot checks. Keep synthetic and previous receipt contracts unchanged.
- Reproduce the refused path using the actual late claim predicate and an isolated synthetic environment with these launcher keys removed. Verify a matching live test fixture passes only the eligible branch while wrong entry pin, changed plan/debit, revoked gate, expired deadline, browser unbound and second claim still fail closed. No real Cookie, browser, Runtime, Provider, or network is needed.
- For custody, retain the immutable negative receipt. Future proof should bind the exact owned root at creation and preserve separate process, mount and task-cleanup facts for lawful disposal. Do not claim retrospective proof or widen deletion to unrelated roots.
- Independent review decides whether the exact offline composition is ready. Even if green, the original order-6 diagnostic slot remains spent and dual preview remains gated by the required evidence.
