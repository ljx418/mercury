# Stage B Authorization Handoff (fresh child)

Coordinate: `V3 / V3-5.10 / Stage B / B-6 / authorized awaiting ClaudeCode`.

The user explicitly authorized the remaining Stage B scenarios. This receipt is
the ONE fresh run-bound child authorization for the next GC-B6B candidate.

Authorization id: `authorization-stageb-20261101T125140Z`.
Planned run id: `gc-b6b-20261101T125140Z`.

* scope: exactly one fresh sealed six-primary-source candidate, one attempt
  per primary source, the owned muted Chrome, the isolated Runtime, the
  necessary download, SenseVoice, the keyframe/OCR/vision and the
  comprehension Provider actions;
* prohibited: zero candidate retries, zero reserve sources, zero
  substitutions, zero historical reuse, zero Stage C;
* the explicit Cookie input is the file the user named; only its PATH
  reference is recorded and its CONTENT was never read while recording;
* the private receipt lives OUTSIDE the repository with mode 0600 and only
  its digest is published.

It SUPERSEDES `authorization-stageb-20261101T094853Z`, which was consumed by
the machine-negative run `gc-b6b-20261101T095027Z` and cannot be reused.
No historical grant, marker, root, receipt or artifact is reused by the next
candidate.

The candidate entrypoint is `prepare_candidate.mjs` only. The sequencer and
the source runner are forbidden entrypoints. A machine-negative gate stops
before the review; a machine-positive gate stops at the independent host
evaluator boundary. Stage C remains unauthorized.
