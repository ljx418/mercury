# GC-B6O — remaining risks and the next decision

## What GC-B6O proves and what it does not

GC-B6O is an OFFLINE corrective. It proves, against real mutations and the
real production owners, that the sealed closure now carries the frozen V2.1
contract, that the snapshot carries its exact bytes, that a real child inside
the snapshot loads those bytes, and that a failure of any of those steps
stops the batch before the authorization, the Cookie, the browser, the
Runtime, the metadata/network and the Provider.

It does NOT prove that a real six-source candidate now passes: the consumed
GC-B6N authorization may not be reused, and no visible run is permitted in
this batch.

## Remaining risks

| # | Risk | Why it matters | Mitigation in this batch |
|---|---|---|---|
| R1 | The corrective is UNPROVEN by a visible run | The machine gate of the next candidate is still unknown | The Codex checkpoint decides whether a new explicit authorization is granted |
| R2 | The candidate lock and the machine row now carry two ADDITIONAL exact-key fields | The historical GC-B6N package keeps the OLD shape; the current validator requires the GC-B6O shape, so that historical package is not re-validatable by the current validator without re-issuing it, which is forbidden | The historical package is immutable and was validated under its own schema version; the new fields are additive and the validator rejects any UNKNOWN field, so a weaker lock can not be substituted |
| R3 | The sequencer now starts one more short-lived local child (the probe) | The owned-process audit must not see it as a leak | The child exits before the audit and the consolidated suite covers the audit |
| R4 | The sequencer's probe depends on the NEW `NAVIA_B6_PRIVATE_ROOT` binding | A child without the trusted private root is refused | The refusal is fail-closed with `B6_EXECUTION_CLOSURE_PROBE_ROOT_INVALID`; the candidate environment sets the binding |
| R5 | The declared-contract list grew by one entry | Every manifest, lock and row now names one more contract identity | The identity is a key, a digest and a byte count; the schema file itself is unchanged |
| R6 | The probe refuses a snapshot that is not a strict descendant of the private root | A future preparation that places the snapshot elsewhere would be refused | The official preparation creates the snapshot inside the private root; the boundary is the fail-closed default |
| R7 | The Runtime dependency tree walk is slow on this WSL worktree (the tool identity dominates the preparation) | The offline matrix avoids it with a synthetic mirror | The production path is unchanged; the slowness is pre-existing and is reported, not introduced |
| R8 | The full-worktree `git diff --check` is pathologically slow on this WSL worktree | The scoped check covers the changed files only | Reported honestly as an environment limitation, not a product failure |
| R9 | The offline suite contains a GLOBAL environment assertion (every stage root of the candidate pattern in the temporary directory must be empty) that a retained, policy-governed stage root trips | The first consolidated gate failed 922/924 on that assertion alone | Both assertions were corrected NARROWLY to a stage-root OWNERSHIP check, with a focused case that proves a newly created root is detected; the retained root was not deleted and not mutated |
| R10 | A retained, policy-governed private root in the temporary directory makes environment-scanning assertions fragile | The next batch may hit the same class of assertion | The correction is to OWN the roots a test creates and to never inspect the roots of another run; this is now the pattern of the two corrected files |
| R11 | The first submission of this package was GREEN on the whole offline suite and was still NO-GO at the Codex checkpoint | A green suite is NOT a proof of the semantics: the two Major false-green closures were not reachable by the suite of that submission | The contract probe is now MANDATORY in the candidate lock, the contract identity set is the EXACT owner key set derived from the production owner, and every attempted row is bound to the lock; the mutation matrix now reaches each of those refusals |

## The next decision

The next owner is Codex. The decision is:

1. accept the GC-B6O corrective (or reject it with findings), and
2. decide whether a NEW run-specific authorization is granted for the next
   visible candidate.

Until that decision, no visible run, no authorization, no blind review, no
sentinel and no B-7 or Stage C action is permitted. The consumed GC-B6N run
and its evidence stay immutable.
