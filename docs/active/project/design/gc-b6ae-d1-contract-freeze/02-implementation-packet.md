# GC-B6AE D1 Implementation Packet

Status: conditional on independent D1 review and approved freeze. This document is executable
only when execution-control explicitly enables GC-B6AE-P1-P5 and binds the
approved contract manifest. Read the machine coordinate before this narrative.

## Authority Order

1. Current execution-control and stage packet: permissions, spent run, stop gate.
2. Approved contracts/gc-b6ae manifest, freeze, policy and independent review.
3. This packet and 01-security-and-integration.md, bound by freeze references.
4. Sealed D0 architecture/contracts/workpacks as background and T01..T28 duties.
5. Existing PRD/API/contracts for all unaffected functionality.

Any contradiction is a blocking contract defect, not permission to choose the
more convenient text. A passing schema fixture never substitutes for production
identity, cleanup, pixels, provenance, cross-process ownership or semantic tests.

## Continuous Workpacks

| Pack | Exclusive ownership | Exit evidence and next action |
| --- | --- | --- |
| P1 | requirements.txt direct av pin; new display decoder/isolation/timeline proof modules and synthetic tests | Real PyAV, bounded worker, independent PTS/pixel/audio fixtures, network/media-file denial and parent-death/cleanup proof. Capability failure stops before P2..P5. Success continues without another user request. |
| P2 | task_store.py, comprehension/service.py, display_representation/contracts.py/service.py/storage.py and recovery tests | Immutable semantic/display generations, additive storage migration, durable quotas/slots, CAS/revocation/deletion/read leases, no second mutable writer. |
| P3 | media_cache.py, input_authority.py, acquisition/downloaders/yt_dlp.py, acquisition/timeline_provenance.py, product_materializer.py, dependencies/manager.py and associated tests | Actual initial-source provenance and audio mapping, lookup-only exact cache lease, one cross-process admission, dependency content identity; no new raw retention/network. |
| P4 | app.py, runtimeClient.ts, MediaWorkspaceShell.tsx/ComprehensionViews.tsx and actual jumpback owner | Exact authenticated /v2 routes and normal UI; stale/cancel/legacy states; local synthetic real-player seek proof. |
| P5 | scripts/stage_b_b5_3 owners and tests | New version dispatch, prepared-Python complete schema validation, one POST/bounded poll/exact generation GET, capture/hash/pixel/journal/publication proof. Old versions unchanged. |
| I1 | Codex non-contributor review | One consolidated contract/Runtime/StageB/extension gate, T01..T28 map, independent review and narrow fixes. No fresh candidate before explicit I1 PASS. |

P2/P3 may run concurrently only after P1; each file has one writer. P1 decoder
owner must hand off before P3 edits it. P4/P5 start on frozen interfaces, not
unreviewed guessed shapes. Shared files receive patches through their owner;
never let multiple agents edit task_store or runner simultaneously. Reviewers
do not implement the candidate they certify. Record actual agent roles.

## Required Verification

- Before edits: verify execution-control, stage packet, full approved contract
  package and D0 manifest; record dirty baseline without reading secrets.
- Each pack: focused owner tests and adjacent real composition. Fault injection
  replaces only OS/network/Provider boundaries as appropriate; P1 and I1 may not
  replace decoder, PTS, lease, storage transaction or cleanup with success stubs.
- T01..T28 in D0 02-workpacks-and-acceptance.md are mandatory. Map every duty
  to production owner, positive/negative case and real exit status. New schema
  cases prove shape only, not general equivalence or end-to-end behavior.
- P1 needs a distinct outcome receipt and measured budgets. An unavailable
  fixture/isolation facility is BLOCKED, never skipped-as-pass. No estimated
  delivery time until these capabilities are actually demonstrated.
- At implementation end run one consolidated Runtime full suite if production
  Python changed; Stage B suite once with its resource-isolated split; extension
  typecheck/build and affected tests. Record process exit, not tail/summary only.
  Relay scope change triggers its frozen checks; unchanged scope uses hashes.
- Verify exact policy/contract manifest, schema validator, protocol hashes,
  execution-control and stage packet again. Public evidence contains counts,
  enums and hashes only; never raw derivative, paths, credentials or media.
- Clean only owned processes/files. Preserve unrelated dirty work and historical
  evidence. No commit/push/reset/clean/checkout/revert in this implementation.

Commands for document gates:

```sh
python3 scripts/verify_gc_b6ae_contracts.py
python3 scripts/verify_v3_execution_control.py
python3 scripts/verify_v3_stage_packet.py
python3 -m pytest scripts/test_verify_gc_b6ae_contracts.py scripts/test_verify_v3_execution_control.py -q
git diff --check
```

## Permissions And Stop

Allowed after frozen gate: bounded local source edits, synthetic media in owned
temporary roots, real local decoder, loopback Runtime and headless local-player
tests. No Cookie, private retained candidate media, public metadata/network,
real BVID, user Chrome, Provider, external evaluator, candidate entrypoint or
new/consumed child authorization. No automatic dependency download/install.

Continue across P1..P5 without stopping for ordinary test failures or per-file
reviews. Stop on capability failure, new public/security policy change, source
authority drift, genuine blocker or I1 handoff. Do not relax a fixed limit to
make a source pass. No B7/Stage C/Stage B PASS/V3 PASS in this packet.

If all implementation is done, report
`GC-B6AE OFFLINE IMPLEMENTED AWAITING CODEX CHECKPOINT`.
Otherwise report the exact incomplete P/T IDs and capability/design blocker;
do not claim the implemented state. Every stop includes coordinate,
completedInThisBatch, lastPassedGate, currentBlockingGate, roadmapPosition,
remainingWork, nextOwner, nextAuthorization and evidence.

Coordinate remains V3 / V3-5.10 / Stage B / B-6. D1 PASS is a design milestone,
not B6 PASS. Route after I1 remains fresh six-source candidate -> independent
host review -> B7 -> Stage C -> D/E -> human H01..H10 -> V3-6/V3-7 -> mandatory
V3-CLOSEOUT-R project/process retrospective. Standing authorization is retained;
the spent child remains spent.
