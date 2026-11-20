# Reproduction

The sealed snapshot contains product Runtime source but deliberately excludes
the tool-root virtual environment. `production_preflight.mjs` derives both
from its own module root:

```text
runtimeRoot   = <snapshot>/services/local-runtime
runtimePython = <snapshot>/services/local-runtime/.venv/bin/python
```

The latter does not exist. `spawn(runtimePython, ...)` emits asynchronous
`ENOENT`; no error listener owns it, so Node terminates before the receipt and
before the preflight-child cleanup. The official flow then has neither a valid
receipt nor a stable diagnostic.

The already prepared dependency object binds managed tools, ASR, Provider
metadata and extension bytes, but not the Runtime interpreter. That authority
gap is deterministic and independent of product quality.
