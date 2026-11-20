# GC-B6O — architecture, ownership and the case-to-oracle map

## Ownership map (O1 - O5)

| Requirement | Owner (file) | What it owns | What it refuses |
|---|---|---|---|
| O1 canonical path owner | `lib/v21_artifact.mjs` | `V21_SCHEMA_RELATIVE`, `V21_SCHEMA_KEY`, and the absolute `V21_SCHEMA_PATH` derived from them | a second copy of the path literal; a reduced or copied schema |
| O2 exact declarations | `lib/execution_closure.mjs` | `EXECUTION_CLOSURE_ROOTS`, `EXECUTION_CLOSURE_FILES` (now including the frozen V2.1 contract), `EXECUTION_CLOSURE_TOOL_BINDINGS`, `executionClosureDeclarationDefects`, `contractInputIdentities` | a missing, extra, duplicated, reordered, re-keyed, re-kinded, outside-root or extra-key declaration; an unrepresented contract |
| O3 source / snapshot / path parity | `lib/execution_closure.mjs` (`resolveExecutionClosure`, `materializeExecutionSnapshot`, `verifyExecutionClosure`, `verifyExecutionSnapshot`) | the byte identity of the declared contracts in the source, in the manifest and in the snapshot | a missing, drifted, relocated, symlinked or extra contract byte |
| O4 snapshot-native probe | `lib/contract_probe.mjs` (+ `lib/contract_probe_child.mjs`) | the pre-action proof that the snapshot loads its own frozen contract, the BOUNDED authority of that proof and the stable `B6_EXECUTION_CLOSURE_*` codes | a worktree fallback, an ambient cwd, an omitted or a relative root, a repository child, a snapshot outside the prepared private root, a leaked path, a leaked exception, a browser-plane code |
| O4 placement | `lib/candidate_prepare.mjs` (after the snapshot verification, before the dependencies, the scratch and the preflight) and `sequencer.mjs` (before the authorization consumption) | the ORDER of the probe relative to every external boundary | a preparation that continues after a failed probe |
| O5 matrix | `test/b6o_runtime_contract_closure.node-test.mjs` | the process-level and pure mutations against the production owners | a constant, a name or an exit code asserted in place of a behaviour |
| Codex Major 1 — the mandatory probe | `lib/public_evidence.mjs` (`validateCandidateLock`) | the proof that the sealed snapshot loaded its own frozen contract | a null, a missing, a false, a partial or an extra-key probe in the candidate lock |
| Codex Major 2 — the owner key set and the row binding | `lib/public_evidence.mjs` (`contractInputDefects`, `contractBindingDefects`) | the EXACT contract identity key set derived from the production owner `EXECUTION_CLOSURE_FILES`, and the binding of every attempted row to the candidate lock | an empty, an incomplete, an unknown, a duplicated or a malformed identity set; a row that substitutes, omits or weakens a frozen contract identity |

## The order of the probe in the official preparation flow

```text
prepare_candidate.mjs
  └─ runOfficialCandidateFlow
       ├─ prepareCandidate
       │    ├─ buildExecutionClosureManifest      (the manifest owns the declarations)
       │    ├─ materializeExecutionSnapshot        (the declared bytes are copied)
       │    ├─ verifyExecutionSnapshot             (the snapshot bytes are compared)
       │    ├─ probeSnapshotContract               <-- GC-B6O: the snapshot-native probe
       │    ├─ resolveCandidateDependencies       (after the probe)
       │    └─ createBrowserScratchBatch          (after the probe)
       ├─ production preflight                    (after the probe)
       └─ sequencer
            ├─ verifyExecutionSnapshot
            ├─ probeSnapshotContract               <-- GC-B6O: before the authorization
            ├─ candidate lock (with the contract identities and the probe booleans)
            └─ consumeAuthorization
```

A failed probe therefore stops the batch before the authorization marker, the
Cookie resolution and read, the browser scratch, the preflight, the Chrome,
the Runtime media work, the download and every Provider call.

## The probe facts and the codes

The safe facts are exactly six keys: the contract key, the schema digest, the
schema byte count, `underSnapshot`, `keywordSupport` and the child exit code.
They never carry a path.

| Situation | Stable code |
|---|---|
| the manifest declarations are not the owner constants | `B6_EXECUTION_CLOSURE_DECLARATION_INVALID` |
| the declared contract is absent from the manifest or from the snapshot | `B6_EXECUTION_CLOSURE_SCHEMA_MISSING` |
| the declared bytes differ from the manifest or from the child | `B6_EXECUTION_CLOSURE_SCHEMA_DRIFT` |
| the module or the schema did not resolve under the snapshot root | `B6_EXECUTION_CLOSURE_PROBE_PATH_PARITY` |
| the probe child is absent from the sealed snapshot | `B6_EXECUTION_CLOSURE_PROBE_CHILD_MISSING` |
| the child could not be started | `B6_EXECUTION_CLOSURE_PROBE_SPAWN_FAILED` |
| the child exceeded the bounded deadline | `B6_EXECUTION_CLOSURE_PROBE_TIMEOUT` |
| the child was signalled or exited non-zero | `B6_EXECUTION_CLOSURE_PROBE_EXITED` |
| the child reported an unusable result | `B6_EXECUTION_CLOSURE_PROBE_INVALID` |
| the snapshot root is omitted, empty, relative or unbound | `B6_EXECUTION_CLOSURE_PROBE_ROOT_INVALID` |
| the snapshot root is the worktree, a child of the worktree, outside the prepared private root, or the private root is inside the repository | `B6_EXECUTION_CLOSURE_PROBE_BOUNDARY_INVALID` |

All of them are published by `lib/stable_failure_codes.mjs` through the probe
owner, and none of them is a browser-plane code.

## Case-to-production-oracle map

| # | Required case | Production oracle | Focused test |
|---|---|---|---|
| 1 | the frozen schema is in the manifest and in the materialized snapshot with exact bytes | `buildExecutionClosureManifest`, `materializeExecutionSnapshot` | O1 "the built manifest carries the frozen schema with its EXACT bytes" |
| 2 | one canonical relative path owner | `V21_SCHEMA_RELATIVE`, `EXECUTION_CLOSURE_FILES` | O1 "the contract path literal exists in exactly ONE harness module" |
| 3 | missing source schema | `verifyExecutionClosure` | O3 "a MISSING source schema is detected by the source verification" |
| 4 | source schema drift between manifest build and materialization | `verifyExecutionClosure` | O3 "a DRIFTED source schema is detected by the source verification" |
| 5 | missing snapshot schema | `verifyExecutionSnapshot` | O3 "a MISSING snapshot schema is detected by the snapshot verification" |
| 6 | snapshot schema byte drift | `verifyExecutionSnapshot` | O3 "a DRIFTED snapshot schema is detected by the snapshot verification" |
| 7 | schema relocated to a wrong path | `verifyExecutionSnapshot` | O3 "a RELOCATED snapshot schema is detected by the snapshot verification" |
| 8 | schema replaced with a symlink | `verifyExecutionSnapshot`, `executionClosureManifestDefects` | O3 "a SYMLINKED snapshot schema ..." and "a SYMLINKED source schema ..." |
| 9 | extra undeclared contract byte | `verifyExecutionSnapshot` | O3 "an EXTRA undeclared contract byte is detected by the snapshot verification" |
| 10 | declaration missing, extra, duplicated, wrong key, wrong kind, wrong relative path, outside root | `executionClosureDeclarationDefects` | O2 "a missing, an extra, a duplicated, a reordered, a re-keyed, a re-kinded and an outside-root declaration are refused" |
| 11 | malformed JSON and unsupported schema keyword rejected by the real validator | `probeSnapshotContract` + the real child | O4 "a MALFORMED schema ..." and "an UNSUPPORTED schema keyword ..." |
| 12 | child timeout, spawn error, signal and non-zero exit settle once | `probeSnapshotContract` (the settle-once interpretation) | O4 "the probe child TIMEOUT, SPAWN ERROR, SIGNAL and NON-ZERO EXIT settle once with stable codes" |
| 13 | the probe can not fall back to the worktree bytes | `probeSnapshotContract` + the child | O4 "the probe can NOT fall back to the worktree bytes when the snapshot schema is absent" |
| 14 | the official preparation stops before every external boundary | `runOfficialCandidateFlow` + `prepareCandidate` | O5 "the official preparation stops BEFORE the authorization, the Cookie, the browser, the Runtime, the metadata and the Provider when the probe fails" |
| 15 | a valid snapshot probe passes and the lock carries a safe digest/count identity | `prepareCandidate`, `buildCandidateLock` | O5 "a valid preparation passes the probe and the candidate lock carries the SAFE schema identity" |
| 16 | post-source schema drift stays fatal and latched after a restoration | `verifyExecutionSnapshot`, `mergeMachineReceipt`, `evaluateAggregate` | O5 "a post-source schema drift stays FATAL and LATCHED after the restoration" |
| 17 | the public evidence accepts the new safe facts and rejects unknown, raw error and path fields | `validatePublicEvidence`, `validateCandidateLock` | O5 "the public evidence accepts the new SAFE closure facts", "... refuses an UNKNOWN, a RAW ERROR and a PATH field ..." and "... refuses an ARBITRARY candidate lock with a contract probe" |
| 18 | the probe refuses an omitted, a relative, a cwd, a worktree, a repository child and an outside-private snapshot root | `probeBoundary` inside `probeSnapshotContract` | O4 "the probe refuses an OMITTED, a RELATIVE and an UNBOUND root", "the probe refuses the WORKING DIRECTORY, the WORKTREE and a REPOSITORY CHILD as the snapshot" and "the probe refuses a snapshot OUTSIDE the prepared private root" |
| 19 | the probe child inherits nothing | `probeChildEnvironment` | O4 "the probe child environment inherits NOTHING" |
| 20 | a null or a missing contract probe in the candidate lock | `validateCandidateLock` | O5 "the public evidence refuses a NULL or a MISSING contract probe" |
| 21 | an empty, an incomplete, an unknown, a duplicated or a malformed contract identity set | `contractInputDefects` | O5 "the public evidence refuses an EMPTY, an INCOMPLETE, an UNKNOWN or a DUPLICATED contract identity set" |
| 22 | a row that substitutes, omits or weakens a frozen contract identity | `contractBindingDefects` | O5 "the public evidence binds the ROW contract identities to the CANDIDATE LOCK" |
| 23 | an attempted row without a closure block, and a not-attempted row with the null semantics | `validatePublicEvidence` | O5 "an ATTEMPTED row may not OMIT its contract identities and a NOT-ATTEMPTED row keeps the null semantics" |

## The BOUNDARY of the probe

The probe is a snapshot-native authority, so it may only run against a
PREPARED snapshot:

- the snapshot root must be a non-empty ABSOLUTE path (an omitted root may
  never become the working directory, and a relative root is never resolved
  against a cwd);
- the trusted repository root and the trusted private root must both be
  explicit and absolute;
- the private root may never be the repository or live inside it;
- the snapshot may never BE the worktree and may never live inside it;
- the snapshot must live inside the prepared private root.

The official preparation passes its own bound roots (`repositoryRoot` and
`privateRoot`), and the candidate environment carries the trusted private
root to the sequencer (`NAVIA_B6_PRIVATE_ROOT`), so the sequencer's
pre-authorization probe is bounded by the same authority. The receipts stay
path-free: the boundary refusals publish a stable code and no path.

The probe child environment is a closed allowlist and inherits NOTHING: the
PATH, the HOME, the TMPDIR, `NODE_OPTIONS` and every `NAVIA_*` variable are
absent, so the child can not resolve the worktree, the tool root or a
private root.

## The contract identity set is derived, never duplicated

The mandatory key set is built from the production owner
(`EXECUTION_CLOSURE_FILES.map((entry) => entry.key)`) inside
`lib/public_evidence.mjs`. There is no second list of contract names
anywhere: a new declared contract changes the owner and the public evidence
follows it.

## Test seams

The only seam is the OS/process boundary of the probe child
(`spawnSyncImpl`) and the Node executable and the bounded timeout. The seam
defaults to the production behaviour: the real child, the real Node and the
real timeout. No seam can replace the closure owner, the manifest owner, the
materializer, the verifiers, the preparation or the flow.
