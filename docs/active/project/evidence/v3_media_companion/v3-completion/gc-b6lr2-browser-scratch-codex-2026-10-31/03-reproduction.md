# GC-B6L-R Reproduction Notes

## Shared Root Lifecycle

The preparation path creates one browser scratch object and serializes one root
into the candidate environment inherited by all sequencer children. The runner's
`finally` path removes that root. This makes the second source depend on a root
that the first source has already deleted. The submitted tests model independent
scenarios but do not execute the six-source lifecycle in one process tree.

## Real ACL Probe

A read-only call of the production ACL inspector against an existing WSL-mounted
directory returned:

```json
{"principals":["null"],"currentUser":"WIN-IDGU3FG2NTF\\Administrator"}
```

The result demonstrates that PowerShell did not resolve the WSL path as the target
Windows directory. No ACL was modified by this probe.

## Cleanup Semantics

The runner records a scratch removal error in browser-phase and cleanup fields,
but terminal disposition and process exit are decided earlier. Therefore retained
private browser state is not guaranteed to invalidate an otherwise successful row.

## Entrypoint Ordering

The documented visible flow invokes standalone production preflight before
`prepare_candidate.mjs`; browser scratch is created only by prepare. The official
entrypoint does not currently run production preflight after scratch creation, so
the two requirements cannot both be met without operator choreography.

