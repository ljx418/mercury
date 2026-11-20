# GC-B6L Changed Files And Contract Statement

Batch: `GC-B6L OFFLINE CORRECTIVE`
Date: 2026-10-31

## 1. The contract statement

**none.**

No public API, V2.1 schema, quality threshold, eight-request budget,
source registry, six-source denominator, Provider policy, review rubric or
prompt, aggregate positivity rule or historical evidence was changed. The
canonical review protocol bytes stay exactly the ones the Codex froze on
2026-10-26:

```text
rubric  sha256 60a32cd9a9334a702a6b588ae864194426c82c7130d43cd2f979748e1255f5de  3838 bytes
prompt  sha256 6c1f53f2aab1981937aa0f97f8c95a9102ed0ff763e30212bc65ae89826e87d2  5353 bytes
```

No relay or review protocol hash was self-refrozen.

The new browser-plane codes (`B6_BROWSER_*`) are ACCEPTANCE-HARNESS codes of
the B-6 offline harness. They are not product FailureCodes: the product's
`V3510B` / `V352` inventory is unchanged, and the codes are published
through the harness's own allowlist owner
(`scripts/stage_b_b5_3/lib/stable_failure_codes.mjs`).

## 2. The changed files

The Stage B tree is largely UNTRACKED in git, so the git diff mixes this
batch with the uncommitted Stage B work of the earlier batches. The list
below is this batch's own inventory.

### New (4)

| File | Role |
|---|---|
| `scripts/stage_b_b5_3/lib/browser_launch.mjs` | L1–L4, L7, L8: the ONE launch-plan authority — the executable resolution, the transport classification, the path representation, the required adapters, the constructed argv, the owned launch, the live facts and the stable failure classification |
| `scripts/stage_b_b5_3/lib/browser_accounting.mjs` | L6: the ONE browser accounting owner — the launch attempt, the established browser and the visible window as three separate, idempotent facts |
| `scripts/stage_b_b5_3/test/b6l_browser_transport.node-test.mjs` | the anti-false-green matrix of this corrective (23 process-level cases) |
| `scripts/stage_b_b5_3/test/_fixtures/b6l_browser_scenario.mjs` | the process-level scenarios: every one runs in its OWN process with INJECTED adapter doubles |

### Modified (8)

| File | Change |
|---|---|
| `scripts/stage_b_b5_3/run_one_bvid.mjs` | the browser block now consumes the launch plan, records the launch attempt, the established browser and the visible window separately, verifies the live owned argv per transport and keeps a browser-plane failure on its own stable code |
| `scripts/stage_b_b5_3/production_preflight.mjs` | the preflight resolves the SAME launch plan before it reads the Cookie and records the transport and the executable identity as enums and digests; it stays zero-action |
| `scripts/stage_b_b5_3/lib/action_ledger.mjs` | the ledger records `browserLaunchAttempt` as its own event, with the `browser_launch_attempted` stage |
| `scripts/stage_b_b5_3/lib/stable_failure_codes.mjs` | the browser-plane codes join the publishable vocabulary |
| `scripts/stage_b_b5_3/lib/audit_finalizer.mjs` | the browser-plane identity is a durable receipt field |
| `scripts/stage_b_b5_3/lib/owned_session.mjs` | the production owned-Chrome startup helpers are re-exported (a narrow extension: the harness reuses the supported pattern instead of forking a second CDP or cleanup owner) |
| `apps/chrome-extension/e2e/lib/v3WpBVisibleSession/realAdapters.mjs` | a narrow extension: `inspectBrowserMuteFact()` returns the BOOLEAN live facts of the owned Windows Chrome tree (never a command line) |
| `scripts/stage_b_b5_3/test/runner_static_check.node-test.mjs` | the "the persistent Chrome context is awaited" case now asserts the OWNED launch (and that a windows executable is never launched through `launchPersistentContext`) |

## 3. The other repository state

The working tree was dirty before this batch and it is dirty now. The
modifications of the concurrent sessions (the Runtime modules, the extension
sources, the built bundle and the historical evidence) were NOT touched by
this batch. The repository was not committed, pushed, reset, cleaned, checked
out or reverted.
