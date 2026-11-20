# GC-B6B Pre-Machine-Gate Codex Decision

## Verdict

`GC-B6B BLOCKED BEFORE MACHINE GATE / GC-B6L-R6 OFFLINE CORRECTIVE AWAITING CLAUDECODE`

The sealed entrypoint was invoked once but stopped in preparation with
`B6_BROWSER_SCRATCH_ACL_INVALID`. No sequencer, source, Chrome, Cookie,
Runtime, Provider, media or machine gate was entered. The Stage B candidate
authorization remains unconsumed.

## Finding

**Major: the real WSL-to-Windows ACL bridge drops its target.** Both
`defaultAclApplier()` and `defaultAclInspector()` set
`NAVIA_B6_SCRATCH_ACL_TARGET` only in the Linux child environment. WSL does not
forward a custom variable to `powershell.exe` unless `WSLENV` declares it, so
PowerShell receives a null target. The offline suites doubled this boundary and
therefore could not expose the production failure.

The reproduction is deterministic:

```text
FOO=bar powershell.exe ...        -> NULL
WSLENV=FOO FOO=bar powershell.exe -> VALUE=bar
```

## Authorization

The candidate grant `authorization-stageb-20261101T042445Z` is still
unconsumed and has no run id. R6 is offline-only and may not call the candidate
entrypoint. After R6 passes Codex review, one bounded post-corrective preparation
entry may use the same unconsumed one-shot grant; the authorization owner still
permits only one sequencer consumption.

Public contract change: **none**.
