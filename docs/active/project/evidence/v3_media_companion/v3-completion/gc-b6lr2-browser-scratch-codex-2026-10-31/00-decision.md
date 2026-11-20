# GC-B6L-R Codex Decision

## Verdict

`GC-B6L-R NO-GO / GC-B6L-R2 OFFLINE CORRECTIVE AWAITING CLAUDECODE`

GC-B6L-R correctly removed the duplicate Windows CDP state machine and restored
the native/control-context composition. It does not yet provide a six-source-safe
browser scratch authority. No visible run is authorized by this checkpoint.

## Blocking Findings

1. **Shared root is deleted by the first source.** Preparation creates one browser
   scratch root, injects it into all six children, and every runner deletes that
   same root in `finally`. Sources 2-6 therefore cannot consume the prepared
   binding after source 1 closes.
2. **The real ACL probe does not inspect the target.** PowerShell receives a WSL
   `/mnt/...` path instead of a Windows drive path. A read-only probe returned the
   principal `"null"`, so the current ACL result is a false fact.
3. **Child verification is weaker than preparation.** Preflight and runner verify
   path digest, existence and symlink state, but do not reverify ACL, reparse
   points, marker identity, ownership, exact directory shape or freshness.
4. **Scratch cleanup failure is not terminal.** Runner cleanup records a browser
   phase and cleanup text but does not force failed disposition, a stable failure
   code and non-zero exit. A successful source could retain Cookie-bearing state.
5. **The documented entrypoint cannot satisfy its own preflight.** Production
   preflight is run before `prepare_candidate.mjs`, while prepare is the component
   that creates and injects browser scratch. Prepare itself does not run production
   preflight after creating that authority.
6. **Ownership is not transactionally closed.** ACL/setup failures after `mkdir`,
   prepare-only exits, sequencer spawn failures and early exits can retain the
   batch root.
7. **Preflight validates a different fixture path.** It deletes the temporary
   extension fixture and then resolves the launch plan against its empty parent,
   rather than proving the actual fixture path consumed by launch composition.
8. **Preparation reads ambient process state.** Scratch creation uses `process.env`
   instead of the explicitly injected environment supplied to `prepareCandidate()`.
9. **The default base is too broad.** Falling back to a drive root such as `/mnt/c`
   is not an acceptable owner boundary for private browser state.

## Contract Decision

Public contract change: **none**. This is an internal acceptance-harness lifecycle
corrective. Product schemas, V2.1, quality thresholds, request budgets, registry,
review protocol and product FailureCode sets remain frozen.

## Authorization

The previous authorization was consumed by `gc-b6b-20261031T062602Z`. GC-B6L-R2
is offline-only and requires no visible authorization. Chrome, Cookie, Runtime,
Provider, media download, real BVID execution and independent review are forbidden.

