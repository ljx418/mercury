# GC-B6B Fresh Sealed Candidate — Retention And Next Gate

Run: `gc-b6b-20261026T125627Z`

## 1. The cleanup

All owned Chrome and Runtime process trees were terminated by the owner
cleanup; the owned profiles and scratch roots were removed by the runner's
finally path; the sequencer's process audit reports zero owned leaks, zero
latched leak sightings and zero live owned descendants at the closeout; the
frozen product port 17861 is not listening. No owned transient root of this
run remains in the temporary directory.

The unrelated processes of the other sessions on this machine (including the
unrelated headless Windows Chrome probe) were neither counted nor killed.

## 2. The private artifacts and their retention

The private artifacts of this run stay OUTSIDE the repository, in the owned
mode-0700 private, stage and preflight roots. The TRANSIENT sealed snapshot
was removed after the evidence publication (it is a reproducible copy of the
repository bytes); its digests remain part of the retention record. The
retained private artifacts are DIAGNOSIS-ONLY:

| Artifact | Owner | Deletion deadline | Deletion receipt |
|---|---|---|---|
| the closure manifest, the private dependency object, the per-source private evidence, the candidate lock, the review precommit and the sequencer summary | the Codex checkpoint | 2026-11-02 | required |
| the spent authorization marker, the six child grants and the append-only action ledger | the Codex checkpoint | 2026-11-02 | required |
| the zero-action production preflight receipt | the Codex checkpoint | 2026-11-02 | required |

The retention records carry the policy enums, the owner, the deadline, the
deletion-receipt requirement and the artifact digests. They are INELIGIBLE as
a candidate row, as a blind-review input, as a sentinel and as the evidence
of a future positive machine gate, and they never imply a B-7 authorization.

No compliant private bundle was produced by this run: source 1 was blocked
before the capture and source 2 was refused before its publication, so the
private root holds no review bundle.

The retention records carry three entries (the private candidate artifacts,
the spent authorization marker with the append-only action ledger, and the
zero-action preflight receipt) and 616 unique artifact digests. The PUBLIC
projection of them carries no path: only the policy enums, the owner, the
deadline, the deletion-receipt state, the digest count and the digests.

## 3. The next gate

This run is MACHINE NEGATIVE. It does not advance the roadmap: the Stage B
B-6 workpack stays current, B-7 and Stage C stay blocked, and no public
product contract, threshold, denominator or protocol byte changed.

The Codex checkpoint has two decisions:

1. **The dependency seal of the product-managed managed tools.** The current
   identity reports the product's own routine maintenance as a substituted
   executed dependency and refuses the next source. The seal must keep
   refusing a real substitution while it tolerates the product's own
   bookkeeping.
2. **The sequencer's `--mute-audio` guard for a source refused before its
   Chrome launch.** That guard decided that four of the six frozen sources
   were never attempted.

A fresh six-source candidate requires a new explicit user authorization and
new run, authorization, stage, private and evidence roots. The authorization
of this run is consumed.

## 4. The exact stop reason

```text
GC-B6B MACHINE NEGATIVE AWAITING CODEX DECISION
```

Machine gate: `0 complete / 0 limited / 1 blocked / 1 failed`, four sources
never attempted. No blind projection, no review row, no score and no
sentinel receipt were created.
