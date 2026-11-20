# Bounded SourceProof Governance Reference Continuation

This is a governance-only design, not implementation activation or product
acceptance. Do not edit source while full-runtime-02 on final40 is running.
Both noncontributors returned bounded design READY: Rawls submission
01a1cf1d-aa1e-7153-ab62-52332a6f3ee7 and Nietzsche submission
01a1cf1d-aa4d-74c2-80d0-fe545227dd02. Main Codex remains the contributor.

## Problem And Scope

The historical SourceProof checker pins historical D1 manifest11a3ddc6. The
independently accepted governance-only D1 amendment now has manifest02dde152.
Changing the SourceProof package itself would alter a production-pinned trust
anchor. Preserve its ENTIRE manifest0f0ca034 and every package byte, production
pin, Node pin, public schema, quality rule and qualified helper.

Only two existing source paths may subsequently change under a separately
activated harness scope:

- scripts/verify_gc_b6b_source_proof_policy.py
- scripts/test_verify_gc_b6b_source_proof_policy.py

Fixed read-only-by-use DATA lives in this directory's
source-proof-reference-continuation/ subdirectory: amendment.json, review.json
and baseline/ containing exactly seven byte-exact .before.txt blobs for the
SourceProof checker/tests, historical D1 manifest/freeze/review, and historical
execution-control checker/tests. No executable helper or new product producer.

Platform custody clarification after actual static review: these repository
files live on the Windows-mounted worktree and report POSIX mode0777. They are
NOT claimed to have an OS-enforced non-executable bit or POSIX read-only mode.
They are public historical source/metadata bytes, not secrets. The exact fixed
.before.txt names are data-only inputs to read/hash/strict JSON parsing; no
import, compile, eval, subprocess or interpreter dispatch consumes those blobs.
Their authority is the approved exact inventory and hashes, not reported mode.
This is a bounded DATA-custody amendment, not an ACL bypass for browser scratch,
private credentials or runtime artifacts. No Windows ACL operation, executable
probe or mount-policy change is needed to verify public source-byte custody.

## Trust And Validation

The fixed repository execution-control sourceProofReferenceContinuation slot
pins the fixed amendment/review paths and hashes, amendment identity, approved
status and explicit non-revocation. Resolve from the checker repository, never
CLI/environment/caller directory. The control is the authority: recomputing a
record's own digest cannot approve it. This does not detect rollback of that
trusted control itself and must not claim to.

Strict records reject duplicate/unknown keys, malformed types, noncanonical or
escaping paths, links, missing/extra inventory rows and mismatched bytes.
Authorize EXACTLY THREE old-to-current reference continuations: D1 manifest,
SourceProof checker and SourceProof tests. All other historical references are
still mandatory and must equal actual current bytes. Bind final source hashes,
the seven baseline blobs and the complete unchanged package inventory.

Run the unmodified actual current D1 verifier. Reconstruct historical D1
manifest integrity using the three metadata blobs and unchanged current payloads;
verify historical references using the two historical execution scripts and
unchanged remaining references. Compare the already accepted D1 amendment:
only its three metadata files and two governance reference identities differ.
Never skip a mismatching reference or accept a generic old-or-new hash set.

Draft remains shape-only with implementationAllowed:false but still requires
the trusted continuation and current D1 integrity. Frozen mode preserves ALL
existing manifest, independent review, policy, schema, reference-set and baseline
source checks. Reject foreign verify(directory=...) continuation roots; isolated
verify_shapes fixture mutation tests remain allowed.

Finalize source/blobs and amendment inventory, obtain actual independent final
review, then pin both record/review in control. Do not embed an amendment's own
eventual digest in source that the amendment hashes. Integrity verification is
repeatable, not a new once-only invocation claim.

## Qualification And Impact Reuse

Required complete-file negatives: missing/unapproved/revoked authority; foreign
root; stale/substituted/self-recomputed record; missing or drifted blob; wrong
final source; extra continuation; unchanged-reference or public-payload drift;
invalid current D1; duplicate keys and draft/frozen distinction. Include real
unmocked frozen and draft positives. Preserve before bytes and negative results.

Only AFTER actual complete Runtime40 original0/wrapper0 and exact owned cleanup
may independently justified impact reuse be considered. It requires all Runtime
inputs, entire SourceProof package, D1 package, product/Node pins and seven
qualified helpers unchanged and proof the new checker/DATA are not Runtime
inputs. This is Runtime40 scoped reuse, not a claim it executed new governance.
Sequencing amendment: Nietzsche submission01a1cf27-a843-7f21-8004-d2f7f48e566d
independently confirmed WHOLE StageB does not consume this checker/control/DATA.
It may therefore qualify held40 FIRST after actual F4 success and exact cleanup,
while ALL source remains held. Any later reuse is scoped to its unchanged
product/Node/package/helper inputs, not proof of the new governance code. Require
an exact impact comparison, complete affected checker tests, real D1 and
SourceProof package checks and independent final review afterward. If an amended
path reaches StageB inputs, rerun the whole gate on final pins instead. This is
explicit sequencing, not a waived or suppressed checker failure. No automatic order2,
fresh-six, host review, B7 or Stage C activation follows this document.
