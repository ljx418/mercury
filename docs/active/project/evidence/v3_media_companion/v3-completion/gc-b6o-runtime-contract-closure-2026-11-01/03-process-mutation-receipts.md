# GC-B6O — process-level mutation receipts, zero-external-action receipt and cleanup audit

## Process-level mutation receipts

Every receipt below is produced by the focused matrix. Each mutation is
applied to a REAL owned input and each receipt names the REAL production
oracle that observed it. The receipts are re-derived by running the matrix:
they are not transcribed constants.

| # | Mutation (real input) | Production oracle | Observed result |
|---|---|---|---|
| M1 | the frozen schema is deleted from the SOURCE tree after the manifest was built | `verifyExecutionClosure` | `missing` carries the contract path; `EXECUTION_CLOSURE_FILE_MISSING` |
| M2 | a byte is appended to the frozen schema in the SOURCE tree after the manifest was built | `verifyExecutionClosure` | `drifted` carries the contract path; `EXECUTION_CLOSURE_FILE_DRIFT` |
| M3 | the declared schema in the SOURCE tree is replaced by a symbolic link | `buildExecutionClosureManifest` + `executionClosureManifestDefects` | `EXECUTION_CLOSURE_SYMLINK`; the manifest is refused |
| M4 | the frozen schema is deleted from the MATERIALIZED snapshot | `verifyExecutionSnapshot` | `contract.missing` carries the contract path; `EXECUTION_CLOSURE_FILE_MISSING` |
| M5 | a byte is appended to the frozen schema in the MATERIALIZED snapshot | `verifyExecutionSnapshot` | `contract.drifted` carries the contract path; `EXECUTION_CLOSURE_FILE_DRIFT` |
| M6 | the frozen schema is MOVED to another path inside the snapshot | `verifyExecutionSnapshot` | `contract.missing` AND `contract.extra`; `EXECUTION_CLOSURE_FILE_MISSING` + `EXECUTION_CLOSURE_SNAPSHOT_EXTRA_FILE` |
| M7 | the frozen schema in the snapshot is replaced by a symbolic link | `verifyExecutionSnapshot` | `EXECUTION_CLOSURE_SYMLINK` |
| M8 | an undeclared byte is added beside the declared contract in the snapshot | `verifyExecutionSnapshot` | `contract.extra`; `EXECUTION_CLOSURE_SNAPSHOT_EXTRA_FILE` |
| M9 | the manifest declarations lose, gain, duplicate, reorder, re-key, re-kind, escape the root or carry an extra key | `executionClosureDeclarationDefects` | `EXECUTION_CLOSURE_DECLARATION_INVALID` (or `EXECUTION_CLOSURE_PATH_OUTSIDE` for an outside path) |
| M10 | the manifest files lose, duplicate or unidentify the declared contract | `executionClosureManifestDefects` | `EXECUTION_CLOSURE_CONTRACT_UNREPRESENTED` |
| M11 | the frozen schema in the snapshot is replaced by MALFORMED JSON and the manifest digest follows the mutation | `probeSnapshotContract` + the real child | `B6_EXECUTION_CLOSURE_PROBE_INVALID` (the child's closed reason `schema_parse_failed`) |
| M12 | the frozen schema in the snapshot carries an UNSUPPORTED keyword and the manifest digest follows the mutation | `probeSnapshotContract` + the real child | `B6_EXECUTION_CLOSURE_PROBE_INVALID` (the child's closed reason `schema_keyword_unsupported`) |
| M13 | the frozen schema in the snapshot is deleted while the WORKTREE copy is present | `probeSnapshotContract` + the real child | `B6_EXECUTION_CLOSURE_SCHEMA_MISSING`: there is NO worktree fallback |
| M14 | the snapshot schema bytes differ from the manifest | `probeSnapshotContract` | `B6_EXECUTION_CLOSURE_SCHEMA_DRIFT` (refused before the child starts) |
| M15 | the probe child reports a timeout | `probeSnapshotContract` | `B6_EXECUTION_CLOSURE_PROBE_TIMEOUT` |
| M16 | the probe child reports a spawn error | `probeSnapshotContract` | `B6_EXECUTION_CLOSURE_PROBE_SPAWN_FAILED` |
| M17 | the probe child is signalled | `probeSnapshotContract` | `B6_EXECUTION_CLOSURE_PROBE_EXITED` |
| M18 | the probe child exits non-zero without a report | `probeSnapshotContract` | `B6_EXECUTION_CLOSURE_PROBE_INVALID` |
| M19 | the manifest handed to the probe does not carry the owner declarations | `probeSnapshotContract` | `B6_EXECUTION_CLOSURE_DECLARATION_INVALID` |
| M20 | the PROBE FAILS inside the official preparation flow | `runOfficialCandidateFlow` + `prepareCandidate` | the flow stops at the `prepare` step: no batch, no preflight, no sequencer, no stage ledger |
| M21 | the frozen schema in the snapshot drifts AFTER the source and is then restored | `verifyExecutionSnapshot`, `mergeMachineReceipt`, `evaluateAggregate` | the drift is detected; the restoration heals the bytes but NEVER the latched failure; the aggregate stays negative |
| M22 | the snapshot root is OMITTED, EMPTY or RELATIVE | `probeBoundary` | `B6_EXECUTION_CLOSURE_PROBE_ROOT_INVALID`; no child is started |
| M23 | the trusted repository root or the trusted private root is OMITTED | `probeBoundary` | `B6_EXECUTION_CLOSURE_PROBE_ROOT_INVALID`; no child is started |
| M24 | the snapshot root is the WORKING DIRECTORY, the WORKTREE or a CHILD of the worktree | `probeBoundary` | `B6_EXECUTION_CLOSURE_PROBE_BOUNDARY_INVALID`; no child is started |
| M25 | the snapshot root EQUALS the private root | `probeBoundary` | `B6_EXECUTION_CLOSURE_PROBE_BOUNDARY_INVALID`; no child is started |
| M26 | the snapshot root is an ALIAS of the worktree, the parent of the snapshot is an ALIAS into the worktree, or the private root itself is an ALIAS | `probeBoundary` (the canonical real-path comparison) | `B6_EXECUTION_CLOSURE_PROBE_BOUNDARY_INVALID`; no child is started |
| M27 | the snapshot root is OUTSIDE the prepared private root, or the private root is inside the repository | `probeBoundary` | `B6_EXECUTION_CLOSURE_PROBE_BOUNDARY_INVALID`; no child is started |
| M28 | an OWNED synthetic stage root of the pattern is created inside the temporary directory | the corrected ownership guard of `b6lr6` / `b6lr7` | the new root IS detected (R6.7 / R7.8) and it is removed exactly; a pre-existing, policy-governed root is never inspected |
| M29 | the contract probe of the candidate lock is NULL or MISSING | `validateCandidateLock` | `PUBLIC_EVIDENCE_CANDIDATE_LOCK_INVALID` |
| M30 | the contract probe of the candidate lock is false, not snapshot-native, keyword-less, non-zero or carries an extra key | `validateCandidateLock` | `PUBLIC_EVIDENCE_CANDIDATE_LOCK_INVALID` |
| M31 | the contract identity set of the candidate lock is EMPTY | `contractInputDefects` | `PUBLIC_EVIDENCE_CANDIDATE_LOCK_INVALID` |
| M32 | the frozen V2.1 identity is MISSING from the contract identity set | `contractInputDefects` | `PUBLIC_EVIDENCE_CANDIDATE_LOCK_INVALID` |
| M33 | the contract identity set carries an UNKNOWN key | `contractInputDefects` | `PUBLIC_EVIDENCE_CANDIDATE_LOCK_INVALID` |
| M34 | the contract identity set carries a DUPLICATE | `contractInputDefects` | `PUBLIC_EVIDENCE_CANDIDATE_LOCK_INVALID` |
| M35 | an identity carries a malformed digest, a zero byte count or an extra field | `contractInputDefects` | `PUBLIC_EVIDENCE_CANDIDATE_LOCK_INVALID` |
| M36 | the digest of a row contract identity differs from the digest of the candidate lock | `contractBindingDefects` | `PUBLIC_EVIDENCE_SCHEMA_INVALID` |
| M37 | the byte count of a row contract identity differs from the byte count of the candidate lock | `contractBindingDefects` | `PUBLIC_EVIDENCE_SCHEMA_INVALID` |
| M38 | a row SUBSTITUTES the frozen V2.1 identity with another contract | `contractBindingDefects` | `PUBLIC_EVIDENCE_SCHEMA_INVALID` |
| M39 | an ATTEMPTED row OMITS its contract identities | `validatePublicEvidence` | `PUBLIC_EVIDENCE_SCHEMA_INVALID` |
| M40 | a NOT-ATTEMPTED row keeps the null semantics | `validatePublicEvidence` | the package stays VALID (the null semantics are preserved) |

## Zero-external-action receipt

| Boundary | Count in the batch |
|---|---|
| candidate entrypoint invocations (`prepare_candidate.mjs`) | 0 |
| sequencer invocations | 0 |
| runner invocations (visible) | 0 |
| owned Chrome launches | 0 |
| visible windows | 0 |
| Runtime media tasks | 0 |
| downloads | 0 |
| imports | 0 |
| Cookie resolutions / reads / injections | 0 |
| Provider calls (speech recognition, image text, vision, comprehension) | 0 |
| real BVID executions | 0 |
| blind projections, review rows, semantic scores, sentinel receipts | 0 |
| authorizations created or consumed | 0 |
| stage grants written | 0 |

The only processes started by the batch are the offline test runners and the
offline probe children, which are local Node processes without a browser, a
Cookie, a Runtime, a network call to a Provider or a media task.

The probe child environment is a closed allowlist: it inherits NOTHING (no
PATH, no HOME, no TMPDIR, no `NODE_OPTIONS`, no `NAVIA_*`), so the child can
not resolve the worktree, the tool root or a private root.

## Cleanup, process and port audit

The audit is run after the corrected consolidated gate, in the same session.

| Check | Result |
|---|---|
| the owned processes of the batch (the candidate, the sequencer, the runner, the Runtime, the probe child) | none remain |
| the Windows `chrome.exe` processes | none |
| the runtime port 17861 | not listening |
| the browser-scratch base | empty (the batch scratch was closed by its owner) |
| the owned temporary roots of the batch | none remain (the owned-root owner removes them at exit) |
| the private retained roots of the CONSUMED GC-B6N run | UNTOUCHED: the authorization receipt (1 file), the machine evidence root (74 files), the stage root (14 files) and the private closure metadata root (4 files) are intact and still governed by the GC-B6N retention ledger |
| the published GC-B6N package | untouched |

During the gate the retained GC-B6N stage root was moved aside ONCE with an
atomic rename and restored byte-identically (the same inode, the same 14
files and the same tree digest) while the ownership defect was investigated.
It was never deleted and never mutated in content. The corrected gate ran
with it PRESENT.
