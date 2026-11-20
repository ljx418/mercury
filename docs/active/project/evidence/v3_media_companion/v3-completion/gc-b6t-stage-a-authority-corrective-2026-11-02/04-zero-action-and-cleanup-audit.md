# GC-B6T — zero-action, cleanup, privacy and retention audit

## The owned-resource audit

The audit runs after the consolidated gate, in the same session.

| Check | Result |
|---|---|
| the candidate entrypoint, the sequencer and the runner as an operator entrypoint | never invoked |
| the owned Chrome, the visible windows and the media Runtime | none started |
| the port 17861 | not listening |
| the browser-scratch base | untouched by this batch (no candidate was prepared) |
| the owned temporary roots of the offline cases | removed by their owner at exit |
| the durable attempt journals of the offline cases | inside the owned temporary roots only |
| the retained private roots of the consumed GC-B6P run | UNTOUCHED (the authorization receipt, the machine evidence root, the stage root and the private closure metadata root) |
| the published GC-B6P package | UNTOUCHED |
| the user Chrome and the user profile | never touched |

## The one Windows `chrome.exe` observed on the host

During the batch the host process list carried exactly ONE Windows
`chrome.exe`, and it was NOT owned by Navia: its parent was the `tsx` runtime
of an unrelated concurrent project (`/mnt/c/workspace/videoworkline/Narralens`),
it ran `--headless=new` with a `--user-data-dir` under `C:\Users\Public` and
it was started outside this batch. The Navia-owned browser count of this batch
is ZERO: no Navia Chrome, no visible window and no media Runtime was started.
The fact is recorded here so the audit is not read as a false "no browser at
all". After the consolidated gate finished, that unrelated process had also
exited and the host carried NO Windows `chrome.exe` at all.

## The audit after the consolidated gate

| Check | Result |
|---|---|
| the owned temporary roots of the offline suite (`/tmp/navia-*`) | **0 remain** — every owner removed its own root at exit |
| the Windows `chrome.exe` processes | none |
| the runtime port 17861 | not listening |
| the durable attempt journals outside the owned temporary roots | none |
| the owned processes of the batch | none remain |

The transient artifacts of this batch were the owned temporary roots of the
offline tests and the temporary lock files of the durable journals. No
repository file outside this evidence package, the execution control, the
Stage B packet and `AGENTS.md` was touched by this batch, apart from the
implementation and test files of the corrective.

## The privacy of the new artifacts

The observation is the only new product-visible artifact. It carries ten
keys: a phase enum, two permission booleans (or absent), five allowlisted
state enums, an allowlisted stable failure code (or null) and a transition
counter. It never carries a title, a URL, a BVID, a task id, a Cookie, a
token, a key, a Provider identity, a response body, a free-form error, a
command or a path. The composition case "publishes an EXACT observation that
carries no content" asserts exactly that.

The harness keeps the same discipline: the sanitizer stores only the exact
observation, the diagnostic keeps the phase, the failure code and the
observation state, and the public projection keeps the existing GC-B6M facts
with their meaning unchanged.

The journal parity change adds no content: the unreadable-parent reason is a
closed enum and the short-write failure is the existing internal accounting
code.

## The retention of this batch

This batch creates NO private production artifact. The only private roots are
the owned temporary roots of the offline cases, and the owned-root owner
removes them at exit. The retained private artifacts of the consumed GC-B6P
run stay governed by their own retention ledger and are not touched here.
