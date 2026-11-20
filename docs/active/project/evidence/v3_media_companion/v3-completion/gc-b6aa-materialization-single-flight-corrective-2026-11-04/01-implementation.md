# GC-B6AA implementation

The immutable child-04 run completed five sources and failed order 5 at B6
capture. The product had published a quality-complete V2.1 derivative from a
degraded transcript-only task, but no frame record or PNG existed. The browser
trace proved that the sidepanel started two materialization chains for the same
task: visual responses were `502` and `409`, followed by two text fallbacks.

This corrective adds a task-bound single-flight owner. Concurrent calls for the
same task return the same Promise, so only one credential lease, one visual
request and at most one fallback can exist. A settled operation is removed
exactly once; an explicit later user action may start a new operation. Different
tasks remain independent.

No download retry was added. No capture closure, six-row denominator, quality
threshold, Provider budget, public schema, review protocol or failure code was
changed. The first visual `502` cannot be attributed from the retained safe
facts and is not reinterpreted.
