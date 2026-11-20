# GC-B6L-R7 Acceptance Plan

| ID | Required proof |
|---|---|
| P1 | Runtime Python is a first-class sealed dependency with a safe identity and explicit private child environment binding |
| P2 | Snapshot preflight executes snapshot product bytes with the prepared interpreter, never a snapshot-local `.venv` guess |
| P3 | Runtime spawn error/exit/health timeout has one settle-once owner and maps to a stable allowlisted preflight failure |
| P4 | Every authority/prerequisite failure reaches cleanup, writes a final receipt, and proves owned Runtime/scratch removal |
| P5 | Process mutations cover absent/drifted interpreter, asynchronous ENOENT, authority early-stop and cleanup failure |
| P6 | A real sealed-snapshot preflight integration uses the real prepared interpreter while doubling network/Provider/browser boundaries; receipt and cleanup are mandatory |
| P7 | R2-R6 regressions and one consolidated Stage B offline suite remain green |

The batch is offline. It may not invoke the candidate, sequencer or source
runner and may not read Cookie content, launch Chrome, call Providers, download
media or consume authorization.
