# Independent Design Review

Date: 2026-11-08. Reviewer: noncontributor McClintock. Scope: the proposed
subtitle source-proof architecture and its actual PRD, frozen policies and
production owners. Read-only: no implementation, tests, external calls or
historical private-source access. This is not future blind semantic review.

The independently read design hash was
`2aca240028d84792ff1cede52045118f576c67257c1a24014f236f30e54d2c3c`.
Later edits explicitly correct the recovery claim and register the decisions;
they are not presented as already independently approved.

## Decision: Needs Policy Decision Before Implementation

1. Blocking: preserving the first successful subtitle route is necessary but
   does not alone authorize an additional full ASR purpose. PRD 18.1/18.4 calls
   ASR a limited fallback. A narrow versioned purpose amendment is required;
   existing audio-processing consent is not an arbitrary scheduling mandate.
2. Blocking: no complete approved expiry exception was found for task-local
   processing after the short credential lease. The store expires credentials,
   while existing primary ASR can continue, but that code behavior is not policy
   authority. PRD and acquisition policy still require expiry cleanup. Specify
   the actual credential-release/local-input handoff and obtain the narrow
   versioned exception; never extend leases or guess a 60-second ASR timeout.
3. Major: current staging recovery cannot promise zero residue in the window
   between writing WAV and publishing the owner manifest. Keep that uncertainty
   CLEANUP_INCOMPLETE/BLOCKED, not guessed ownership or deletion. Architecture
   now explicitly reflects this; no staging redesign is silently authorized.

The other proposed boundaries are directionally sound: real same-acquisition
WAV and successful consumption, shared lane plus task reservation, cumulative
deadline, three-part cleanup before facts, current publication fences, cache
identity/lifetime preservation, route-specific time basis, local-import/text-only
isolation. No D1 schema change was shown necessary for the proposed real-ASR
qualification; that does not mean the whole policy amendment is contract-none.

Codex adjudication: stop product implementation and real candidate dispatch at
these two actual policy decisions, not at ordinary test fixes. The prior 75 I1
duties remain scoped accepted, child08 remains spent, and standing retry scope
is preserved. See `01-policy-decision.md` for the precise proposed decisions.
