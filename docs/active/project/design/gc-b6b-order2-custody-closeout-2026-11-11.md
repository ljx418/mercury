# Order2 Custody Closeout Proposal

Status: COMPLETED AND INDEPENDENTLY ACCEPTED, DATA writes closed. The original
proposal and first stopped attempt below are retained as history, not permission
to repeat. Current control remains authoritative.
It addresses the explicit retained-payload ledger gap identified by independent
lifecycle adjudication, not a product repair or live operation.

Final verification: operation29 plus scope8 retained payload files, four new
outputs, source bytes unchanged, exact payload inventories and unique digest
sets, existing private/public validators passed. Both noncontributors re-read
and hashed the actual records: final submissions
01a1c97b-b420-7ec0-ac55-b1d741875446 and
01a1c97b-b43c-7bb2-8925-678534f86069. Corrected DATA exit0 is separate from
first attempt exit1/outputs0. This closes the retained-payload ledger finding
only. Actual deletion/receipts remain due; exact source scratch absence is
still supported only by owner receipts, not an independent path recheck.

## Exact Data-Only Scope

Run: gc-b6b-binding-observation-20261110T021749Z. Owner: Codex.
Two existing private roots only, identified here by their known custody role:
the operation's owned root and the same observation's next-observation-scope01
directory in the completed maintenance root. Their exact existing private paths
must be read from current scope/receipts, never discovered by prefix search.

After independent scope review and explicit machine activation, create a NEW
`retained-payload-ledger.json` inside each exact root, exclusively (no overwrite), using
the existing buildRetentionRecord owner. Hash regular retained files within
these two roots only; never follow symlinks, cross roots, read user credential
files/vault/DBs, inspect raw media, or use product Runtime/API/network/browser.
Inventory names/types before hashing. Any unexpected media/credential-bearing
file or link stops closeout for adjudication, without deleting or opening it.
The record itself is excluded from its payload digest set; report this exact
scope, rather than claiming recursive self-hash completeness.

Deadline for BOTH roots: 2026-11-17T02:17:49Z (unchanged, never extended).
diagnosisOnly=true, all candidate/review/sentinel/future-gate eligibility=false,
deletionReceiptRequired=true, deletionReceiptState=required-not-received.
The existing validated retention owner and public projection validator may run
as data transformations only, not tests or product imports. No new helper/tool
implementation is included. Save only data/receipts, no script or test changes.

Use structural lstat checks on exact roots, reject symlinks and unexpected file
types, impose a maximum of 4096 regular payload files PER root and fail rather
than truncate. Preserve every
existing raw byte, receipt, scope and deadline. Record duplicate digests as a
unique sorted set: explicitly deduplicate BEFORE buildRetentionRecord, which
only sorts and does not deduplicate. Record payloadFileCount separately in a
new `retained-payload-inventory.json` beside each ledger; that inventory lists
relative filename, type, byte count and SHA-256 for every retained regular
payload. Both new output files are excluded from the payload digest set. Do not
mistake unique hashes for file counts. Create both outputs exclusively without
overwriting existing data; on partial failure preserve any newly created output
and report incomplete custody rather than overwriting/retrying. Re-read and
validate new records before claiming success.
No deletion is included; deletion remains due under the original deadline and
must later have its own exact deletion receipt. No user resource is managed.

Public output, if activated separately, may contain only the existing validated
retention projections and structural adjudication, not private paths, raw logs,
source text, Provider identities or contents. This proposal does not authorize
public evidence publication or manual transcription of a machine-positive gate.

## Acceptance And Boundaries

Both new records validated and independently re-read; source payloads unchanged;
exact deadlines preserved; records and projections have no defects. Source
scratch deletion remains receipt-supported only, not upgraded to independent
exact-path proof. Readiness1 plus media1 remains total2. This is custody closeout
only: B6/T2/B7/C stay OPEN; all prior invocations stay spent, live overlay null.

On unexpected state, stop the DATA operation and retain the original records.
No ordinary validation failure authorizes a retry, overwrite, cleanup sweep,
new test gate or new product diagnostic.

## Reviewed Same-Batch Classification Correction

The first DATA attempt exited1 before creating either output: its preliminary
filename guard matched the existing secret_scan.csv audit report. This attempt
remains stopped, not converted to success. Both independent reviewers accepted
one exact correction: in the OPERATION root only, the relative path
`private/evidence/bvid-2-BV1QcYx6VEAj/secret_scan.csv` is a 36-byte regular audit
file whose SHA-256 is
`a9ba5e618b05fc7103bfcae89ae8efb7b0e1611beb61affb807a4296d7a003c2`.
It contains only the scanner's CSV header, not a comprehensive scan proof.
Accept only that exact path AND byte identity as a counted/hashed audit payload;
no basename-wide exception. All other restrictions remain. Any continuation
requires a fresh explicit corrected DATA activation, not reuse of attempt1.
