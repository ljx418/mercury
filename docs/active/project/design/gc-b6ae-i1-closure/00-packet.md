# GC-B6AE-C: one consolidated offline closure batch

Status: APPROVED FOR OFFLINE IMPLEMENTATION after consolidated I1 NO-GO and
bounded independent packet PASS. Product action is allowed ONLY when the current
execution-control binds this exact packet manifest. Read execution-control first.
Coordinate remains V3 / V3-5.10 / Stage B / B-6.

## Authority and adjudication

The frozen GC-B6AE D1 manifest remains
`11a3ddc6e273b493819c750598f43e08c59c988a76ae7021b16b94283891c5bc`.
No frozen schema, protocol, resource cap, sample denominator, quality rule or
legacy behavior is amended by this closure packet. D1's explicit versioned
product/acceptance change remains the parent contract delta.

The acceptance ENCODING instruction to implement a v2 aggregate adapter "later"
orders the work after its producers; it does NOT waive the mandatory positive
machine/review authority. GC-B6AE-C must implement the complete explicitly
dispatched v2 family before independent I1 can pass and before any new candidate.
No stub adapter, v1 fallback or fake machine-positive is an intermediate exit.
Reviewers need not invent new product receipt fields: use the frozen identity
and real-player proof obligations exactly, rejecting stale receipts by actual
binding/context rather than prescribing an unapproved timestamp schema.

## Input baseline

`01-source-baseline.json` records 243 relevant tracked/untracked source/test files
read at I1 entry. It is a read-only review snapshot, not the full sealed candidate
closure or an acceptance receipt. Recheck hashes before implementation; unrelated
changes stay intact. Freeze a final changed-file inventory for independent I1.
Do not require a commit to review an uncommitted tree, and do not reset it.

## Architecture and work order

One ClaudeCode implementation owner, no parallel writer of shared files.
Existing valid code is retained; this is completion of P1..P5, not a redesign.

| Pack | Production owners | Required result |
| --- | --- | --- |
| F1 durable lifetime | task_store.py; display_representation/service.py/storage.py; media_cache.py; comprehension/service.py | atomic generation/head/slot; durable capacity and reader/revoke fences; verified cleanup before terminal success; real cross-process admission |
| F2 provenance/time/budget | input_authority.py; acquisition/downloader/provenance and actual materializer/ASR owners; display worker/isolation/rational | real initial-source/audio/mux observations; exact prescribed preimages; non-placeholder acquisition/dependency identity; measured deadlines and resource counters |
| F3 real player | MediaJumpbackController/mediaDisplayTarget and actual local-player e2e | same exact target owner, real decoded/presented synthetic pixels, bound current seek/source/task; stale and out-of-window rejection |
| F4 complete v2 acceptance | schema transport/Python reader, display capture/bundle/authority/blind/aggregate/publisher, prepare/sequencer/runner/protocol/ledger dispatch | authenticated product route capture, complete local schema and semantic validation, exact hash DAG, machine/review/publication closure, no version or count substitution |
| I1 | non-contributor Codex | final source inventory, every T/product/acceptance obligation and actual verification reviewed; no admitted missing duty promoted to done |

F1/F2 precede final F3/F4 composition; internal work may overlap only with
explicit disjoint file ownership and immutable handoff interfaces. Heavy tests
never run concurrently. Every pack records focused exit evidence and continues
within this same batch on ordinary failures. Stop only at real capability or
contract/security blocker, authority drift or final independent I1 handoff.

### F1 minimum observations

Drive both cancel/commit and reader/revoke orders with barriers, not sleep.
Cross-process slot/admission must use a shared tool-root authority, not one
Runtime's in-memory lock. The source lease pins the exact cache generation;
expiry/eviction/consent revoke stays effective and raw retention never renews.
Cleanup failure dominates every earlier terminal, including a nominal commit.
Do not return committed/cleanup-complete before actual decoder/FD/lease/staging
cleanup is known. Crash at durable write/fsync/install/commit/response boundaries
must not expose or uncharge an orphan. Quotas cover actual semantic/display bytes,
retired generations/readers and failed deletions; torn journals cannot erase usage.
Old binaries must not write through a newer store format. Additive migration and
recovery cannot restore consumed operation slots or revoked/deleted source input.

### F2 minimum observations

The acquisition owner observes the exact selected representation, real input
and output sample payload/order/PTS/origin and actual extracted ASR WAV. Compute
the ADJUDICATION preimages, not repeated source-file hashes or zero IDs. Observe
within the existing authorized initial acquisition; add no extra metadata call,
download, raw-media copy or retention. Unsupported mapping remains honestly
unavailable and leaves legacy v1 acquisition intact; do not make the supported
portal path unavailable merely to avoid implementing its required observations.

Use real fixture container facts to prove CFR30000/1001, VFR, B-frame reorder,
positive/negative origin/audio offsets, equal-PTS ambiguity and multistream rules,
long-GOP sparse windows and exact half-open boundaries. Assert the encoded fixture
retained each intended property before testing it. Refuse unknown edit/section
mapping. A requested time or media duration never substitutes for actual PTS.
One monotonic operation deadline includes probing, queue/admission, decoding,
install and reserved cleanup; no new per-chapter reset of global budgets.
Limits are kernel/worker-enforced as applicable, not only checked after success.

### F3 minimum observations

A fresh local synthetic video is served over loopback in an owned headless
browser, using the same production seek target/adapter path. Obtain actual
presented-frame timing/pixels (e.g. requestVideoFrameCallback plus canvas readback)
and compare to independently authored frame facts. A mocked currentTime,
dispatched command or old <=2s receipt cannot discharge T24. No product receipt
may claim presented pixels from command acceptance alone. Existing portal
adapter behavior and legacy receipts stay version-compatible.

### F4 minimum observations

Implement the exact frozen family: private review-bundle/v2, capture-manifest/v2,
seek-map/v2, capture-receipt/v2, review-binding/v2, blind-projection/v2,
authority/v2, public-display-projection/v2, ledger/v3. Each producer has one owner;
reuse pure legacy semantic algorithms, never call a v1 whole-family validator
on a v2 document. Official preparation dispatches a sealed explicit mode through
sequencer and runner, not a runner-only ambient environment switch.

Re-read immutable derivative bytes and authenticated workspace/manifest/PNG and
before/after generation fences. Recompute all A01..A21 predicates and hashes.
Call the production target digest owner. Negative/incomplete candidates retain
six explicit public rows, honest null vs zero facts and no positive authority.
Capture success cannot promote limited quality. Source completion occurs only
after final source cleanup/process/upload gates. New display counts reconcile
against durable operation reservations/journal, not GET calls or PNG estimates.

The prepared-Python transport must enforce actual input/output/stderr/time/memory
bounds, own spawn/stdin error and settle once AFTER child cleanup. A failed OS
limit cannot continue as a validated child. Reject invalid UTF8, duplicate keys,
unsafe/nonfinite number tokens, surrogate strings, noncanonical base64 and
missing schema refs before they lose their original representation. Missing or
unknown verdict categories and nonzero exit cannot become success by filtering.
Only locally sealed schema refs are accessible. Prove a large valid PNG bundle
through the real prepared interpreter and exact/one-over limits; arithmetic or
tiny substitutes do not prove full-capacity behavior. Controlled boundary doubles
may test resource faults, but actual large-input, memory policy and process
cleanup need direct facts, with no skipped-as-pass capability.

## Scope and failure policy

After explicit machine activation only: local repository changes, owned synthetic
fixtures, real local decoder, loopback Runtime and owned headless player tests.
No Cookie, historical private source, public metadata/network, Provider, real
BVID, user Chrome, child creation/consumption, visible candidate, semantic review
or sentinel. Do not run candidate entrypoints. No dependency installation.
Use existing installed capabilities; unavailable required capability is BLOCKED.
No contract hash refreeze, threshold change, semantic normalization, extra media
retention or local generation of Provider content. No commit/push/reset/clean.

Exact findings, cases, file manifest and commands are bound in adjacent files.
05 records the independent packet review. A packet PASS does not prove product
implementation. Only the active machine gate can enable this scoped work.
