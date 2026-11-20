# GC-B6L-R4 Codex Decision

## Verdict

`GC-B6L-R4 NO-GO / GC-B6L-R5 OFFLINE CORRECTIVE AWAITING CLAUDECODE`

The R4 early stop, per-path ACL composition, strict UTC parser and adjacent
lifecycle states are useful. Two deterministic identity-authority bypasses
remain, so no fresh visible candidate may be authorized from this checkpoint.

## Findings

1. **Major: child-marker cross-binding is incomplete.**
   `validateBatchMarker()` accepts a child marker whose `runId`,
   `registrySha256` or `childId` was replaced, and also accepts an extra key.
   The function only compares `kind`, `order`, `bvid` and `createdAtUtc` with
   the declaration. This contradicts C8's exact child-marker binding.
2. **Major: lifecycle transitions do not require identity arguments.**
   `beginScratchChildConsumption({ batchRoot, childId })` succeeds without a
   `runId` or `registrySha256`, because null expectations disable both
   comparisons. An exported authority transition must refuse missing identity,
   not rely on every caller remembering to provide it.

## Contract And Authorization

Public contract change: **none**. GC-B6L-R5 is offline-only. The previous
visible authorization remains consumed. No Chrome, Cookie, Runtime, Provider,
media, review, sentinel or real BVID action is authorized.
