# GC-B6L-R Risks And The Next Decision

Batch: `GC-B6L-R OFFLINE CORRECTIVE`
Date: 2026-10-31

## 1. The final state

```text
GC-B6L-R OFFLINE CORRECTIVE AWAITING CODEX CHECKPOINT
```

It is an OFFLINE acceptance-harness workpack. It authorizes nothing: no
Chrome, no Cookie, no Runtime media task, no Provider, no download, no real
BVID, no blind review, no sentinel and no authorization. The consumed
GC-B6B authorization remains consumed.

## 2. The remaining risks

| Id | Risk | Severity | Note |
|---|---|---|---|
| R1 | The Windows ACL is the ENFORCEMENT wherever the filesystem cannot carry a restrictive WSL mode | MEDIUM | A WSL-mounted Windows drive cannot hold a POSIX mode: the effective mode is world-readable by construction. The scratch therefore SETS and VERIFIES the Windows ACL (the current user and SYSTEM only) and RECORDS the enforcement kind. The ACL operations are injected in the offline cases, so the Windows host is never modified by the tests. |
| R2 | The browser scratch lives on a Windows drive, outside the repository | MEDIUM | It is a deliberate, run-bound, non-evidence directory. It may hold Cookie state, so a cleanup failure is TERMINAL and is retained in the cleanup evidence. The scratch root is derived from the configured executable's drive and may be overridden by `NAVIA_B6_BROWSER_SCRATCH_ROOT`. |
| R3 | The production owner now tags its own failures with a stage | LOW | The extension is ADDITIVE: the messages and the state machine of `v3WpBVisibleSession/chrome.mjs` are unchanged, and the tag lets a consumer map a stage to a stable code without parsing an English message. |
| R4 | The TEST-ONLY adapter seam is a new hook in the runner | LOW | It is OFF unless `NAVIA_B5_TEST_BROWSER_ADAPTERS` names a module, and it exists so the offline suite can drive the PRODUCTION composition with only the OS/CDP boundary doubled. |
| R5 | The ledger writer schema moved to `v2` | LOW | The reader accepts the historical `v1` records without reinterpreting them, the public payload schema is unchanged, and an unknown or malformed record stays refused. The candidate and stage totals project exactly. |
| R6 | The Linux transport keeps its WSL-native scratch | LOW | The Windows-local scratch is required by the CDP transport only. The Linux path is unchanged and it never falls back from a configured executable. |
| R7 | The Stage B tree is largely UNTRACKED in git | MEDIUM | The changed-file inventory of this batch is this document; the git diff mixes it with the uncommitted Stage B work of the earlier batches. |
| R8 | A concurrent session is modifying the Runtime modules and the relay sources | MEDIUM | Their modifications are NOT this batch's and were not touched. The relay scope digests are byte-identical to the GC-B6B proof and the relay gate is green inside the offline suite. |

## 3. What this package established

- The Windows browser transport is DELEGATED to the production owner: the
  duplicate CDP state machine is gone, the dynamic endpoint is learned from
  the owned profile's DevToolsActivePort receipt, and the fixed-port polling
  can never receive port zero.
- The runner drives the NATIVE Playwright context while the extension
  verification drives the CONTROL wrapper; the exact shapes are asserted
  before anything uses them and the two may never be exchanged.
- The product dependency inputs of a candidate live under ONE official
  Windows-local, ACL-restricted, run-bound browser scratch that the
  preparation creates and the preflight and the child both bind. A missing,
  stale, reused or drifted binding fails closed.
- The browser state is an explicit PHASE machine: every failure transition
  maps directly to an allowlisted `B6_BROWSER_*` code, and no raw stderr,
  path, command line or database name ever reaches a receipt or a public
  payload.
- The ledger's writer schema is explicit, the historical records stay
  readable, and the attempt, established and window totals project exactly.

## 4. The decisions Codex must take

1. **The checkpoint of this implementation.** Nothing else is authorized
   until the checkpoint closes.
2. **The scratch placement of the next candidate.** The browser scratch needs
   a Windows-local root with a declared privacy posture; the operator may
   point `NAVIA_B6_BROWSER_SCRATCH_ROOT` at a dedicated directory.
3. **A fresh six-source candidate.** It requires a new explicit user
   authorization and new run, authorization, stage, private and evidence
   roots, and entry only through `prepare_candidate.mjs`.

## 5. What was NOT done

- No Chrome launch, no visible window, no Cookie read or injection, no
  Runtime media task, no Provider call, no download, no import, no real
  BVID, no blind review, no sentinel and no authorization consumption or
  creation.
- No public API, V2.1 schema, quality threshold, request cap, registry,
  denominator, Provider policy, review protocol, aggregate threshold,
  historical evidence or relay freeze change.
- The spent GC-B6B candidate was neither rerun nor amended, and no
  historical evidence package was edited.
- The repository was not committed, pushed, reset, cleaned, checked out or
  reverted.
