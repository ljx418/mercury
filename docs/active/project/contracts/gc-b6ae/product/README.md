# GC-B6AE Product Contracts

Activation requires approved root freeze.json and its bound execution-control
gate. This README alone grants no implementation, visible action, product
acceptance or independent approval. ADJUDICATION.md resolves author proposals.
Only this product subtree is owned by this author; acceptance and the shared
validator have separate owners. Existing contracts and historical evidence are
unchanged.

## Stable Names

All files use Draft 2020-12. The shared resource is
`https://navia.local/contracts/gc-b6ae/product/definitions/v1` with public
definitions `Binding`, `Rational`, `TimelineMapping`, `Frame`, `Chapter`,
`Counters`, `SemanticProjection`, `DisplayError`, `TaskId`, `SourceIdentity`,
`Sha256`, and `Uuid`. Additional named helpers are exact, not arbitrary payloads.
The definitions resource itself validates a `Binding` instance.

Public root schemas are `binding`, `rational`, `timeline-mapping`, `counters`,
`frame`, `chapter`, `semantic-projection`, `display-error`, `request`,
`operation`, `workspace`, `manifest`, `source-consumption-receipt`,
`mapping-receipt`, and `seek-receipt`. IDs use the same prefix followed by
`name/v1`, except `workspace/v2`. Filenames are `name.schema.json`.
API schemas describe envelope data, not a replacement for the existing API
success/error envelope. Source and mapping receipts are private internal data.

The HTTPS `$id` values are names, not download instructions. Product refs resolve
to this directory plus the unchanged repository file
`../../v3_media_grounded_comprehension_v2_1.schema.json`, whose canonical ID is
`https://navia.local/contracts/v3-media-grounded-comprehension/v2.1`.
Load both into a local registry with network retrieval disabled. `V21*` helpers
and legacy identity/content fields reference that frozen original directly;
they are not reduced copies or replacements for its runtime quality validator.
The shared validator already loads the repository's legacy schema registry.

## Projection And States

`SemanticProjection` retains the current service's task, authorization, quality,
grounded, evidenceCatalog, outline, timeline, and mindmap sections. It explicitly
versions the changed chapter-ID authority and supports only published V2.1
complete/limited content. Older/local previews remain accessible through v1.
Each chapter's first order is zero. No display frame becomes a semantic citation.

Objects have exact required keys. Only explicit nullable fields accept null.
Operation/workspace state combinations are enumerated: committed requires
complete cleanup and both generation/hash; noncommitted operations expose
neither. before_publication/legacy_readonly have null binding and projection.
Mapping audio fields are all-null or all-present. Fractions use bounded canonical
signed decimal strings with positive denominators; zero is exactly 0/1.
`pixelTransformId` is the exact named policy constant
`navia-rgb24-fit1280-png-v1`, not a UUID. Its pixel rules are in the main security
document section 4; other opaque generation identifiers retain UUID grammar.

## Validation Scope

`cases.json` contains self-contained synthetic instances and expected schema
validity, with a positive for every root schema. It has no fixture includes,
external assets, credentials, or real media. Hashes identify no real artifact;
`valid: true` asserts schema validity only, not a genuine receipt or product run.

`semantic-obligations.json` records parser, arithmetic, authoritative identity,
provenance, hash, timeline, PNG, storage, transition and privacy checks which
schema validation does not prove. It also records candidate policy choices and
unresolved adjudication gaps. In particular, gcd, cross-field comparisons,
array-reference equality, publication history and real resource enforcement
must not be reported as validated merely because these fixtures pass.
The authoring proposals/gaps retained there are resolved by root ADJUDICATION.md
and policy.json; they are provenance of the design discussion, not separate gates.
Main-authored policy choices remain pending independent review; acquisition
digest preimages are owned by the main session and are not frozen here.

Use the main-owned local validator in draft mode, scoped to this directory:

```sh
python3 scripts/verify_gc_b6ae_contracts.py --draft --directory docs/active/project/contracts/gc-b6ae/product
```

No Runtime, full test suite, Provider, browser, Cookie, download, or media action
is needed for these document checks. Schema success is not a D1 freeze decision.
