# GC-B6L-R3 Risks And Next Decision

Batch: `GC-B6L-R3 OFFLINE CORRECTIVE`
Date: 2026-10-31

## The risks that remain

| Risk | Why it remains | What bounds it |
|---|---|---|
| the Windows ACL is the real enforcement | a WSL-mounted Windows drive cannot carry a restrictive POSIX mode, so the mode is advisory and the ACL is the enforcement | the ACL is applied to the batch root and to every child and then re-inspected; the preflight and every source re-inspect the child root, the profile and the extension separately; the comparison is exact |
| the ACL inspection is a Windows-host call | the inspection needs the Windows host, so it cannot run in a purely offline environment | the offline suite doubles ONLY that boundary and proves the CONVERSION with the real adapter; the production path is unchanged |
| the production preflight now runs INSIDE the operator entrypoint | the preparation starts an isolated Runtime and reads the public metadata as part of the production preflight | the preflight is the SAME script that was already the production gate, it runs BEFORE the authorization is consumed and its receipt reports zero Chrome launches, zero Provider calls, zero downloads and zero media work; its evidence root is inside the private root, so nothing it writes reaches the public evidence tree |
| the preflight reads the product Provider database | the preflight copies the selected Provider metadata into its owned scratch | it is a local read and a local copy: no Provider is called and no key is read or printed |
| the consumption state is a mutable file in the batch root | a child that is consumed is recorded there | the write is atomic, the file carries an exact key set, the state is bound to the run and the registry, and a consumed child may never be bound again |
| the marker timestamps depend on the clock of the preparation host | a skewed clock could produce a future or a stale marker | the tolerance is bounded and explicit, the window is the creation window of the batch, and the child's timestamp must equal the instant that the batch declared for it |
| the operator entrypoint is now a longer process | a failure after the preflight leaves the private root and the private preflight evidence behind | they are owned, private and outside the public evidence tree; the batch root is closed on every exit path |
| the source child id encodes the order and the BVID | a rename of the frozen registry would change the child ids | the ids are derived from the frozen registry at preparation time and the marker records the binding; a source that does not match its declared identity is refused |

## What is NOT claimed

* No visible run happened. No Chrome was launched, no Cookie was read, no
  Runtime media task ran, no Provider was called, no media was downloaded, no
  real BVID was executed, no blind review was performed, no sentinel was
  produced and no authorization was created or consumed.
* The authority is proven against the PRODUCTION owners with the Windows ACL,
  the OS, the Provider and the network boundaries doubled. It is not a proof
  that a real six-source run succeeds.
* The real adapter is proven on the CONVERSION and on the refusal of a WSL
  path, a UNC path and a null-like value. The production ACL inspection
  against a real target is not exercised offline.

## The next decision

The next decision belongs to the Codex checkpoint. The candidate is ready for
it: the shape, the Windows facts, the exact ACL, the markers, the
lifecycle, the preflight authority, the preflight cleanup, the receipt
validator, the process ownership and the official composition are
implemented, proven offline and covered by the consolidated `813/813` gate.

B-6, B-7 and Stage C remain BLOCKED. No visible run is authorized by this
batch, and the consumed authorization
`authorization-gc-b6b-20261031T054414Z` may not be reused.
