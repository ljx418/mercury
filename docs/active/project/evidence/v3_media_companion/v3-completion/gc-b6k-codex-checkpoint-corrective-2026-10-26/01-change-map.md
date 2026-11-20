# Change Map

## K1 Dependency authority

`candidate_dependencies.mjs` now derives managed-tools identity from the
active version/digest and the corresponding content-addressed executable.
Runtime-owned job state, staging content and `verifiedAt` are excluded. A
different active executable still changes the identity and fails closed.

## K2 Chrome mute audit

`chrome_launch_audit.mjs` distinguishes an observed launch from a pre-launch
closeout. An observed launch without `--mute-audio` remains fatal; a log with
`chromeLaunched=false` is not a mute violation. `sequencer.mjs` uses this one
owner.

## K3 deterministic negative evidence

The internal B6 public-evidence schema is v3. Every frozen row has an explicit
`attempted` fact. Missing source directories become `attempted:false` and
`disposition:not_attempted` with hard-zero upload counters and no invented
receipt facts. Such rows can never satisfy the machine gate. The real
publisher now emits, re-reads, validates and signs an incomplete machine-no-go
package.

Changed production/harness modules: 6. Changed fixtures/tests: 5. Product
Runtime and Extension product code: unchanged.
