# Publisher Refusal And Raw Immutability

The public publisher did not partially publish. It derived the package in
memory, called the strict candidate-lock validator, received
`PUBLIC_EVIDENCE_CANDIDATE_LOCK_INVALID`, exited nonzero and left the target
directory absent.

The defect is exact: preparation wrote a v3 candidate lock containing the
sealed browser authority; the snapshot sequencer later generated the same
lock shape but omitted the `browserAuthority` input, replacing that field
with `null`. The strict public validator correctly refused it.

GC-B6V changes only the future sequencer call site. It does not modify the
raw lock, receipts, bundles, action ledger, authorization marker or source
rows from this run. No manually transcribed substitute package is presented
as deterministic public evidence.
