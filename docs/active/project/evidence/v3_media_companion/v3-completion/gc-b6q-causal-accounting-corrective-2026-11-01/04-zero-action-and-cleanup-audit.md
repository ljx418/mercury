# GC-B6Q — cleanup, process, port and retention audit

## The audit

The audit runs after the consolidated gate, in the same session.

| Check | Result |
|---|---|
| the owned processes of the batch (the candidate, the sequencer, the runner, the media Runtime, the probe child) | none remain |
| the Windows `chrome.exe` processes | none |
| the runtime port 17861 | not listening |
| the browser-scratch base | empty |
| the owned temporary roots of the batch | none remain (the owned-root owner removes them at exit) |
| the private retained roots of the CONSUMED GC-B6P run | UNTOUCHED: the authorization receipt (1 file), the machine evidence root (37 files), the stage root (11 files) and the private closure metadata root (4 files) are intact and still governed by the GC-B6P retention ledger |
| the published GC-B6P package | UNTOUCHED (the re-aggregation comparison was written into a TEMPORARY output root) |
| the GC-B6N retained roots | UNTOUCHED |

## The transient artifacts of this batch

The only transient artifacts are the owned temporary roots of the offline
tests and the temporary output roots of the aggregate comparison. They are
removed by their owners. No repository file outside the evidence package, the
control, the packet and `AGENTS.md` was touched by this batch.

## The privacy of the new artifacts

The durable attempt journal is CONTENT-FREE by construction: one JSON object
per line with the exact key set `{schemaVersion, taskId, sequence}`. It never
carries a prompt, a title, an evidence id, a response, a path or a secret,
and it lives in the Runtime's private task diagnostic domain, never in the
public evidence tree.

The causal facts of the machine receipt are an operation enum, a stable code,
a boolean and a count. They never carry an exception message, a URL, a path,
an argv, a stderr, a response body or a Provider identity.
