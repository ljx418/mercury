# GC-B6M Mutation Receipts

Batch: `GC-B6M OFFLINE CORRECTIVE`
Date: 2026-11-01

Every receipt is a REAL mutation of a REAL input, driven against the
PRODUCTION owner.

## A. The click is never a permission

| Item | Value |
|---|---|
| Owner | `MediaCompanionLaunchCard.tsx` and `lib/stage_a_diagnostics.mjs :: derivePermissionState` |
| Mutation | the enable control is clicked in the production composition |
| Observed | the published policy state stays `not_granted` and the derived permission state stays `unknown`. The permission is derived only from the product's own named and host permission facts |
| Case | `MediaCompanionStageAComposition.test.tsx` and the M1 case of the focused suite |

## B. The exact diagnostic key set

| Item | Value |
|---|---|
| Owner | `lib/stage_a_diagnostics.mjs :: validateStageADiagnostic` |
| Mutation | a missing key, an extra key, an unknown enum value and a negative count |
| Observed | four refusals; the diagnostic of a valid observation is accepted |
| Case | `M1: a missing or an extra diagnostic field fails closed` |

## C. The capture diagnostic classes

| Item | Value |
|---|---|
| Owner | `lib/review_capture.mjs :: buildCaptureDiagnostic` |
| Mutation | an absent catalog, a catalog without a frame record, a frame without a declared thumbnail and a declared thumbnail that is not a valid PNG |
| Observed | four DIFFERENT classes: `no_catalog_records`, `no_frame_records`, `no_thumbnail_declarations` and `no_valid_png`; the seek closure stays `B6_CAPTURE_SEEK_UNCLOSED` |
| Case | `M2: the capture diagnostic distinguishes the absence classes` |

## D. The production-shaped order-2 regression

| Item | Value |
|---|---|
| Owner | `lib/review_capture.mjs :: buildSeekMap` and `buildCaptureDiagnostic` |
| Mutation | the observed order-2 shape: a catalog with a frame record and NO thumbnail declaration, with one chapter |
| Observed | the seek map refuses with `B6_CAPTURE_SEEK_UNCLOSED` and the diagnostic reports the class `no_thumbnail_declarations` with the exact counts |
| Case | `M2: the order-2 shape refuses the seek and identifies ONE class` |

## E. The positive control

| Item | Value |
|---|---|
| Owner | the same |
| Mutation | none: a valid fixture with a PNG-backed frame |
| Observed | the seek map closes with one chapter row and the diagnostic reports `none` and `validPngCount: 1`: the artifact and the bundle bytes are unchanged |
| Case | `M2: the POSITIVE control closes and the diagnostic reports no unrepresented chapter` |

## F. The cleanup phase buckets

| Item | Value |
|---|---|
| Owner | `run_one_bvid.mjs` (Chrome, Runtime, source scratch) and `lib/candidate_flow.mjs` (batch scratch) |
| Mutation | the elapsed time of each owned operation |
| Observed | five bounded buckets; the source never claims the batch scratch (`unknown`), the official candidate flow measures it and binds it to the run, and a cleanup failure stays terminal |
| Case | `M3: the cleanup buckets are bounded enums` and `M3: the cleanup phases carry the exact key set` |

## G. The projection

| Item | Value |
|---|---|
| Owner | `lib/audit_finalizer.mjs`, `lib/source_rows.mjs` and `lib/public_evidence.mjs` |
| Mutation | a missing, an extra and an unknown field in the Stage A and in the capture diagnostic of a failed row |
| Observed | the finalizer never publishes a malformed diagnostic and the deterministic public publisher fails the package closed with `PUBLIC_EVIDENCE_SCHEMA` |
| Case | `M4: the finalizer keeps the EXACT diagnostics and refuses a malformed one` and `M4: the deterministic public publisher refuses a malformed diagnostic` |

## H. The privacy mutations

| Item | Value |
|---|---|
| Owner | the diagnostic owners and the projection |
| Mutation | a response body, a media or title text, an evidence id, a BVID-derived string, a Cookie, a token, a key, a Provider identity and a local path are placed in the diagnostic |
| Observed | every one of them is an unknown key: the validator refuses it and the projection never publishes it. The capture diagnostic carries no evidence id, no chapter id, no title and no path |
| Case | `M5: the diagnostics reject every forbidden content class` and `M5: the capture diagnostic never carries an evidence id, a chapter id or a path` |
