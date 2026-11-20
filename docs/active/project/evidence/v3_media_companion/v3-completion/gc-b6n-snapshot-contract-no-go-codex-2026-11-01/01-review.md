# GC-B6N independent review

## Accepted facts

- Public package: `gc-b6b-fresh-sealed-gc-b6b-20261101T095027Z/`.
- Payload manifest: 8/8 verified.
- Six explicit rows: four failed, two blocked, zero complete/limited/not-attempted.
- Machine gate negative; review authorization false; blind review false; review rows and sentinel receipts zero.
- Authorization consumed exactly once.
- Upload counters zero; owned-process audit and browser-scratch closeout clean.
- GC-B6M diagnostics correctly avoid inferring permission from a click.
- Public package privacy scan reports zero secret, private-path, and raw-media findings.
- Public contract change: none.

## Architecture finding

The current closure has two discovery mechanisms:

1. transitive imports from declared roots; and
2. explicit `EXECUTION_CLOSURE_FILES` for data/config inputs.

The V2.1 validator's schema is a runtime data dependency, so it belongs to mechanism 2. Merely adding a copied schema is insufficient unless the manifest validates the exact declaration set and a snapshot child proves that the validator resolves and loads those bytes from the snapshot. The corrective must therefore close declaration, byte identity, path parity, pre-action probing, post-source verification, and mutation coverage together.

## Required acceptance properties

1. One canonical relative-path owner for the V2.1 schema; no duplicated path literal between validator and closure.
2. Exact-key closure declarations; missing, extra, changed-key, duplicate, outside-root, symlink, wrong-kind, or unrepresented contract declarations fail closed.
3. Every explicit runtime-loaded contract is present in `manifest.files` with matching SHA-256 and byte count.
4. Materialization copies the declared contract bytes; snapshot verification detects missing, drifted, relocated, symlinked, or extra bytes.
5. A fresh child process imports the validator from the snapshot and loads the schema from the snapshot before authorization, Cookie access, browser launch, Runtime media work, or Provider work.
6. Probe failure maps to a stable B6 execution-closure code and records only safe structural facts.
7. Existing per-source and closeout snapshot verification continues to latch later drift.
8. Process-level tests prove the pre-action boundary and no external action accounting.

Fatal: 0. Major: 1. Minor: 1. GC-B6N remains NO-GO; GC-B6O is authorized only for offline correction under the already recorded Stage B scenario authorization.
