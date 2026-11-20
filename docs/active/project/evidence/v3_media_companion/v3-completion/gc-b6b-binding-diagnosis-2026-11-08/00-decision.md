# GC-B6B Acquisition-to-Workspace Binding Diagnosis (2026-11-08)

Packet: `GC-B6B-BINDING-DIAGNOSIS` (reviewed, tests-only). Owner of this
batch: ClaudeCode. Next decision owner: Codex. This is DIAGNOSIS of the
child-08 observation inside B-6. It is not a release gate, not a product
acceptance, not a candidate, and it changes no product byte.

## What was executed

The exact packet command, through an owned recording wrapper outside the
repository:

```text
cwd:    services/local-runtime
argv:   -m pytest tests/test_v3_b6b_binding_acquisition_diagnosis.py -vv -ra
```

The Runtime interpreter was resolved through the frozen
`resolveRuntimePython` owner and its identity was required to be present,
executable and complete before anything was invoked. The batch ran inside
the frozen 1200 s outer deadline; no timeout, no forced kill, no signal.

Original exit of the batch: **1**. That exit is the DELIVERABLE: five cases
pass and exactly one case is the deliberately red target. The red case
carries its INTENDED positive assertion and was never weakened, never
marked expected-failure and never turned into a pass.

## Per-case outcome

The pytest outcome is exact: five cases passed and one case is the red
target. The OBLIGATION coverage of the packet is a second, weaker axis:
two of the six obligations are only PARTIALLY covered by what this batch
actually exercised, and they are labelled as such. Neither gap is closed by
any other evidence of this batch.

| Case | pytest | obligation | Decisive fact |
| --- | --- | --- | --- |
| BD01 | PASS | COMPLETE | every mutable root, alias and tool is owned and bound before the import |
| BD02 | PASS | COMPLETE | the genuine ASR control reaches an admitted binding (`semanticState=current`, `branch=bound`) |
| BD03 | FAIL (red target) | COMPLETE (red target) | the primary subtitle route publishes the semantic generation but the workspace admits NO binding |
| BD04 | PASS | COMPLETE | the first missing proof is classified by the real owners as `absent_mapping` |
| BD05 | PASS | **PARTIAL** | ONE cross-task retag refusal is proved and the head and the source lifetime are unchanged; the three per-item refusals on a reached positive precursor are NOT exercised |
| BD06 | PASS | **PARTIAL** | the cache's acquisition proof exists for its own acquisition only and is absent for another task; this is a cache QUERY, not the same-acquisition cache-hit CALL evidence |

## The reproduced fact

Both routes were driven through the REAL application composition: the
outline task and its source authority, the credential channel and lease,
the acquisition coordinator, the real pinned downloader with the real
cache, the real local FFmpeg merge and the real remux observer, the real
WAV extraction and staging, the real transcript service and its durable
consumption, the real frame extractor, the real local OCR adapter, the
real governed vision dispatch, the real materializer, the real synthesis
service and its semantic-generation publication, and the real display
workspace service and route.

The two routes differ in exactly one place:

- The ASR route extracts the WAV of the SAME acquisition and hands it to
  the acquisition proof finalizer, so the mapping receipt is finalized,
  the source consumption is published and the audio origin is proved. The
  workspace admits the binding.
- The primary subtitle route never extracts a WAV of that acquisition, so
  the mapping receipt of the acquisition is never finalized. The
  acquisition proof owner refuses to finalize it because the observed
  output carries an audio stream while no complete WAV observation of
  this acquisition exists. The media was fetched (the cache entry exists)
  but it was never PROVED for this acquisition: the cache proof of the
  own task is absent.

Consequently the source consumption receipt does not exist, the display
binding owner returns no binding, and the workspace reports a published
semantic generation as `legacy_readonly`. The semantic publication itself
SUCCEEDED on both routes (quality status `complete`).

This is the structural difference between the two routes that the child-08
observation pointed at. It is reproduced on an OWNED synthetic source; it
is NOT by itself an attribution of the historical child-08 failure, whose
own rows, requests and receipts were not inspected by this batch.

## What is proved and what is not

PROVED on the owned synthetic fixture:

- the ASR control reaches a real immutable semantic generation and an
  admitted display binding through the production owners;
- the primary subtitle route does NOT reach a binding, although it does
  publish a semantic generation;
- the first missing proof of the primary route is the acquisition mapping
  receipt, and every link of the chain is reported by its own owner;
- ONE cross-task retag refusal is proved by the real consumption owner,
  and that refused attempt leaves the semantic head and the raw source
  lifetime unchanged;
- the cache's acquisition proof exists for its own acquisition and is absent
  for another task, so a cache proof cannot be read as another task's
  mapping receipt.

NOT PROVED, and explicitly not claimed:

- the three per-item provenance refusals the packet names for BD05 (a
  wrong/missing acquisition, a wrong/missing source, a wrong/missing
  actual audio consumption, each shown unable to create a binding on a task
  that ALREADY has a semantic generation). What this batch proved is one
  cross-task retag refusal; the other task used has no semantic head at
  all, so its missing binding is not a refusal proof. BD05 is PARTIAL;
- the same-acquisition cache-hit CALL evidence for BD06 (a subsequent
  visual use of the same acquisition observed to be served from the cache
  entry, and the identity with which it stayed bound to the original
  acquisition). What this batch recorded is a cache query. BD06 is
  PARTIAL;
- the historical cause of the child-08 rows (no historical receipt, row,
  request or log was read by this batch);
- model availability, model accuracy or any inference quality (the ASR
  substitute loads no model and proves nothing about a real model);
- any human semantic quality of the produced content (the quality status
  is the machine status; human review is still required);
- any release, B-6, B-7, Stage C or V3 gate.

## Registered evidence gaps

Two obligations of the packet are only partially covered by this batch.
They are registered here as they are, and they are NOT closed, and NOT
reconstructed:

1. BD05 (per-item provenance refusals on a reached positive precursor) is
   not exercised. Closing it needs three further mutations on the reached
   control, each showing that a wrong acquisition, a wrong source and a
   wrong actual audio consumption cannot create a binding while the
   semantic generation of that task already exists.
2. BD06 (same-acquisition cache-hit call evidence) is not recorded. Closing
   it needs the call-level facts of a subsequent visual use of the same
   acquisition: whether it was served from the cache entry instead of a
   second download, and the identity with which its receipt stayed bound to
   the original acquisition.

Both gaps are open for the merged independent review. No further run was
started in this batch to close them, and no production or test byte was
changed after the official attempt.

## Boundaries honoured

No real Cookie, Provider, user media, browser, network, child
authorization, review, sentinel, B-7 or Stage C action occurred. The
external socket and OS-credential guards were installed before the
composition and no socket was opened. Only the six declared boundaries
were doubled: the portal/download transport, the authored subtitle HTTP
content, the ASR availability and factory/load/inference boundary, the
final vision-caption Provider HTTP transport, the final comprehension
Provider HTTP transport and the local OCR recognition engine. No receipt,
mapping, pending proof, cache binding, semantic head, binding or
workspace document was ever authored by the fixture.

No product, contract, protocol, threshold, budget, control or old test was
edited. This batch added exactly the two allowed new files and this
evidence directory. The digests of the exercised production inputs are in
`02-input-digests.json`.

## The next decision (Codex)

A producer/consumer fix is possible only if the existing contracts can be
honestly satisfied: the question is whether the primary subtitle route is
supposed to produce a display binding at all, and if so, which owner may
produce the acquisition mapping proof for a route that extracts no WAV.
This batch deliberately changes nothing to make the target green. The
historical child-08 attribution, the contract adjudication and any new
child remain with Codex.
