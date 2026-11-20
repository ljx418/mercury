# GC-B6L-R3 Codex Decision

## Verdict

`GC-B6L-R3 NO-GO / GC-B6L-R4 OFFLINE CORRECTIVE AWAITING CLAUDECODE`

The R3 shape, receipt and ChildProcess changes are useful, and the submitted
manifest plus focused tests verify. Real production composition still contains
four deterministic blockers. No visible candidate is authorized.

## Findings

1. **Major: failed authority does not stop preflight work.** Scratch authority is
   recorded as a failed check, but execution continues into public metadata,
   Cookie inspection and isolated Runtime/provider-metadata work. The required
   property is an early zero-action stop, not a failed receipt after those actions.
2. **Major: ACL application and verification cannot agree on real Windows.** The
   restrictive ACL is applied only to the batch root. Child root, profile and
   extension inherit it, while validation requires every entry to have
   `isInherited:false`. Synthetic inspectors return direct rules and hide the
   production mismatch.
3. **Major: lifecycle transitions do not enforce their authority.** `runId` and
   `registrySha256` parameters to `beginScratchChildConsumption()` are unused;
   the existing state is not validated, and completion does not require the
   prior `closing` state. The preflight child is removed without any lifecycle
   transition and can therefore be recreated while its state remains declared.
4. **Major: marker UTC validation is permissive.** `Date.parse()` accepts
   impossible `2026-02-30T00:00:00.000Z`, locale-form `11/1/2026`, and a
   non-canonical no-millisecond timestamp. All were accepted by the production
   validator inside the declared window.
5. **Major: batch child declarations are shape-only.** Their kind/order/BVID,
   path digest and creation timestamp domains are not fully validated against
   the frozen expected declarations and child marker.

## Contract And Authorization

Contract change: **none**. GC-B6L-R4 is offline-only. The prior six-source
authorization remains consumed. Chrome, Cookie access, Runtime, Provider,
network metadata, media work, real BVIDs, review and sentinel are forbidden.

