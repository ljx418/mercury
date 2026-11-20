# GC-B6U Preflight Scratch-Parity Checkpoint

## Decision

`NO-GO` for the authorized GC-B6B candidate. The one official-entry invocation
stopped in production preflight before authorization consumption and before any
external action. It is not a six-source candidate and is not a product-quality
measurement.

Exact stop:

```text
GC-B6U OFFLINE CORRECTIVE REQUIRED AWAITING CLAUDECODE
```

The invocation may not be retried. The recorded authorization has no consumed
marker, but its one permitted operator invocation is spent.

## Frozen Facts

- coordinate: `V3 / V3-5.10 / Stage B / B-6`
- run id: `gc-b6b-20261102T085613Z`
- authorization id: `authorization-stageb-20261102T085613Z`
- official entrypoint invocations: `1`
- prepare: `ok`
- production preflight: `failed`
- phase: `scratch-authority`
- stable code: `B6_BROWSER_SCRATCH_MISSING`
- authorization marker: absent
- source attempts: `0`
- review rows and sentinel receipts: `0`
- contract change: `none`

The deterministic candidate publisher was invoked once after the stop and
correctly refused with `PUBLIC_EVIDENCE_PRECOMMIT_INVALID`. No candidate public
package and no manually transcribed six-row package was produced.
