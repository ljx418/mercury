# GC-B6L-R Zero-Action And Cleanup Audit

Batch: `GC-B6L-R OFFLINE CORRECTIVE`
Date: 2026-10-31

## 1. The external action counters of this batch

| Counter | Value |
|---|---:|
| Chrome launches | 0 |
| visible windows | 0 |
| Runtime starts | 0 |
| Runtime media tasks | 0 |
| Cookie reads | 0 |
| cookie injections | 0 |
| Provider requests | 0 |
| downloads | 0 |
| imports | 0 |
| real BVID executions | 0 |
| audio outputs | 0 |
| tabCapture actions | 0 |
| focus events | 0 |
| blind reviews | 0 |
| sentinel receipts | 0 |
| authorizations consumed | 0 |
| authorizations created | 0 |
| B6 bundles produced | 0 |
| visible runs | 0 |

Every acceptance case of this batch is OFFLINE. The process-level cases run
a scenario in ITS OWN process and drive the PRODUCTION owners with only the
OS/CDP boundary doubled: the owned spawn, the dynamic endpoint discovery,
the CDP connection, the extension verification, the owned tree cleanup, the
browser scratch creation and its removal are all the production code paths
over doubles. The Windows ACL operations are INJECTED, so the Windows host
is never modified by the offline cases.

## 2. The owned-resource cleanup

```text
$ ps -eo pid,cmd | grep -E "chrome|uvicorn|navia_runtime|sequencer.mjs|run_one_bvid" | grep -v grep
(no output)

$ ss -ltn | grep 17861
(no output)

$ ls -d ${TMPDIR}/navia-b6lr-* 2>/dev/null | wc -l
0
```

- The temporary roots of the new cases are registered in the harness registry
  (`lib/temp_roots.mjs`) and removed at the test process exit.
- The browser scratch cases create their roots inside an owned temporary
  root and remove their OWN child only; the unrelated root survives and is
  asserted to survive.
- The owned browser tree is terminated exactly once per case, and the
  unrelated process of the machine is neither counted nor killed.
- No owned Chrome, no owned Runtime, no listener on the frozen product port.

## 3. The historical evidence

No historical evidence package was edited by this batch. The GC-B6B no-go
package of 2026-10-31 and the GC-B6L and GC-B6L-R checkpoint packages were
verified against their own manifests and left byte-identical.

## 4. The repository

This batch did not commit, push, reset, clean, check out or revert. The
unrelated dirty work of the concurrent sessions was preserved untouched.
