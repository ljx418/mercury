# GC-B6L-R2 Zero-Action And Cleanup Audit

Batch: `GC-B6L-R2 OFFLINE CORRECTIVE`
Date: 2026-10-31

## The zero-action receipt

| Counter | Value | How it is kept at zero |
|---|---|---|
| owned Chrome launches | 0 | the suite never launches a browser: the runner is driven with the pre-existing `NAVIA_B5_TEST_NO_BROWSER` double and the browser plane is driven through the OS/CDP boundary doubles |
| visible windows | 0 | the same |
| Runtime media work | 0 | the Runtime is the local SHARED double, it serves synthetic routes and writes synthetic derived evidence |
| Provider calls | 0 | no Provider endpoint is contacted; the double answers the synthesis route locally |
| downloads | 0 | no media is fetched |
| imports | 0 | nothing is imported |
| media tasks | 0 | the task row is seeded into the synthetic database by the harness, never by a product task |
| Cookie injections | 0 | the cookie file is a SYNTHETIC fixture; its value is a placeholder |
| audio outputs | 0 | no audio is produced and nothing plays |
| tabCapture actions | 0 | no capture is requested |
| focus events | 0 | the browser is a double |
| real source completions | 0 | the sources are synthetic: the BVID is the frozen identity and the derived evidence is a local fixture |
| blind reviews | 0 | no review is performed |
| sentinels | 0 | no sentinel is produced |
| authorizations created or consumed | 0 | the lifecycle driver mints a LOCAL, throwaway grant against a throwaway stage root to satisfy the runner's own grant check; no real authorization file is read, written or consumed |

## The local ACL queries

The Windows ACL inspection is a local host query, not an external action. The
offline suite performs NONE of them: the ACL boundary is doubled in every
case. The REAL adapter is exercised on PATHS only, so no Windows process is
started by the suite.

## The owned-resource audit

| Resource | Result |
|---|---|
| owned Chrome processes | none: no Chrome was launched |
| owned Runtime processes | none: the Runtime is an in-process double |
| owned sequencer or runner processes | none: they are short-lived children that exited |
| owned browser scratch roots | none: every batch the suite created was closed by its owner and its absence was proved |
| owned temporary roots | the suites that create one remove it; the leftovers of the earlier runs were removed explicitly |
| the repository `.navia/owned-browser-scratch` base | not created by the suite: the batch base of the suite is a throwaway temporary root; the S3 case creates and removes its own base under the repository `.navia` and proved its absence |
| the user's Chrome, its profile and its extensions | never touched: the suite never starts a browser |

## The cleanup contract that the batch now honours

* a source runner removes ONLY its own child and proves its absence;
* the preparation closes the batch root and proves its absence;
* a removal failure is TERMINAL: the disposition is `failed`, the code is
  `B6_BROWSER_SCRATCH_CLEANUP_FAILED`, the exit is non-zero and the cleanup
  evidence is retained;
* the final terminal merge happens only AFTER the cleanup is known;
* there is never a broad process-name or directory-prefix cleanup.
