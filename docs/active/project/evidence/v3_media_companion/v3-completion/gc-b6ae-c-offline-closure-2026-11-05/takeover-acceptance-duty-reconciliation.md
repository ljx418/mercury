# Takeover Acceptance Duty Reconciliation

Date: 2026-11-06. Role: implementation contributor supporting main Codex.
This is navigation, not independent I1, a gate decision, an execution receipt,
a replacement case index, or a new acceptance matrix. Original duties and
thresholds are unchanged. The old map/index remain untouched.

Only this document was authored for this task. No tests, collection, Runtime,
decoder, browser, Provider, Cookie, authorization or network actions were run.
References describe assertions in the current source, not observed outcomes.
Dynamic titles below retain their source templates and parameter lists; they
are not fabricated collected node IDs. Line references are navigation, not seals.

Main owns binding the terminal full Runtime and Stage B command/exit/log/source
receipts after its serial runs. Do not sum older runs, infer a whole-suite
result from focused runs, or infer independent acceptance from these references.
Main has a retained normal-private-root sealed handoff receipt; its scope is
layered handoff over owned capture facts, not an untouched candidate or review.

## Normative Inputs

- `docs/active/project/contracts/gc-b6ae/acceptance/semantic-obligations.json`:
  original acceptance A01 through A21.
- `docs/active/project/contracts/gc-b6ae/acceptance/ENCODING.md`: normative prose.
  The 25 `ENCODING/...` names below are the existing navigation entries from
  this directory's `takeover-case-index.json`, not new obligations.
- `docs/active/project/contracts/gc-b6ae/ADJUDICATION.md`, frozen package and
  `product/semantic-obligations.json`: source, projection, operation, counter,
  seek, privacy and retention meanings are not redefined by the harness.
- `docs/active/project/design/gc-b6ae-chapter-representations/02-workpacks-and-acceptance.md`:
  original D0 T21, T22, T23, T25 and T26. T24 is cited only to distinguish real
  player presentation from command/observation bookkeeping.
- `docs/active/project/design/gc-b6ae-i1-closure/03-case-file-command-manifest.json`:
  original packet ownership, scope and duties.

## Exact Source Locators

The following abbreviations name files, not case IDs or a new registry.
All paths are repository-relative.

- **Vectors**: `scripts/stage_b_b5_3/test/b6ae_c_takeover_vectors.node-test.mjs`.
- **Capture**: `scripts/stage_b_b5_3/test/b6ae_c_takeover_capture.node-test.mjs`.
- **Authority**: `scripts/stage_b_b5_3/test/b6ae_c_takeover_authority.node-test.mjs`.
- **Seek**: `scripts/stage_b_b5_3/test/b6ae_c_product_seek.node-test.mjs`.
- **Resources**: `scripts/stage_b_b5_3/test/b6ae_c_p5_resources.node-test.mjs`.
- **Transport**: `scripts/stage_b_b5_3/test/b6ae_c_transport.node-test.mjs`.
- **Closure**: `scripts/stage_b_b5_3/test/b6ae_c_closure.node-test.mjs`.
- **Versions**: `scripts/stage_b_b5_3/test/b6ae_c_versions.node-test.mjs`.
- **Display**: `scripts/stage_b_b5_3/test/b6ae_display_v2.node-test.mjs`.
- **PNG capture**: `scripts/stage_b_b5_3/test/b6ae_display_capture.node-test.mjs`.
- **Six-source**: `scripts/stage_b_b5_3/test/b6ae_c_six_source.node-test.mjs`.
- **Vertical**: `scripts/stage_b_b5_3/test/b6ae_c_vertical_slice.node-test.mjs`.
- **Negative aggregate**: `scripts/stage_b_b5_3/test/b6ae_c_t22_negative.node-test.mjs`.
- **Runner**: `scripts/stage_b_b5_3/test/b6ae_c_t23_runner.node-test.mjs`.
- **Handoff**: `scripts/stage_b_b5_3/test/b6ae_c_sequencer_handoff.node-test.mjs`;
  setup owner `test/_fixtures/sealed_v2_handoff.mjs` in the same harness tree.
- **Runtime projection**: `services/local-runtime/tests/test_v3_b6ae_c_projection_identity.py`.
- **Runtime counters**: `services/local-runtime/tests/test_v3_b6ae_c_workspace_counters.py`.
- **Runtime recovery**: `services/local-runtime/tests/test_v3_b6ae_c_takeover_recovery.py`.
- **Runtime decoder**: `services/local-runtime/tests/test_v3_b6ae_p1_decoder.py`;
  exact edge cases: `services/local-runtime/tests/test_v3_b6ae_p1_decoder_edges.py`.
- **Runtime provenance**: `services/local-runtime/tests/test_v3_b6ae_c_provenance.py`.
- **UI**: `apps/chrome-extension/src/modules/media_companion/product/MediaDisplayGeneration.test.tsx`.
- **Jump**: `apps/chrome-extension/src/modules/media_companion/tests/MediaJumpbackController.test.ts`.
- **Player**: `apps/chrome-extension/e2e/v3-b6ae-local-player.mjs`.
- **Historical closure**: `scripts/stage_b_b5_3/test/b6o_runtime_contract_closure.node-test.mjs`.

Harness production owners below are under `scripts/stage_b_b5_3/`.
Runtime production owners below are under
`services/local-runtime/navia_runtime/modules/media_companion/`.
Abbreviated owner paths use those two prefixes explicitly, not a machine path.

## Acceptance A01 Through A21

### A01: Strict Reader and Local Schema Resolution

Owners: harness `lib/strict_json.mjs`, `lib/schema_validator.mjs`,
`lib/python/schema_validate.py`, `lib/action_ledger.mjs`.
Transport titles `the strict reader refuses a duplicate key at every depth`,
`the strict reader refuses the numbers the canonical form forbids`,
`the strict reader refuses a lone surrogate and an invalid UTF-8`,
`the base64 reader refuses a non canonical spelling`,
`the prepared child refuses the same raw tokens`, and
`the prepared child refuses a non canonical base64 field` exercise raw-token
refusal, including pad-bit aliases. Closure's
`the real reader entry refuses the raw source token violations` routes raw
bytes through the production prepared-validator entry.
Display's `the prepared Python validator refuses an unknown schema` is not a
missing-local-ref mutation. SOURCE-02 calendar tests validate source lifetime,
not ledger `at`; see the missing-assertion section below.

### A02: Exact Candidate and Product Identity

Owners: harness `lib/display_v2.mjs` (`displayIdentityBindingDefects`),
`lib/display_capture.mjs`, `lib/b6_authority_v2.mjs`; Runtime source/head owners.
Capture's `all nine derived predicates refuse underlying corruption after
complete DAG repair` mutates `identityClosed` via operation source SHA.
Its `post-frame authenticated fence refuses ${drift}` lists `authorityEpoch`,
`semanticGeneration`, `displayGeneration`, `revokedRoute`: frame reads precede
the final changed authority response and the result must refuse.
Vertical's `the real route -> capture -> complete re-read -> publisher slice`
rehashes a foreign-task binding and requires reader/publisher rejection.
Authority's `authority rejects ${label}` includes substituted BVID, numeric
registry order, substituted source identity and unfrozen registry. These are
specific mutations, not an exhaustive independent check of every Binding field.

### A03: Original Derivative and Semantic Projection

Owners: harness `lib/display_capture.mjs` (`semanticProjectionClosed`),
`lib/v21_artifact.mjs`, `lib/artifact_integrity.mjs`; Runtime
`comprehension/service.py` (`semantic_projection`, `_load_grounded_v2_1`).
Vectors' `ENCODING original D hashes and transports raw bytes, not reparsed
JSON` keeps a literal whitespace/finite-ratio byte fragment and detects its
normalization; that fragment intentionally is not a valid positive derivative.
Capture's `capture closure refuses rehashed ${mutation} corruption` includes
`projection`, `claims`, `receiptHash`; initial-capture substitutions include
`claim`, `receipt`. Runtime projection's
`test_real_seeded_publication_preserves_derivative_ids_and_v1_bytes` uses the
actual seeder/immutable publisher, checks D chapter IDs differ from v1 IDs,
preserves D fields, section hashes/references and byte-identical v1 rereads.
Its field/count/catalog/revision/summary substitutions and old-ID/head-change
tests reject mismatches. A transport-authenticated GET is separate from these
pure byte/projection checks; Runner and Vertical provide that route layer.

### A04: Complete Ordered Catalog and Citations

Owners: harness `lib/review_bundle.mjs` (`normalizeEvidenceText`,
`evidenceCatalogSha256`), `lib/display_capture.mjs` (`orderEvidence`,
`evidenceCatalogDigest`, closure recomputation).
Vectors titles `ENCODING original catalog projects exact fields and sorts
start, end, ASCII id` and `ENCODING original text uses ECMAScript whitespace,
never Python U+0085 trimming` use literal expected bytes/digests, ASCII tie
ordering, ECMAScript whitespace and retained non-whitespace controls.
Capture's `synchronous reader resolves ${owner} citations after full rehash`
lists `brief`, `claim`, `chapter`, `region`; each unknown citation is inserted
while relevant commitments are rebuilt, then reader admission must refuse.
`runtime evidence metadata projects once into the exact on-disk bundle record`
checks the allowlisted full record projection. This is not itself a dedicated
uncited-record-deletion test or every citation-order permutation.

### A05: Exact Payload and Inventory

Owner: harness `lib/display_capture.mjs` writer and snapshot reader.
Capture's `exact inventory rejects links, extra/missing payloads and
noncanonical lines` has exact labels `symlink`, `hardlink`, `unknown`,
`missing-artifact`, `missing-projection`, `missing-evidence`, `duplicate`,
`order`, `LF`. Relevant branches repair outer/DAG commitments so inventory
repair cannot legitimize an invalid file set or alias.
PNG capture's `the capture writes the COMPLETE v2 bundle and proves the pixels`
checks payload paths, manifest exclusion/order and stored commitments;
`the capture root must be a private directory outside the repository` checks
the private-root boundary. The malformed-file tests are owned local filesystem
fixtures, not hostile external storage or a real candidate publication.

### A06: Canonical Hash DAG and Approved Protocol Bytes

Owners: harness `lib/display_v2.mjs`, `lib/review_protocol_v2.mjs`,
`lib/display_capture.mjs`; original D/C/receipt owners remain unchanged.
Vectors' `A06 literal canonical bytes and SHA-256: ${vector.label}` uses literal
hex and literal expected digests for `seek-map/v2`, `capture-manifest/v2`,
`review-binding/v2`, `review-bundle/v2`. Negative comparisons cover absent,
literal-backslash-zero, LF and double-NUL separators, trailing LF, wrong v1
label and unsorted bytes. `ENCODING arrays, control escapes and Unicode
scalars: ${vector.label}` covers the first three labels, controls U+0000..001F,
quote/backslash/slash, Unicode scalar spelling, array order and no Unicode
normalization. `A06 bundle preimage has only the two predecessor digests,
never receipt or inventory` checks the exact predecessor object.
`ENCODING raw v1 and v2 rubric/prompt identities stay separately sealed` checks
literal lengths/digests and changed trailing/trimmed bytes. Closure's hash-DAG
round trip remains useful integration, but its expected hashes call production
helpers; it must not replace these independent byte vectors.

### A07: Exact Rational Timing

Owners: harness `lib/display_capture.mjs` (`displayTimingClosed`); Runtime
`display_representation/rational.py`, `worker.py` and observed mapping owner.
Capture's `exact PTS oracle rejects unreduced, end-boundary and rounded targets`
checks exact PTS/window arithmetic. `capture closure refuses rehashed
${mutation} corruption` includes `PTS`, `seek`, `chapters`; the chapter branch
changes both citation order and a boundary, not citation order alone.
Runtime decoder's `test_window_selection_prefers_the_midpoint_and_breaks_ties_early`,
`test_window_is_half_open`, `test_requested_target_is_not_substituted_for_the_decoded_time`
use actual authored clips/decoder. Edge tests
`test_the_window_boundary_is_exact_at_one_tick` and
`test_a_sub_millisecond_target_is_not_rounded_into_the_window` isolate exact
arithmetic. Synthetic arithmetic alone is not packet/PTS provenance.

### A08: Authenticated Manifest, Mapping and Bijection

Owners: Runtime `input_authority.py`, `display_representation/service.py`,
`acquisition/timeline_provenance.py`; harness `lib/display_capture.mjs`.
Capture checks unchanged chapter/frame bijections and frame source evidence;
`nonnull source evidence closes pixels/time without requiring chapter citation`
is a positive control. `sourceEvidenceId refuses ${reference} after DAG repair`
lists `unknown`, `wrong-kind`, `wrong-time-pixels`.
Runtime provenance's `test_the_receipt_carries_the_observed_identities` uses
actual finalization, exact cache CAS and explicit authority context, with a
no-reprobe sentinel. `test_a_trimmed_remux_is_refused` and
`test_a_re_encoded_remux_is_refused` use authored real containers.
`test_a_local_import_task_is_unavailable_for_the_new_display` in
`services/local-runtime/tests/test_v3_b6ae_c_duty_closures.py` checks the real
local-import store refusal. No retained/private historical source is used.

### A09: Decoder Selection Proof, Not B6 Re-decoding

Owners: Runtime `display_representation/worker.py`, `isolation.py`,
`acquisition/timeline_provenance.py`; harness consumes product manifest proof.
Runtime decoder midpoint/tie/window tests above provide actual decoding.
Decoder-edge `test_two_different_frames_with_one_timestamp_are_ambiguous` and
`test_the_same_pixels_with_one_timestamp_are_deduplicated` use controlled frame
streams, so they do not establish those ambiguities in an encoded container.
`test_encoded_temporal_worker_selects_real_pts_and_pixels` in Runtime provenance
adds authored encoded-media selection cases. The distinction between real
encoded cases and controlled frame-stream edge cases must remain visible.
B6 capture never becomes a second video decoder or source lifetime owner.

### A10: Separate Semantic and Display PNG Policies

Owners: harness `lib/png_reader.mjs`, `lib/review_bundle.mjs`,
`lib/display_capture.mjs`; Runtime `display_representation/pixels.py`, `worker.py`.
PNG capture titles `the strict PNG reader refuses a broken CRC`,
`the strict PNG reader refuses a trailing payload`, and
`the capture refuses a frame whose pixels do not match` cover separate checks.
Capture's `semantic thumbnails decode approved ancillary PNGs and reject
corrupt compressed pixels` constructs approved pHYs and valid-CRC/corrupt-IDAT
cases. Transport's `the PNG reader refuses a decompression bomb` and
`the PNG reader refuses a duplicate header and a payload in the end chunk`
exercise bounded decode/structure refusal. Resources supplies a real large legal
PNG, not just cap arithmetic. Runtime pixel/color tests are a different layer
from PNG reader policy and must not be replaced by a schema-shaped image string.

### A11: Single Product Seek Owner and Independent Observation Facts

Owners: harness `lib/product_seek.mjs`, `lib/python/product_seek.py`,
`lib/display_capture.mjs`; Runtime `display_representation/seek.py`;
extension jump controller/content bridge/portal adapter.
Seek's `actual sealed product seek owner matches the literal shared LF
six-field golden` invokes the exact product file and checks the shared literal
`bf0f8b6f4ab18a0342897eb90e6a79a4a445b46a3214158d61785413d0b4ed48`.
Missing complete Binding is refused. `one batch uses only the explicit prepared
interpreter and derived sealed source root` uses a spawn-argument double;
`capture and both rereaders batch the actual product owner with no local
fallback` instruments an owned copy of actual seek source and checks separate
creation/reread batches. `actual sealed seek loading bypasses aggregate Runtime
initializers` prevents unrelated native initialization. These tests cover
`-I -B`, no source bytecode and bounded typed private transport; they do not
prove page identity or presented pixels.
Capture records binding-only command/observation facts as false/null. Jump's
`validates identity, seeks through the portal bridge, and independently reads
back` uses API/bridge doubles. Player's real frame callback/canvas assertions
are the separate presentation layer; no `framePresented` is added to the
production command receipt.

### A12: Independently Recomputed Closures and Counts

Owner: harness `lib/display_capture.mjs` (`recomputeClosure`, capture and reread).
Capture's `initial capture derives all nine predicates from facts instead of
caller flags` and `all nine derived predicates refuse underlying corruption
after complete DAG repair` each enumerate the nine named predicates, using
different input/on-disk mutations and requiring refusal rather than trusted
caller booleans. `final authenticated head fence ${stale ? "refuses retirement"
: "accepts current generation"}` uses controlled authenticated-response
transports. Six-source's `the six source positive machine, authority and review
wiring` compares reread captured counts, digests and closure against emitted
public rows. No one successful predicate establishes the others.

### A13: Durable Commit, Cleanup and Measured Work

Owners: Runtime `task_store.py`, `display_representation/service.py`,
`isolation.py`, `journal.py`, storage owner; harness capture and runner.
Runtime counters' `test_committed_input_bytes_include_actual_cache_verification_and_decoder_io`
observes actual inode reads plus real decoder counters;
`test_startup_failure_retains_real_borrow_bytes_and_three_reserved_decode_attempts`
uses a startup fault after the real borrow and actual event reservations.
Runtime recovery's `test_publication_and_its_event_roll_back_together` and
`test_a_committed_projection_is_recovered_from_transaction_events` check SQL
event ownership and projection recovery faults.
Capture's cleanup predicate mutation reports `elapsedMs=120001`; it is not
worker/FD cleanup proof. Runner's final-audit-failure branch keeps an already
captured display from becoming source completion. Decoder cancellation, FD and
native return boundaries remain Runtime proof, not a browser or capture double.

### A14: Blind Projection Privacy and Exact Semantic Content

Owners: harness `lib/blind_projection_v2.mjs` (`buildBlindProjectionV2`,
`projectionPrivacyDefectsV2`), validated capture snapshot reader.
Versions' `the blind projection carries the content and never the Provider
identity` checks the exact projected evidence keys, original receipt identity
omission, Provider-key injection and an absolute path in brief text. Six-source
compares actual reread bundle/blind projection facts; the projection still uses
authored semantic judgments. Generic `privacy_scan.node-test.mjs` scanner tests
are supporting scanner behavior, not an all-fields v2 privacy proof.
The original private artifact keeps its authorized receipt; that exception does
not permit copying authorization, raw Binding or receipt fields into blind data.

### A15: Public Allowlist and Derived Six Rows

Owners: harness `lib/display_v2.mjs` (`buildPublicDisplayProjection`, validator),
`lib/public_evidence.mjs`, `publish_public_evidence.mjs`.
Closure's `the public projection carries the six explicit rows` covers the fixed
row set and captured-vs-not-attempted meanings. Display's `the public display
projection carries no path and no raw artifact` checks an authored allowed
projection; it is not a malicious deep-injection family.
Vertical asserts unattempted rows keep null counts/digests/closure and proved
zero actions, with no source directory. Capture's `unknown attempted accounting
remains null, never fabricated zero` checks unknown accounting separately.
Six-source compares reread source counts/digests/closures and ledger totals with
published values. Broad privacy gaps are separated below, not hidden by these
positive allowlist cases.

### A16: Complete Denominator and Negative Machine Authority

Owners: harness `lib/b6_authority_v2.mjs`, `lib/aggregate.mjs`,
`lib/b6_aggregate_v2.mjs`, publisher.
Authority's `strict six-source authority and scheduled v2 aggregate accept the
in-memory positive control` is synthetic, not media proof. Its
`captured status cannot override false ${key} in any authority receipt` iterates
all nine closure keys. `authority rejects ${label} without repairing the
receipt` includes missing/truthy/extra closure, wrong version/digests/counts and
chapter-frame mismatch. `authority composition refuses an unread bundle instead
of manufacturing capture authority` and `authority composition refuses an
unawaited review-bundle Promise` reject absent validation facts.
Negative aggregate's `all four real negative inputs refuse publication before
synthetic review/sentinel evaluation` keeps limited+display, complete+missing
image, capture failure and cleanup failure distinct; publisher observation must
show no judgment evaluator entry and no review decision. These are authored
negative mutations over owned capture facts, not a fresh six-source candidate.

### A17: Transaction Events and Ledger Scopes

Owners: Runtime `task_store.py`, `display_representation/journal.py`; harness
`lib/display_v2.mjs` (`projectDisplayLedgerEvents`), `lib/action_ledger.mjs`, runner.
Closure's `the display ledger events are projected once from the durable facts`
uses authored journal rows to check sequence/stage/event/count projection and
failed reservation retention. Display's `a failed operation publishes no PNG
event` and `a gap in the durable journal is a refusal` add negative projections.
Runtime counters startup fault checks actual accepted/decode event rows and
exact journal projection; Runtime recovery SQL fault cases above prove atomic
reservation/publication-event behavior. Runner compares real Runtime journal
and ledger after actual HTTP activity and ensures GET does not change it.
Handoff replays all authored events exactly once into fresh case stage roots.
Historical stage coverage/null semantics are not inferred from those fresh roots.

### A18: Bound Review Schedule and Thresholds

Owners: harness `lib/review_protocol_v2.mjs`, `lib/b6_aggregate_v2.mjs`, publisher;
actual reviewer independence belongs to the review coordinator.
Authority's `v2 aggregate refuses ${label}` includes missing/foreign/v1
precommit, numeric position/byte-count aliases, foreign primary session,
unscheduled row order, weak axis, critical error and limited row.
Versions' `the v2 aggregate keeps every frozen threshold` checks the unchanged
thresholds; Handoff preserves actual emitted v2 precommit and family into the
real publisher. All review rows in these tests are authored fixtures. They do
not establish a non-implementer reviewed the product or a real reviewer was
kept blind to other judgments.

### A19: Sentinel Binding, Positions and Judgments

Owners: harness `lib/review_protocol_v2.mjs`, `lib/b6_aggregate_v2.mjs`;
coordinator owns actual separation/blinding.
Versions' `the v2 aggregate keeps the sentinel rules` mutates same session,
same position, changed claim set, axis drift, reversed thesis and a single
sentinel receipt. Authority's `v2 aggregate refuses ${label}` adds distinct but
uncommitted positions/sessions, replaced first judgment and both sentinels
omitting a primary material claim. Handoff's `scheduledReviews` binds authored
judgments to emitted sessions/positions, not independent human judgments.
No test authoring or synthetic schedule authorizes a third review or retry.

### A20: Explicit Family and Unchanged Historical Bytes

Owners: harness `lib/display_v2.mjs`, `lib/review_protocol_v2.mjs`,
`lib/b6_authority_v2.mjs`, `lib/public_evidence.mjs`; freeze/execution owners.
Versions' `the version dispatch refuses an unknown or a mixed family` and
`the v1 validator is never used on a v2 authority` assert explicit dispatch.
Display's `the v1 public evidence publisher refuses the v2 display document`
checks the old publisher boundary. Vectors' raw v1/v2 protocol identity case
binds the separate literal bytes. Handoff exercises normal private-root mode
with ambient `NAVIA_B6_DISPLAY_MODE=v1` but a prepared v2 lock and v2 child argv.
Frozen contracts and candidate documents are not authorization receipts.

### A21: Review Publication Preconditions and Honest Negatives

Owners: harness `publish_public_evidence.mjs`, `lib/public_evidence.mjs`,
`lib/b6_aggregate_v2.mjs`.
Six-source drives real capture/reread/publication with authored complete machine
and review inputs. Negative aggregate requires publisher refusal before either
judgment evaluator and no `05-review-decision.json`; an intermediate display
projection, if written, must remain machine-negative. Handoff's
`positive emitted v2 authority and schedule reach the real publisher` consumes
the emitted schedule without repairing lock/summary/precommit after execution.
Its `missing ${field} cannot publish positive v2 evidence` lists
`semanticGenerationId`, `reviewDisplay`, `reviewDisplayAccountingKnown`.
Structural refusal is not a low semantic score. Authored rows and entry probes
do not satisfy the independent-review duty itself.

## D0 Navigation Reconciliation

- **T21**: Versions/Display dispatch cases under A20 and UI's `keeps the legacy
  comprehension read and legacy chapter IDs for a legacy workspace` preserve
  explicit legacy routing. A display UUID masquerading specifically as semantic
  evidence is not established by the unknown `mtr_...` citation mutation alone.
- **T22**: Negative aggregate's exact title above has four original branches;
  each checks exit/refusal cause, no evaluator entry and no review decision.
  Retain each branch's actual receipt; do not replace this with aggregate-only
  in-memory booleans or add a new denominator.
- **T23**: Runner's exact dynamic title is `the real runner drives the display
  stage after synthesis (frame read failure=${failFrameRead}, final audit
  failure=${failFinalAudit})`. Declared pairs are `(false,false)`, `(true,false)`,
  `(false,true)`, not a full Cartesian expansion. It runs actual runner/app,
  actual local synthesis route with authored send response, real display decode
  and HTTP trace: one POST, bounded last read relative to POST, exact generation
  frame routes, durable accounting, and no source completion on the two failure
  paths. Browser/extension/input dependency boundaries and synthetic Cookie/
  grants are owned doubles, not real external actions. UI's `never starts a
  display generation on a read`, `polls the operation and shows the committed
  generation`, `cancels the owned operation when the visible task changes`, and
  `finishes one committed refresh when workspace and manifest resolve after
  separate React state flushes` cover mocked component behavior. Handoff's
  runner stub is not an additional actual-runner proof.
- **T25**: A14/A15 give concrete scanner/allowlist examples. Do not reinterpret
  positive no-leak output, generic log redaction, or unknown metadata rejection
  as all-field/deep privacy injection or proof that raw artifact bytes are
  refused unchanged. Remaining direct assertions are separated below.
- **T26**: Historical closure's `O2: a missing, an extra, a duplicated, a
  reordered, a re-keyed, a re-kinded and an outside-root declaration are refused`,
  source/snapshot schema missing/drift cases, and `O4: the probe can NOT fall
  back to the worktree bytes when the snapshot schema is absent` exercise real
  owners. Handoff now adds real preparation/contract probe/dependency parity/
  Linux browser-plan/snapshot sequencer checks, with an authored runner installed
  before sealing and authored managed/ASR/extension dependency artifacts checked
  by real identity owners. Node/Python/third-party software bindings are actual;
  owned SQLite metadata is bootstrapped locally, not Provider qualification.
  This proves normal-context handoff, not media-tool/model capabilities or an
  untouched candidate. New-family wheel/library/schema omissions still need
  their exact negative case locators rather than assuming all old O-cases name
  those inputs.

## Player Boundary Relevant to A11 and T23

Player is an executable local E2E script, not a `node:test` declaration. It uses
an authored video, owned loopback server and muted headless browser, the actual
controller/content handler/portal adapter, and a controlled `chrome.tabs` and
workspace-authority bridge. The positive branch checks actual seek movement,
`seeked`, frame-callback media time, canvas dimensions and authored uniform RGB
pixels. It separately checks target binding, command acceptance, observation
availability, target digest and unchanged task/epoch identity; receipt lacks an
inferred `framePresented` field.

Negative facts include foreign binding/page, changed input or Runtime epoch,
workspace refusal, source change before command/before observation, rounded
out-of-window target, missing player and no frame observation. An accepted
command with no presented frame must keep proof incomplete. Unexpected public
requests are refused; browser/server/root cleanup is checked. This is stronger
than a mocked `currentTime`, but not an installed extension on a real portal or
a single sealed capture-to-real-portal candidate. Main must bind its actual
retained receipt separately; component tests cannot substitute for it.

## Existing ENCODING Navigation Entries

These are prose cross-references into the exact tests above, not new cases or
execution statuses. Their full original requirements remain in the old index
and ENCODING prose.

1. **ENCODING/DISPATCH**: A20 Versions/Display family refusal; Handoff's real
   prepared v2 lock against ambient v1; Six-source retains the additional
   `08-display-projection.json` alongside the existing package. Authored runner
   and review data limit the integration claim.
2. **ENCODING/STRICT-JSON**: A01 Transport/Closure raw-token cases plus A06 literal
   canonical vectors. Controls, Unicode and array spelling now have explicit
   vectors; they do not legalize arbitrary floating canonical inputs.
3. **ENCODING/BASE64**: Transport's noncanonical spelling/prepared-child field
   titles under A01, decoded PNG/capture checks under A10. Lexical schema success
   does not prove a valid image or successful binary decode.
4. **ENCODING/RESOURCE-BOUNDS**: Resources' `the real large legal PNG bundle passes
   the real prepared child` constructs a >1 MiB legal 1024x768 RGB PNG, captures
   it through production, measures the actual full envelope and validates it
   through the actual prepared Python child. `the exact and the one over limits
   of the frozen caps` separates cap arithmetic for metadata/artifact/PNG sizes
   and counts from an actual large payload rejected at a configured limit one
   byte below that payload. `the transport refuses every misbehaving child and
   leaks no child` uses actual local Node children at a spawn seam for output,
   stderr, timeout, broken pipe, nonzero exit, unknown category and malformed
   verdict. `the REAL child refuses to run when it cannot apply its own memory
   bound` checks the normal child and a real inherited hard-limit refusal.
   Owner: `lib/schema_validator.mjs`/`lib/python/schema_validate.py`. These are
   not actual maximum-size media/decoder stress or an assertion that a full
   256 MiB request was transmitted. Distinct budgets remain distinct.
5. **ENCODING/SOURCE-IDENTITY**: A02 actual route/reader fences and Authority's
   named identity mutations. Full part/playback identity is the owner contract;
   a wrong BVID mutation alone is narrower than every part replay.
6. **ENCODING/PAYLOAD-FILES**: A05 exact inventory labels, root-bound checks and
   Runner immutable authenticated reads. No raw-video reopening is added to B6.
7. **ENCODING/ORDER-AND-CATALOG**: A04 literal field projection/start/end/ASCII
   ordering; A08 chapter/frame/source-evidence checks; repaired citation tests
   preserve the distinction between semantic evidence and display frames.
8. **ENCODING/PRIVATE-PRIVACY**: A14 exact blind omission/injection examples;
   original authorized private receipt is not a blind/public field. T25's
   remaining full-surface/deep/refuse-not-rewrite assertions are not discharged
   by scanner unit tests or positive captures.
9. **ENCODING/PNG-POLICIES**: A10 separates legacy ancillary policy and display
   RGB policy, CRC/IDAT/decompression/pixel checks, and real large legal PNG.
   Runtime approved SDR transformation tests remain the color-provenance layer.
10. **ENCODING/HASH-DOMAIN**: A06 literal hex vectors for all four H labels, NUL
    and wrong-separator/label/trailing-LF negatives. No production helper is
    used to generate the literal expected digests during test execution.
11. **ENCODING/RAW-D-C-RECEIPT**: Vectors' exact titles for original D, catalog,
    ECMAScript whitespace and original receipt finite integer domain. The D
    fragment and finite-integer receipt vector are deliberate domains, not
    standalone positive product/schema fixtures or all finite-number encodings.
12. **ENCODING/PRODUCT-MANIFEST-HASH**: Closure's `the capture commits to the
    frozen hash DAG`, Capture's repaired manifest/operation corruption and A08
    exact route observations. Product manifest hash stays raw canonical SHA,
    separate from generation UUID and acceptance H-domain hashes.
13. **ENCODING/PRODUCT-SEEK-HASH**: A11 exact actual-owner golden, explicit
    prepared interpreter/source-root and creation/reread batches. Product file
    is the algorithm owner; the bridge is only a bounded typed transport.
14. **ENCODING/CAPTURE-MANIFEST**: A05 payload/inventory cases and Closure DAG
    assertions compare paths/order/bytes/length/hash and excluded derived files.
    A payload may not acquire authority merely by being listed and rehashed.
15. **ENCODING/BINDING-AND-BUNDLE**: A06 two-predecessor literal vector plus
    Vertical foreign-binding/full-rehash refusal and A02 identity comparison.
    Neither receipt nor outer inventory becomes a predecessor.
16. **ENCODING/OUTER-INVENTORY-DAG**: Capture's exact inventory mutation labels
    and repaired-DAG cases. Duplicate/order/missing final LF are independent
    refusal branches. Hash integrity is not authenticity or source authority.
17. **ENCODING/NINE-CLOSURES**: A12 initial-input and on-disk repaired-DAG
    predicate maps, authenticated final/post-frame head-fence cases, Authority
    false-predicate rejection. They do not replace actual native cleanup proof.
18. **ENCODING/COUNTS-AND-AUTHORITY**: A16 strict authority receipt/count labels,
    fixed six-source complete denominator and Negative aggregate's four
    branches. Semantic thumbnails are not inflated by display frame count.
19. **ENCODING/PUBLIC-DERIVATION**: A15 public rows/null/proved-zero cases and
    Six-source reread-derived row/count/digest comparisons. Arbitrary caller
    digests or summary strings are not trusted authority.
20. **ENCODING/PUBLIC-PUBLISH-REVIEW**: A21 actual publisher entry, negative
    evaluator-entry probes, and Handoff's emitted schedule/lock retention.
    Synthetic positive review rows remain authored, not independent acceptance.
21. **ENCODING/LEDGER-SHAPE-TIME**: Closure's `the ledger records of the v3 family
    are exact` checks stage/count/sequence constraints; A01 raw-token gates are
    adjacent. A source-lifetime calendar case is not ledger Gregorian-time
    admission; the exact ledger mutation gap remains below.
22. **ENCODING/LEDGER-EVENTS**: A17 Runtime transaction events, actual startup
    failure counters, Runner actual HTTP/GET/journal observations and Handoff
    exact event replay. Captured PNGs and POST counts do not stand in for the
    durable charged-attempt journal.
23. **ENCODING/LEDGER-SCOPES**: Closure/Vertical unknown vs zero cases and
    Six-source candidate/stage comparison. A fresh stage root proves only its
    authored history; retained old-schema epochs and conflicting/gapped replay
    require exact separate assertion evidence, never inferred lifetime zero.
24. **ENCODING/REVIEW-COMPATIBILITY**: A18/A19 schedule/threshold/judgment
    mutations; A06 separately sealed v1/v2 bytes; A20 version dispatch.
    Test data cannot demonstrate actual reviewer identity, independence or
    second-pass blindness. ENCODING's historical "later" is not a waiver of
    the adapter or original review duties.
25. **ENCODING/VERIFICATION-BOUNDARY**: Frozen shape cases, executable schema
    checks, literal vectors, real capture/Runtime/player layers and independent
    review are different evidence. This document changes none of the contract,
    authorization, gate or reviewer-ownership boundaries.

## Original Assertions Still Needing Exact Evidence

The following are not new requirements. They are specific original assertion
gaps not established by the declarations crosswalked above. This bounded read
does not prove that no other file or retained receipt contains them; main may
supply an exact existing locator rather than create another test family.

- **A01 / ENCODING/LEDGER-SHAPE-TIME**: direct `action-ledger/v3` admission
  mutations for impossible Gregorian dates, zero year, leap-second spelling and
  exact millisecond round-trip were not located in the mapped ledger cases.
  Scratch-marker and SOURCE-02 calendar tests are different owners/inputs.
  Missing-local-ref refusal likewise needs its exact acceptance registry case;
  unknown schema and old V2.1 missing-file probes are not interchangeable.
- **A04 / ENCODING/ORDER-AND-CATALOG**: full catalog-positive equality and
  unknown citations are mapped. The specific original uncited-record removal
  and citation-order-only mutation still need exact reader assertion locators;
  the mapped chapter mutation also changes its time boundary.
- **A14/A15 / D0 T25**: mapped examples do not establish secret/path/raw-media/
  Provider injection across every allowed public field and unknown deep
  structure, nor unchanged raw-artifact rejection rather than sanitization.
  Generic log redactor tests must not count as artifact fail-not-rewrite proof.
  Any separately retained capture-privacy probe needs its actual command,
  assertion source and frozen bytes bound by main, not an inferred test title.
- **D0 T21**: direct display UUID masquerading as semantic `evidenceId` still
  needs its exact new-family mutation locator. Unknown syntactically valid
  transcript evidence and ordinary version refusal establish different facts.
- **D0 T26**: the new normal-context handoff is positive real-guard evidence;
  old O-cases exercise concrete schema/probe boundaries. Exact new-family
  schema/protocol/decoder distribution/runtime-library omission or drift
  assertions and prepare-child parity must be identified individually rather
  than treating the historical file's title as coverage of every dependency.
- **A18/A19/A21**: independent non-implementer review and actual second-session
  blinding remain coordinator/human evidence, not something authored review
  fixtures, a local player or the sealed handoff can discharge. This offline
  packet does not authorize those external actions or create a fresh candidate.

Resource boundary qualifications and the player/bridge qualifications above
are limits on what the current assertions say, not newly invented maximum-load
gates or permission to repeat a consumed candidate. Whole-suite result binding
and independent I1 remain main's next evidence work, outside this document.
