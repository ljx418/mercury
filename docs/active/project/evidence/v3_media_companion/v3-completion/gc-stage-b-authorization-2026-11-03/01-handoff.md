# Stage B Authorization Handoff

Coordinate: `V3 / V3-5.10 / Stage B / B-6 / authorization consumed by machine-negative candidate`.

The user explicitly authorized exactly one fresh sealed GC-B6B candidate.

- authorization id: `authorization-stageb-20261102T165747Z`;
- planned run id: `gc-b6b-20261102T165747Z`;
- denominator: six primary sources in frozen registry order, one attempt each;
- permitted: owned muted Chrome, isolated Runtime, necessary download,
  SenseVoice, keyframe, OCR, visual and comprehension Provider work;
- prohibited: retries, reserves, substitutions, historical artifact reuse and
  scope expansion;
- machine-negative: stop before review;
- machine-positive: stop at the independent host-review boundary without
  performing the review;
- entrypoint: `scripts/stage_b_b5_3/prepare_candidate.mjs` only;
- cleanup: every owned transient resource must close.

The public receipt contains only the Cookie path digest. The exact path and
authorization text remain in repository-external `0600` receipts. The previous
authorization is consumed and cannot be reused.

This authorization was consumed exactly once by
`gc-b6b-20261102T165747Z`. The machine gate was negative: two complete, one
limited, two blocked and one not-attempted source. No host review, sentinel or
B-7 review was performed. This authorization cannot be reused.
