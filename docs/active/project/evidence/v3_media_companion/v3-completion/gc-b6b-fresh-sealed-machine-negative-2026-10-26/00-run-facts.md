# GC-B6B Fresh Sealed Six-Source Candidate — Run Facts

Run: `gc-b6b-20261026T125627Z`
Coordinate: V3 / V3-5.10 / Stage B / B-6 / GC-B6J CODEX CORRECTIVE PASS.
Machine gate: **NEGATIVE** (`0 complete / 0 limited / 1 blocked / 1 failed`, four
sources never attempted).

## 1. The authorization

The user gave a new run-specific explicit authorization on 2026-10-26 for:
the Cookie input (the ONE authorized Cookie fallback that the product owner
declares and the run resolved through the explicit environment), an owned
visible `--mute-audio` Chrome, the isolated Runtime, the media downloads,
SenseVoice ASR, the frame/OCR/vision and comprehension Provider calls, for
exactly the six frozen primary sources, once each, in registry order, with no
retry, reserve, substitution or history reuse, and with the owned cleanup.

- authorization id: `authorization-gc-b6b-20261026T125627Z`
- authorization digest: `0efd9588e3a35aa5fa9ce2ed7a06e5ec22fa050dad06cc7f2ca1d8a960a1e632`
- grants issued: 6 (one per frozen primary source)
- the authorization was CONSUMED exactly once, before the first external action
- entry: `node scripts/stage_b_b5_3/prepare_candidate.mjs` only. The sequencer
  and the source runners were NEVER invoked directly: the sequencer was
  launched FROM the sealed snapshot by the preparation entrypoint.

## 2. The fresh roots

| Root | Value |
|---|---|
| run id | `gc-b6b-20261026T125627Z` |
| private root | an owned repository-external mode-0700 root |
| evidence root | an owned repository-external mode-0700 root |
| stage root | an owned repository-external mode-0700 root |
| preflight root | an owned repository-external mode-0700 root |

No root of the previous (spent) candidate was reused, and no historical row,
receipt, bundle, projection or review artifact entered this run.

## 3. The preconditions (before any external action)

| Check | Result | Exit |
|---|---:|---:|
| `python3 scripts/verify_v3_execution_control.py` | `V3 execution control OK: 13 roadmap items, current=Stage B/B-6 semantic review` | 0 |
| `node scripts/stage_b_b5_3/test/run_offline_suite.mjs` | 708 passed, 0 failed, `OFFLINE SUITE PASSED` | 0 |
| `node scripts/stage_b_b5_3/production_preflight.mjs --evidence-root=<fresh 0700 root>` | 35/35 checks, 0 failed, every external counter 0 | 0 |

The production preflight recorded the safe dependency identities of the
managed tools, the ASR root, the vision Provider source database and the
extension build root, and it verified the authorized Cookie file (readable,
the required names present) and the single selected and verified Provider
metadata.

## 4. The candidate preparation

```text
prepared: true
fileCount: 501
toolIdentities: node v22.22.1, python 3.12.3, playwright 1.60.0,
  extensionDependencyTreeSha256 f7ae8e84… (169 files),
  runtimeDependencyTreeSha256 f05b60c3… (8166 files)
dependencyIdentities: managedTools / asrRoot / visionProviderSourceDb /
  extensionRoot — all present
dependencyPreflight: ok
```

The prepared-object parity against the CHILD-effective dependency resolution
was green before the launch, and the sequencer's own pre-authorization
dependency check was green (`dependencies: {ok: true, codes: []}`).

## 5. The six machine rows

| Order | BVID | Attempted | Disposition | Terminal code | Note |
|---|---|---|---|---|---|
| 1 | `BV11t8w6oEtP` | yes | `blocked` | `B6_STAGE_A_AUTHORITY_TIMEOUT` | the owned Chrome started, the Runtime started, the Provider metadata resolved, the Cookie was injected, and the authority row never appeared within the frozen 5-minute authority budget (`enable_state=failed; permission_state=denied`) |
| 2 | `BV1QcYx6VEAj` | yes | `failed` | `B6_DEPENDENCY_INPUT_DRIFTED` | the identity-level dependency parity refused the source BEFORE the grant, the Cookie read and Chrome |
| 3 | `BV1v58B6GEan` | no | not attempted | — | the sequencer stopped after order 2 |
| 4 | `BV1M5tJ6kEvw` | no | not attempted | — | the sequencer stopped after order 2 |
| 5 | `BV1HTbi6LERi` | no | not attempted | — | the sequencer stopped after order 2 |
| 6 | `BV1qM9fB8Eb2` | no | not attempted | — | the sequencer stopped after order 2 |

The aggregate verdict is negative: `AGG_FAILED_SOURCE` and
`AGG_INCOMPLETE_ATTEMPT_SET`.

## 6. The action ledger

```text
sourceAttempt 1 / chromeLaunch 1 / visibleWindow 1 / runtimeStart 1
cookieInjection 28 / focusEvent 1
runtimeSynthesize 0 / providerCall 0 / download 0 / import 0
mediaTask 0 / audioOutput 0 / tabCaptureAction 0 / sourceCompletion 0
```

The ledger is intact (0 malformed lines, 6 events, one candidate run id).

## 7. The exact stop reason

The machine gate is non-positive, so the candidate stopped immediately. No
blind projection, no review row, no score and no sentinel receipt were
created, and the sequencer's own stop reason was:

```text
BVID 2/BV1QcYx6VEAj: chrome_launch.log present but --mute-audio not asserted
```

which is the sequencer's pre-existing guard reacting to a source that was
refused BEFORE its Chrome launch (its `chrome_launch.log` records that no
Chrome was started). The four remaining sources were therefore never
attempted.

## 8. The deterministic public machine evidence

NOT PUBLISHED. The sealed publisher was run against this run's evidence and
it REFUSED (exit 1) and wrote nothing:

```text
The generated public package is invalid: PUBLIC_EVIDENCE_SCHEMA_INVALID
```

The cause is exact and structural: the attempt set is incomplete. The
publisher rebuilds the six machine rows from the raw receipts, and the four
never-attempted sources have no receipt, so their upload-counter block is
absent and the strict row schema refuses the package. The publisher is
fail-closed on an incomplete attempt set and this run does not bypass it.

## 9. The two findings of this run

1. **The dependency parity fix works.** The exact blocker of the spent
   GC-B6B run is cleared: the vision Provider metadata resolved inside the
   snapshot child, the isolated Runtime STARTED (`runtimeStart 1`, the spent
   run had 0) and the Cookie was injected. The child consumed the same
   product dependencies as the preflight.
2. **The managed-tools dependency identity is not stable during a run.** The
   product's dependency manager touches the managed tools while the Runtime
   starts, so the metadata identity of that tree changed between the
   preparation and source 2. The identity-level parity then reported a FALSE
   drift and refused source 2 before its grant. The dependency seal must
   distinguish a routine product-managed update from a real substitution of
   the executed dependency.

Both findings are reported to the Codex checkpoint; neither is repaired in
this run, because the run is a candidate and not a corrective.
