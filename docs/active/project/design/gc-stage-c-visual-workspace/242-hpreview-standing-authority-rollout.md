# H-PREVIEW Standing Authority

The reviewed V77 offline harness result is immutable. This authorization
change adds a separately reviewed delta; it does not inherit the older
review over changed files or activate a live operation.

- `navia-preview-standing-user-decision/v1` records the actual user's
  explicit decision. Its scope is purpose, start, expiry, separate local and
  real start ceilings and a shared ceiling, ordered source set and effect
  ceilings. The envelope repeats that scope and binds the decision digest.
  No code automatically manufactures an approval, renews it or imports a
  legacy one-shot as a standing budget.
- A future plan binds both authorization references in `authoritySpend`
  alongside the aggregate and phase slot numbers. Public metadata and
  Cookie access are explicit effects.
  Execution Control and Stage Packet mirror the two immutable evidence
  references. The real Node entry validates and debits aggregate and
  per-effect slots, then calls the existing single-run claim. Debits are
  namespaced to the stable underlying decision identity, not a filename or
  the digest of a reserialized copy.
  One follow-on claim per verified predecessor prevents cross-phase forks
  inside the same decision. An interrupted,
  duplicate or ambiguous claim cannot dispatch; a partial debit stays spent.
  Recheck the current control and approval references before debit, before
  externally visible work, and from the running watchdog.
- Current rollout is additive and dormant without a registered envelope.
  Machine plans, artifact identities, graph and source limits, privacy,
  ordered primary-before-secondary admission, hard stop and cleanup remain
  mandatory. Historical routes continue to use their existing binding.
- Remaining rollout: bind a still-valid decision to an accepted successor
  profile (the V76 predecessor, not the retired V74 profile); wire the local
  Chromium qualifier to the same ledger; rehearse both admissions together
  and independently review actual changed bytes. Do not claim the current
  adapter replaces the legacy successor-plan approval check until then.
- The latest historical eight-hour window closed at
  2026-12-07T23:03:44.747Z. Offline engineering is not stopped by that
  expiry, but neither the local nor real effect may run from it.
