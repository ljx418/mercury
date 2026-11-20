# GC-B6L Zero-Action And Cleanup Audit

Batch: `GC-B6L OFFLINE CORRECTIVE`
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
a scenario in ITS OWN process with INJECTED adapter doubles: the browser
process, the CDP endpoint, the browser connection, the extension load and the
process tree are doubles, and the production `chrome.mjs` helpers are the
ones that drive them. The Python cases are unchanged by this batch.

## 2. The owned-resource cleanup

```text
$ ps -eo pid,cmd | grep -E "chrome|uvicorn|navia_runtime|sequencer.mjs|run_one_bvid" | grep -v grep
(no output)

$ ss -ltn | grep 17861
(no output)

$ ls -d ${TMPDIR}/navia-b6l-* 2>/dev/null | wc -l
0
```

- The temporary roots of the new cases are registered in the harness registry
  (`lib/temp_roots.mjs`) and removed at the test process exit. The one root
  that a failed scenario left behind was removed by its EXACT path.
- The scenarios that drive the production ledger create their stage root in
  the temporary directory and remove it in the same scenario.
- No owned Chrome, no owned Runtime, no listener on the frozen product port.
- The unrelated processes of the other sessions on this machine (including the
  unrelated headless Windows Chrome probe) were neither counted nor killed.

## 3. The historical evidence

No historical evidence package was edited by this batch. The GC-B6B no-go
package of 2026-10-31 and the GC-B6L Codex checkpoint package were verified
against their own manifests and left byte-identical.

## 4. The repository

This batch did not commit, push, reset, clean, check out or revert. The
unrelated dirty work of the concurrent sessions was preserved untouched.
