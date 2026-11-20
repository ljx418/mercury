# Reproduction

## Filesystem Type False Green

Codex created a temporary offline batch, replaced one source's `profile` directory
with a regular file, and invoked the production `verifyScratchChild()` with valid
marker and synthetic ACL boundaries. Result:

```json
{"profileIsDirectory":false,"verdict":{"ok":true,"codes":[]}}
```

The temporary root was removed. No Windows process or external action ran.

## Preflight Identity And Cleanup

- `production_preflight.mjs` passes `runId:null` and `registrySha256:null` to the
  child verifier.
- It computes `failed` before evaluating preflight-child removal. Removal booleans
  are informational receipt fields, and the receipt validator ignores them.

## Spawn Error

`launchSequencerFromSnapshot()` returns the spawned child without owning its
asynchronous `error` event. `runOfficialCandidateFlow()` waits only for `exit`.
The existing spawn-failure test returns `{ok:false, child:null}` synchronously and
therefore does not cover the real Node ChildProcess failure mode.

