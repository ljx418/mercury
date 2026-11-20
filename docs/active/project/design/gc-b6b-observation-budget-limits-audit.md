# Observation Credential Budget Evidence Limit

Read-only audit,2026-11-10. No change to the consumed authority or its original
receipts; no new execution or permission is granted.

The consumed private observation authority contained credentialReads:1. The
operator checked equality with that constant, but provided neither a physical
read counter nor a cross-process first-read enforcement boundary. The record
did not define whether read meant Cookie parsing, vault access or logical use.
Consequently actual credentialReads=1 or0 is NOT established by its evidence.

Independent McClintock audit01a1c18b-64c5-73d0-a685-08782f6773fb identified
multiple real code seams: preflight inspectCookieFile reads/parses the authorized
file; the media runner has its own inspection and parser; Provider owners can
read their secret store. Cookie injection28 and comprehension attempts4 are
different facts and cannot stand in for those reads. Static seams alone do not
prove this run's exact count or a budget violation. Actual physical count remains
UNKNOWN. No credential file, key, DB or media content was read during the audit.

Acceptance of the run's first binding-refusal branch and actual negative result
does not certify every invented internal numeric budget. Standing user Stage B/C
scope permits necessary credential use, but is not a substitute for measurement
or a reason to retrospectively redefine the old1. There is no evidence here of
credential leakage or Provider substitution; do not invent either conclusion.

Before a future live binding, explicitly define credential SOURCE/PURPOSE scope
separately from physical read facts, their actual owners and unknowns. Any numeric
limit retained must have its enforcement/evidence owner. An unspecified counter
cannot become zero or compliant by default. Preserve the old record and disclose
any revised scope semantics before activation; do not silently reuse its budget.

The proposed two-file post-exit accounting correction remains budget/schema
unchanged and unactivated. Its tests cannot certify this separate evidence gap.
No future live operator is ready until both its concrete code and exact next
scope have been independently qualified.
