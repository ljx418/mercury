# GC-B6AE-C frontend test-scope clarification

Date: 2026-11-05. Owner: Codex. This is one test-support scope addition for
the existing F3 / I1-H07 obligation, not another workpack or product contract.

The approved packet permits the extension product directory and its real local
player e2e. The existing jumpback regression lives outside that directory at
`apps/chrome-extension/src/modules/media_companion/tests/MediaJumpbackController.test.ts`.
Its refusal, identity and exact-target cases are part of the already required
jumpback verification, but this path was omitted from writablePaths.

ClaudeCode may edit exactly that additional test file for the same F3 behavior.
No other frontend directory is added. Production changes remain within the
original packet. Frozen contracts, protocol bytes, thresholds, source denominator,
external-action prohibitions and the original packet manifest remain unchanged.

The coordinator observed edits to this file before recording this clarification.
Do not claim those earlier edits had an explicit path allowance, erase that
history, or revert the dirty tree. Independent I1 must include the test delta,
prove that it exercises the production controller, and reject weakened assertions
or substitute targets. Component tests do not replace the real-player oracle.

Continue F4 and the serial batch-end gates without a new per-file checkpoint.
This note grants no candidate, Cookie, Provider, public network or review action.
