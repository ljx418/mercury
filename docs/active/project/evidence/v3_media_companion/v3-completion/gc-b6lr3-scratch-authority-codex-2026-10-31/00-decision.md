# GC-B6L-R2 Codex Decision

## Verdict

`GC-B6L-R2 NO-GO / GC-B6L-R3 OFFLINE CORRECTIVE AWAITING CLAUDECODE`

The batch/child lifecycle correction is directionally correct and its submitted
manifest verifies. The authority still has deterministic false-green paths, so
no fresh visible candidate may be authorized from this implementation.

## Findings

1. **Major: exact directory shape is not enforced.** `verifyScratchChild()` uses
   `existsSync()` for `profile` and `extension`. Replacing `profile` with a regular
   file still returns `ok:true`; unknown entries are also not rejected.
2. **Major: preflight is not bound to run/registry authority.** Production
   preflight calls `verifyScratchChild()` with `runId:null` and
   `registrySha256:null`, disabling both comparisons.
3. **Major: preflight child cleanup failure can publish a green preflight.** The
   removal result is copied into the receipt after checks are complete, but it is
   not a check and `validatePreflightReceipt()` does not require cleanup success.
4. **Major: asynchronous sequencer spawn failure can bypass owned closeout.** The
   launch helper returns a ChildProcess without an `error` owner, while the flow
   waits only for `exit`. A real asynchronous spawn error is not represented by
   the test's synchronous `{ok:false}` substitute.
5. **Major: ACL validation is not exact.** It permits only the current user and
   omits SYSTEM even though the applied ACL declares both. The verifier therefore
   accepts a weaker ACL than the owner says it applied.
6. **Major: marker freshness/exact shape is asserted but not implemented.** Extra
   keys, invalid/future timestamps and replay within the same run are accepted;
   the batch marker is not fully rebound during preflight.
7. **Major: Windows reparse verification covers the child root, not the profile
   and extension descendants.** WSL `lstat` alone is insufficient to prove that
   Windows junctions/reparse points do not redirect those private paths.

## Contract And Authorization

Public contract change: **none**. GC-B6L-R3 is offline-only. The previous visible
authorization remains consumed; no Chrome, Cookie, Runtime, Provider, media,
review, sentinel or real BVID action is authorized.

