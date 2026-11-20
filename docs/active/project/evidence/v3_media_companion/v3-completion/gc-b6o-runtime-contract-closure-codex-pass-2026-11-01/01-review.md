# GC-B6O Independent Review

## Accepted boundaries

1. The V2.1 schema path has one production owner and is explicitly represented
   in the closure manifest with digest and byte count.
2. Source and snapshot verification reject missing, drifted, relocated,
   symlinked and extra contract bytes.
3. The probe accepts only a canonical snapshot that is a strict descendant of
   the explicit private root and outside the repository, including realpath and
   alias checks.
4. The probe child inherits no ambient `PATH`, `HOME`, temporary-root or
   `NAVIA_*` state and invokes the real validator and keyword guard.
5. Probe failures stop before all private/external actions and retain stable
   `B6_EXECUTION_CLOSURE_*` codes.
6. A candidate lock must carry a successful exact-shaped probe. Null or missing
   proof is fatal.
7. Contract identities must equal the exact production-owner key set. Empty,
   missing, unknown and duplicate sets are fatal.
8. Every attempted machine row is bound to the candidate lock by key, digest
   and byte count. Not-attempted rows retain null semantics.
9. Historical retained stage roots are not inspected or modified by unrelated
   tests; each ownership test detects only roots it creates.

## Remaining risks

The corrective proves the sealed acceptance path offline. It does not prove
that a future visible six-source candidate reaches a positive machine gate or
passes semantic review. Stage A authority timeouts and product quality outcomes
remain honest product/runtime risks and may not be weakened by the next run.

The next visible candidate must use a new authorization id, run id and fresh
stage/private/evidence/browser roots. No consumed grant or historical artifact
may be reused.

