# Codex Reproductions

## Marker Timestamp

The production validator accepted all three values inside a supplied window:

```text
2026-02-30T00:00:00.000Z
11/1/2026
2026-11-01T00:00:00Z
```

The first is not a real calendar date; the latter two are not the canonical
frozen UTC representation.

## Lifecycle State

Codex created a temporary offline batch, changed the state object's run and
registry, then called `beginScratchChildConsumption()` with the original expected
run/registry. The production function returned:

```json
{"ok":true,"codes":[],"reason":null}
```

The temporary root was removed. No Windows process or external action ran.

## ACL Composition

`createBrowserScratchBatch()` applies the ACL once to `batchWindowsRoot`.
`verifyScratchChild()` separately validates child/profile/extension and rejects
all inherited ACEs. The offline inspectors return synthetic direct ACEs for every
path, so the focused suite does not exercise the Windows inheritance result.

