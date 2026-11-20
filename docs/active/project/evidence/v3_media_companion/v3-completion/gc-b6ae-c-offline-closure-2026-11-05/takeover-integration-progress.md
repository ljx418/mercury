# Codex Takeover Integration Progress

This is an interim implementation record, not a signed closure package or I1
decision. The earlier handoff and failed attempts are preserved. The active
writer is determined by `gc-b6ae-c-codex-takeover.md`, not by the old handoff.

## Current Coordinate

V3 / V3-5.10 / Stage B / B-6 / GC-B6AE-C offline closure. The last product
checkpoint remains GC-B6AD. D1 is a versioned contract milestone, not product
acceptance. All 75 duties plus ENCODING remain; independent I1 is not passed.

## New Executed Evidence

| Scope | Actual result | Evidence limit |
| --- | --- | --- |
| `test_v3_b6ae_c_operation_deadline.py` | 27 passed, exit 0, 111.27 seconds | Focused request-origin/deadline tests; terminal output retained in coordinator history, not a full merged gate |
| `test_v3_b6ae_c_acquisition_lineage.py` | 8 passed, exit 0, 4.42 seconds | Actual local FFmpeg mux and PCM extraction; downloader/network boundary doubled; no real portal acquisition |
| `test_v3_b6ae_c_sandbox_cleanup.py` | 30 passed, exit 0, 5.79 seconds | Includes real multithreaded launcher and owned namespace parent-death cases; source hashes stable before/after |

The launcher run retains its full private log and original exit receipt. Log
SHA-256: `90690a74128d8887524ed5f0772041a685cd138bc3a6cc5f0772e28c2c3946e0`.
The implementation hashes exercised by that run were:

- `isolation.py`: `cfa0f5656cf69fdac253156a4dc22d2a0b619a307262bbb735f27dcccd474944`
- `sandbox_launcher.py`: `1e85d479ae5e150e0de3ff28f4296e17096f82828ae3594f1912271866973688`

These results do not erase earlier failed attempts or certify later edits.
The acquisition implementation was subsequently corrected for five independent
findings (selected audio, exact transform configuration, carried budgets,
bounded PCM diagnostics and vector retention). The 8-pass result is not a PASS
for that newer source. A subsequent cache/PCM subset recorded 6 passed and
1 failed, exit 1: the test incorrectly used substring matching and mistook the
approved policy ID's word `presentation` for a stored sample vector. The test
now inspects the parsed object's exact fields; its focused correction passed
1 test, exit 0. The full post-correction acquisition scope remains owed.
Failed subset log SHA-256:
`d3ae4827ac8322e0edc023f6a2bdd2964263f0980b33b7743f45dc55503bdbae`.

The real headless player with the Runtime workspace guard also completed with
exit 0; its owned root was removed. Log SHA-256:
`f05b043bc15e6c7674d510231d0da2ee80d7ac02c71b5a0faa195f9c07b481f6`.
Additional receiver-side source-race tests and the sent-double boundary fix
were then authored; this earlier player result does not certify those changes.

In particular, the interrupted full Runtime attempt has no captured original
pytest exit or completed JUnit result. Its outer driver ended with 137; that
is not asserted to be pytest's exit. It supplies no full-suite PASS credit.

## Remaining Integration

### Subsequent Executed Results (2026-11-06)

These are bounded implementation checks, not independent I1 acceptance. Full
private logs and original exit receipts are retained; no historical failure is
overwritten.

| Scope | Actual result | Log SHA-256 / limit |
| --- | --- | --- |
| Durable successful ASR consumption and restart loading | 56 passed, exit 0; source stable | `1343d2ebe2a8644d523e544c268d23dd4ec8e295f3dd76fe68967d5d3aa95855`; ASR boundary doubled, no real model qualification |
| Current source-race headless player | exit 0 | `9a0055d03294ec1cd0e387046aeae0fecb36dba75c845aacc0f52e1995595861`; owned local player, not real portal |
| Three affected frontend suites | 152 passed, exit 0 | `74faffbf3ccaa0e40dd874dd40a4fb0912b2de62b55cae49e614f92bd94512d3`; full extension gate still owed |
| Typecheck | exit 0 | `a1e3af56f6f33c8d1efb5c63cadce74267af1121062216c8d17d9a95d9374d3d` |
| Earlier pre-mux/acquisition combination | 54 passed, exit 0; source stable | `41d21576f65117b55d558f9a32e7c1d599fd8b59230bea0dc577e3eb9422d48b`; superseded by later proof-budget/channel fixes |
| Observer/provenance/budget combination | 102 passed, 2 failed, exit 1 | `9b8a73a885177227f9e15d1d5050684eaa021e1ea4ad47403ca159aff2f5424b`; strict sidecar fixture and early deadline expectation corrected, merged rerun owed |
| Latest acquisition before fixture corrections | 10 passed, 2 failed, exit 1 | `874df1f3f50b4f37513fabf76d954592dd1c11cab06adeb6c634fcdb212afc69`; actual library fixture lacked metadata; AAC offset test confused requested and actual decoded start |

The durable ASR store retains only the exact successful task/source/acquisition,
source/staged WAV hashes and byte length in private bounded metadata. It does
not retain raw samples, transcript text or paths. A restarted service rereads
that metadata; display eligibility still requires exact extraction, cache and
mapping authorities. Failed or incomplete ASR does not become a successful
consumption fact.

The AAC fixture correction uses an independent actual decoder/resampler as its
PTS oracle. For the authored nonzero-start case the observed first PCM time is
1.978 seconds, not the requested 2 seconds. No production tolerance or frozen
origin rule is relaxed. The latest read-only acquisition review also identified
that postprocessor completion IDs need exact source/part binding; this remains
implementation work, not a waived finding.

Subsequent serial receipts:

- Five F2 suites: 171 passed / 1 failed, original exit 1, source stable,
  log `1bc9964e73058289c2b6e0834663dd3017a5efcb083899b547dd4279fd923cd9`.
  The remaining failure was the provenance fixture's obsolete finalizer
  argument, not a passed production proof. It was corrected without weakening
  its actual-media/identity assertions.
- Acquisition/remux and that corrected provenance case: 69 passed, original
  exit 0, source stable, log
  `33051810841bebdb462aba99279eeef57efb6b1ac8c213d5433ed58b1c2d8915`.
  This exercises the real pinned downloader's postprocessor hooks and valid-ID
  substitution refusal. The selected CID/format provenance question remains
  under bounded architectural review; part-ID binding alone does not close it.
- Official v2 sequencer handoff plus three actual runner branches: 0 passed /
  4 failed, original exit 1, source stable, log
  `47818423fa1a4be18cf155721f6699f1a81e4850170a72febd5251e6c53a523d`.
  Full-text evidence was missing from the six-source fixture, and runner
  fixtures still inferred a legacy derivative path instead of consuming the
  actual immutable publisher's stored relative path. Fixture corrections are
  authored; no rerun credit is claimed yet.

A fresh read-only F1 review identified workspace semantic/display mixing,
transient physical copies beyond the admitted quota, and missing verification
reads/early failed-work counters. Implementation now filters workspace
operations against the current exact binding/head, uses same-filesystem moves
for installation, and persists borrow/read/decode-reservation counters where
the work occurs. Sandbox handoff, remaining-I/O charging, post-decode failure
measurements and actual physical-byte regressions are being integrated.
These are original binding/storage/counter duties, not new gates or waived
findings. They still require serial execution and independent followup.

The subsequent three-file F1 combination (`workspace_counters`,
`takeover_recovery`, `p2_display_operation`) passed 42/42, original exit 0,
222.39 pytest seconds. Service/isolation/store/cache source hashes were stable
before and after. Full log SHA-256:
`2bd8fe3a94846508b788ad828aa1889a9752e80d0fe8bfc9657df9c44224f667`.
It covers current workspace-head isolation, actual cache+decoder read totals,
early failed attempt retention, recovery and the corrected P2 positive path.
It does not replace physical transfer peak tests, hard-crash interleavings,
the full Runtime gate or independent all-duty review.

The physical-move and read-allowance combination then passed 13/13, original
exit 0, source stable, with retained JUnit and full log SHA-256
`9077d07d1f596739cefe2121c63d841b4b2fc205cf4d5d3cecbb9414239507f3`.
Twelve actually encoded high-entropy PNGs exceed 56 MiB; simultaneous logical
and allocated bytes are measured at both transfer phases and partial failures.
The small decoder cases retain actual measurements after collection/cleanup
failure. The installer boundary test does not itself certify production
failure/recovery quota release: its independent accountant is not wired to the
constructed service. That separate lifecycle proof remains with the real
service/recovery suites.

The next official handoff/runner attempt still failed 4/4, original exit 1,
source stable, log
`466d5296af1c89adf95efcb8ebbd71dd40775b275496303b38a15adbc94b3e2b`.
It exposed actual composition defects, not a passing candidate:

- Runtime evidence includes its declared relative reference and excerpt; the
  capture writer serialized those extras into JSONL but projected them out of
  the complete bundle document. The writer now uses one exact eight-field
  projection for both, rejects unknown fields, and keeps the strict reader.
  Baseline/extended-metadata/unknown-field focused tests pass 3/3, exit 0
  (terminal evidence only; final merged log still owed).
- Runner accounting tested `.length` on the journal result object instead of
  its valid `rows`. The corrected condition requires operation identity,
  `state:valid` and nonempty rows; unknown journals still fail closed.
- Frozen PROJECTION-02 requires derivative-owned chapter IDs. The actual new
  projection inherited legacy generated IDs. A proposed harness relaxation
  was rejected in independent review and restored before acceptance. The new
  projection must preserve derivative IDs and rebuild its timeline/mindmap
  references while legacy v1 remains unchanged; this is product implementation
  work, not permission to accept two ID domains.

The selected-source observer's initial actual pinned-library run recorded
14 passed / 1 failed, exit 1, source stable, log
`6e3ce17b47c422941169d8e4dafd7df6a701d95c7b3e41394f2f26a8c6b01a8f`.
The exception fixture targeted a branch not entered by DASH. It now triggers
the actual extractor unwind; main also wired exact source/part/CID/format
marker checking. The integrated rerun is not yet a passing receipt.

Later bounded receipts and corrections:

- Workspace/counters plus the actual extractor-unwind case: 5 passed, original
  exit 0, source stable, log
  `ba23f17321d29b7a1b3cb1bf925340789114853e80f5fa4e92ed38b07af885c4`.
  Verification now checks the original work deadline after each measured read.
  The pinned CLI handles extraction unwind as status 1, not RuntimeError;
  the test requires observer invalidation, one extraction, no marker and
  restored/cleared state.
- New projection identity: 15 passed, original exit 0, source stable, log
  `dea9836011c7cfd32b9e54aba51893f169c593a9f37f57327f610f91d6f5935c`.
  Actual authored publication preserves D chapter IDs, section references and
  unchanged legacy v1 bytes. This is not full Runtime PASS.
- The first integrated source-observer/acquisition/remux run recorded 94 passed
  / 1 failed, original exit 1, log
  `8f13d159b7ce544a6fb96e9635f8165eb5d27c26ebad8bae8a2a9ebc3399f0cc`.
  The remaining fixture exception assertion was then verified as above.

The visual materializer reconstructs `part_count=part_index` and duration 1.0
as placeholders. These are not authoritative metadata. Requiring equality
with the observed total page count or duration would refuse normal subtitle-
first acquisition. The frozen page preimage contains exact source/BVID/
playback-unit/part, not those auxiliary values. The correction removes these
extra equalities while retaining selected-page existence, bounded metadata,
exact BVID/CID/part/index, attributed formats and all actual container/audio
timing bounds. This is contract alignment, not frozen-limit relaxation. Its
final integrated execution remains required.

The contract-aligned official handoff/runner run reached all six actual local
captures and passed all three real runner branches. Its whole command still
exited 1: four handoff subcases failed (parent plus four children gives five
failed TAP records), log
`1af7ca3184ab24f2359d5dc3ee771f7bb76d818366fa3fafdd58e3d2f3bb99f9`.
Publisher accounting had checked a raw receipt field after stripping it from
public rows. Negative candidates also called a positive-only authority builder
without owning its expected refusal, bypassing final process audit. Corrections
use raw authority rows before projection and catch only the builder's stable
expected refusal; they do not reconstruct evidence or relax positive rules.
The complete handoff rerun and final gates remain owed.

The contract-aligned source observer/acquisition/remux combination then passed
99/99, original exit 0, source stable, with retained JUnit and full log
`c2eaf4bd68d27ab6aba236ab95732cec763f7be294e98a2ccb87d12511b5f304`.
It includes actual materializer placeholder identities on embedded/API paths,
wrong/missing selected source facts, exact selected-format associations,
real local mux/PCM work and optional proof-channel failures. Network/download
boundaries are explicitly doubled; this is not real Bilibili or model-quality
acceptance. Final full-source gates and the independent original-duty audit
are still required.

The corrected official sequencer/publisher handoff passed 5/5 TAP records
(parent and four subcases), original exit 0, source stable, log
`07e0ba582c54c9aac31a14b0e12cba4fddce4f0fbb528d2212c163d5b7b5fbb6`.
The emitted v2 lock, schedule and authority reach the actual publisher;
missing semantic generation, display capture or known accounting is refused
without losing final process audit. Authored review inputs remain doubles,
not independent semantic review or permission for a real candidate.

The complete F1/F3 static crosswalk identified remaining original-duty work:
T06 raw-source deletion needs cross-Runtime worker/FD closure before ACK;
T23 normal UI still consumes the legacy chapter-ID domain and cancels its own
post-commit refresh. Scoped contributors are repairing those paths. Existing
write-crash/deadline hooks have also been moved from the removed copy call to
the actual installation move, keeping the original case IDs. These findings
prevent independent I1; passing focused receipts above do not waive them.

The two updated actual installation boundary cases passed, original exit 0,
source stable, log
`b6a9ebd521d9a0b8700bdf3a8214047b6fff0f5e37a44fd17dd7af9f226b6433`.
This includes a real hard crash after the first installed inode move and
fresh-process recovery, rather than observing an unused copy hook.

The UI semantic-generation and deferred-refresh file passed 17/17, original
exit 0, source stable, log
`5cb3a4f4c4f940f744d39aad9570a8c6392706eb936b1492c61c74ca69c63095`.
The bounded read-only followup found both UI findings addressed. The same
frontend driver has now completed with source stable: typecheck exit 0,
full Vitest 90 files/883 tests exit 0, build:e2e exit 0. Logs respectively:
`5f84bf51ea974b88875f044fa044f95d7d6b2b3d3e3f114cbfd5c86e573a9658`,
`0f92df85fc9856bf7ec51d4db69237ca8d9e58fb02e593797fad2460c6b542cc`,
`951c45f1128d373fd448863db8443a32af368534f0af9cca710dcbf2e5a02342`.
Vitest reported 2708.16 seconds, including 2367.65 seconds of environment
initialization. The long silent interval was observed through its live handle,
not used to restart the suite or fabricate a result. This closes that frontend
execution scope, not the Runtime, Stage B or independent I1 gates.
The driver's before/after inventory covers frontend `src` TypeScript/TSX;
it is not an executed-candidate seal of entrypoints, dependencies and every
configuration input. The final closure inventory remains separately required.
Raw-source deletion is being repaired with durable leases and inherited
shared inode locks: only an exclusive barrier after revocation and verified
borrower closure may acknowledge deletion. No new public failure code or
schema, blanket process scan, unrelated signal, timeout reset or raw copy is
authorized by that implementation.

SOURCE-02 now has one strict millisecond-UTC/calendar/lifetime parser. The
receipt producer validates the complete frozen shape before any write;
reservation and publication bind the original creation and expiry instants
without normalization or refresh. The parser and admission-intent unit scope
passed 70 cases, original exit 0 (terminal evidence only, not a retained full
gate receipt). Actual cache-writer/borrow and final publication integration
remain to be verified after the cache owner freezes. Expired strict historical
receipt metadata is not erased merely because raw borrowing is no longer
allowed. This is original-duty work, not a new gate or relaxed TTL.

The noncontributor F1/F3 review confirms the original packet permits layered
T24 real-player proof and separate T23/F4 real-Runtime authority/capture proof.
The player's workspace boundary double must remain explicit; it cannot prove
Runtime authority behavior or independently close I1. Their shared target/hash
contract and current-source guards still require the final duty crosswalk.

The consolidated F2/F4 static followup retains four original-duty findings:
raw JSON duplicates must be refused at the HTTP entrypoint, schema errors must
not echo caller values, the worker must enforce the frozen input dimensions
and probe allowance, and the normal v2/private-root sequencer path must not
apply the legacy authority's final exit condition. Main has patched the first,
second and fourth, with API negative cases and the actual private-root setting
in the handoff test; the decode owner is implementing the third. None has a
new current execution receipt yet. Acceptance-side reuse of the product seek
digest owner remains a separate implementation obligation. These are not
waived by the earlier 99/5/17 focused passes or the contract fixture verifier.

The current active-control overlay verifier exited 0 and the D1 verifier
reported 26 schemas, 230 supplied shape cases and 40 manifest payloads, exit 0.
Those results establish control/contract integrity only, not product behavior
or completion of the 75 original duties and ENCODING.

The cache deletion owner and SOURCE-02 cache producer are now frozen for
execution, not accepted: durable lease registration precedes verification;
parent release closes its descriptor without unlocking an inherited reader;
even zero registry rows still require the exclusive inode barrier. The bounded
noncontributor reread found no additional definite barrier bug, but caught the
exception-side revocation classification. Main has unified it with the normal
outcome path. Authored tests now cover real service revocation at worker poll,
slot wait and frame collection, plus the independent namespace/FD barriers.
The cache-only run first retained 15 pass/1 fail, original exit 1, log
`20a3adbc2ddff7b94e566dd8871cb5473fea9bed55c74aaa85f5474eeed80ec8`.
The expiry fixture's clock callback captured a variable later rebound to a
Future; renaming that clock variable fixed the test, not the production
barrier. The subsequent cache scope, including actual LRU hashing, passed
17/17, original exit 0, bound sources stable, log
`ea032dc7fb0086c4cfcf4417b2eda780076102905a9e856ebb112ae948af1853`.
The three real-namespace cases and service-head cases remain unexecuted on
the final decode bytes, so this is not complete T06 closure.

The A11 acceptance-specific digest implementation has been removed. Capture
and reread now batch targets through a bounded private bridge to the actual
sealed product `seek.py`, using the explicit prepared interpreter with `-I -B`;
missing or failed ownership has no local hash fallback. Test readers now pass
the same explicit authority. The first lightweight run retained original exit
1, 4 pass/1 fail, log
`a7553fc9563f35d1ca0540fa38b66033347cd0fdeaae575e59aa734ec0965592`:
aggregate Runtime initialization loaded unrelated native libraries in the
bounded child. Loading the exact product modules without those ancestor
initializers corrected the bridge. The new lightweight run passed 6/6,
original exit 0, source stable, log
`aee22bd0b1e1ca53be4fb2eb4adb85e9f197be6a9428113bf5947a45d34e3217`.
This includes the actual shared golden and refusal tests, not real Runtime
capture/reread execution. That full composition remains owed. Schema gateway
result shapes and frozen digest preimages remain unchanged.

The request-only parser rejects forbidden negative-zero, unsafe-integer and
lone-surrogate tokens before lookup, in addition to duplicates/nonfinite
numbers. Ordinary finite ratios and integral float spellings are preserved;
the legacy derivative reader is unchanged. Its small parser-domain test passed
1 case, exit 0 (terminal evidence only). Public display failures now use the
exact ADJUDICATION literal `Display operation unavailable.`, never internal
exception text. The one parser test alone did not establish HTTP behavior.
The subsequent source-admission/authenticated-API scope passed 81/81,
original exit 0, nine real-decode commit-gap cases explicitly deselected,
bound admission/cache/store/API sources stable, log
`b179a097209da7d6ea0cb16188ec6bd07effad7d38b6487a7e549b0c4cc5a8f8`.
This includes the actual HTTP raw-token and fixed-copy refusals, strict cache
writer/borrow lifetime, historical compatibility and no-slot/no-decode
admission assertions. It does not prove the nine publication races, decoder
phase limits, final full Runtime regression or independent I1.

Input dimension and cumulative probe checks are authored. The remaining
probe watchdog work is substantive: the frozen 10000ms probe allowance must
stop a blocked native probe before it returns, independently of the overall
operation deadline. A return-time rejection alone is not credited as a hard
phase limit. The worker owner is preparing the bounded enforcement change;
no new threshold, denominator or acceptance matrix has been introduced.

The first real namespace/service/publication cohort retained original exit 1,
3 pass/16 fail, source stable, log
`34349daff79e765b45a99bd99b903059c3c2d8bea4cc37b106462ce71b17ffa7`.
The three actual namespace/inherited-lock cases passed; the failures exposed
a main-authored parameter omission between `_fail()` and `_abort()` while
persisting private measurement completeness. The omitted argument raised
NameError in terminal handling. Main fixed that propagation and started one
merged serial rerun; no failed case is credited from that earlier cohort.

The new implementation note is
`design/gc-b6ae-c-worker-phase-accounting.md` under the project documentation.
It distinguishes exact event accounting from potentially incomplete physical
measurements, the private durable flag from public schemas, and initiating
deadline termination from verified final cleanup. Final I1 remains open.

The merged runtime scope then retained 91 pass/9 fail, original exit 1,
source stable, log
`9b61fe6db33afc140176937e4f20a2058e70337f80cc4778386bb6825373d0b8`.
Its actual 10000ms/30000ms blocked-native watchdog, real-media snapshot,
input guards, namespace/cache barriers, service revocation, unknown-success
refusal and normal API publication cases passed. The nine failures were the
new fixture's `failed` expectation versus the original `stale / SOURCE_DRIFT /
complete` mapping. The exact stale assertion was corrected against D1 P02,
with null publication references and private measurement checks retained.
Those nine subsequently passed, original exit 0, log
`821b66d8b27af07f42fcd34760013d70bb665cbd31cd4b2b8c5423539446192a`.
Neither result is a passing all-runtime merged gate.

The next four-file F4 scope retained original exit 1, 72 pass/5 fail TAP
records, stable source, log
`f3f4e3359bfb644c54875d35b518bdaadf25d4a75ee529f8eea947e8ba1b6234`.
Product-owner capture/reread, actual runner branches and strict bundle
negatives passed. The handoff parent and four subcases failed because adding
the normal private-root context correctly required a sealed snapshot, which
the old relocated fixture had omitted. The fixture is being corrected to
execute the unchanged snapshot sequencer with real guards, not disable them.

Independent reread also found a private counter/attestation atomicity gap.
Staging and failure now store the merged counter body and completeness
together; failure/lost response drops certainty and worker reads are not
added twice. The actual three durability/restart tests plus a source-race and
normal-publication control passed 5/5, original exit 0, source stable, log
`a5f6bf8cb97f0ede0f0a09ca8004fe251db4baad784d775eeb56e208bacbff3d`.
Original journal facts remain independent. Final complete-runtime/Stage-B
receipts and the original-duty independent I1 are still required.

The first genuinely sealed normal-context handoff attempt retained original
exit 1, stable source, log
`923e8cbc11fa80cfe90ba037f741609f47e3ca5d85f488576a282ac311d02c2d`.
Its real dependency guard refused the owned copied Provider metadata database,
which lacked a selected/verified metadata row. The fixture now bootstraps only
that owned copy; it does not replace the production metadata probe, access a
real Provider, or alter the original composition database.

The corrected normal-private-root sealed handoff passed 5/5, original exit 0,
no signal, source stable, 325.946 seconds, log
`70c3112eaf305811e290408a82da8a4a7c7f2b9d68486ef461dfd41a3600b6ed`.
The actual snapshot sequencer passes closure, contract, dependency and browser
authority guards before issuing its synthetic test grants and precommit. Its
v2 lock remains authoritative despite an ambient v1 mode, and the publisher
refuses each missing required binding. This layered proof uses an authored
source-entry fixture sealed before execution and synthetic dependency artifacts;
it is not an untouched candidate, model capability or independent review proof.
The separate actual-runner/capture cases retain their own narrower evidence.

One complete Runtime `pytest tests/ -vv` is now running serially against the
frozen current product/test/harness/contract inventory, with explicit owned
basetemp, interpreter environment identity, retained log, original exit and
JUnit output. Its result is pending, not a pass. The complete Stage B gate,
per-duty execution crosswalk and fresh noncontributor independent I1 follow.

Two noncontributor bounded rereads subsequently found no remaining
counterexample in those specific repairs. Goodall checked the actual sealed
handoff fixture, normal private-root guard composition, v2 final exit, request
parser/public copy and hard-phase mechanism; Helmholtz checked atomic private
counter attestation and the retained five-case JUnit/restart evidence. Neither
ran tests or changed implementation. Both explicitly withheld whole-package I1
until complete gates and the original-duty/ENCODING crosswalk are available.
These bounded observations do not change the current gate or grant actions.

The first complete current Runtime attempt is now terminal: 2108 passed,
19 failed, 3 skipped, original exit 1, no signal, source stable across 1440
recorded inputs. Pytest reported 2421.30 seconds; the retained outer driver
reported 2497.076 seconds. Log
`ac882770f5ab0ef2bee6672f59b9f3009f8d739a354d64a754dc3eb6fc0030d6`,
JUnit `bb6d0b6f4769ac097262c74e2f33629fd1b8ed8fbe46d73deb5626091d5a0f72`,
private receipt `70202ad7ac8a961ce70e87a851e314dd0977b6427b14860ded58ee4444bab691`.
The queued complete Stage B command did not start because its Runtime
prerequisite was non-positive; it is not a failed Stage B execution.

The three skips are the unchanged WP-B C7 real external-seed cases with
`NAVIA_WP_B_SEED_MEDIA` unset. They are external-input blocked, not passes or
evidence for the new authored local-import integration. No required new decoder
capability is credited from a skip.

Terminal traces confirm six repair groups: precommit crash counter retention
(one case), invalid-media capacity-race fixture (one), global synthetic clock
interfering with parent phase observations (thirteen), OS-only success without
decoder phase attestation (two), forced-close expectation on a live raw lease
(one), and a blanket private-tree-empty assertion counting D1 control locks
(one). Existing constraints stay intact. Main has applied narrow test repairs,
including pre/post-crash SQL equality, scoped deadline clocks, real race media,
unattested-response refusal, explicit borrower closure and an exact typed/mode/
owner/zero-byte control-lock allowlist with payload-injection negatives.
Those repairs subsequently passed one concentrated 45-case scope, original
exit 0, source stable, log
`007c5c2867cf90a55e9a04b168b2d4217f205629e6e3b37e3e0a645380223644`.
That scope is not the final complete Runtime gate; the 19-failure run stays
unchanged.

The actual encoded duplicate-PTS same/different-pixel and nonzero-offset
worker cases passed 3/3, exit 0, stable source, log
`b84d3484a48c30a0dcd41ef91d8cd859926087d9616f48258829129dad56e0c6`.
ffprobe and a separate ffmpeg RGB decode establish the authored file properties
before sandbox assertions. Direct affine worker math does not authorize an
unsupported portal section or replace source-eligibility proof.

Actual terminal-ready authenticated display DELETE (reserved/running/committed)
and PNG/read/delete ordering passed five cases in a six-case scope whose original
exit was 1, log
`3a84b1416aed991e23c3fc963a750e2d6f2916284bece5a683c404efe5d637ca`.
The local-import case first failed on a double's nonexistent TaskAudioRef
duration property. After deriving duration from actual staged WAV frames/rate,
it exposed the fixture's wrong assumption that 24 ASR segments produce 24 catalog
records; the unchanged materializer groups twelve segments. That fixture is
being corrected without changing compaction, inventing IDs or reducing its
twelve-chapter target.

The original 60-second CPU-limit probe retained two failed attempts: log
`518667b61aba32e49d018bfd794cd135611991c1b9936ae98fca3aa2a6767db5`
assumed process CPU could not exceed wall time; log
`8091231cbab1c84fe3cf6fedcc694b1972cf703938ca412f3d8f4469b1599de3`
assumed the unshare wrapper reports the inner signal directly. A separate owned
SIGKILL control proves this host instead returns exit 1 with a specific signal-
mask error. The corrected CPU case passed in a two-case scope (the local-import
case failed), original exit 1, stable source, log
`26bafb2963fad21b92115da298f8f26ce120df80dd2aee27e4f97917480ae10a`.
Both actual soft/hard CPU limits remain 60, parent timeout termination was not
called, pipes were closed and scratch disappeared. The last confirmed CPU
snapshot was 61.002911501 seconds, not a fabricated exact killed total or a
claim of zero scheduling/accounting overshoot. Signal interpretation is bound
to the fresh exact wrapper control, not a direct CPU-worker signal receipt.
The private observation digest is
`df9f063e13dd579c75efaa75a0c1da15c559e9d5ce3bab62df15fb42c7f21eec`.
Bounded noncontributor review found no new defect in that CPU branch. It accepts
the control-calibrated masked-signal evidence, not a directly observed CPU-worker
signal, an exact final CPU total or an independently measured cause of the
overshoot. This is not all of T19 or final I1.

After correcting the authored ASR fixture to 288 WAV-timed raw segments (the
unchanged production compactor yields 24 catalog entries), T07 passed alone:
one test, original exit 0, stable Runtime source, log
`bba43f89efc1c4c07f6e1eaf4ecb72b8377e4cf0f0f6e1113aed74f2dfefe86b`.
The real imported media still has eight PNG seeds and twelve semantic chapters;
ASR text/OCR/vision remain explicit authored boundaries, not model capability
proof. Its earlier two failures remain retained.

The source freeze for that terminal attempt was released for the same original
packet. Disjoint contributors completed original-duty assertion gaps. The next
serial scope covers actual v3 ledger bytes/duplicate-key refusal, semantic raw
media refusal and snapshot tool-root identity. Its result is pending; static
completion is not execution proof. No new gate or denominator is introduced
and no external action is enabled. That seven-file scope is now terminal:
408 tests / 404 passed / 4 failed, original exit 1, stable recorded inputs;
log `41201c4f3e728341e96fd6ba660bb885c10059920fb1c525c74ba8def63ceb7d`.
The actual appended v3 wire/schema, raw duplicate/polyglot, raw-media and
snapshot identity negatives passed within that negative scope. Two old
transport doubles omit the now-required committed binding/manifest digest;
two preparation cases stop on tool identity before their intended probe.
Their exact causes are being corrected without weakening the authorities.
The original 213 public leaf mutations all ran, not merely a sampled subset.

An independent normative read also confirmed A14's plain bound Provider-id
free-text refusal is not established by a secret-pattern surrogate. This is
being closed from the already validated private artifact receipt at admission;
it does not authorize a generic vendor-word ban or rewriting original D.
A15 needs a schema-valid source-hash substitution negative through the actual
reader, not only a nonhex schema mutation. Both remain original duties.

The service-revocation/transform-identity scope passed 12/12, original exit 0,
stable Runtime inputs, log
`7d65b21ece8174005578ae848cc6c04df065dfbfe146751e157ca6b320761e02`.
The original six ordered clear/consent cases remain; the two new expiry/LRU
variants use a real decode-mode namespace worker and inherited source FD.
LRU uses a separately authored, actually hashed 512 MiB sparse object and the
unchanged legal minimum quota, not forged sizes or altered source media.
Four transform cases hash owned copies of actual Pillow/NumPy implementation
files before/after a same-size byte mutation. Installed files and versions stay
unchanged, and corrupted copies are never executed. These establish identity
sensitivity, not corrupted-codec execution or a new manifest guarantee.

The original OPERATION-03 workspace rule was then exercised through an accepted
operation and authenticated GET. Lifetime drift produced durable `stale`, but
the workspace incorrectly returned `failed`: one failed/two passed, original
exit 1, stable inputs, log
`1ddf6a146acb6ba3051ef8847c7e3dbdaa9083638a4819e6272cbb6894db2a7a`.
The only product correction removes `stale` from the failed-state branch so it
uses the existing `unavailable` fallback. The unchanged three tests then passed,
original exit 0, stable inputs, log
`36045bf30ecbb3ef94f00952e22f23e9b24b98d7d1c2a8d9468209b392b064b4`.
They retain operation identity, terminal work/cleanup, spent slot, immutable D
and side-effect-free workspace reads. Accepted ordinary failure and dedicated
cancellation keep their distinct original states.

The current frontend check reused the actual three original exit-0 receipts,
rehashing their logs and comparing all 217 recorded input files to current
bytes with zero differences. This is not a new claim that their inventory
sealed every configuration or dependency file. The existing full Vitest log
reports 90 files / 883 tests, not newly repeated or added test passes.

`takeover-observed-execution.py` is a read-only JUnit navigation utility. It
checks retained log hashes/counts and emits testcase observations separately
from original process exits; it never closes a duty. A smoke invocation retained
the first whole Runtime exit 1 / 19 failures / 3 skips and recognized that its
recorded source is no longer current. Node/player/frontend/independent review
are deliberately not inferred from Python observations.

The corrected four-file Node admission scope passed 154/154, original exit 0,
with 1491 recorded inputs unchanged; log
`47d2825dcd073bf4e6623a0d5d28585ed37d161e779d9a42342815160a46d8ac`.
This includes mandatory private-receipt identity checks at snapshot admission,
the same checked snapshot's blind write, ordinary vendor-word positives,
schema-valid source-hash substitution and shared-frame refusals, as well as
the repaired committed transport and faithful O5 tool-root controls. Earlier
four failures remain retained. Bounded independent reread found no remaining
Major in those fixes; this does not certify the complete packet.

That next complete Runtime invocation collected 2156 tests with 1846 recorded
inputs. The two independent preparation reviews then consolidated three
original-scope Majors: missing post-work same-FD source validation; retained v3
ledger replay/conflict/gap integrity; prior-run display events contaminating
current per-source public counts. The ledger counterexamples were executed
with actual append/read/totals owners and exact-owned synthetic roots, which
were removed; facts digest
`39abb8e4b5fdcf26dd5e33504f8a987dc56769e1b1dfd8f676d6263b091039c2`.

The coordinator deliberately stopped the known-incomplete Runtime gate by
SIGINT to its verified owned pytest PID/start/parent/command identity, not due
to an observation timeout. Original exit 2, partial 623 passed, recorded inputs
stable; log
`8d2d996131aed34e534fe6f98e73bbb0ddb7452680a8b7d244809cc741932253`.
This is NOT a complete Runtime pass. The original receipt/JUnit/log remain
unchanged, with a separate private coordinator-stop receipt. Pytest's one empty
interrupted JUnit node is explicitly unattributed, never counted as a pass.
Both owned driver and pytest have terminated; no replacement job overlapped.

All three findings are being corrected together in the existing packet.
The current SOURCE-02 correction has now passed 39 focused cases: eight
service/real-read cases plus 31 cache identity/lifetime/FD cases, original
exit 0, 80.11 pytest seconds. The attempt records 1864 unchanged input files;
log `2dea0597ed20db9bbcc8af15c5b2b54b63c694d49675695592e2ad4ad6d06e6b`.
The allowance cases use a real small FD with authored decoder-read counts;
they do not claim an actual eight-GiB decode. Confirmed durable counts remain
distinct from a read whose counter write failed or whose acknowledgement was
lost. Earlier mutation red and 33-case green receipts remain unchanged.

The retained-ledger/current-run publisher scope returned original exit 1:
16 passed and one parent T22 failed. All new replay, conflict, gap,
wrong-family and actual publisher grouping/refusal subtests passed. The parent
failure was an old private-message assertion expecting cleanupClosed alone;
both generationClosed and cleanupClosed require complete cleanup. Its narrow
test-only correction uses the valid incomplete cleanup state and requires the
exact bundle refusal, null bundle/receipt, missing publication and no staging.
This does not alter the production closure predicates. Its rerun and the
source accounting/deadline affected scope are pending, not claimed passed.

The affected four-file Python attempt is terminal with original exit 1:
33 passed / 4 failed, recorded inputs stable; log
`a75e36dd5bb9d4f51424765825c9da3f84ee4a111b4de9b5f404bdebc5315857`.
The four failures are exactly the committed workspace one-pass assertion and
three durability-body assertions omitting post-work source reads. The narrow
test correction changes only the successful workspace to two observed source
passes and independently records actual same-inode post-decode os.read bytes
for the durability sum. Early-negative paths retain their original expectations;
the body/completeness/restart and no-double-worker-charge assertions remain.
This is not a production count adjustment and its focused rerun is pending.

That corrected focused rerun is now terminal: seven passed, original exit 0,
64.31 pytest seconds, all 1864 recorded inputs unchanged; log
`2d2f6286d0d17150a65e97c77f1d21efbd27028247760f7c048162115f2a40b7`.
The noncontributor Runtime reviewer independently checked the 39-case and
seven-case original receipts, log hashes, JUnit and current source bindings,
and closed the concrete SOURCE-02 finding with its related accounting scope.
This is bounded finding closure, not an I1 or complete Runtime PASS. The
ledger/T22 corrected real composition is still running serially.

That composition is terminal with original exit 1, 16 passed and one parent
failed; log `09c6167dd2f6b85049db2be6c4ca46310ccb02d372d7d0b89b19df000bfa2875`,
all 1864 recorded inputs unchanged. Every new ledger/publisher subtest and all
four actual negative-input publisher refusals passed. The final old tail oracle
expected an invalid authority to be returned, while the production positive-only
constructor correctly throws B6_AUTHORITY_INVALID. The test now asserts the
actual negative machine/capture gate and that exact exception for all four
fixtures. No production authority was relaxed.

The noncontributor acceptance reviewer independently checked that original
receipt, log and current production/test bindings, and closed the two concrete
ledger/grouping findings, not A15/A17 universally or I1. It agreed that a cheap
existing authority check plus the corrected T22 in the final whole Stage B gate
is sufficient; no additional isolated six-source rerun is required merely for
this last test-only tail change. The parent exit 1 is retained, not upgraded.

The existing authority suite then passed 52/52, original exit 0, input binding
stable; log `ef0c6fe7311064f4eba70cc3c98b785154b0ac6ccc990a25a9254c48d7fe4dd2`.
The real owned headless local player was rerun with a broader 2078-file
recorded source/config/contract/build inventory: original exit 0, unchanged
inputs, log `acbd7a1ca7634b4a9c7706e101597ee4a3ac7a25e4470af586b1d62841bd4d8e`.
Its positive case observed mediaTime 0.7 and actual canvas RGB [142,142,142],
matching independently authored frame facts; source/epoch/no-frame negatives
remain separate. The owned root was removed. This is not portal/network proof.

All three concrete consolidated findings now have bounded independent closure.
The next complete Runtime attempt has started on frozen production/test bytes;
it is still pending. Only after its positive terminal receipt will the complete
official Stage B command run serially. The corrected complete T22 is required
there. No whole-gate or final I1 outcome is inferred in advance.

That complete Runtime is now terminal: 2192 passed / 3 skipped / 59 warnings,
original exit 0, 2624.48 pytest seconds. All 2078 recorded inputs and the
recording driver remained unchanged. Log
`ff26043005938132738789dbdc02710c105996b105214d86151b96cc391c831d`;
original receipt
`109728a4e269c8dc693e3128841ed94634b541f995dff4242c83ba43ca03afa5`;
JUnit `816981a7faf7f15cac9a8b8b7c3fb979ae9ee566b5083233ce15bb51aa623af5`.
The three skips are exactly tests.test_wp_b_c7_production's two real terminal
materialization cases and routed-failure case: NAVIA_WP_B_SEED_MEDIA is not
provided. They are external-input blocks, not passes or waived P1 capability.
The original whole Runtime negative and interrupted attempts stay unchanged.
The complete official Stage B command has now started serially and is pending;
the independent 75-duty/ENCODING disposition and I1 remain open.

The independent Runtime reviewer verified the complete terminal receipts and
current input subset, then identified three remaining original assertion-map
gaps, not new production counterexamples: T15 explicit final-window tick edges;
T18 literal frozen quota/PNG/aggregate guard edges; T20 ancestry of all six
object mutation classes in one real production-published bundle. Existing
authored broad-DAG fixtures cannot supply that last ancestry. Contributors
searched existing cases read-only and confirmed the gaps; none edited code or
ran competing jobs while Stage B was live.

The bounded test-only plan retains the original denominator: production rational
six-edge checks plus real final-window decode; real default quota owners with
controlled durable charges and exact/one-over guards; six isolated clones of
one actual production-published baseline, primary one-byte faults recorded
before derived CRC/DAG repairs. No six-by-six matrix, fresh acquisition,
physical GiB-volume mandate, extra threshold or new gate is introduced.

Both noncontributor reviewers accept retaining earlier full results with an
explicit, separately executed test-only delta when production and all relevant
execution-affecting inputs remain identical. This follows the existing duty
completion prompt: it is NOT a single full run of a final enlarged test
inventory, and any production/setup/dependency change requires reassessment.
All original duties still need actual mapped proof. Stage B is allowed to
terminate naturally; implementation and focused delta execution wait for that
terminal state. No gate is signed from the existing counts.

The complete Stage B attempt terminated naturally with original exit 1:
isolated API 6 passed; main 1463 passed / 5 failed / 0 skipped. Log
`18cbf6aad484d017355fe1a7d90ed7bdd737e662a1fc8c4549a2d0a09feb5967`;
2078 recorded inputs and the driver stayed unchanged. T22's full corrected
negative composition and all three actual runner branches passed. Failures are
the three T01 legacy reconstructed artifact paths, vertical slice passing a
reference-only workspace DTO as full capture evidence, and U5's obsolete
lexical lock-construction anchor. This negative result is retained unchanged.

Four privately drafted, independently reviewed test patches were integrated
only after that termination. They use the published durable relative path,
read declared full derived text through the existing contained owner and verify
its normalized SHA, preserve the actual semantic projection, correct the static
prepared-lock wiring assertion, and add the original T15/T18/T20 assertions.
No production/configuration/shared-fixture file changed. The T20 draft's CJK
one-byte selector was corrected during static review without changing its seed.

The two new Runtime modules passed 16/16 in 38.81 pytest seconds, original
exit 0; log `da43d487eda699b117e6273d41ce9d4fc70e5ef97ea08804b1e2c1a412980c24`.
All 2080 recorded inputs stayed unchanged. Independent Runtime review checked
JUnit, log hash and current bindings and closed the identified T15/T18 gaps.
Compared with the prior full Runtime scope, the only existing changed inputs
are three declared Node test files; only the two new Python test modules were
added. Keep the full 2192-pass/3-skip baseline and this verified 16-case delta
separate, not a fictitious new full run. Literal guard arithmetic is not GiB
physical occupancy or valid-oversized-PNG publication proof.

The affected T01/U5/T20 Node run is now executing serially on frozen inputs.
Its terminal result, the required positive complete Stage B command and the
joint original 75-duty/ENCODING I1 remain pending. No candidate, review,
sentinel, B7 or Stage C is opened by this test-only work.

The affected Node attempt terminated with original exit 1, 15 passed / 1 failed,
stable 2080 inputs; log
`05129568cc46334c868d45ca1b9a51690a02ad8aeaef9ab9fb085dbe855e9fb2`.
All T01 2/8/12-chapter and U5 cases passed. The vertical positive publication,
capture and publisher chain also passed, but its earlier negative-B assertion
still expected an obsolete publisher wrapper code. The production reader and
publisher had correctly retained B6_DISPLAY_BUNDLE_INVALID. A narrow test-only
correction requires that actual cause and no output, and the catalog assertion
now reuses the existing normalization owner rather than duplicating its rule.

The subsequent vertical-only attempt passed 7/7, original exit 0, stable 2080
inputs, log `f4ef25ce39c5e91514d6aa1f8bf4bb278d502b3ccae39bcde2034cf562bc1ddb`.
All six original T20 object classes were mutated in copies of the same actual
authenticated production-published bundle. Primary faults are exactly one byte
before later CRC/DAG repairs. Schema/transport/CRC checks and independent
remaining semantic conflicts isolate both-reader/publisher refusals; generic
error codes alone are not the causal oracle. Untouched baseline bytes and
positive rereads are preserved. No extra Runtime acquisition or real review.

With known fixes verified, the required complete official Stage B command has
started again on the frozen final test tree. Earlier exit-1 results remain
negative. Both independent final review drafts are PENDING_FINAL_STAGEB, not
signed PASS; the current all-suite terminal and joint I1 are still pending.

Completion audit also identified an original F4 capacity-proof gap: the existing
large valid PNG case is greater than 1 MiB, not the stale header's 240 MB, and
its lowered-cap refusal does not prove the default 268435456-byte raw transport
boundary. A private, independently statically reviewed test-only patch will be
applied only after the current whole Stage B command terminates naturally.
It must send the same valid envelope padded with legal JSON whitespace to the
literal default cap through the real prepared child, observe actual stdin bytes
and clean child close, and refuse one extra byte before another spawn. Default
20-second, 2-GiB and 64-KiB child bounds remain unchanged. This is a raw transport
capacity proof, not a maximum-complexity PNG or canonical 256-MiB bundle proof.
The original duty stays open until actual execution is independently checked.
If the current whole run passes, its result and this later test-only delta will
remain separate under the approved evidence-reuse policy, never a fictitious
single full-suite execution of the enlarged test inventory.

The naturally terminal official whole Stage B result is now positive: isolated
API 6/6 and main 1474/1474, no failures/cancellations/skips, original exit 0,
3008.413 seconds. Log digest is
`28a786492f331ee2a3503a274fc32dc28d90b7377c12d6ba9d0492ff955f9134`;
receipt digest is
`7fd16c3169fd3f6f141d9a5b98a7bfd5e992c68237b34b5bdf2991dc44b848cb`.
All 2080 recorded inputs and the recorder stayed stable. Earlier whole-suite
failures remain negative and retained.

After that terminal, only `test/b6ae_c_p5_resources.node-test.mjs` under the
Stage B harness changed. Its separate complete focused-file run passed 5/5,
original exit 0, 37.306 seconds, all 2080 recorded inputs stable. The new case
observed a real prepared-child exit 0, actual stdin writes of 268435456 bytes,
stream finish/close, and one-over parent refusal with no second spawn. Default
time/memory/output bounds were unchanged. Log digest is
`b025cd2ac30766bd024ad396ce7644256c4d605af614249398436a1f3c2e0dce`;
receipt digest is
`17b157d6832ad911a4db24cf70691559a7b754fecebecdd4b320f951632ed859`.
Final resource-test digest is
`4a718842b3ca1706175b80846a8b02830c4e30f37b1eeb9d205004271a4043ce`.
This is whole-suite baseline plus test-only delta, not a new 1475-case whole run.
The five document/workflow regression files also passed 88/88, original exit 0;
their log digest is
`516e3a1ac062d3ab8d3613ed2a0fd58388898505a5bec6682fd800bade0f15e4`.
The independent 49-duty and 26-duty/25-ENCODING reviews remain pending final
reconciliation; no I1, candidate or Stage B PASS is inferred from these counts.

Final resource-gate entry waits for the consolidated original-duty review
findings to close, then current scoped tests, whole Runtime and whole Stage B
are run serially. No external candidate is enabled and no old child is revived.

The dedicated display DELETE,
not a broadened legacy outline-cancel POST, is the terminal-task T10 route.
Persistent synchronization locks must not be unlinked merely to satisfy the
obsolete empty-directory assertion.

Earlier nonterminal observation, superseded by the terminal receipt above:
during the complete Runtime attempt, failures were retained rather than
discarded through per-case restarts. Exit/JUnit were then pending. The
observed repair candidates are the precommit crash test's obsolete zero-work
expectation, a capacity-race fixture using non-media bytes before real source
proof, the deadline fixture's mutation of the shared global clock, and OS-launch
cleanup doubles returning success without the now-required private phase.
No source/test edits occurred while that attempt's inventory was frozen. Exact
terminal traces decided the corrections; real provenance, phase enforcement and
durable failed-work counters must not be weakened to rescue those fixtures.

New contributor-only navigation supplements are
`takeover-runtime-duty-reconciliation.md` and
`takeover-acceptance-duty-reconciliation.md`. They refine declaration/parameter
and assertion locations against the original 75 duties and ENCODING, and list
unlocated original assertions separately. They neither certify execution nor
increase the required denominator. Existing exact evidence is sought before
adding any missing original-duty case. Fresh reviewer independence and actual
blind sessions remain later gates, never authored-fixture facts.

- F1: preserve repaired durable installation/admission, exact cleanup/accounting,
  live source/consent/dependency fences and generation-scoped reader lifetime;
  rerun the merged affected scope after source stabilization.
- F2: integrate real pre-mux observations, per-cache-generation selected-format
  facts, actual extracted-WAV/ASR-consumption binding, structural timeline and
  complete read/decode budgets. Focused tests alone do not close these duties.
- F3: verify the current Runtime-authority jumpback guard through the actual
  owned headless player and run affected extension regressions.
- F4: finish the real runner/sequencer handoff evidence, strict bundle/schema
  admission, deterministic publication and original encoding-duty mapping.
- Freeze the resulting source inventory, execute serial final gates, map each
  original duty to its actual oracle and evidence, then submit to noncontributor
  independent I1 reviewers. Implementers cannot sign their own acceptance.

Synchronous blocking OS calls and SQLite COMMIT are not newly hard-preemptible.
Deadline checks do not establish a stronger kernel guarantee. No threshold or
frozen limit has been relaxed to conceal that limitation.

No actual Cookie, historical private source, real Provider, public network,
fresh visible candidate, independent semantic review, sentinel, B7 or Stage C
action is authorized by this progress record. No consumed child is revived.
