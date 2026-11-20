# GC-B6Z implementation

The immutable six-source run exposed two deterministic composition gaps.

1. Order 6 observed the product control while `sessionBusy` still disabled it.
   The activation owner performed no input, but the runner then spent the full
   authority budget without observing the control again. The owner now waits
   within its existing bounded root-readiness window and still sends exactly
   one trusted Enter action only after the control is enabled.
2. Order 1 carried the two honest limitations
   `V3510B_EVIDENCE_CONFLICT_UNRESOLVED` and
   `V3510B_BRIEF_COVERAGE_INSUFFICIENT`. The service previously entered neither
   single-code recovery. It now lets the same bounded Provider resolve the
   conflict when those are the only defects; if the independent validator then
   proves that only brief coverage remains, the existing deterministic claim
   composer runs and the unchanged validator must prove COMPLETE.

No local semantic normalization was added. The task-wide request cap remains
eight. No quality threshold, failure code, registry row, denominator, Provider
policy, review protocol or public schema changed.
