# GC-B6L-R5 Reproductions

## R1: Child marker identity substitution is accepted

Starting from a production-created scratch batch, mutate one child marker at a
time and call `validateBatchMarker()` with the original batch marker and exact
expected run/registry.

Observed before R5:

```text
runId    {"ok":true,"reasons":[]}
registry {"ok":true,"reasons":[]}
childId  {"ok":true,"reasons":[]}
extra    {"ok":true,"reasons":[]}
```

Each result must become non-positive through the production validator.

## R2: Identity-free lifecycle mutation succeeds

Starting from a production-created batch:

```js
beginScratchChildConsumption({ batchRoot, childId: "preflight" })
```

Observed before R5:

```json
{"ok":true,"codes":[],"reason":null}
```

The call must be refused before any write, and the state file must remain
byte-for-byte unchanged. The same requirement applies to completion.
