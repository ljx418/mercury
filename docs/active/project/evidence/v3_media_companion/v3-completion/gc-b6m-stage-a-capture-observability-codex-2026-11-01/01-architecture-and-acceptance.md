# GC-B6M Architecture And Acceptance

## Ownership

| Plane | Owner | Required outcome |
|---|---|---|
| Stage A UI-to-Runtime chain | product UI owners plus `stage_a_diagnostics.mjs` | distinguish click, actual permission/policy, capability, credential, context collection, resolve request/response and durable authority without content leakage |
| B6 capture closure | `review_capture.mjs` | derive exact count/enum diagnostics for workspace catalog, frame evidence, thumbnail declarations/fetches and chapter representative closure |
| Runner projection | `run_one_bvid.mjs`, finalizer and public evidence owner | retain only allowlisted booleans/counts/enums/stable codes; unknown fields fail closed |
| Cleanup closeout | browser scratch owner and runner | report bounded phase buckets and terminal cleanup facts without paths or command output |

There must be one typed diagnostic owner per plane. The runner may observe and
project facts, but may not duplicate product policy or inspect response text.

## Acceptance Matrix

| ID | Required proof |
|---|---|
| M1 | A real production-component test reproduces the enable-click path and proves the exact next transition; click is never recorded as permission granted |
| M2 | Stage A diagnostics distinguish at least: control not reached, permission/policy denied, capability unavailable, page-context unavailable, credential/lease failure, resolve not sent, resolve non-2xx, resolve accepted but authority absent, authority present |
| M3 | The runner still drives the visible product control and normal product path; it does not create authority/task rows or call a hidden bypass API |
| M4 | Timeout and blocked receipts contain only exact keys, stable enums/counts/booleans/status classes and no title, URL, BVID-derived content, response body, Cookie, token, Provider identity or path |
| M5 | Capture diagnostics distinguish workspace/catalog absence, frame-record count, thumbnail-declared count, thumbnail-fetch success/failure, PNG-valid count, chapter count and chapters lacking a PNG representative |
| M6 | `B6_CAPTURE_SEEK_UNCLOSED` remains fail-closed; no synthetic frame, nearest non-PNG evidence, chapter deletion or threshold relaxation is allowed |
| M7 | A production-shaped order-2 regression reproduces the prior seek refusal and identifies one stable diagnostic class; a valid fixture still closes byte-for-byte unchanged |
| M8 | Cleanup reports phase buckets for Chrome, Runtime, source scratch and batch scratch; cleanup failure remains terminal and no absolute path or process command is stored |
| M9 | Finalizer merge, source-row collection and deterministic public publisher preserve the new exact facts on failed/blocked rows and reject missing/extra keys |
| M10 | Existing browser scratch, dependency, publication, privacy and aggregate regressions plus one consolidated Stage B offline suite remain green |

## Hard Boundaries

- No visible Chrome, real Cookie read, BVID execution, download, Provider call,
  media task, blind review, sentinel, B7 or authorization creation/consumption.
- A local isolated Runtime is allowed only in an integration test with synthetic
  owned inputs and zero external network/Provider actions.
- Do not change public API/schema, V2.1 contract, quality thresholds, request
  cap, registry, denominator, Provider policy, review protocol or relay scope.
- Do not edit the signed machine-negative package or any earlier evidence.
- If a root cause cannot be reproduced offline, retain a precise diagnostic
  handoff; do not guess or loosen an oracle.

