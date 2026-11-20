# GC-B6L-R4 Zero-Action And Cleanup Audit

Batch: `GC-B6L-R4 OFFLINE CORRECTIVE`
Date: 2026-11-01

## The zero-action receipt

| Counter | Value | How it is kept at zero |
|---|---|---|
| owned Chrome launches | 0 | the suite never launches a browser: the runner is driven with the pre-existing `NAVIA_B5_TEST_NO_BROWSER` double and the browser plane is driven through the OS/CDP boundary doubles |
| visible windows | 0 | the same |
| Runtime starts | 0 | the Runtime is the local SHARED double; the isolated Runtime of the PRODUCTION preflight is skipped by the `NAVIA_B5_TEST_NO_RUNTIME` boundary |
| Provider calls | 0 | no Provider endpoint is contacted; the production preflight copies the selected Provider METADATA locally and never calls a Provider |
| public metadata requests | 0 | the production preflight reads the public view endpoint through the LOCAL `NAVIA_B5_TEST_METADATA_BASE_URL` double: no request ever leaves the machine |
| downloads | 0 | no media is fetched |
| imports | 0 | nothing is imported |
| media tasks | 0 | the task row is seeded into the synthetic database by the harness, never by a product task |
| cookie injections | 0 | the cookie file is a SYNTHETIC fixture; its value is a placeholder |
| audio outputs | 0 | no audio is produced and nothing plays |
| tabCapture actions | 0 | no capture is requested |
| focus events | 0 | the browser is a double |
| real source completions | 0 | the sources are synthetic: the BVID is the frozen identity and the derived evidence is a local fixture |
| blind reviews | 0 | no review is performed |
| sentinels | 0 | no sentinel is produced |
| authorizations created or consumed | 0 | the lifecycle driver mints a LOCAL, throwaway grant against a throwaway stage root to satisfy the runner's own grant check; the operator entrypoint never consumes an authorization |

## The BOUNDARY proof of the early stop

The production preflight counts EIGHT process-level boundaries and the
counters record whether a boundary was ENTERED:

| Boundary | Entered when the authority is green | Entered when the authority fails |
|---|---|---|
| `dependencyProbe` | 1 | 0 |
| `metadataRequest` | 1 | 0 |
| `cookieResolution` | 1 | 0 |
| `runtimeSpawn` | 0 (the Runtime is doubled) | 0 |
| `fixtureWrite` | 1 | 0 |
| `providerMetadataRead` | 1 | 0 |
| `browserProcess` | 0 | 0 |
| `authorizationAccess` | 0 | 0 |

The proof is therefore not "the final action counters are zero": it is that
the later boundaries were NOT ENTERED, and the positive control shows that
the counters DO move when the authority is green.

## The local ACL queries

The Windows ACL inspection is a local host query, not an external action. The
offline suite performs NONE of them: the ACL application, the ACL inspection
and the path conversion are doubled in every case. The REAL adapter is
exercised on PATHS only, so no Windows process is started by the suite.

## The process and root cleanup audit

| Resource | Result |
|---|---|
| owned Chrome processes | none: no Chrome was launched |
| owned Runtime processes | none: the Runtime is an in-process double |
| owned sequencer or runner processes | none: they are short-lived children that exited |
| owned browser scratch batches | none: every batch the suite created was closed by its owner and its absence was proved |
| the dedicated base | the base directory exists and is empty: the batch roots inside it were closed by their owner |
| owned temporary roots | the suites that create one remove it; the leftovers of the earlier runs were removed explicitly |
| the user's Chrome, its profile and its extensions | never touched: the suite never starts a browser |

## The cleanup contract that the batch now honours

* a source runner moves its child to `closing` BEFORE the removal and to
  `consumed` after it, so a crash between the two steps still leaves a child
  that may never be recreated or reused;
* the preflight child uses the SAME transition and a failed removal leaves it
  in `closing`;
* a source runner removes ONLY its own child and proves its absence;
* the preparation closes the batch root and proves its absence;
* a removal failure is TERMINAL: the disposition is `failed`, the code is
  `B6_BROWSER_SCRATCH_CLEANUP_FAILED`, the exit is non-zero and the cleanup
  evidence is retained;
* the final terminal merge happens only AFTER the cleanup is known;
* there is never a broad process-name or directory-prefix cleanup.
