# Stage B Authorization Handoff

Coordinate: `V3 / V3-5.10 / Stage B / B-6 / authorized awaiting ClaudeCode`.

The user explicitly authorized exactly one fresh sealed GC-B6B candidate.

- authorization id: `authorization-stageb-20261102T085613Z`;
- planned run id: `gc-b6b-20261102T085613Z`;
- denominator: the six primary sources in frozen registry order, one attempt
  each;
- permitted actions: owned muted Chrome, isolated Runtime, necessary download,
  SenseVoice, keyframe, OCR, visual and comprehension Provider work;
- prohibited: retries, reserves, substitutions, historical artifact reuse and
  scope expansion;
- branch: machine-negative stops before review; machine-positive stops at the
  independent host-review gate;
- entrypoint: `prepare_candidate.mjs` only;
- cleanup: every owned transient resource must close.

The explicit Cookie path is represented publicly only by its SHA-256 reference.
The exact private authorization receipt and complete Markdown operator prompt
are repository-external `0600` files; this package publishes only their
digests. The previous authorization is consumed and cannot be reused.
