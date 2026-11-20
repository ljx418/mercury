# GC-B6M Implementation Map (M1-M10 -> production owner)

| ID | Production owner | Proof |
|---|---|---|
| M1 | `apps/chrome-extension/src/modules/media_companion/MediaCompanionLaunchCard.tsx` (the visible product surface) and `scripts/stage_b_b5_3/lib/stage_a_diagnostics.mjs` (the typed owner) | the production-composition test drives the REAL launch card, the REAL permission client, the REAL session registry and the REAL acquisition client with only the browser and the network boundaries doubled; a click never publishes a granted permission |
| M2 | `lib/stage_a_diagnostics.mjs :: newStageADiagnostic` and `validateStageADiagnostic` | the diagnostic distinguishes the control reachability, the permission facts, the policy, the capability, the Runtime, the credential, the context, the acquisition, the resolve response and the durable authority, and every value is an allowlisted enum |
| M3 | `scripts/stage_b_b5_3/run_one_bvid.mjs` | the runner still clicks the visible control and follows the normal product path; it creates no authority row and calls no bypass route |
| M4 | the Stage A and capture diagnostics, the finalizer merge and the public publisher | a missing, an extra or an unknown field is refused and the malformed diagnostic is never published |
| M5 | `lib/review_capture.mjs :: buildCaptureDiagnostic` | the diagnostic distinguishes the catalog absence, the frame records, the declared thumbnails, the fetched and valid PNGs, the chapters and the chapters without a PNG representative, with ONE allowlisted class |
| M6 | `lib/review_capture.mjs :: buildSeekMap` | `B6_CAPTURE_SEEK_UNCLOSED` and every closure rule are unchanged: no synthetic frame, no nearest non-PNG evidence, no chapter deletion and no threshold relaxation |
| M7 | the production-shaped order-2 regression and the positive control | the prior seek refusal is reproduced and identified with ONE class, and a valid fixture still closes byte-for-byte unchanged |
| M8 | `run_one_bvid.mjs` (Chrome, Runtime and source scratch) and `lib/candidate_flow.mjs` (the batch scratch) | each phase is measured by the operation that owns it; the batch scratch is measured by the official candidate flow and bound to the run; a cleanup failure stays terminal |
| M9 | `lib/audit_finalizer.mjs`, `lib/source_rows.mjs` and `lib/public_evidence.mjs` | the failed and the blocked rows preserve the diagnostics and a missing or an extra field fails the package closed |
| M10 | the existing browser-scratch, dependency, publication, privacy and aggregate regressions | one consolidated Stage B offline suite |
