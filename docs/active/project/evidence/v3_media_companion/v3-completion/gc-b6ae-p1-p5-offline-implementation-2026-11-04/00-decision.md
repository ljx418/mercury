# GC-B6AE P1..P5 offline product implementation

Date: 2026-11-04
Owner: ClaudeCode
Gate: `GC-B6AE-P1-P5` — offline product implementation
Status: **GC-B6AE OFFLINE IMPLEMENTED AWAITING CODEX CHECKPOINT**

## Coordinate

| Field | Value |
| --- | --- |
| coordinate | V3 / V3-5.10 Media Experience Repair / Stage B / B-6 semantic review |
| completedInThisBatch | GC-B6AE P1 (real local capability proof), P2 (generation transactions and quota), P3 (acquisition provenance and the cache lease), P4 (the versioned product API and the extension), P5 (the acceptance family, the prepared Python schema validation and the runner wiring) |
| lastPassedGate | GC-B6AE D1 contract freeze (26 schemas, 230 frozen cases, 40 manifest files) |
| currentBlockingGate | none inside this batch: the implementation is complete and waits for the Codex I1 checkpoint |
| roadmapPosition | Stage-B-B6 (current). Stage-B-B7, Stage-C and the later stages stay blocked |
| remainingWork | the Codex I1 consolidated checkpoint; then a fresh sealed six source candidate, the independent host review and the frozen sentinel. The T24 real local player execution and the exhaustive race/budget matrices are the known open obligations (see `01-t01-t28-map.md`) |
| nextOwner | Codex (the independent I1 checkpoint) |
| nextAuthorization | none. No candidate, no child authorization, no visible or private action was created or consumed by this batch |
| evidence | this directory |

## What the start gate proved

The three document gates were run before any edit and all exited 0:

```text
python3 scripts/verify_v3_execution_control.py   -> V3 execution control OK: 13 roadmap items, current=Stage B/B-6 semantic review
python3 scripts/verify_v3_stage_packet.py        -> V3 stage packet OK: 3 workpacks, status=offline_implementation_awaiting_claudecode
python3 scripts/verify_gc_b6ae_contracts.py      -> 26 schemas, 230 cases, 40 manifest files, mode=frozen
```

The machine coordinate was `GC-B6AE-P1-P5`, kind `offline_product_implementation`,
owner `ClaudeCode`, `implementationAllowed=true`, `localSyntheticTestsAllowed=true`,
`visibleActionAllowed=false`, and the contract manifest digest matched the
approved freeze.

## P1 — the real local capability proof

The capability is **measured, not asserted**. The receipt is
`02-capability-receipt.json`; its verdict is `supported`.

| Fact | How it was measured |
| --- | --- |
| the sealed decoder is the real PyAV 19.0.1 | the sandbox imports `av` from the tool root virtual environment; the recorded library content digest is `66b4228ea6641a9340f20843f232b4e03c39f23cb5e6eda1f6370ec7b5b21e3c` over 310 files |
| the network is denied | the worker runs in a fresh network namespace with no interface and a seccomp filter that makes `socket()` fail with `EPERM` |
| no external media reference | the worker runs in a fresh mount namespace and is chrooted into a tmpfs root that contains only the sealed paths; the external media probe fails with `ENOENT` |
| the memory limit is enforced | `RLIMIT_AS` = 1 GiB, read back from `/proc/self/limits` inside the sandbox; a 1.25 GiB allocation is refused by the kernel |
| the output limit is enforced | `RLIMIT_FSIZE` = 8 MiB; a 16 MiB write is refused by the kernel |
| the process is contained | the worker is PID 1 of its own pid namespace; only the standard descriptors are inherited |
| the parent death stops the worker | the worker dies with its launcher; the proof kills the launcher and observes that no `/dp/worker.py` process survives |
| the frame time is the real decoded time | the decoded presentation timestamp equals the authored one, and the requested target is never substituted for it |
| the pixels are the real pixels | the decoded RGB24 bytes are bit identical to the authored frame and the pixel hash matches |
| the audio offset is a container fact | the authored audio delay is read back from the container as the first audio packet timestamp |

A host quirk was found and worked around rather than ignored: the seccomp
verifier of this WSL2 kernel crashes on a jump with a zero false offset, so the
filter never uses one.

## P2 — the generation transaction and the quota

* `task_store.py` gained the immutable semantic objects, the display objects,
  the task heads, the display operations and the reader leases. The head is
  moved inside one `BEGIN IMMEDIATE` transaction, and a semantic republication
  clears the display head in the same transaction.
* The display operation slot is unique per semantic generation and policy, and
  the idempotency key is bound to the request digest. A failed, cancelled or
  stale attempt never releases the slot and never refunds its budget.
* `display_representation/storage.py` is the durable, cross-process capacity
  owner: a journal under the tool root, an exclusive advisory lock, a
  reservation before the object is written and a release only after a verified
  deletion.
* `display_representation/contracts.py` validates against the approved package
  with the complete Draft 2020-12 validator, refuses duplicate JSON keys and
  non finite numbers, and never resolves a schema over the network.

## P3 — the acquisition provenance and the cache lease

* `media_cache.py` gained the lookup-only lease: a read-only descriptor, the
  same regular file before and after, no copy, no hard link, no expiry renewal,
  no access time refresh and no exemption from the eviction. A removal revokes
  every borrower before the raw bytes disappear.
* `acquisition/timeline_provenance.py` is the single producer of the mapping
  receipts. It proves the identity mode and the affine remux mode
  structurally: the sample payload sequence must be preserved sample by
  sample and the presentation times must differ by one constant rational
  offset.
* `input_authority.py` writes the source consumption receipt when the raw
  bytes are really read, and the downloader calls it at that exact moment.

## P4 — the normal product path

* The Runtime exposes the seven `/v2/media` routes with the existing session
  and Origin checks, a private no-store envelope, a PNG `nosniff` header, the
  PNG SHA `ETag` and the raw derivative bytes with their own `ETag`.
* The extension reads the display workspace, renders the committed frame of
  every chapter **alongside** the existing semantic citation thumbnails, and
  issues exactly one explicit display request after a successful synthesis. A
  read never starts a generation.
* The Rational target is converted to a double only at the final player
  boundary, and the converted value must still belong to its chapter window.
* The seek target digest has one owner: the Runtime and the extension share
  one parity vector, so the two implementations cannot drift apart.

## P5 — the acceptance family

* The version dispatch is explicit: an unknown or mixed version fails closed
  and the v1 readers are not reachable from the v2 shapes.
* The new bundle family is validated by a short lived, controlled Python child
  that runs the complete Draft 2020-12 validator against the sealed package.
  The transport is bounded in every direction (256 MiB in, 64 KiB out, 20 s,
  2 GiB) and the child only returns a pass boolean and allowlisted categories.
* The runner performs exactly one display POST, polls the operation with the
  bounded wait and reads the committed generation through the authenticated
  product routes. It never scans a directory for a file and it never opens the
  raw media.
* The private display capture proves the pixels: every PNG is decoded
  completely and its canonical RGB24 hash is compared with the manifest.
* The ledger gained the v3 schema for the three local display events, written
  through an explicit dispatch so that not one historical byte changed.
* The public display projection is a separately named document of its own
  family; the v1 publisher refuses it instead of silently accepting it.

## Contract change

`explicit_versioned_product_and_acceptance_changes`. The V2.1 semantic bytes,
the catalog, the citations, the quality block and the provider receipt are
unchanged. The changes are the new versioned product family (`/v2/media`, the
display manifest, the operation, the workspace and the seek receipt), the new
task store generation and operation tables, the new capacity owner, the new
cache lease, the new mapping receipt producer and the new acceptance family
(the v2 bundle, seek map, capture receipt, capture manifest, review binding,
blind projection, authority and public display projection) together with the
ledger v3.

## The final verification record

| Gate | Result | Exit |
| --- | --- | --- |
| Runtime full suite | 1453 passed, 3 skipped | 0 |
| Stage B offline suite | isolated 6/6 + main 1018/1018 | 0 |
| The runner and closure subset after the last runner edit | 253 passed | 0 |
| Extension typecheck / build | no diagnostics / built | 0 / 0 |
| Extension tests | 90 files / 750 tests passed | 0 |
| The three document gates | all green | 0 |

The details, including the two discarded runs that were executed under host
contention, are in `03-verification.md`.

## What was NOT done

* No candidate, no child authorization, no Cookie, no real BVID, no Provider,
  no public network, no user Chrome, no blind review and no sentinel.
* The candidate entry points were not invoked.
* Nothing was committed, pushed, reset, cleaned, checked out or reverted, and
  no historical evidence was rewritten.
