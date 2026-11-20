# GC-B6L-R2 Corrective Plan

## Ownership Model

`prepare_candidate.mjs` owns one fresh batch root. Before any authorization or
Cookie access, it creates exactly one preflight child and six source children,
each bound to run id, registry digest, order and BVID. The sequencer injects only
the matching source binding into each runner.

Each runner may delete only its own source child. The preparation owner closes
the batch root after the sequencer exits and on every earlier failure, signal and
prepare-only path. Unknown children, missing children, reuse and cross-source
bindings fail closed.

## Windows Path And ACL Authority

The scratch base must be an explicit, dedicated, repository-ignored Windows-local
directory outside evidence and private bundle roots. There is no drive-root
fallback. Every PowerShell ACL operation receives a canonical drive-letter path
created by the existing Windows path adapter, never `/mnt/...` or UNC.

ACL output is structured and exact. Null-like, malformed, duplicate or unexpected
principals fail closed. Preparation applies and re-reads ACL state; production
preflight and each source revalidate ACL, reparse/symlink state, marker identity,
directory shape and binding before private state is written.

## Official Entrypoint

The only candidate entrypoint remains `prepare_candidate.mjs`. It must:

1. seal execution and dependencies;
2. create browser scratch from its injected environment;
3. run production preflight against the prepared environment and live preflight
   fixture child;
4. persist and validate the preflight receipt;
5. stop before authorization on any defect;
6. await the sequencer; and
7. close the batch root on all exits.

The launch plan must be resolved while the actual fixture path exists. The
preflight child is removed only after that proof is complete.

## Terminal Cleanup

Failure to remove a source child or batch root is a terminal harness failure. It
must produce `failed`, canonical `B6_BROWSER_SCRATCH_CLEANUP_FAILED`, non-zero
exit, retained cleanup evidence and no positive aggregate. Final disposition is
merged only after cleanup is known.

## Scope

Preserve the corrected `launchOwnedChrome`/`DevToolsActivePort` owner, dynamic CDP
port, native/control context split and browser accounting. Do not redesign product
Chrome ownership or change public contracts.

