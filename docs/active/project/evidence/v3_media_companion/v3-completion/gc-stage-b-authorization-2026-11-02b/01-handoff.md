# Stage B Authorization Handoff

Coordinate: `V3 / V3-5.10 / Stage B / B-6 / authorization consumed by machine-negative candidate`.

The user explicitly authorized exactly one fresh sealed GC-B6B candidate.

- authorization id: `authorization-stageb-20261102T152555Z`;
- planned run id: `gc-b6b-20261102T152555Z`;
- denominator: six primary sources in frozen registry order, one attempt each;
- permitted: owned muted Chrome, isolated Runtime, necessary download,
  SenseVoice, keyframe, OCR, visual and comprehension Provider work;
- prohibited: retries, reserves, substitutions, historical artifact reuse and
  scope expansion;
- machine-negative: stop before review;
- machine-positive: stop at the independent host-review boundary;
- entrypoint: `scripts/stage_b_b5_3/prepare_candidate.mjs` only;
- cleanup: every owned transient resource must close.

The public receipt contains only the Cookie path digest. The exact path and
authorization text remain in a repository-external `0600` receipt.

The authorization was consumed exactly once by
`gc-b6b-20261102T152555Z`. Its machine gate was negative, so no host review
or B-7 review was performed. It is not reusable; another visible candidate
requires a new explicit run-specific authorization.
