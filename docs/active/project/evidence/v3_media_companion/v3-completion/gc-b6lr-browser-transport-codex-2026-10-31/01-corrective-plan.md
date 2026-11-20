# GC-B6L-R Corrective Plan

## One browser owner

The Windows path must delegate process spawn, dynamic endpoint discovery,
CDP connection and tree cleanup to the existing
`v3WpBVisibleSession.launchOwnedChrome()`. B-6 may compose that owner with
`loadAndVerifyExtension()` but may not reimplement its state machine.

The adapter-neutral result must expose separately:

- `nativeContext`: the real Playwright `BrowserContext` used by the runner;
- `controlContext`: the wrapper used by `loadAndVerifyExtension()`;
- transport and stable identity facts;
- one idempotent owner cleanup.

## Windows-local browser scratch

Create a separate, explicit browser scratch root. It is not the candidate's
private evidence root and carries only the owned Chrome profile and generated
extension fixture. Requirements:

- local Windows drive representation, never UNC;
- fresh randomized run-bound child;
- no symlink/reparse traversal;
- restrictive WSL mode plus a verified Windows ACL limited to the current user
  and system authorities;
- no location under public evidence or historical evidence;
- exact owner marker and finally cleanup;
- no absolute path in public receipts;
- deletion failure is terminal and retained in cleanup evidence.

The official prepare entrypoint must create/inject this root. Preflight and the
snapshot child must bind the same root identity. Preflight must construct and
validate a real pre-granted fixture under that root, then remove only its own
preflight child.

## Stable phases and accounting

Model browser state explicitly: planned, attempted, transport-established,
extension-verified, native-context-ready, closed. Each failure transition maps
directly to an allowlisted code; do not infer phase from English exception
messages or a boolean that is cleared after launch.

Write a new internal ledger schema version for `browserLaunchAttempt`, while
reading historical v1 records without reinterpretation. Candidate and stage
totals must remain exact and public projection must include the attempt count.

## Integration oracle

Tests must drive the production runner composition with the real product owner
and only replace the OS process/CDP boundary. The oracle must fail if:

- port zero is passed to fixed-port polling;
- `DevToolsActivePort` is not consumed for a dynamic endpoint;
- wrapper and native contexts are exchanged;
- `/tmp` or UNC roots reach the Windows candidate;
- preflight validates a different root/fixture than the runner;
- a post-establishment failure becomes a generic code;
- cleanup omits the Windows-local browser scratch.
