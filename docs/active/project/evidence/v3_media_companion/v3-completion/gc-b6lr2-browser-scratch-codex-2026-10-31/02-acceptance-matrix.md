# GC-B6L-R2 Acceptance Matrix

| ID | Required proof | Failure condition |
|---|---|---|
| S1 | One process-level six-source lifecycle uses six distinct, predeclared source children | Any child shares or deletes a sibling/batch root |
| S2 | Batch owner closes on prepare-only, dependency/preflight failure, spawn failure, signal, sequencer failure and success | Any owned root remains |
| S3 | Real ACL adapter receives a canonical `C:/...`-style path | `/mnt`, UNC, empty or null-like path reaches PowerShell |
| S4 | ACL output has exact structured principals and owner facts | `null`, `"null"`, malformed, duplicate or unexpected entries pass |
| S5 | Prepare, preflight and source independently revalidate ACL, reparse state, marker and shape | ACL or marker drift is accepted |
| S6 | Every source child is bound to exact run/order/BVID/registry | Cross-source, stale or reused child is accepted |
| S7 | Official prepare path invokes production preflight after scratch creation and before authorization | Operator must manually order incompatible commands |
| S8 | Preflight resolves the launch plan while the actual fixture exists | Empty parent or deleted fixture is treated as proof |
| S9 | Creation is transactional and rolls back after every post-`mkdir` failure | ACL/setup failure retains a root |
| S10 | Source/batch cleanup failure forces failed disposition, stable code and non-zero exit | Cleanup failure remains informational |
| S11 | `prepareCandidate()` uses its injected environment | Ambient `process.env` changes authority |
| S12 | Receipts expose only digests, enums, counts and stable codes | Paths, ACL text, Cookie state or command lines enter public evidence |
| S13 | Focused, affected, execution-control, stage-packet and one consolidated offline suite pass | Any required gate fails or external action occurs |

The acceptance implementation must add mutation/process tests for every row. Static
source checks may supplement but may not replace executable composition proofs.

