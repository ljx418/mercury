# GC-B6L-R Browser Transport Composition Corrective — Status And Scope

Batch: `GC-B6L-R OFFLINE CORRECTIVE`
Date: 2026-10-31
Coordinate: V3 / V3-5.10 / Stage B / B-6 / GC-B6L-R browser transport
composition corrective.

## Exit state

```text
GC-B6L-R OFFLINE CORRECTIVE AWAITING CODEX CHECKPOINT
```

It is an OFFLINE acceptance-harness workpack. No Chrome was launched, no
Cookie was read or injected, no Runtime media task was started, no Provider
was called, no media was downloaded, no real BVID was executed, no
authorization was created or consumed and no blind review was performed.

## The findings that are closed

The GC-B6L checkpoint accepted the offline candidate's suites but found
that they exercised the SUBMITTED DOUBLES rather than the real Windows
launch composition. The five findings and the one minor finding are closed
here, by ONE owner per authority.

| Finding | Correction | Owner |
|---|---|---|
| Major 1 — the dynamic CDP polled port zero | the duplicate Windows state machine is DELETED from the B-6 module. The spawn, the dynamic DevToolsActivePort discovery, the CDP connection and the owned tree cleanup are DELEGATED to the production `v3WpBVisibleSession.launchOwnedChrome()` owner. The fixed-port polling never receives port zero | `lib/browser_launch.mjs`, `apps/chrome-extension/e2e/lib/v3WpBVisibleSession/chrome.mjs` |
| Major 2 — the adapter context is not the runner context | the handle exposes BOTH `nativeContext` (the real Playwright BrowserContext the runner drives) and `controlContext` (the product adapter wrapper the extension verification uses), and the exact shapes are asserted BEFORE anything uses them | `lib/browser_launch.mjs`, `run_one_bvid.mjs` |
| Major 3 — the real roots cannot pass the path policy | ONE official owner creates a fresh, randomized, run-bound Windows-local browser scratch: it converts to a drive path, refuses symlink/reparse traversal, carries restrictive WSL permissions where the filesystem can carry them plus a VERIFIED Windows ACL for the current user and SYSTEM, and lives outside the public and historical evidence | `lib/browser_scratch.mjs`, `lib/candidate_prepare.mjs`, `prepare_candidate.mjs` |
| Major 4 — the browser-stage classification was cleared too early | an explicit PHASE state machine (planned, attempted, transport-established, extension-verified, native-context-ready, closed) maps every failure transition DIRECTLY to an allowlisted `B6_BROWSER_*` code. The attempt flag is never cleared | `lib/browser_launch.mjs`, `run_one_bvid.mjs` |
| Major 5 — the oracle validated the doubles | the process-level cases drive the PRODUCTION composition (`launchOwnedChrome` + `loadAndVerifyExtension`) with only the OS/CDP boundary doubled | `test/b6l_browser_transport.node-test.mjs`, `test/_fixtures/b6l_browser_scenario.mjs` |
| Minor 1 — the ledger schema evolution was implicit | the writer has an EXPLICIT new internal schema (`v2`); the historical `v1` records stay readable and are never reinterpreted; the attempt/established/window totals project exactly and an unknown or malformed record is refused | `lib/action_ledger.mjs` |

## The boundaries that were preserved

- **Zero Chrome launch, zero visible window, zero Runtime media task, zero
  Cookie read or injection, zero Provider call, zero download, zero real
  BVID, zero blind review, zero sentinel, zero authorization consumption or
  creation.**
- No public API, V2.1 schema, quality threshold, request cap, registry,
  denominator, Provider policy, review protocol, aggregate threshold,
  historical evidence or relay freeze was changed.
- The consumed GC-B6B authorization remains consumed and the candidate was
  neither rerun nor amended.
- The repository was not committed, pushed, reset, cleaned, checked out or
  reverted, and the unrelated dirty work of the concurrent sessions was
  preserved.
