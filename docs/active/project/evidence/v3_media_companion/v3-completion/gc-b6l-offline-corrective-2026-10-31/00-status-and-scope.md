# GC-B6L Browser-Transport Corrective — Status And Scope

Batch: `GC-B6L OFFLINE CORRECTIVE`
Date: 2026-10-31
Coordinate: V3 / V3-5.10 / Stage B / B-6 / after GC-B6K CODEX CORRECTIVE PASS.

## Exit state

```text
GC-B6L OFFLINE CORRECTIVE AWAITING CODEX CHECKPOINT
```

It is an OFFLINE acceptance-harness workpack. No visible Chrome, no Cookie
read or injection, no Runtime media task, no Provider call, no download, no
real BVID, no blind review, no sentinel and no authorization consumption or
creation belongs to it, and none happened.

## The findings that are closed

The GC-B6B sealed candidate of 2026-10-31 is machine negative because all
six sources died at the browser launch: the configured Windows `.exe` was
handed to Playwright `launchPersistentContext`, which selects the
remote-debugging pipe transport, and the required inherited descriptors do not
cross that WSL process boundary (Chrome exit code 13).

| Finding | Correction | Owner |
|---|---|---|
| Major 1 — an incompatible browser transport | ONE launch-plan authority resolves the executable, the transport class, the path representation, the required adapters and the constructed argv ONCE. A Windows `.exe` on a WSL-mounted path uses the SUPPORTED owned CDP pattern (explicit owned spawn, a private CDP port, bounded endpoint polling, `connectOverCDP` and the browser-level `Extensions.loadUnpacked`); it is never handed to `launchPersistentContext` and never to a pipe | `lib/browser_launch.mjs`, `run_one_bvid.mjs` |
| Major 2 — a false-green preflight | the production preflight consumes the SAME resolver and refuses BEFORE the Cookie is read when the transport is unsupported, the path representation is unusable, an adapter is absent or the executable does not match. It stays zero-action: it never launches a browser | `production_preflight.mjs`, `lib/browser_launch.mjs` |
| Major 3 — an external-action undercount | the ledger records the browser PROCESS LAUNCH ATTEMPT as its own event, apart from the established browser and the visible window. An attempt that exits before the browser is established is never reported as zero external actions | `lib/browser_accounting.mjs`, `lib/action_ledger.mjs`, `run_one_bvid.mjs` |
| Minor 1 — an unstable browser failure classification | the browser plane has its own allowlisted stable codes. A transport refusal, a CDP startup failure and an extension-load failure are never collapsed into the generic runner failure, and no raw stderr, absolute path or Chrome command line reaches a receipt or a public payload | `lib/browser_launch.mjs`, `lib/stable_failure_codes.mjs`, `run_one_bvid.mjs` |

## The boundaries that were preserved

- **Zero Chrome launch, zero visible window, zero Runtime media task, zero
  Cookie read or injection, zero Provider call, zero download, zero real
  BVID, zero blind review, zero sentinel, zero authorization consumption or
  creation.**
- No public API, V2.1 schema, quality threshold, eight-request budget,
  registry, six-source denominator, Provider policy, review rubric or
  prompt, aggregate positivity rule or historical evidence was changed.
- No relay or review protocol hash was self-refrozen.
- The repository was not committed, pushed, reset, cleaned, checked out or
  reverted, and the unrelated dirty work of the concurrent sessions was
  preserved.
