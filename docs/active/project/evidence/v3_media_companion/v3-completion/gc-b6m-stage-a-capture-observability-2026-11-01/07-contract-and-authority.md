# GC-B6M Contract And Authority

Batch: `GC-B6M OFFLINE CORRECTIVE`
Date: 2026-11-01

## Contract change

**none.**

* the public API, the public schemas and the event model: unchanged;
* the V2.1 artifact contract and the quality thresholds: unchanged;
* the eight-request Provider cap, the registry and the six-source
  denominator: unchanged;
* the Provider and review policy, the relay scope and the historical
  evidence: unchanged.

The only additive surface is internal to the acceptance harness:

* the machine-readable product state attributes on the visible sidepanel
  surface (`data-media-*`): enums and booleans only, no content;
* the typed Stage A diagnostic, the typed capture diagnostic and the typed
  cleanup phase buckets: counts, booleans and allowlisted enums only.

## The authority

| Plane | Owner |
|---|---|
| the Stage A UI-to-Runtime chain | the product UI owners (`MediaCompanionLaunchCard`) and `lib/stage_a_diagnostics.mjs` |
| the B6 capture closure | `lib/review_capture.mjs` |
| the runner projection | `run_one_bvid.mjs`, `lib/audit_finalizer.mjs` and `lib/public_evidence.mjs` |
| the cleanup closeout | the browser-scratch owner (`lib/browser_scratch.mjs`), the runner and `lib/candidate_flow.mjs` |

There is ONE typed diagnostic owner per plane. The runner observes and
projects; it never duplicates the product policy and never inspects a
response text.

## The coordinate

`V3 / V3-5.10 / Stage B / B-6 / GC-B6M OFFLINE CORRECTIVE AWAITING CODEX CHECKPOINT`

The Stage B candidate authorization `authorization-stageb-20261101T042445Z`
was consumed by the machine-negative run `gc-b6b-20261101T075054Z`; it cannot
be reused and this batch does not reinterpret it. Any later visible candidate
must have a fresh run-bound child receipt and fresh run, stage, private and
evidence roots.
