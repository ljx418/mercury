# GC-B6L Risks And The Next Decision

Batch: `GC-B6L OFFLINE CORRECTIVE`
Date: 2026-10-31

## 1. The final state

```text
GC-B6L OFFLINE CORRECTIVE AWAITING CODEX CHECKPOINT
```

It is an OFFLINE acceptance-harness workpack. It authorizes nothing: no
visible Chrome, no Cookie read or injection, no Runtime media task, no
Provider call, no download, no real BVID, no blind review, no sentinel and
no authorization consumption or creation. A further six-source candidate
requires a NEW explicit user authorization; the 2026-10-31 authorization is
spent and is not restored by this package.

## 2. The remaining risks

| Id | Risk | Severity | Note |
|---|---|---|---|
| R1 | The Windows CDP transport needs a WINDOWS-VISIBLE browser scratch | HIGH | The plan converts the owned profile and extension paths with the production `toWindowsPath` and refuses a path that does not resolve to a LOCAL drive path. A WSL-native directory (the temporary-directory root) converts to a UNC path and is therefore refused with `B6_BROWSER_PATH_CONVERSION_FAILED` — BEFORE the grant, the Cookie and Chrome. The candidate's private root lives in the temporary directory (it must, for mode 0700), so the next candidate must place the browser profile and the extension fixture on a WSL-mounted Windows root. That placement, and the privacy posture of a Windows-mounted profile, is the next gate's decision. |
| R2 | The launch-plan owner resolves the executable but does not launch it | MEDIUM | The plan is a pure resolution and the launch is an explicit call. The runner and the preflight therefore agree by construction, and the test proves that a divergence in the environment produces a different plan. |
| R3 | The identity-level dependency parity can still read a routine product update as a substitution | MEDIUM | The GC-B6K correction bounds the managed-tools identity to the active manifest and its content-addressed executable. A real executable replacement stays fatal. |
| R4 | The browser-plane codes extend the harness vocabulary | LOW | They are acceptance-harness codes, published by their own owner. The product's `V3510B` / `V352` inventory is unchanged, and no product code was added, removed or renamed. |
| R5 | The live Windows argv facts need a Windows-side query | LOW | `inspectBrowserMuteFact()` is marker-scoped and returns BOOLEANS and a count. The command line itself never leaves the Windows host and never reaches a receipt or a public payload. An unrelated Chrome process is neither counted nor inspected. |
| R6 | The Stage B tree is largely UNTRACKED in git | MEDIUM | The changed-file inventory of this batch is this document; the git diff mixes it with the uncommitted Stage B work of the earlier batches. |
| R7 | A concurrent session is modifying the Runtime modules and the relay sources | MEDIUM | Their modifications are NOT this batch's and were not touched. The relay scope digests are byte-identical to the GC-B6B proof and the relay gate is green inside the offline suite. |

## 3. What this package established

- The browser transport is chosen ONCE, from explicit platform facts, by one
  owner that the runner and the production preflight both consume.
- A Windows `.exe` can no longer be handed to `launchPersistentContext` or to
  a remote-debugging pipe: it uses the supported owned spawn, a private CDP
  port, bounded endpoint polling, `connectOverCDP` and the browser-level
  `Extensions.loadUnpacked`.
- An unsupported transport, an unusable path representation, an absent
  adapter and a missing executable are refused BEFORE the authorization, the
  Cookie and Chrome, with their own stable codes.
- The ledger distinguishes the browser PROCESS LAUNCH ATTEMPT from the
  established browser and the visible window, so a failed attempt can never
  read as zero external actions, and a process that never became live is
  never a mute violation.
- A browser transport, startup or extension-load failure keeps its own
  allowlisted code and never carries a raw stderr, an absolute path or a
  Chrome command line.

## 4. The decisions Codex must take

1. **The checkpoint of this implementation.** Nothing else is authorized
   until the checkpoint closes.
2. **The Windows-visible browser scratch.** The next candidate needs the
   owned browser profile and the extension fixture on a WSL-mounted Windows
   root with a declared privacy posture, because the private root itself must
   stay in the temporary directory for mode 0700.
3. **A fresh six-source candidate.** It requires a new explicit user
   authorization and new run, authorization, stage, private and evidence
   roots, and entry only through `prepare_candidate.mjs`.

## 5. What was NOT done

- No Chrome launch, no visible window, no Cookie read or injection, no
  Runtime media task, no Provider call, no download, no import, no real
  BVID, no blind review, no sentinel and no authorization consumption or
  creation.
- No public API, V2.1 schema, quality threshold, eight-request budget,
  registry, denominator, Provider policy, review rubric or prompt, aggregate
  positivity rule or historical evidence change, and no self-refrozen relay
  or protocol hash.
- The spent GC-B6B candidate was neither rerun nor amended, and no
  historical evidence package was edited.
- The repository was not committed, pushed, reset, cleaned, checked out or
  reverted.
