# GC-B6L-R5 Risks And Next Decision

Batch: `GC-B6L-R5 OFFLINE CORRECTIVE`
Date: 2026-11-01

## The risks that remain

| Risk | Why it remains | What bounds it |
|---|---|---|
| the batch validation reads the markers of every child on every binding | the batch owns seven children and every source binds one child | the read is local and cheap; the batch validation is the ONE place where the seven declarations and the seven markers are compared |
| a consumed child has no marker on disk | its directory was removed | the LIFECYCLE state is the authority that knows it; a DECLARED child without a marker is still a refusal |
| the transition now REQUIRES an identity | a caller that forgets it is refused instead of silently proceeding | the production preflight and the source runner already pass the exact prepared identity; the refusal is fail-closed and leaves the state untouched |
| the real Windows ACL semantics are still not exercised offline | the offline suite doubles the Windows boundary | the parent-only reproduction proves that an inherited result is REFUSED and the per-path direct proof shows the accepted shape |
| the per-path ACL application costs one Windows call per target | the batch owns 22 owned paths | the application and the re-inspection are the SAME list, so they cannot drift; the cost is paid once per candidate |
| the production preflight now runs INSIDE the operator entrypoint | the preparation starts an isolated Runtime and reads the public metadata | the preflight is the SAME script that was already the production gate, it runs BEFORE the authorization is consumed and its receipt reports zero Chrome launches, zero Provider calls, zero downloads and zero media work |
| the marker timestamps depend on the clock of the preparation host | a skewed clock could produce a future or a stale marker | the parser is strict, the window is the creation window of the batch and the child's timestamp must equal the instant that the batch declared for it |

## What is NOT claimed

* No visible run happened. No Chrome was launched, no Cookie was read, no
  Runtime was started, no Provider was called, no public metadata was
  requested, no media was downloaded, no real BVID was executed, no blind
  review was performed, no sentinel was produced and no authorization was
  created or consumed.
* The identity authority is proven against the PRODUCTION owners with the
  Windows ACL and the Windows path boundaries doubled. It is not a proof that
  a real six-source run succeeds.

## The next decision

The next decision belongs to the Codex checkpoint. The candidate is ready for
it: the child-marker identity completeness, the mandatory lifecycle identity
and the positive controls are implemented, proven offline and covered by the
consolidated `841/841` gate.

B-6, B-7 and Stage C remain BLOCKED. No visible run is authorized by this
batch, and the consumed authorization
`authorization-gc-b6b-20261031T054414Z` may not be reused.
