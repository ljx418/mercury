# H-PREVIEW Tool Identity Safe Diagnostic Workcard

Date: 2026-12-04. Owner: Codex. Coordinate: V3 / V3-5.10 / Stage C / H-PREVIEW.

## Objective

Preserve the execution-closure fail-closed comparison and make a future tool
identity refusal attributable without retaining identity values. The existing
v47 operation and disposed private root are not inputs and cannot be repaired
retrospectively.

## Bounded change

- Wire the existing `verifyExecutionSnapshot()` identity-field callback through
  the runner into its current machine receipt.
- Allow only these field labels: `node`, `python`, `platform`, `playwright`,
  `extensionDependencyTreeSha256`, `extensionDependencyCount`,
  `runtimeDependencyTreeSha256`, `runtimeDependencyCount`.
- Allow only `match`, `mismatch`, or `unavailable`; never persist expected or
  observed values, paths, environment variables, exception text, or credentials.
- Project the validated facts through `preview_closeout` into the public
  preview terminal. Malformed, duplicate, unknown-field, or unknown-outcome
  facts fail closed; an empty list means no diagnostic facts, not all-match.
- Once a field is observed as `mismatch` or `unavailable`, latch that first
  negative fact across later checks; a later `match` cannot erase it.
- Add a production verifier mismatch test, latch-recovery test, owned receipt
  reader-to-public-terminal composition test, and privacy/schema negatives.

## Non-goals and immutable boundaries

No identity rule, failure code, public product contract, provider/model,
threshold, operation budget, test guard, qualification asset, or source freeze
changes. No real browser, Cookie, Provider, media, download, installation,
visible operation, retry, or authorization consumption. Do not read or reuse
v47 private data, roots, or identities. Exhaustive permutations remain L2 debt.

## Allowed files

This workcard, the existing H-PREVIEW finalization scope, execution control,
Stage Packet and its manifest, their two validators and focused tests,
`scripts/stage_b_b5_3/run_one_bvid.mjs`,
`scripts/stage_b_b5_3/lib/preview_closeout.mjs`,
`scripts/stage_b_b5_3/bounded_human_preview_operation.mjs`, and their focused
tests `b6o_runtime_contract_closure.node-test.mjs`,
`preview_closeout.node-test.mjs`, and
`bounded_human_preview_operation.node-test.mjs`.

## Verification and exit

Run affected Node L0/L1 tests, execution-control and Stage Packet tests,
official execution-control and Stage Packet validators, and `git diff --check`.
Use one consolidated independent read-only review after the package freezes.
All external-action budgets remain zero. This package is not a new live
authorization and does not establish a preview or Stage C PASS. A later live
operation requires a fresh plan, review, identities, roots, and authorization.
