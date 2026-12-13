# V3 Formal Stage-B B6 Candidate — Next Workcard (non-activating)

- Date: 2026-12-13
- Status: PREPARED ONLY. Not READY. Not admitted. Not activated. No budget, quota, Provider request, cookie, browser, media or run identity was created or consumed to produce this document.
- Scope of this file: an executable workcard for the NEXT fresh Stage-B B6 candidate. It changes no authority and starts nothing.
- Real operator for every step below: Codex. This document was authored offline as a preparation artifact.

---

## 0. Non-activation guarantee

This workcard authorizes nothing. It does not create an admission, does not debit any allowance, does not open a run identity, does not execute a preflight, a candidate prepare, a machine run, a blind review, the sentinel or B7, and does not read credentials, private or disposed roots. Every "Step" is work for a later, separately admitted run.

No `READY`, no Stage-B PASS, no B6 PASS, no B7 PASS and no Stage-C PASS is claimed here. Historical machine and semantic results do not endorse the current tree.

## 1. Exact authority and sanitized effect caps

Standing user authority (does not open a gate):
`docs/active/project/design/v3-standing-acceptance-authorization-2026-12-13.json`
sha256 `73d6467d43326d4f6269b3d8f037bbbb0fe6a450ca0edef9dcfcb6f7b15d503c`

The dynamic permission source is `v3-execution-control.json`. The Stage Packet projects that active decision. Neither this card nor the standing record is execution admission.

Relevant fields, verbatim:

- `validationPackages.formalV3.packages` = `["Stage-B-B6-B7", "Stage-C", "Stage-D", "Stage-E-H01-H10", "V3-6", "V3-7"]`
- `formalV3.maximumInitialStartsPerPackage` = 1
- `formalV3.maximumCorrectedFreshStartsPerPackage` = 1
- `formalV3.correctedFreshStartRequiresObservedCauseFixAndIndependentReview` = true
- `formalV3.applyStricterFrozenPerPackageLimits` = true
- `activatesAnyOperation` = false, `realOperator` = `Codex`
- `terminatesOnUserRevocation` = true, `terminatesOnFormalAcceptanceMaterialsReady` = true
- `debitPolicy`: reserve the corresponding aggregate package and effect-specific allowances in durable receipts; never refund a spent or partial reservation; no identical failing rerun; no substitutions; no reserve sources. The record enables no gate and resets no historical debit.

Effect caps for package `Stage-B-B6-B7` only (sanitized: no credential, file identity, cookie path or secret appears here):

- One fresh candidate machine run over the frozen six-source denominator. That single run consumes the package's one initial start; a partial run does not refund it.
- One additional corrected fresh start, allowed only after an observed cause fix plus an independent review receipt.
- Frozen stricter per-package limits (from `stage-control.json` `externalActionBudget`, which is labelled historical/inactive and is used here only because `applyStricterFrozenPerPackageLimits` is true): `primarySources` 6, `retries` 0, `reserveSources` 0, `substitutions` 0, `historyReuse` 0, `chromeOwnership` `owned_muted_only`, `providerPolicy` `one_locked_provider_per_task`.
- The sibling packages `order6TransportDiagnostic` and `dualHumanPreview` in the same authorization file are separate packages with their own starts. They must not be run, referenced or debited as part of the B6 package.
- `stage-control.json` `externalActionBudget` is **not** itself an admission for this package.

## 2. Frozen denominator and registry (no substitution)

- Registry file: `docs/active/project/evidence/v3_media_companion/v3-completion/gc-b5r-source-set-rebaseline-2026-10-24/02-stage-b-six-video-registry-v2.json`
- `ACTIVE_REGISTRY_SHA256` = `9c2da2f4c4c16fc94e1e0d7dfc9362ab1177d2db53f63d4af5a81a44795c9454` (verified GREEN against the registry file during this offline workstream).
- Denominator, registry order to bvid: 1 `BV11t8w6oEtP`, 2 `BV1QcYx6VEAj`, 3 `BV1v58B6GEan`, 4 `BV1M5tJ6kEvw`, 5 `BV1HTbi6LERi`, 6 `BV1qM9fB8Eb2`.
- The 4 `RESERVE_SOURCES` are forbidden at runtime.
- Digest-as-refusal: if the live digest of a source does not match its frozen reference, that row is REFUSED. It is never re-pointed to a substitute.
- No cross-run artifact reuse: nothing from the 2026-11-03 / 11-06 / 11-08 / 11-09 candidate runs or from any disposed root may serve as this run's evidence.

## 3. Final byte closure — the real source-freeze authority

Single closure owner: `scripts/stage_b_b5_3/lib/execution_closure.mjs`

- Schema: `v3-5.10-b6-execution-closure/v2`
- Roots (7): `runtime`, `extensionSource`, `extensionEntrypoints`, `extensionPublic`, `extensionBuild`, `extensionSessionLib`, `harness`
- Declared entry kinds: `contract` / `config` / `harness`. Every declared contract file must be represented EXACTLY ONCE, with a 64-hex sha256 and a positive byteCount.
- Tool identity keys (8, none may be absent): `node`, `python`, `platform`, `playwright`, `extensionDependencyTreeSha256`, `extensionDependencyCount`, `runtimeDependencyTreeSha256`, `runtimeDependencyCount`.
- Entry points: `buildExecutionClosureManifest({repoRoot, runId, includeNodeRows})` then `executionClosureManifestDefects(manifest)` then `verifyExecutionClosure({manifest, repoRoot})`. Profiles: `legacy` (default) and `nodeRows`; record which profile the candidate used.

**Step 1 (offline, no run identity).**

1. Build the manifest over the CURRENT tree.
2. `executionClosureManifestDefects(manifest)` must be empty. Each of these codes is fatal: `EXECUTION_CLOSURE_SCHEMA_INVALID`, `EXECUTION_CLOSURE_DECLARATION_INVALID`, `EXECUTION_CLOSURE_ROOT_MISSING`, `EXECUTION_CLOSURE_UNRESOLVED_IMPORT`, `EXECUTION_CLOSURE_SYMLINK`, `EXECUTION_CLOSURE_PATH_OUTSIDE`, `EXECUTION_CLOSURE_CONTRACT_UNREPRESENTED`, `EXECUTION_CLOSURE_TOOL_IDENTITY_MISSING`, `EXECUTION_CLOSURE_TOOL_IDENTITY_DRIFT`.
3. `verifyExecutionClosure` must report no mismatch between the manifest and the tree at verify time.
4. Record the fresh run-bound closure file count. The earlier 819-file structural check predates the correction; the newer unbound builder/verifier check in Section 7 is useful for comparison, not admission.
5. Independent review of the manifest plus the zero-defect report BEFORE any candidate starts.

**Versus the previous lock.**

- Previous lock: `gc-b6b-20261109T130305Z` `01-candidate-lock.json`, 68 harness digests.
- Current state: 23 of those 68 differ from the current tree; 0 are missing.
- The previous lock therefore MUST NOT be reused as the current freeze. Review the changed bytes as a successor with their actual owners; an unexplained or unapproved change prevents freezing that candidate. Do not revert shared work to satisfy an old pin.

**Versus the dirty tree.**

- The tree is dirty (101 modified files under `scripts/stage_b_b5_3/` alone). Do not freeze the whole dirty tree, and do not derive membership from `git status`.
- Membership is decided by the closure owner (7 roots plus the declared contract/config/harness entries). Every dirty path inside a closure root must be classified explicitly as: in-scope and byte-unchanged / in-scope and changed (successor admission plus independent review required) / out-of-scope.
- A path that is in scope and still being edited is a hard stop (`authority_or_source_drift`).

## 4. Producer entry and preflight effects — "prepare-only" is NOT offline

- Workpack `GC-B6B` entry (stage-control.json): `scripts/stage_b_b5_3/prepare_candidate.mjs`
- Workpack class: `visible_private_external`, not `offline_repository`. Consequence: the prepare step itself binds the real environment and is admission-bearing.
- Preflight: `scripts/stage_b_b5_3/production_preflight.mjs` — roughly 40 recorded checks grouped as `registry.*`, `dependencies.*`, `metadata.*`, `chrome.*`, `cookie.*`, `runtime.*`, `provider.*`, `budget.*`, `cleanup.*`; `PER_SOURCE_DEADLINE_MS` = 20 min; `SIX_SOURCE_DEADLINE_MS` = 120 min; `FREE_DISK_MIN_BYTES` = 4 GiB; `FREE_MEMORY_MIN_BYTES` = 512 MiB. The six-source path is the default; the reduced scope is reachable only via `--preview-cookie-facts=1` and is NOT a candidate.
- Therefore prepare does not equal offline: it binds the live cookie/provider/runtime/chrome environment, binds the USER-designated cookie file identity, and writes the candidate lock and snapshot. It requires a fresh run identity, a fresh dispatch record, a debit of the package's single initial start, and a source freeze (Section 3) that is already independently reviewed.
- Order of operations: closure + independent review (Step 1) -> L0/L1 (Step 2) -> admission and debit (Step 3) -> preflight + prepare (Step 4) -> machine run (Step 5) -> blind review and sentinel (Step 6) -> B7 (Step 7).

## 5. Select L0/L1 for the new candidate and record the exit oracle

The nine rows below are a historical inventory from `225-consolidated-impacted-validation-matrix.json`, not the new candidate's mandatory test list. Its old authorization, 223 freeze, executable paths and private roots must not be reused. The verifier and reviewer must bind a selected subset to the new candidate's active requirements and actual source/config/dependency delta before running.

| id | runner | deadline | environmentKind |
| --- | --- | --- | --- |
| `readiness_node_carrier_probe` | node `stageb_node_probe.mjs` | 180 s | `isolated_ordinary` |
| `runtime_affected` | pytest, 9 runtime modules | 3600 s | `isolated_ordinary` |
| `stageB_affected_ordinary` | `node --test`, 10 stage-B node-test files | 3600 s | `isolated_ordinary` |
| `extension_node_cleanup` | `node --test` `v3WpBVisibleSession.node-test.mjs` | 1200 s | `isolated_ordinary` |
| `frontend_affected_and_corrected_runner` | vitest `MediaJumpbackController.test.ts` + `validate-v2-external-brain-productization-report.test.mjs` | 1200 s | `isolated_ordinary` |
| `other_python_repository` | pytest, 6 repository script modules | 1200 s | `isolated_ordinary` |
| `other_python_runtime` | pytest, 8 Runtime-internal modules | 1200 s | `isolated_ordinary` |
| `real_runtime_preflight_assets` | `node --test` `b6lr8_runtime_environment.node-test.mjs` | 1200 s | `guarded_current_readiness` |
| `wsl_acl_host_lane` | `node --test` `b6lr6_wsl_acl_bridge.node-test.mjs` | 180 s | `isolated_ordinary_with_explicit_local_windows_bridge` |

For today's candidate, record the exact selected argv, cwd, clean environment, deadline and current run-owned root before execution. Do not invoke a command lifted from the historical matrix unchanged.

**Exit oracle for the set:**

- Every required selected row needs observed exit 0 within its deadline. A non-zero exit or timeout is not green. Record any skip as NOT_RUN and do not rerun unchanged failures.
- An earlier S5 result may be reused only if it satisfies the new admission's required scenario and exact evidence bindings; otherwise requalify only the relevant readiness cases under a current offline scope. Do not re-run S5 merely because it appeared in this historical matrix.
- Unchanged evidence may be reused only with an explicit unchanged source/config/dependency/transitive-consumer binding (225 `reuse.unchangedFullEvidence`): the build of 99 files from 214 may be reused only if all bound frontend production and artifact bytes still match; `legacyPx6AndC7` is an explicit independent scoped NA, not a PASS and not a release waiver.
- The original full 212 stays negative. These rows are an impacted requalification with explicit reuse; they are never summed into a new "full run" claim. Independent final adjudication is required.
- `wsl_acl_host_lane` is conditional: it needs an explicitly bound normal Windows OS bridge environment, currently missing from PATH. Without it, record NOT_RUN / prerequisite-missing. A mocked real-host PASS is forbidden.
- One heavy lane only. Source writes are forbidden inside this matrix.

**Step 2 (offline, one heavy lane).** Run the selected L0/L1 cases after the source freeze. Prioritize closure, registry, accounting, product/worker lifecycle and cleanup actually touched. Preserve mandatory qualification or contract checks; retain failures and UNKNOWN without starting a full-suite rerun for an isolated defect.

## 6. Nominal machine -> blind -> sentinel -> B7 boundaries

Four separate authorities. None may be skipped, merged or inferred.

**Stage 1 — MACHINE** (workpack `GC-B6B`, owner Codex verification operator)

- Oracle: six fresh registry-bound machine rows, artifact and bundle integrity, exact action ledger, zero forbidden uploads, zero owned leaks.
- `branchPolicy.machineNegative`: `reviewAllowed` = false, `requiredExit` = `GC-B6B MACHINE NEGATIVE AWAITING CODEX DECISION`. A machine negative stops here; no blind review is attempted.
- Machine positive is necessary but NOT sufficient. The 2026-11-03 run `gc-b6b-fresh-sealed-gc-b6b-20261103T173353Z` was `machineGatePositive` = true with 6/0/0/0 counts and `reviewAuthorized` = true, yet its completed blind review returned a semantic NO-GO.

**Stage 2 — BLIND** (workpack `B6-HOST-REVIEW`, owner `independent_host_evaluator`, class `independent_review`)

- Preconditions: machine positive AND an intact independent-review boundary (the reviewer did not participate in the machine run).
- Oracle: six exact review rows, four axes each at least 4, zero critical error, and a stable order-3 two-session sentinel.
- Frozen protocol bytes, re-verified against the current tree before the review and never edited: rubric v1, byteCount 3838, sha256 `60a32cd9a9334a702a6b588ae864194426c82c7130d43cd2f979748e1255f5de`; prompt v1, byteCount 5353, sha256 `6c1f53f2aab1981937aa0f97f8c95a9102ed0ff763e30212bc65ae89826e87d2`.
- `reviewOrder` = 5, 3, 6, 2, 1, 4. Output = 6 review rows + 2 sentinel receipts.

**Stage 3 — SENTINEL** (part of `B6-HOST-REVIEW`, not a separate pass)

- Two independent sessions on registry order 3, at review positions 2 and 1; the two outcomes must be identical and stable.
- The 2026-11-03 semantic NO-GO was exactly `reviewFailures` = [`B6_AXIS_BELOW_MINIMUM`, `B6_AXIS_BELOW_MINIMUM`, `B6_CRITICAL_ERROR`, `B6_SENTINEL_REVERSED`]. These four codes are the real semantic gate and will recur if the underlying capture/semantic defects are unfixed. A sentinel divergence is a blind-stage negative and is never adjudicated around.

**Stage 4 — B7** (workpack `B7`, owner `independent_codex_reviewer`, class `independent_review`)

- Oracle: independent recomputation of denominator, route, bytes, upload, review, sentinel and cleanup, with Fatal = 0 and Major = 0.
- B7 recomputes; it does not re-run the machine or the review. It is not admitted before Stages 1-3 are complete.

`hardStops` (any one ends the package): `authority_or_source_drift`, `fatal_or_major`, `public_contract_or_security_change`, `cleanup_or_owned_process_failure`, `machine_negative_before_review`, `independent_review_boundary`, `stage_boundary`.

## 7. Missing admission evidence (does not exist yet)

Unbound read-only closure check after the reviewed Runtime claim fix (2026-12-13): default legacy profile, 819 files, file-list SHA-256 `87a8831bc3bd1b6a78e663e68329b804d39c23ca28a9983d70f3ea0f36d7435e`; all eight tool identity values present; zero drift, missing, extra or unresolved files and zero verifier codes. The command exited 0. It used the actual closure builder and verifier in memory, with no prepare, preflight, candidate root, run ID or authorization debit. This narrows the remaining freeze risk but is not a reviewed run-bound freeze or S5 evidence.

1. A fresh source freeze bound to the NEW closure manifest. The current `sourceFreeze` pin is 223 (sha256 `79ce474b…`), bound to the 2026-11-24 S5 qualification; it does not cover today's tree.
2. A fresh, non-historical `externalActionBudget` record bound to the standing `formalV3` debit for package `Stage-B-B6-B7`.
3. A fresh run identity plus dispatch admission record for the single initial start, with the debit reserved in a durable receipt BEFORE dispatch.
4. An independent review receipt of the fresh closure manifest and zero-defect report, obtained before the candidate starts rather than after.
5. A reviewed successor disposition for the 23 drifted historical digests; do not revert shared work to match the 20261109T130305Z lock or reuse that lock as-is.
6. Bind the current closure, including the corrected supervisor, to the actual run and independently review the selected profile and bytes. The unbound read-only check above cannot serve as that admission record.
7. Credential custody: the USER-designated Bilibili cookie file identity must be bound exactly at run time. No credential identity is recorded in this workcard, and no credential was read.
8. Cleanup/custody state for the earlier candidate runs is not provable from public evidence and stays UNKNOWN (Section 8).

## 8. Custody disposition, UNKNOWN handling, reserved output

- Disposed private data, roots, grants, authorizations and identities are never re-read, re-opened, restored, or lease-reset. The V99 and V98 closeouts already closed owned staging and credential custody; those roots are terminal.
- The earlier candidate runs' cleanup state is NOT provable from public evidence: the retention deadline `2026-11-18T08:09:59.689Z` has passed, `completeCleanupProven` = false, `latchedOwnedLeakSightings` = 1, and the unobserved temporary roots are UNKNOWN. These are recorded as UNKNOWN. Do not assert "clean", and do not re-inspect the disposed roots to change the answer.
- A new run's owned root is created fresh, inside the operator's own custody, and disposed with its own receipt. The old UNKNOWN state is inherited as a standing negative fact and is not cleared by the new run.
- Reserved output (names reserved now; nothing is created or written by this workcard):
  - runRoot: one fresh owned run root, one run id, one start.
  - evidenceRoot: `docs/active/project/evidence/v3_media_companion/v3-completion/<new-run-id>/` (naming reserved only).
  - receipts to be filled by the future run: closure manifest + zero-defect report; candidate lock; six-source preflight report; machine gate decision; blind review bundle (6 rows); sentinel receipts (2); B7 recomputation (Fatal/Major counts); cleanup receipt; debit receipt.
- These slots hold no pre-written content: no fabricated machine rows, no fabricated review rows, no sentinel receipts, no PASS counts. Until the run happens they are empty.

## 9. S5 and non-green relevance

- What S5 is: the operator-isolation qualification (guard `sitecustomize.py` plus carrier `isolated_entry.py` in a private wrapper root). Whole-file qualified 2026-11-24: `directDriverExit` 0, passed 19 / failed 0 / skipped 0, steps guard-probe / asset-prepare / s5-whole-file / asset-verify all exit 0, `ownedLeaks` empty, source before/after 2085 files plus 6 tools all matched. Record: `docs/active/project/design/gc-stage-c-visual-workspace/226-actual-current-s5-qualification-results.json`.
- Control flags (`v3-execution-control.json`): `realS5Required` = true; `offS5SkipNotPass` = true; `skipIsS5Pass` = false; `skipReason` = `off-domainS5_not_readiness_pass`; `actualS5Cases` = 3; `S5_readiness_not_activated_off_mode` = 1. A skip is NOT a pass.
- The three required S5 cases: (1) normal readiness through the actual pinned carrier/guard and real dependency/model inspection; (2) controlled stop on the same task/event/owners; (3) early child exit settles the actual birth waiter.
- Binding limit: the 2026-11-24 S5 result is bound to sourceFreeze 223 and consumed authorization 213. If the current admission requires S5, either prove the exact current binding or register a fresh offline readiness setup with lawful assets, the unchanged reviewed carrier/guard, the final source freeze and fresh owned roots. This card does not carry that scoped registration.
- Non-green relevance: the supplemental S5 run had three non-green items with unknown causes. All three cases call the same readiness composition, which first requires the exact owned asset root and reviewed Node carrier binding; a bare test invocation does not establish that setup. Without its actual failure details, do not assign this as the cause. The run supplies no current S5 qualification and no evidence of a content quality or sentinel failure. Do not repeat the unqualified invocation.
- Also standing: the original full 212 is negative and `legacyPx6AndC7` is a scoped NA, not a waiver.

## 10. What this workcard does not do

- Creates no admission, spends no initial start, opens no run identity, debits no allowance.
- Runs no preflight, prepare, machine candidate, blind review, sentinel or B7.
- Reads no credential, no private or disposed root; installs, cookies, Provider, browser and download nothing.
- Runs no test suite. Every test reference above is the frozen argv recorded in the 225 matrix, quoted for the future operator.
- Claims no READY, no Stage-B / B6 / B7 PASS, no Stage-C PASS.
- Performs no git staging and no edit outside this file.

