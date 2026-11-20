# GC-B6L-R8 Risks And Next Decision

Batch: `GC-B6L-R8 OFFLINE CORRECTIVE`
Date: 2026-11-01

## The risks that remain

| Risk | Why it remains | What bounds it |
|---|---|---|
| the identity describes the environment, not the closure | the closure deliberately excludes the tool-root dependency trees, so the interpreter environment is an EXTERNAL tree | the identity binds the binary digest AND the implementation, the version AND the digest of the installed distribution set; a drift is refused before the authorization |
| the environment probe runs the interpreter | the identity may only be derived by the interpreter itself | the probe is a bounded, read-only script that prints a normalized, sorted distribution list; it starts no browser, reads no Cookie, calls no Provider and downloads nothing |
| the identity is a digest, not a package list | publishing the package names would leak the environment layout | only the count and the digest are published; the names stay inside the probe output |
| the isolated Runtime runs against the product state | the preflight starts a local Runtime for its verification | it is a local process with an owned database, an owned task root and an owned log root; it performs no media work and calls no Provider |
| the preflight reads the Cookie NAMES | the preflight inspects the authorized Cookie file | the names and the count only: no value, no value length and no content ever enters the receipt; the integration uses a SYNTHETIC owned cookie fixture |
| the public metadata endpoint is doubled offline | the offline suite may not request the public endpoint | a LOCAL double answers the frozen six BVIDs; the production endpoint is untouched |
| the real Runtime integration is slow | it starts a real Runtime and waits for its health | the cost is paid once per suite run and it is the ONLY proof that the executed path works |
| the R7 settle-once owner and the cleanup order are untouched | they are proven and green | the GC-B6L-R7 suite still passes unchanged |

## What is NOT claimed

* No candidate entrypoint was invoked by this batch. No Chrome was launched,
  no real Cookie content was read, no external Provider was called, no media
  was downloaded, no real BVID was executed, no blind review was performed,
  no sentinel was produced and no authorization was created or consumed.
* The real Runtime integration proves that the SNAPSHOT's own production
  preflight starts the local Runtime with the prepared interpreter and answers
  its local routes. It does not prove that a six-source candidate succeeds.

## The next decision

The next decision belongs to the Codex checkpoint. The candidate is ready for
it: the environment identity, the parity, the drift refusal and the real
Runtime integration are implemented, proven offline and covered by the
consolidated `875/875` gate.

The Stage B candidate authorization remains UNCONSUMED and has no run id. The
post-corrective preparation entry that the GC-B6L-R6 checkpoint allowed has
been used by the blocked candidate, so the next candidate entry needs a fresh
explicit authorization.

B-6, B-7 and Stage C remain BLOCKED. No visible action is authorized by
this batch.
