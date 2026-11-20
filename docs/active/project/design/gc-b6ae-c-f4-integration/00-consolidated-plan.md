# GC-B6AE-C F4 Production Integration Plan

Date: 2026-11-05. Owner: Codex. Status: approved architecture guidance inside
the EXISTING GC-B6AE-C F4 packet, not a new workpack, gate or contract freeze.
ClaudeCode remains the only implementation writer. Independent I1 is still owed.

## Authority And Current Evidence

The original `../gc-b6ae-i1-closure/00-packet.md`, its case/file/command manifest
and the frozen `../../contracts/gc-b6ae/` package remain authoritative. All 75
original T/product/acceptance obligations and ENCODING duties remain in scope.
Keep the original packet and contract manifests unchanged. The two test-support
scope notes bound by execution-control remain applicable; no other write scope
or external action is added here.

`01-readonly-support-report.md` is a non-atomic read-only support observation,
not final I1. `02-source-observation.json` compared its 23 hashes: 19 matched;
runner, publisher, capture and the closure test had changed. Current runner now
awaits capture; capture has begun mandatory full-bundle validation. Credit these
repairs, recheck current code, and do not re-implement a corrected old excerpt.
The remaining advice below describes the original required end state.

Earlier full runs are NOT green: Stage B isolated 6 passed plus main 1040 passed
and 1 failed, exit 1; Runtime 1522 passed, 1 failed, 3 skipped, exit 1. Retain
both and their fixes. A later Runtime full run has a separate log and no accepted
result yet. A filename containing `final` does not certify source stability.

## One Vertical Slice

```text
sealed mode/dependencies/contracts/protocol
 -> official argv dispatch -> normal authenticated Runtime routes
 -> remember operation identity -> bounded poll/read -> capture raw bytes
 -> complete frozen bundle + A01-A21 validation + final generation fence
 -> finally reconcile true durable events -> owned cleanup -> final source row
 -> unchanged machine/quality/audit gate -> v2 authority (only if positive)
 -> v2 blind/review aggregation -> re-read v2 publisher -> safe public evidence
```

1. **One sealed context.** Preparation/dependency owners bind mode, run, registry,
   interpreter/environment, helper and contract identities and protocol family.
   Pass that context explicitly through runner, capture, aggregator and publisher.
   Missing/drifted bindings reject; no optional validation guard, ambient mode,
   PATH search, worktree interpreter fallback or dependency installation. Select
   v2 rubric/prompt from the frozen D1 acceptance package. Do not relabel v1 hashes
   as v2 or modify v1 bytes. Keep mechanical closure roots accurate.

2. **One raw-byte gateway.** `display_v2` transport and file/journal readers must
   invoke the strict reader BEFORE envelope extraction/coercion/normalization.
   `schema_validator` validates actual frozen document IDs with the prepared
   interpreter and local-only sealed refs. Preserve artifact GET bytes and hash
   those bytes; canonicalizing later cannot repair a duplicate key or negative
   zero. Fix strict-parser negative-zero forms, prototype-key preservation,
   base64 alphabet/pad-bit handling and Python unsafe integral float tokens.

3. **One complete bundle.** Capture/reader reuse the existing bundle owners,
   not a reduced schema. The frozen review-bundle/v2 has exactly thirteen members:
   schemaVersion, source, artifactBase64, semanticProjection, evidence, thumbnails,
   displayManifest, displayOperation, displayPngs, seekMap, captureManifest,
   reviewBinding, captureReceipt. Project source to the exact four frozen source
   fields. Project displayOperation to its frozen allowlist; keep unrelated private
   product fields out. Validate the full bundle, derived docs and A01-A21 semantic
   cross-bindings from re-read bytes, not only three derived schemas or nine flags.
   Verify derivative/catalog/evidence/chapters/receipt/provenance/budget identities,
   original semantic thumbnail policy, exact attachments and digest preimages.
   Re-read the authenticated generation/head after capture; stale/revoked data
   cannot become a complete row. Use the production target owner or a shared
   portable owner with unchanged independent parity vectors, not another hash copy.

4. **One durable event authority.** Runtime TaskStore is the preferred transaction
   owner for operation reservation, charged decode attempts, publication and their
   event sequence. Keep `journal.py` as the private read/projection owner, not an
   independent unlocked second truth. An equivalent existing implementation must
   prove the same atomic/crash properties, not merely rename stages. Append loss
   is latched and cannot publish a positive acceptance result. Preserve operation
   identity immediately after acceptance and recover it safely on later transport
   errors. Runner reconciles in finally before Runtime/root cleanup, including
   decode, capture and cleanup failures. Missing/corrupt journals are explicit
   unknown/invalid facts, never empty proved-zero arrays; never silently drop or
   sort malformed/reordered rows. Exact replay is idempotent; conflict/gap fails.
   Keep accounting separate from the existence of a successful reviewDisplay.
   Do not add public fields/endpoints: map to the already frozen ledger/row fields.

5. **One unchanged positive gate.** A v2 authority exists only when the original
   machine, quality, upload, identity, cleanup/process and new display gates all
   pass for six exact rows. Six captured displays alone are insufficient. No
   unconditional positive builder and no v1 authority used as a v2 surrogate.
   Negative runs retain honest rows/nulls/counts and no review. The publisher must
   re-read actual display bundle directories and recompute v2 authority/aggregate,
   not trust summary displayRows. Wire the actual v2 blind producer, full-depth
   structural identity rejection and structured-string privacy scanning; binary
   PNG/base64 payloads are not decoded as arbitrary secret-scanner text.

6. **One bounded operation and transport.** A shared remaining deadline covers
   POST, polling, JSON body, manifest, frames and thumbnail reads through body EOF.
   Keep abort active after headers; stream with exact per-item/cumulative bounds
   and cancel on overflow/refusal. No arrayBuffer-before-check fallback. Measure
   actual components/encoding before serialization/allocation, not an optional
   caller estimate. Child success requires the exact verdict, original exit zero,
   allowlisted empty success categories and proven close/reaping. Nonzero exit,
   stderr/output overflow, stdin error, OS-limit failure or unknown category cannot
   be filtered into success. Unknown cleanup is non-positive, never a success
   timeout fallback. Reuse the original semantic PNG owner for its approved
   ancillary chunks; display-only stricter PNG policy must not reject legacy
   semantic thumbnails. No quality/resource threshold is changed.

## Work Order And Verification

| Order | Existing owners / original groups | Required actual-entry oracle |
| --- | --- | --- |
| 1 | prepare/dependencies/protocol, sequencer/runner, H01/H02 | One explicit family and one awaited six-row dispatch; unknown/mixed mode, collisions, missing binding and original machine-negative rows reject. Synthetic fixtures only. |
| 2 | strict reader, schema gateway, transport, H04/H05 | Real HTTP/journal/file readers reject duplicate keys, all negative-zero forms, unsafe numbers, broken UTF-8/surrogates and noncanonical base64 before normalization; legal AA==/AAA= and prototype keys retain their proper meaning. |
| 3 | Runtime store/service/journal and runner finally, H03 | Reservation/decode/capture failure still records actual durable events; missing/write-loss/corrupt/gap/conflicting replay cannot become zero or positive; equal replay never doubles totals. |
| 4 | capture/reader/authority/blind/aggregate/publisher, H01/H02 | Authenticated owned synthetic Runtime routes produce all thirteen members, mandatory full schema and semantic checks, final generation fence, correct v2 paths/protocol, and actual CLI publisher roundtrip; rehashed foreign/stale/incomplete inputs reject. Helper-only tests are insufficient. |
| 5 | transport/PNG/process owners, H04 | Actual large legal PNG bundle reaches prepared Python without truncation; exact/one-over byte budgets, stalled body, stderr/EPIPE/nonzero exit/unknown verdict/OS-limit failure and PNG bomb close safely; original semantic ancillary PNGs remain accepted. |

First prove a small real-route vertical slice, then its negative boundaries and
large legal bundle. Do not start another expensive full gate while those original
production duties are knowingly missing. Focused failures are fixed inside this
same batch. Heavy suites remain serial. Preserve full private logs and original
test exits; never substitute a shell/tail exit or rerun only to recreate summaries.

After production/test code is stable, execute the original packet's consolidated
Runtime, extension, Stage B and document gates with source identities. Update the
75-duty map and disclose every open proof gap; do not infer completeness from test
counts. Submit once for non-contributor independent I1. No new candidate, Cookie,
Provider, public network, real source, real authorization, review/sentinel, B7 or
Stage C is permitted by this note. Standing authorization is preserved, not spent.
