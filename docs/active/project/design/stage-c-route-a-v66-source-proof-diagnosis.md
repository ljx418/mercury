# H-PREVIEW v66 source proof diagnosis

State: offline design, real starts used 6/100. The v66 public terminal and
controller exit are bound by `stage-c-route-a-v66-execution-no-go.json`.
Do not read or reuse any disposed operation roots, grants, media or outputs.
No further real operation is active.

## What is proved

- v66 reached the media task and completed the bound input observation. The
  success envelope is not proof of output mapping or remaining proof budget.
  Pending proof reached; mapping finalization refused; no cache provenance
  was read back, so source qualification, synthesis, graph and order 6 never
  ran. The ledger observed zero Provider calls; per-source request totals
  remain unknown. The concrete failing predicate is UNKNOWN.
- The independent static review found that one catch in `_finalize_mapping`
  covers WAV artifact lookup, carried budget import, video/audio comparisons,
  file/receipt checks and exceptional cache commit. A normal cache bind
  returning false has a distinct code. The callback code is not the cause.
- Ordinary pytest refused before test collection: Ubuntu's vendor
  `sitecustomize` alone did not authorize operator bootstrap. The guard was
  unchanged and no guarded qualification was claimed. The one empty temp
  directory created before the refusal was identified and removed exactly.
- Separate synthetic diagnostics invoked the actual production proof owner in
  a fresh self-owned root, with a clean environment and a network namespace.
  Both short and six-minute generated H.264/AAC cases produced a validated
  mapping with the original 10 s budget. For the six-minute sample the
  cumulative premux/remux/extraction times were 2.64/3.02/4.87 s; final proof
  succeeded. This is not guarded suite acceptance and does not represent
  real portal media. Advancing only the finalizer clock after extraction
  produced `time_exhausted/t002` with no receipt. This isolates one owner
  predicate, not the v66 cause. No real video, browser, Cookie, Provider or
  disposed data was used.
- A separate single-container contrast entered the real SQLite binding and
  expired only at the second, post-UPDATE deadline check. A fresh connection
  proved the provenance row was rolled back; a fresh-budget positive then
  bound and reread the exact receipt. The pre-bind and post-UPDATE timeout
  sites both fail closed, but are distinct operations hidden by the same
  outer v66 label. No historical cause follows from either contrast.
- A timed generated six-minute proof passed at approximately 9.78 s of the
  original 10 s deadline (5.23 s through extraction + 4.55 s finalizer).
  Inclusive costs overlap: metadata encoding 2.94 s (24 calls), audio
  deserialization 2.16 s (4 calls), and audio observation 3.59 s (2 calls).
  The two exact file hashes took 9 ms total, so double WAV reads are not the
  first performance target. A prototype using exact integer ratios for
  native clock maxima and adjacent residual steps returned identical values
  on five production-generated sequences, 0.103 s versus 0.257 s in a
  same-process replay. It was not used to generate a production receipt.

## Next bounded decision

1. If source work is needed, expose only the finalizer's closed phase and
   already-typed failure family/cause at the current owning boundary. Preserve
   the pre-mux `success_envelope` fact and all historical v6 terminal bytes;
   never project exception strings or application data. Do not infer a type
   from a message, unknown predicate or callback outcome.
2. Measure other repeated exact audio-clock/geometry arithmetic in the same
   existing owner before implementation. Keep Fraction reference tests for
   mixed denominators, negative origins, exact bounds and one-over errors.
   Make no changes to the timeline predicate catalog or its 203 sites.
3. Do not spend a new dual-video run on diagnostics alone. Demonstrate a
   causal product correction on a representative failing generated case, or
   verify a real external condition change. In particular, quantify duplicated
   WAV I/O or serialization before proposing an optimization, and demonstrate
   single-descriptor proof parity, timing margin and negative controls before
   accepting it. Do not enlarge the 10 s/16 MiB proof budgets or remove exact
   sample or identity comparisons. Reuse unchanged Chromium qualification only
   for the same transport/configuration/artifact and with real plan binding.

## v67 offline correction result

- Production `audio_timing.py` now computes exact sample-clock residuals and
  AAC interval comparisons with integer ratios, normalizing final answers to
  Fractions. Existing parsers, frame order, count, ownership, timing caps,
  predicate catalog, and receipt format were unchanged. Independent reviewer
  Lorentz reported SOURCE READY for the exact scope. Ten reference boundary
  cases and seven existing owner-behavior checks passed in offline probes.
- Native A/B invoked the original verified source and current production
  source on generated media. Both short and six-minute canonical mapping
  receipts were byte-identical; the six-minute case took 9.44 s before and
  8.99 s after (one pair, not a production SLO). In the reverse-order control
  both versions waited the same 780 ms before finalization under the same
  unchanged 10 s budget: the original refused with `time_exhausted/t002`,
  while the current version produced a receipt. This is a reproduced
  near-limit improvement, not attribution of the consumed v66 failure.
- Exact source `audio_timing.py` moved from
  `5a99a32af9b676bf036eaa9b94c224b9f37a8f8d38478baf482d7be4c47dc89c` (13,169 bytes)
  to `5f2bb158f75b3c6829a2e63fe30b01f54b14725fe935c15a466273aca6121efd` (14,207 bytes).
  In the production 767-file closed manifest, restoring just that entry
  reproduced v66's `eefe956b3821c96df6ad00cc49245863405c644412d05fe74a6e359dc4ea0b52`.
  The new closure was `ea97b3ca4731fcacafc6656c675178aaaff9ff0bf14b23ac5a314071acb2e1b7`,
  zero unresolved, without reading the disposed v66 execution tree.

Complete human preview still requires actual sequential order 5 full and
order 6 core, C0-C4 desktop HTML, and owned cleanup. Neither this diagnostic
nor the v66 negative terminal is a human, Stage C or V3 pass.
