# GC-B6Q — handoff

## Current coordinate

`V3 / V3-5.10 / Stage B / B-6 / GC-B6Q causal classification and durable
accounting corrective` — implemented OFFLINE, awaiting the Codex checkpoint.

## Completed work in this batch

1. **Q1 — the causal operation ownership.** ONE owner
   (`lib/causal_operations.mjs`) records the operation of every explicit
   scoped boundary. A plane-specific terminal code comes only from a code
   latched by that plane's owner or from an exception that escaped a scoped
   boundary. The deleted rule was "a browser was launched, so any later
   exception is a browser failure": the browser phase is history, never
   provenance. The genuine browser startup, CDP, extension, context and mute
   codes are retained exactly.
2. **Q2 — the durable outbound Provider attempt accounting.** The production
   adapters own a content-free, monotonic attempt fact at the LOWEST outbound
   send boundary, recorded immediately before every actual send and after the
   request-budget guard. The MiniMax and the strict adapters share the ONE
   owner and the unchanged hard cap of eight. The fact is durable in the
   Runtime's private task diagnostic domain, so it survives a Provider
   timeout, a rejection, a malformed response, a bounded retry, a LOST
   Runtime response and the termination of the Runtime process. The runner
   recovers it, reconciles it with the Runtime response diagnostic, records
   the ledger event exactly once and never invents a count. A disagreement
   fails closed with a stable accounting code.
3. **Q3 — the aggregate diagnostic precision.** A frozen `not_attempted` row
   produces no missing-evidence and no disposition noise. The incomplete
   attempt set and every machine-negative semantic stay, the attempted rows
   keep their fatal missing-evidence failure, and six not-attempted rows, a
   mixed set and an unknown attempt state all stay non-positive.
4. **Q4 — the executable mutations.** Twelve process-level and pure cases
   drive the production owners, including the exact GC-B6P order-1 shape.
5. **Q5 — the verification and the signed evidence.**

## Last passed gate

`GC-B6O` — the runtime-loaded contract closure corrective (Codex PASS:
`37/37`, `303/303`, `929/929`). It is unchanged by this batch.

## Current blocking gate

`GC-B6Q` — the Codex checkpoint on this offline corrective. The GC-B6P
blockers (the browser code that overwrote a Runtime failure and the
non-durable Provider attempt count) are closed offline, but no visible
candidate has proven them.

## Roadmap position

`Stage-B-B6` is CURRENT. `Stage-B-B7` stays BLOCKED by B-6. `Stage-C` stays
BLOCKED by B-7. B-6, B-7, Stage B, Stage C and V3 are NOT claimed as passed.

## Remaining work

- the Codex checkpoint on GC-B6Q;
- after a positive checkpoint, a NEW run-specific authorization and fresh
  roots for the next visible candidate;
- the two Stage A authority timeouts and the Runtime synthesis duration remain
  honest product/runtime risks under the frozen budgets.

## Next owner

Codex.

## Next authorization state

No authorization is unconsumed. `authorization-stageb-20261101T125140Z` was
consumed by the GC-B6P run `gc-b6b-20261101T125140Z` and may not be reused.
A future visible candidate requires a NEW explicit run-specific authorization
naming the Cookie input, the owned muted Chrome, the Provider and network
actions and the fresh roots, entered only through
`scripts/stage_b_b5_3/prepare_candidate.mjs`. This workpack did not request
and did not perform one.

## Contract changes

**none** for the public product contracts. The new stable codes belong only
to the B6 harness owner and they enter the public allowlist through that
owner. The production Python changed only by ADDITION.

## Evidence path

`docs/active/project/evidence/v3_media_companion/v3-completion/gc-b6q-causal-accounting-corrective-2026-11-01/`
