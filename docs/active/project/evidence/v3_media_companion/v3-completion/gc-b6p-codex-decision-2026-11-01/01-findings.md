# GC-B6P Independent Findings

## Major 1: browser code overwrites a later Runtime failure

The order-1 machine receipt carries `B6_BROWSER_CONTEXT_SHAPE_INVALID`, while
the failure diagnostic identifies the thrown operation as the Runtime
`/comprehension/synthesize` fetch. In `run_one_bvid.mjs`, the generic catch asks
`classifyBrowserFailure` whenever a browser launch was attempted, even after
the browser reached its ready phase. The browser phase is historical state,
not provenance of the current exception.

Required invariant: a plane-specific code is selected only from a failure
latched by that plane's owner or from an explicitly scoped operation boundary.
A successfully established browser must never classify later Runtime,
Provider, capture, publication or cleanup exceptions.

## Major 2: outbound Provider attempts are not durable across transport loss

The source receipt has `attemptCount: 1` and `requestCount: null`; the ledger
has `runtimeSynthesize: 1` and `providerCall: 0`. Existing rejected-response
tests cover a Runtime response carrying a diagnostic, but not a lost Runtime
response or process termination after the Provider send boundary.

Required invariant: the production adapter records a content-free monotonic
attempt count at the lowest outbound HTTP boundary before each send. That fact
must survive request timeout, connection loss and Runtime termination, remain
private, and be readable by the runner after a failed synthesize fetch. The
runner must never infer one Provider call from one Runtime endpoint call.

## Minor 1: not-attempted evidence noise

The public aggregate may retain `AGG_INCOMPLETE_ATTEMPT_SET`, but a frozen row
whose status is explicitly `not_attempted` must not also be described as
missing evidence that only an attempted source could produce. This is a
diagnostic-quality correction, not a threshold change.

## Accepted facts

- GC-B6O remains the last passed gate (`929/929`).
- GC-B6P authorization and run are consumed and immutable.
- Browser scratch, closure, dependency parity, privacy, upload hard-zero and
  owned cleanup checks passed.
- The two Stage A timeouts remain blocked outcomes under the frozen budget.
- No projection, semantic review, score or sentinel was created.

