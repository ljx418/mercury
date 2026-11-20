# Next B6 Visual-Coverage Design Gate

Status: GC-B6AD is closed; GC-B6AE remains DESIGN ONLY. Not an implementation or
visible-run authorization. Standing Stage B/C authority does not turn historical
or failed candidates into acceptance inputs.

## Consolidated Design (2026-11-04)

The design investigation below is retained as history. Its provisional preference
for pre-publication catalog supplementation is superseded by the consolidated
[GC-B6AE architecture](gc-b6ae-chapter-representations/00-architecture.md): keep the
semantic derivative and evidence catalog unchanged, publish a separate immutable
display generation, and bind real decoded frame time to its chapter and seek
target. See the adjacent exact-contract proposal, workpacks/28 acceptance
obligations and copyable ClaudeCode prompt. This proposal has public-contract and
security-capability deltas; it must not be called a contract-none corrective.
The bounded independent D0 review is now closed after five Major and one Minor
findings were corrected together. D1 concrete contract/security adjudication and
freeze still precedes any implementation permission. See the consolidated review
record and contract-freeze checklist. The machine-readable gate remains authoritative.

## Confirmed Production Constraints

- `product_materializer.py::_distributed_frame_timestamps` selects at most
  eight fixed interior timestamps; short videos can have fewer.
- `_materialize_visual` extracts these frames, performs OCR and governed
  selected-frame vision, persists thumbnails, then cleans the visual sandbox
  before publishing the base product. Grounded comprehension runs later.
- Comprehension allows 2..12 semantic chapters. It must not distort semantic
  boundaries or fabricate citations merely to align with sampled frames.
- B6 capture requires one real in-window PNG-backed representative per chapter
  and exact screenshot/seek alignment. Independent review also checks relevance.
- `VisionEvidenceBuilder` has separate local-frame, retained-frame and VLM
  limits; do not conflate its limits with the materializer's eight-point
  sampling policy or assume permission to increase any of them.

These facts explain why simply deleting the erroneous citation gate cannot
guarantee a positive B6 candidate. A new visible run with no solution for
known empty chapter windows would be an expensive experiment, not a closure
strategy.

## Architecture Questions To Resolve Before Implementation

1. Define whether missing chapter representations are captured before final
   derivative publication or on demand afterward. Prefer an explicit product
   operation over harness extraction. Do not pick an option until its task,
   revision, catalog and publication bindings have been traced end to end.
2. Bind the source video, selected timestamp, decoder output and authenticated
   thumbnail to the exact task. A BVID alone is insufficient for multipart,
   revision and source replacement cases.
3. Separate semantic citations from display-only representations. Adding a
   display PNG must not silently alter the Provider's cited evidence or
   invalidate an already-published catalog digest. State the atomic commit and
   stale-read rules explicitly, including cancellation and failed publication.
4. Give raw-media lifetime one owner. The current early sandbox cleanup cannot
   simply be removed. Bound retention, cancellation, crash recovery, deletion
   and receipt ownership before permitting any deferred frame extraction.
5. Separate local decode/OCR from selected-frame cloud vision. A supplemental
   local PNG must not trigger implicit cloud upload or a comprehension retry.
   Preserve the eight-request comprehension cap and all frozen upload budgets.
6. Resolve portal-download and local-import behavior separately without
   searching for private input, silently downloading twice or reusing old
   candidate artifacts. Missing source bytes must have an honest terminal.
7. Map the minimal product API/schema/adapter changes. If a public contract or
   security boundary changes, require the project's explicit contract-review
   gate before code; no harness-only claim may conceal that change.

## Required Design Deliverables

- Current/target sequence diagram and owner table tied to real modules.
- Exact task/revision/catalog/derivative/frame state transitions and rollback.
- Capacity and operation budgets with separate local/cloud counters.
- File-level workpacks and contract-diff statement.
- Tests for sparse frames, short first/last chapters, more chapters than seed
  frames, byte/source drift, cancellation, hard crash, cleanup failure,
  duplicate operations, stale task, and no upload/semantic rewrite.
- A production-composition synthetic video with independently known frame
  pixels and times; no Provider or external video needed for the offline gate.
- One consolidated review before an implementation batch; do not split
  already-known concerns into a sequence of new corrective rounds.

Only after the offline product implementation and Codex checkpoint can the
standing authority issue a fresh one-use six-source child. Machine-positive
then permits independent host review, semantic-positive permits B7, and B7
permits Stage C. None of those gates is currently passed by this note.

## Independent Source Trace (2026-11-04)

A read-only isolated Codex investigator traced the current worktree. This is
architecture input, not an independent implementation exit or a frozen design.

| Owner | Current behavior | Required decision |
| --- | --- | --- |
| acquisition/downloaders/yt_dlp.py; media_cache.py | Portal cache is source-keyed; get_or_create can download on a miss | A supplemental operation must bind the originally consumed digest to task/revision and must not silently reacquire |
| local_import/orchestrator.py; local_import/contracts.py | Uploaded video is deleted before ASR starts; the internal receipt permits 1..8 prepared frames | Deferred decoding changes a frozen lifetime guarantee; keeping a consumer open does not preserve video |
| product_materializer.py | Seed frames pass OCR/vision; retained PNGs are copied before raw sandbox cleanup and base publication | Do not reuse this whole loop for a local-only display supplement |
| task_store.py::commit | Terminal ready/degraded commit starts from synthesizing; no terminal frame-append operation | Define generation and commit ownership rather than mutating terminal evidence ad hoc |
| comprehension/service.py::synthesize | Requires published task, seals catalog, checks revision/catalog again before derivative replacement | New PNG/catalog/derivative publication needs one consistent transaction or generation protocol |
| comprehension/service.py::thumbnail; review_bundle.mjs | Thumbnail must be a catalog frame; captured catalog hash must equal derivative binding | A PNG sidecar alone is not discoverable or acceptable evidence |
| vision/frame_extractor.py::extract | Returned timestamp is the requested timestamp, not independently measured decoded PTS | Prove decoded frame timing using known-pixel synthetic video, especially for very short windows |

Python owner paths above are relative to
`services/local-runtime/navia_runtime/modules/media_companion/`.
The bundle owner is `scripts/stage_b_b5_3/lib/review_bundle.mjs`.
Relevant current lines: portal downloader 100; cache 138; import orchestrator
165/236; materializer 333/405/587/696; task store 415; comprehension service
338/670/731/859; frame extractor 135; bundle 515. Recheck symbols if lines move.

## Architecture Options And Recommendation

1. Existing in-window frame selection: already implemented; preserve it.
   It cannot solve empty windows and is not a reason to retry a six-source run.
2. Product-owned supplementation BEFORE final derivative publication: preferred
   option for design evaluation, not approved code. Stage the unchanged semantic
   candidate, decode missing representations locally against a leased exact
   source, validate their time/source identity, then publish a coherent catalog
   generation and derivative. Close the media lease on every terminal path.
3. AFTER-publication supplementation: requires a versioned representation
   operation or a separate display-artifact authority, including discovery and
   stale-read contracts. Do not present it as an unchanged thumbnail API.

Option 2 must first resolve portal cache provenance, local-import deletion,
catalog generation and crash recovery. Public JSON shape compatibility alone
does not establish contract compatibility. Local import remains on its existing
frozen lifecycle until a contract/security review explicitly approves a change.
No local frame is implicitly authorized for OCR, cloud vision, or another
comprehension request. No choice may rewrite Provider citations or boundaries.

## Next Workpacks And Exit

| Workpack | Owner | Deliverable and acceptance |
| --- | --- | --- |
| Design | Codex | Source-bound media lease, catalog generation/publication sequence, exact local budgets, portal/import policy, contract diff, cancellation/crash/cleanup table |
| Design review | Independent Codex agent | Read-only review of the complete design and test matrix; close Fatal/Major before implementation |
| Implementation | ClaudeCode, only after design approval | Product owners and production-composition tests; no harness extraction or threshold relaxation |
| Checkpoint | Codex | One consolidated offline regression and scope review; known-pixel/time proof and zero implicit cloud/re-download actions |
| Candidate | Fresh one-use standing-authority child | Six frozen sources once; machine-negative forbids review; historical runs remain unchanged |

The next implementation workpack is NOT READY. This file is a bounded design
brief, not a complete implementable architecture. Do not ask ClaudeCode to infer
missing lifetime, transaction or budget decisions while coding.

## Copyable Read-Only Investigation Prompt

```text
Work in /mnt/c/workspace/navia. Read v3-execution-control.json, the project
stage workflow, the GC-B6AD checkpoint, and this complete design-gate file.
This is a read-only architecture investigation, NOT implementation permission.
Trace the listed production owners and propose an exact sequence for product-
owned chapter representations without rewriting semantic citations or chapter
boundaries. Separate portal and local-import lifetime/authority. Specify task,
revision, source digest, dependency generation, catalog generation and derivative
bindings, local budgets, cancellation, crash recovery and atomic publication.
List every public/internal/security contract delta explicitly. Do not claim
none merely because JSON fields could remain identical.
No code edits, Cookie, browser, download, Provider, media retention extension,
candidate, child authorization, blind review or changes to historical evidence.
Return source-referenced design options and unresolved decisions to Codex.
Do not run full test suites for a read-only investigation. Stop before code.
```
