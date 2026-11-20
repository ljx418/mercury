# GC-B6L-R4 Risks And Next Decision

Batch: `GC-B6L-R4 OFFLINE CORRECTIVE`
Date: 2026-11-01

## The risks that remain

| Risk | Why it remains | What bounds it |
|---|---|---|
| the per-path ACL application costs one Windows call per target | the batch owns 22 owned paths: the batch root, seven child roots, seven profiles and seven extensions | the application and the re-inspection are the SAME list, so they cannot drift; the cost is paid once per candidate |
| the real Windows ACL semantics are still not exercised offline | the offline suite doubles the Windows boundary | the parent-only reproduction proves that an inherited result is REFUSED, and the per-path direct proof shows the accepted shape; the real host call remains unproven offline |
| the production preflight now runs INSIDE the operator entrypoint | the preparation starts an isolated Runtime and reads the public metadata as part of the production preflight | the preflight is the SAME script that was already the production gate, it runs BEFORE the authorization is consumed and its receipt reports zero Chrome launches, zero Provider calls, zero downloads and zero media work |
| the preflight reads the product Provider database | the preflight copies the selected Provider metadata into its owned scratch | it is a local read and a local copy: no Provider is called and no key is read or printed |
| the consumption state is a mutable file in the batch root | a child that is consumed is recorded there | the write is atomic, the transition holds an exclusive lock, the state is validated with the run and the registry and a consumed child may never be bound again |
| the marker timestamps depend on the clock of the preparation host | a skewed clock could produce a future or a stale marker | the parser is strict, the window is the creation window of the batch and the child's timestamp must equal the instant that the batch declared for it |
| the early stop writes a minimal receipt instead of the full one | the receipt of a stopped preflight carries fewer facts | the minimal receipt is PRIVATE, it carries the phase, the failed check, the stable code, the zero actions and the boundary counters, and it is never green |

## What is NOT claimed

* No visible run happened. No Chrome was launched, no Cookie was read, no
  Runtime was started, no Provider was called, no public metadata was
  requested, no media was downloaded, no real BVID was executed, no blind
  review was performed, no sentinel was produced and no authorization was
  created or consumed.
* The composition is proven against the PRODUCTION owners with the Windows
  ACL, the OS and the network boundaries doubled. It is not a proof that a
  real six-source run succeeds.
* The real Windows host call of the per-path ACL application is still not
  exercised offline.

## The next decision

The next decision belongs to the Codex checkpoint. The candidate is ready for
it: the early stop, the ACL composition, the transactional creation, the
lifecycle authority, the canonical time, the batch declarations and the
process ownership are implemented, proven offline and covered by the
consolidated `834/834` gate.

B-6, B-7 and Stage C remain BLOCKED. No visible run is authorized by this
batch, and the consumed authorization
`authorization-gc-b6b-20261031T054414Z` may not be reused.
