# GC-B6AE Acceptance Contracts

Activation requires approved root freeze.json and its bound execution-control
gate. These contracts alone are not implementation or product-behavior evidence.
Scope is only this new directory. Existing production code, v1 protocol bytes,
execution control and stage gates are not changed by this acceptance author.

## Exact Files

| File | Purpose |
| --- | --- |
| `coordinator-only.v2.md` | Frozen sentinel scheduling/comparison; never evaluator input |
| `definitions.v2.schema.json` | Exact shared acceptance types, root Source, private/blind/public allowlists |
| `review-bundle.v2.schema.json` | Private parsed transport, raw derivative bytes plus separate semantic/display content |
| `seek-map.v2.schema.json` | Original chapters, exact rational frame targets, product target-check projection |
| `capture-manifest.v2.schema.json` | Non-circular payload-only manifest |
| `capture-receipt.v2.schema.json` | Derived counts, digests and nine closure predicates |
| `review-binding.v2.schema.json` | Private complete product/capture/protocol commitment preimage |
| `blind-projection.v2.schema.json` | Exact derivative-content projection without product authorization metadata |
| `authority.v2.schema.json` | Positive-only six-source review authority |
| `action-ledger.v3.schema.json` | Historical event meanings plus distinct durable local display events |
| `public-display-projection.v2.schema.json` | Six explicit public rows, derived totals and display-only ledger reconciliation |
| `ENCODING.md` | Versions, canonical bytes, hash DAG, manifest file set, closure and compatibility rules |
| `semantic-obligations.json` | 21 mandatory non-schema checks and future mutation obligations |
| `review-rubric.v2.md` | Standalone candidate rubric, unchanged four axes/thresholds/critical/sentinel rules |
| `review-prompt.v2.md` | Standalone candidate independent reviewer instructions |
| `cases.json` | 61 schema-only cases: 16 valid, 45 invalid; every local schema has a positive |
| `README.md` | This inventory, handoff and verification boundary |

All schema IDs have base `https://navia.local/contracts/gc-b6ae/acceptance/`.
Resolve product references by their actual local IDs:
`https://navia.local/contracts/gc-b6ae/product/definitions/v1` and
`https://navia.local/contracts/gc-b6ae/product/manifest/v1`. The private bundle
may use product SemanticProjection, but blind projection MUST NOT: that product
type contains Provider authorization metadata. BlindContent is an exact
allowlisted projection of original V2.1 fields, never a free-form object.

## Product Coordination

Acceptance adopts the product targetSha256 owner verbatim: SHA-256 of UTF-8
`navia-display-seek-target/v1` plus one LF, followed by canonical exact
`{binding,displayGenerationId,manifestSha256,chapterId,frameId,seekTarget}`.
Acceptance `displayManifestSha256` maps to product `manifestSha256`; complete
private Binding participates in the preimage. There is no alternate acceptance
target hash. Only the digest and seven target-check projection fields are blind.

`pixelTransformId` is the product's fixed `navia-rgb24-fit1280-png-v1`, not a UUID.
Original semantic PNGs retain their old ancillary allowlist. New display PNGs
use fixed RGB8/non-interlaced IHDR/IDAT/IEND only, no ancillary metadata, under
the product's approved SDR input/color/scaler policy. BT.601/709/2020 source
normalization does not require embedded color metadata in the output PNG.

There are exactly SEVEN fixed payloads: artifact, source, semantic projection,
evidence JSONL, display manifest, display operation and seek map. PNGs are
additional per-ID payloads. Capture manifest, binding, receipt and the outer
inventory are later DAG nodes, not members of the payload-only manifest.

## Verification

After these candidates and product schemas were present:

```text
python3 scripts/verify_gc_b6ae_contracts.py --draft
exit 0
schemas=26 cases=230 positive=69 negative=161 mode=draft
```

Those are package totals at that invocation, not acceptance-only counts.
The main-owned validator resolves local refs, checks Draft 2020-12 structures
and supplied fixtures, and confirms the old v1 rubric/prompt digests. No full
suite, media, decoder, browser, Provider, Cookie, candidate or review was run.
The earlier invocation stopped because optional date-time format support was
absent. The candidate now uses exact UTC lexical syntax plus an explicit
mandatory calendar/round-trip obligation; semantic checks are not skipped.

Fixtures reuse synthetic product shape examples, with fixed registry identifiers
only as literals. They perform no source access and are not historical media.
Digest strings, PNG encodings and artifact transports exercise schema shape;
the case suite is deliberately NOT a byte-closed/provenance-valid candidate.
`valid:true` never means a runtime reader, hash, PNG, semantic or authority check
has passed. No positive review, acceptance score or completion is asserted.

## Remaining Gaps

1. Independent D1 review, security/contract adjudication and main-owned freeze
   remain separate gates. This directory has no self-issued approval or freeze.
2. Runtime v2 dispatch, canonical encoder/reader, product generation capture,
   positive authority adapter, v3 ledger projector and new public display
   document integration are specifications only. Existing v1 validators must
   not receive these shapes through a permissive fallback.
3. The main validator proves schema/fixture consistency only. All 21 semantic
   obligations, hash cross-language vectors, provenance, bounded PNG decode,
   live generation fences, cleanup, ledger and public derivation require later
   implementation tests. Product P1/I1 and T01..T28 remain outstanding.
4. Proposed acceptance metadata/transport bounds and v2 public-document
   integration need inclusion in the main freeze packet and sealed closure.
   Published display counts alone are never the complete public-evidence gate.
5. Runtime behavior, true portal presentation, independent semantic relevance,
   order-3 double-session results, B6/B7 and downstream stages are unproved.

No further write or implementation is implied by this handoff. Await independent
review; candidate edits after review must retain explicit change ownership.
