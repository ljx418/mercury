# GC-B6AD Codex Corrective Checkpoint

Decision: PASS for the bounded semantic-citation/display-separation corrective.
This is NOT B6, Stage B or V3 PASS. Coordinate remains V3 / V3-5.10 / Stage B / B-6.

## Accepted Change

The three comprehension production files remove only the B6AC frame-citation
predicate, its adapter conjunction and its prompt requirement. Their final
bytes equal the child-05 pre-B6AC production baseline. This restores the prior
semantic acceptance behavior; it does not claim all behavior is unchanged.
Semantic evidence references are not display obligations and are not rewritten.

The B6 capture and independent bundle validation files are byte-unchanged from
the approved corrective baseline. Every chapter still needs a real in-window
PNG and its seek time must equal that representative frame's timestamp.
The canonical rubric and prompt hashes are unchanged. No public schema,
FailureCode, request cap, quality threshold or six-source denominator changed.

Tests exercise the production initial and repair loops, semantic validator,
capture and independent bundle oracle. They cover uncited available frames,
sparse catalogs, more chapters than frames, absent PNGs, invalid references,
true temporal failures, OCR timestamp sharing and screenshot/seek mutations.

## Verification

- Runtime full suite: 1383 passed, 3 skipped, 55 warnings. The complete pytest
  summary is observed; the wrapper exits zero. Its tail pipeline did not
  separately preserve pytest's numeric exit. This limitation is retained, not
  replaced with an invented exit receipt or another costly successful run.
- Stage B offline: isolated Runtime API 6/6 and main suite 993/993, total 999;
  explicit suite exit 0. The external visible canary is not run or counted.
  The current runner executes test files with test-concurrency=1, despite the
  legacy phase label saying concurrent; no concurrency proof is claimed here.
- Execution-control regression: 17 passed, including design-only state and
  forbidden-action mutations. Both current document verifiers pass.
- Protected production and protocol hashes are recorded separately.

No production code was edited by Codex during this checkpoint. Codex added
the bounded offline-design state to workflow validators and documented the
next architecture gate. These workflow changes have their own targeted tests.
The implementation return is
docs/active/project/design/gc-b6ad-implementation-return.md. Its first handoff
under-counted the Node phases and overstated fixture privacy and the next
executable step; Codex checked the actual output and requested documentation
corrections, without another full-suite run. The implementer also reports using
its exact-string edit tool because its CLI lacked apply_patch; this is a
recorded workflow deviation, not claimed compliance. Future implementation
handoffs must provide an available patch interface before edits.

## Remaining Blocking Work

GC-B6AD does not solve an empty chapter window in an eight-sample catalog.
Independent source tracing confirms that local import deletes video before
ASR, portal cache lacks a task-bound supplemental lease, and terminal catalog
publication has no append-frame operation. Requested decoder time is also not
independent proof of decoded frame PTS. These are product design concerns,
not permission to weaken capture or rerun a candidate until it passes.

Next gate: GC-B6AE OFFLINE PRODUCT DESIGN REQUIRED, owned by Codex. The design
brief is docs/active/project/design/gc-b6-next-visual-coverage-design-gate.md.
It is not yet a frozen implementable architecture. Product code, new media
retention, candidate entry, child issuance and semantic review remain blocked
until the appropriate design and contract/security review is complete.

The standing Stage B/C user authorization remains active. Child-06 remains
spent and machine-negative; no historical result or artifact is reinterpreted.
Child-05 remains machine-positive but semantic NO-GO. B7 and Stage C remain
blocked by B6; Stage D/E and V3-6/V3-7/closeout remain downstream.

No new Cookie, Chrome, Provider, download, real media candidate, review or
sentinel action occurred in this corrective. Owned local test processes are
not product media tasks. No Git commit, push, reset, clean or revert occurred.
Manifests are SHA-256 integrity lists, not cryptographic signatures.
