# Fresh H-PREVIEW admission draft

Status: offline preparation; not a live plan or an authorization. Owner: Codex.
Coordinate: V3 / V3-5.10 / Stage C / H-PREVIEW.
Inputs: [258 implementation closeout](261-hpreview-launcher-custody-offline-closeout.json)
and [253 base inputs](253-hpreview-fresh-prelaunch-inputs.json). V52 is consumed;
never reuse its identity, grant, roots or disposed data.

## Candidate envelope

- One fresh run and authorization pair. Operator, bridge and protected attempt
  store must match the reviewed bytes and filesystem identity; reserve both IDs
  durably before effectful production preflight. Never substitute a new store.
- Use the reviewed detached bridge in the validated Orca WSL session path,
  the exact headed Linux Playwright 1228 binary, sealed closure and existing
  extension. Close or lost IPC stops the active phase; normal owner or exact
  one-way handoff proves terminal and root disposal before the original bounds.
- Order 5 full only, then conditional order 6 core in the same isolated session.
  Max 8 synthesis-and-graph requests with at most one graph completion for order
  5, max 8 synthesis requests and no graph for order 6, max 16 total. Graph input
  still needs the user's trusted product confirmation. No retries, reserves,
  substitution, concurrent tasks, extra sources, installs or audio output.
- Before admission, bind a unique pair and exact UTC latest-start, session-stop,
  parent-cleanup and disposal times. Preserve the existing 30-minute session
  cap and 8 GiB capacity floor/checks; don't bind a window before user
  availability is established. No attempt record, run root or grant yet.
- Await live admission before any actual input, metadata or media network
  access, browser, Runtime or Provider action. On identity/permission refusal,
  429, unproved accounting, unsafe cleanup, or time/disk breach: stop, publish
  accurate no-go, don't try again. On positive dual handoff give actual links,
  expiry, close method and [C0-C4](hpreview-human-feedback-template.md).

## Material validation gap: inherited Cookie read ceiling

The inherited risk gate records `cookieReadsMaximum: 1`. There are three
production accesses to the same explicitly provided file on the success path:

1. `production_preflight.mjs` calls `inspectCookieFile`.
2. `run_one_bvid.mjs` calls `inspectCookieFile` again following its grant.
3. `run_one_bvid.mjs` calls `readSuppliedCookies` before injection.

`lib/owned_session.mjs::inspectCookieFile` uses
`realAdapters.mjs::readSuppliedCookies`, which directly calls
`fs.readFileSync(cookieFile)`. Do not relabel this as one observed read. No file
was read in this offline work.

Independent read-only check (Linnaeus,
`01a2447b-65f5-71f2-820c-54d38f207125`): no governing definition counts
unique inputs instead of physical reads. The existing preflight resolver and
runner injection counts cannot prove a file-read count. This is prospective
source evidence, not a retrospective v52 count.

Recommended: keep the single physical read ceiling. Under a narrow offline
scope, validate and parse once inside the authorized operator after the
attempt/cutoff checks. Give preflight only the derived presence/count facts and
give the exact owned runner its parsed input via an owned anonymous channel;
no credentials in argv, environment, files, store, logs or evidence. Prove
one read using a synthetic canary and prove zero reads on closed gate,
wrong identity or late start. Preserve runner authorization checks, trusted
graph confirmation, provider budgets, and cleanup. The ordinary non-preview
paths stay unchanged. The alternative of allowing three direct reads of the
same source requires an explicit budget change in the future plan; do not
apply it automatically.

Proposed review boundary for the one-read correction: bounded operator,
candidate flow, production preflight, runner and the existing input parser
(`lib/owned_session.mjs`); one focused process regression file and only the
governance registration/tests needed to bind it. Keep the browser adapter,
output schemas, external maxima, product contract and 258 receipts unchanged.

After resolving this conflict, bind the fresh full plan to current source
and independent review, and request one exact live activation. Do not create
another verification window to diagnose the ceiling. No preview, human
feedback or Stage B/B7, Stage C or V3 PASS is claimed.
