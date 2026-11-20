# Independent Acceptance Review Preparation

Date: 2026-11-06. Role: read-only, noncontributing independent reviewer.
Disposition: PREPARATION ONLY; two concrete Major findings below. Not an I1
signature, product PASS, candidate authorization or independent semantic review.

Only this new evidence document is written. No production/test/historical
evidence edits, test collection/execution, subprocess capability probes, browser,
Runtime, decoder, Provider, Cookie or network actions were performed. Reads,
static inspection and file hashing do not establish execution outcomes.

## Scope And Authority

Assigned original duties: acceptance/A01 through acceptance/A21 and D0 T21,
T22, T23, T25, T26: 26 of the original 75. Goodall owns product/26 and the
other 23 D0 duties. The 25 existing ENCODING navigation IDs below are overlays
on normative prose, not 25 additional duties or a replacement matrix.

Full requirements remain in the frozen files, incorporated by exact ID and
section below. Quoted anchors are locators, not shortened replacement contracts:

- `docs/active/project/contracts/gc-b6ae/acceptance/semantic-obligations.json`.
- `docs/active/project/contracts/gc-b6ae/acceptance/ENCODING.md`.
- `docs/active/project/design/gc-b6ae-chapter-representations/02-workpacks-and-acceptance.md`, original T21/T22/T23/T25/T26 rows.
- `docs/active/project/design/gc-b6ae-i1-closure/00-packet.md`, F4 minimum observations and I1 handoff.
- Original packet `03-case-file-command-manifest.json`: 75 obligations still present.
- `gc-b6ae-c-codex-takeover.md` and current execution-control preserve offline-only scope and noncontributor I1.

`takeover-acceptance-duty-reconciliation.md` is navigation only. Its old missing
case notes are superseded where current source locators below establish the
specific assertion. No test declaration, old green receipt or supplied test
count is treated as current whole-gate acceptance.

Main reports corrected Node four-file 154/154 with log prefix `47d2825...` and
full Runtime still pending (2156 collected, 1846 recorded inputs). The complete
terminal receipts, full log hashes and executed-input bindings for those claims
have NOT been independently reconciled in this preparation. No suite result is
inferred from that report. Existing failures and earlier attempts remain intact.

## Consolidated Findings

### Major 1: Stage Ledger Does Not Reconcile Display Replay Or Sequence Integrity

Original scope: A17, ENCODING/LEDGER-EVENTS and ENCODING/LEDGER-SCOPES.
ENCODING Ledger v3 requires deduplication by
`(candidateRunId, operationId, sequence)` with identical event/count/stage on
replay; conflicts or gaps make integrity non-positive.

Production locations in `scripts/stage_b_b5_3/`:

- `lib/action_ledger.mjs:314`: `appendLedgerEvent` validates individual shape
  then unconditionally appends, including an already projected v3 display row.
- `lib/action_ledger.mjs:344`: `readLedgerEvents` checks each line independently.
- `lib/action_ledger.mjs:375`: `readStageTotals` sums every admitted row and sets
  `integrityOk` solely from malformed-line count. It does not check display
  sequence identity, exact replay, conflicts or gaps.
- `run_one_bvid.mjs:2844`: the real projector's complete output is passed to
  `ledger.record`; the ledger owner does not add replay protection.

Counterexamples, derived statically, NOT executed here:

1. Append a valid operation reservation at sequence 1, a valid decode at 2,
   and valid publication at 3. Project the same durable facts again. Both reads
   accept all lines and totals become operation=2/decode=2/publication=2*N,
   `integrityOk=true`, although the same durable slot/generation was replayed.
2. Supply two individually valid `pngPublished` rows with the same run/op/seq,
   but counts 2 and 3. Both count and integrity remains true. This is a conflict,
   not exact replay. Likewise sequence 1 followed by 3 is shape-valid and leaves
   integrity true at this reconciliation owner.

The Runtime journal and `projectDisplayLedgerEvents` contiguous-row checks do
not close this second boundary: they validate one projection input, not replay
or corruption of the retained stage ledger that publisher/sequencer re-read.

Exact expected counterexample tests: use actual append/read/totals owners with
one legal operation sequence. Exact replay must count once, with a different
`at` not changing event identity. Conflicting event/count/stage for the same key,
and a missing sequence, must make display accounting integrity non-positive and
must not supply exact successful candidate display totals to publication. Keep
valid distinct operations/runs and historical event counting as controls. No new
wire fields, Runtime journal rewrite or generic legacy dedup rule is requested.

### Major 2: Public Per-Source Display Counts Include Other Candidate Runs

Original scope: A15/A17 and ENCODING/PUBLIC-DERIVATION/LEDGER-SCOPES.
ENCODING says candidate totals describe this run; historical stage totals are
independent. Public source rows must be rederived from this candidate's facts.

`scripts/stage_b_b5_3/publish_public_evidence.mjs:193` reads the complete stage
ledger. Its loop at lines 196-204 filters only display event name and groups by
`detail.order`; it never filters `event.candidateRunId === runId`.
`displayRows` at line 275 uses that map for the current six source rows, while
`candidateTotals` at line 343 comes from correctly run-filtered `readStageTotals`.

Production counterexample, derived statically, NOT executed here: retain valid
v3 display events for an earlier candidate A at order "1" in the append-only
stage ledger; publish otherwise valid current candidate B at the same frozen
order. B's source row contains A+B display actions, while B's candidate totals
contain only B. `validatePublicDisplayProjection` checks shapes/unknown-vs-zero,
not equality of these independently scoped facts, so it does not reject this
ordinary retained-history contamination.

Exact expected counterexample test: retain one valid prior-run operation and
one current-run operation at the same registry order, with different operation
UUIDs; drive actual publisher composition. Current row and candidate totals must
contain only current-run actions; legacy event lifetime totals must retain both
runs. Adding prior-run display rows must not alter the current public source
actions. Preserve `stageTotals=null` where older epochs make coverage unknown.
This is not a request for a new candidate or an extra six-source matrix.

No additional Fatal/Major is asserted from this bounded preparation. These two
findings are separate failure mechanisms within one consolidated ledger scope.

## Locator Conventions

Harness paths below are relative to `scripts/stage_b_b5_3/`.
Test names identify assertions in source, not independently observed execution.

| Alias | Exact file |
| --- | --- |
| Vectors | `test/b6ae_c_takeover_vectors.node-test.mjs` |
| Capture | `test/b6ae_c_takeover_capture.node-test.mjs` |
| Authority | `test/b6ae_c_takeover_authority.node-test.mjs` |
| Closure | `test/b6ae_c_closure.node-test.mjs` |
| Versions | `test/b6ae_c_versions.node-test.mjs` |
| Transport | `test/b6ae_c_transport.node-test.mjs` |
| Resources | `test/b6ae_c_p5_resources.node-test.mjs` |
| Seek | `test/b6ae_c_product_seek.node-test.mjs` |
| Six | `test/b6ae_c_six_source.node-test.mjs` |
| Negative | `test/b6ae_c_t22_negative.node-test.mjs` |
| Runner | `test/b6ae_c_t23_runner.node-test.mjs` |
| Handoff | `test/b6ae_c_sequencer_handoff.node-test.mjs` |
| Snapshot | `test/b6o_runtime_contract_closure.node-test.mjs` |

Runtime test references have prefix `services/local-runtime/tests/`; UI references
have prefix `apps/chrome-extension/src/modules/media_companion/`. Runtime/decoder
facts intersect Goodall's assignment and need that independent product review;
their navigation here is not a second product certification.

## Original Acceptance Duties: 21

Every row requires current executed assertion, original command/terminal exit,
log/JUnit evidence where applicable, and matching executed source/test identity
before final I1 disposition. 'Located' below means static code/oracle coverage,
not PASS. The full normative requirement and negativeCases at each exact A-ID
remain controlling, including clauses not repeated in its short quoted anchor.

| ID / exact frozen anchor | Production authority | Located assertion or oracle; evidence limit |
| --- | --- | --- |
| A01: "Reject duplicate JSON keys at every depth"; "resolve all refs locally and fail on missing refs" | `lib/strict_json.mjs`, `lib/schema_validator.mjs`, `lib/python/schema_validate.py`, `lib/action_ledger.mjs` | Transport raw duplicate/number/UTF8/surrogate/base64 tests and actual prepared-child refusals. Closure: `A01 ledger-v3 Gregorian instants agree with the actual prepared schema child`; `A01 actual local product reference absence refuses a known ledger schema`; raw ledger duplicate/escaped-version polyglots. These now directly cover impossible dates/year0/leap second/millisecond spelling and missing product ref, rather than unrelated source/scratch tests. |
| A02: "Compare every Binding value, source/run/registry and full playback-unit/part" | `display_v2.mjs` authenticated route fences and `displayIdentityBindingDefects`; `display_capture.mjs` exact binding equality; `b6_authority_v2.mjs`; sealed source/dependency owners | Capture nine-predicate repaired identity corruption and post-frame epoch/semantic/display/revoked-route changes; Authority foreign source/dependency/run cases; Six real captured binding vs machine receipts. Final route and sealed-machine bindings must remain in actual receipts; a self-consistent rehash alone is insufficient. |
| A03: "Verify exact immutable derivative bytes/ETag/hash"; "Derive semanticProjection from these bytes" | `readSemanticDerivative`, `semanticClosed`, `projectionSectionsClosed`, V2.1 oracle and Runtime immutable semantic owner | Vectors raw D normalization negative; Capture rehashed projection/claims/receipt corruption; Runtime `test_v3_b6ae_c_projection_identity.py` seeded publication preserves derivative IDs and v1 bytes. Runner/route receipts provide authenticated transport, not the literal vector alone. |
| A04: "Include every catalog record, not only cited records"; citations "without insertion or reordering" | `orderEvidence`, `evidenceCatalogDigest`, `semanticClosed`, `originalChaptersClosed`, original `normalizeEvidenceText` | Vectors exact projected catalog fields/start/end/ASCII ordering and ECMAScript whitespace. Capture: `A04 removing an uncited catalog record cannot close a fully rehashed bundle`; `A04 chapter citation order alone is immutable after all manifest hashes are repaired`; all four citation owners with repaired hashes. Old missing-oracle notes are superseded. |
| A05: "Rebuild exact seven payload files plus named semantic/display PNGs" | Capture exclusive writer and `readDisplayBundleSnapshot` inventory/snapshot owner | Capture `exact inventory rejects links, extra/missing payloads and noncanonical lines`: symlink, hardlink, unknown, missing artifact/projection/evidence, duplicate, order, LF. Complete bundle positive asserts path/length/hash/exclusion. Owned local filesystem proof, not arbitrary external storage. |
| A06: "Use exactly the ENCODING.md DAG and domain labels"; "Never trust receipt-supplied digests" | `display_v2.mjs` C/H/DAG functions; `display_capture.mjs`; sealed `review_protocol_v2.mjs` | Vectors literal bytes and SHA for four labels, one NUL, no LF, wrong separator/domain/order, exact two predecessor bundle preimage; separate raw v1/v2 rubric/prompt byte seals. Closure round-trip is integration, not an independent expected-digest oracle. |
| A07: "Require reduced canonical fractions"; strict half-open arithmetic; "Chapter fields/citation arrays are unchanged" | Capture `fraction`, `displayTimingClosed`, `originalChaptersClosed`; product rational owner | Capture exact PTS unreduced/end/rounded negatives and citation-order-only negative; Runtime one-tick/sub-ms tests. Actual decoder provenance remains Goodall's evidence layer, not replaced by arithmetic fixtures. |
| A08: "authenticated committed manifest and mapping provenance"; "exact unique bijection" | Authenticated manifest/frame/workspace reads; Capture timing/binding/bijection/pixel checks; product input authority | Capture: `MANIFEST-01 two chapters cannot share one frame after complete DAG repair`, schema-valid and all readers refuse; sourceEvidenceId unknown/wrong-kind/wrong-time-pixels; valid noncited source frame positive. Product provenance/local-import refusal and real remux tests remain product evidence. |
| A09: "Require product proof of complete bounded window scan"; "B6 does not reopen raw media" | Product worker/provenance owns selection; capture consumes committed manifest and bounded PNGs, not video | Runtime midpoint/tie/half-open/duplicate-PTS ambiguity and encoded temporal selection tests are exact product-layer oracles; controlled frame-stream duplicates are not claimed as real encoded ambiguity. Main/Goodall must bind actual decoder results, not B6 re-decoding. |
| A10: "Original semantic PNGs retain the old fixed ancillary allowlist"; display "IHDR/contiguous IDAT/IEND only" | `png_reader.mjs`; Capture `decodeSemanticPng`; Runtime fixed transform owner | Capture approved ancillary and valid-CRC corrupt-IDAT negative; Transport CRC/structure/decompression bounds; Resources real large legal RGB PNG. Runtime approved SDR colors and transform/pixel identities are separate source-provenance facts. |
| A11: "Use the single product targetSha256 owner"; "Never infer presented pixels" | `product_seek.mjs`, `lib/python/product_seek.py`, sealed Runtime seek file; controller/content adapter | Seek actual product owner matches literal LF six-field golden; missing complete binding, explicit prepared interpreter/source root, actual owner batch instrumentation and pipe/process faults. Binding-only capture false command/null observation. Player frame callback/canvas receipt is separate; workspace HTTP double is not live Runtime-player proof and no such new mandatory composition is imposed. |
| A12: "Recompute all nine independent closure predicates and four counts" | Capture `recomputeClosure`, async rereader, authenticated before/after capture fences | Capture initial-input and fully repaired on-disk nine-predicate maps; final authenticated head and post-frame race tests; Six compares reread counts/digests/closures against public output. Each predicate has independent mutation, not caller true flags. |
| A13: "durable committed operation"; "cleanup complete, no prior cleanup failure"; zero added actions | Product service/store/journal and actual worker cleanup; capture cleanup/generation predicates; runner final audit | Runtime measurement-durability, workspace-counters, hard-crash and cleanup tests; Capture elapsed120001 and cleanup negatives; Runner final-audit-failure retains no sourceCompletion. A capture double cannot prove native FD/lease absence. Staged pngCount is not pngPublished authority; product attestation fix must remain source-bound. |
| A14: "content is exact original derivative"; "Provider identifier in free text" negative | `blind_projection_v2.mjs`; admitted snapshot WeakMap and privacy admission in `display_capture.mjs` | Capture actual private receipt providerId/modelId/endpointClass in free text refuses at initial capture and sync/async/blind readers after full DAG repair; asserts no secret-regex dependence, no echo, no rewrite. Ordinary vendor-word positive and exact written blind snapshot; nested pngBase64 is not an exclusion. Versions deep field/cyclic/undefined/raw URI cases. Earlier Provider-text finding is addressed in these bytes. |
| A15: "rederive counts/closures/digests/summary from re-read valid bundles and machine receipts" | Actual publisher, bundle rereader, allowlisted public builder/schema | Capture actual source hash substituted into valid allowed digest slot, schema positive then all readers refuse after outer-only seal repair. Closure all populated public leaves/deep objects privacy injections are schema refusal, not independent digest provenance. Six/Handoff actual publisher derivation positive. Major 2 remains for per-source action scope. |
| A16: "all six fixed ordered primary rows are complete"; "Negative runs retain six public rows" | Machine aggregate plus v2 authority builder/validator and publisher | Authority exact shape/six rows/all false predicates/source identity/count sums; unread bundle/Promise refusals. Negative four original branches use real owned capture facts and publisher entry probes. No authored review fixture is a fresh candidate or semantic quality measurement. |
| A17: "monotonic sequence/no gaps/idempotent exact replay"; "candidate and stage scopes separately" | Runtime SQL journal -> `projectDisplayLedgerEvents` -> append/read stage ledger -> publisher | Closure actual appended v3 bytes through frozen schema, shape/calendar/raw-token cases; Runtime charged attempts/commit events; Runner real GET/journal comparisons. These cover wire/one projection, not retained-ledger replay. Major 1 and Major 2 remain; exact counterexample tests above. |
| A18: "independent non-implementer host review"; four axes each >=4, critical empty | `review_protocol_v2.mjs`, `b6_aggregate_v2.mjs`, actual publisher | Authority schedule/session/precommit/position/weak axis/critical/limited mutations and Versions thresholds; Handoff emitted schedule reaches publisher. Synthetic judgments test enforcement only. Actual reviewer independence is coordinator evidence for a later authorized review, not an offline action to invent or run for this preparation. |
| A19: "Order 3 reviewed exactly twice"; "axis drift <=1"; "No third corrective review" | Review schedule owner; v2 aggregate primary/sentinel/claim comparisons | Versions same session/position/claim set/drift2/thesis/receipt-count negatives; Authority uncommitted positions/sessions, changed first judgment, jointly omitted primary claim negatives. Real second-pass blindness is coordinator-only later evidence, not proved by authored rows. |
| A20: "Historical v1 contracts and protocol bytes retain exact semantics"; "mixed/unknown schema families refused" | Explicit family dispatcher, version-specific aggregate/protocol/authority, prepare/sequencer lock | Versions unknown/mixed, v1 validator cannot accept v2; literal separate protocol seals; Handoff prepared explicit v2 lock survives ambient v1 and real child argv. Snapshot/freeze gates remain authoritative; a schema document is never authorization. |
| A21: "requires six independent bound rows and exactly two sentinel receipts"; "Structural defects remain invalid evidence" | Actual publisher plus `public_evidence.mjs` family-specific aggregate and semantic-NO-GO classification | Six positive authored review composition; Negative no evaluator entry or review-decision file on machine negative; Handoff emitted schedule, missing semanticGenerationId/reviewDisplay/accounting-known negative branches. Need actual exits and source binding. No execution of real review/sentinel is authorized or claimed. |

## Original D0 Duties: 5

| ID / original row anchor | Production and exact oracle | Evidence limit |
| --- | --- | --- |
| T21: old v1/legal new/unknown; displayId masquerading as evidenceId | Versions explicit family cases; Capture `synchronous reader resolves ${owner} citations after full rehash (${citationKind})`, owner brief/claim/chapter/region, citationKind includes actual display UUID; legacy UI chapter-ID positive | The new UUID case is distinct from merely unknown transcript ID. Actual case receipts and unchanged historical gates still needed. |
| T22: limited+complete display; complete+missing image; capture failure; cleanup failure | Negative `all four real negative inputs refuse publication before synthetic review/sentinel evaluation`, calibrated positive entry probe then four distinct refusal causes | Actual owned capture/publisher composition; authored semantic judgments. Must preserve each negative branch and no evaluator/review-decision assertions, not substitute a boolean aggregate test. |
| T23: normal clicks/cancel/refresh/task switch; real runner display stage; one POST/125s/exact GET/no false completion | Runner dynamic three declared pairs (success, frame read failure, final audit failure); actual app/runner/authenticated HTTP trace/journal. UI `MediaDisplayGeneration.test.tsx` normal controls, delayed commit refresh, task switch/cancel. Dedicated display DELETE remains independent of terminal outline cancel | Real runner uses authored acquisition/input/Provider-send/browser boundaries. UI tests are component transport doubles. T24 real player is a separate Goodall-owned layer; no live Runtime-player gate is added. |
| T25: secret/path/raw media/Provider injections into public fields/deep structure; refuse, not rewrite artifact | Closure populated public leaf and unknown deep object schema negatives; Capture blind leaves/deep forbidden fields/raw artifact unchanged refusal and actual receipt identities; Versions depth80 and raw data URI cases | Schema-only leaves do not prove digest provenance; A15 source-hash negative supplies that distinct oracle. No global ordinary-vendor-word blacklist is inferred. |
| T26: snapshot schema/protocol/decoder wheel/runtime-library omission or drift; prepare/child same source refusal | Snapshot `T26 v2 schema and protocol omissions/drift are refused at source and snapshot owners`; `T26 bound decoder distribution and runtime-library mutations invalidate both real identity verifiers`; `T26 snapshot tool links require the explicit trusted root even for byte-identical foreign copies`; Handoff real normal-root guards | WHEEL/RECORD/native module/av.libs payloads are authored installed-layout identities, not installed decoder capability. Actual decoder execution is separate product evidence. Real positive prepare/sequencer composition plus exact negative identity owners are layered proof, not untouched candidate execution. |

## Existing ENCODING Navigation: 25

IDs below retain the existing navigation names. Section/step and verbatim
anchors locate exact original prose. A-reference incorporates its oracle and
evidence limits above; it does not waive the rest of the referenced paragraph.

| Existing ID | Exact ENCODING clause locator | Code/oracle and evidence requirement |
| --- | --- | --- |
| ENCODING/DISPATCH | Versions and Dispatch: "Unknown and mixed versions fail"; separately named `08-display-projection.json` | A20 explicit family gates; Handoff ambient-v1/prepared-v2 lock and child args; Six additional public document without replacing old package. Authored child boundary remains explicit. |
| ENCODING/STRICT-JSON | Types and Canonical JSON: C keys/array order/control escapes/scalars; "duplicate keys at ANY depth" | A01 raw-token readers plus Vectors literal control/Unicode/array encodings and A06 domain goldens. Original derivative finite ratios stay raw bytes, outside new C-integer domain. |
| ENCODING/BASE64 | Types: standard alphabet/padding/zero pad bits; "Decoding then re-encoding must reproduce the string" | Transport canonical spelling/pad-bit alias negatives in parent and actual child; capture writes decoded bytes. Image validity remains A10, not lexical schema. |
| ENCODING/RESOURCE-BOUNDS | Types: 16MiB artifact/metadata, 8MiB PNG, 96MiB display, 256MiB child input; 20s/2GiB/64KiB | Resources real >1MiB legal RGB PNG capture/full child envelope; frozen-cap exact/one-over and actual payload measured-one-below rejection; real child memory-limit refusal and actual fault children. Arithmetic cap tests are not a transmitted 256MiB request or maximum-size decoder stress. |
| ENCODING/SOURCE-IDENTITY | Types: order STRING; "full portal/adapter/BVID/playback-unit/part" | A02 bindings, actual authenticated route fences, sealed dependency/source receipts. Wrong BVID alone does not prove all full-part identity comparisons. |
| ENCODING/PAYLOAD-FILES | Private Payload table: seven exact files and decoded named PNGs; fresh private root | A05 writer/exclusive permissions/inventory and exact paths; Runner immutable routes. Private capture never reopens raw video. |
| ENCODING/ORDER-AND-CATALOG | Private Payload: evidence start/end/ASCII ID; thumbnails by ID; chapter order; "No extra evidence, missing catalog record or duplicate ID" | A04 literal vectors, uncited deletion, citation-order-only and actual-display-UUID mutations; A08 frame bijection. All citation owners resolve against complete semantic catalog. |
| ENCODING/PRIVATE-PRIVACY | Private Payload: original authorized receipt exception; "Never redact/rewrite an artifact to pass privacy" | A14/T25 actual unchanged artifact negatives and receipt-bound identity checks. Authorized receipt stays private; raw response/prompt/secret/path not exempt. |
| ENCODING/PNG-POLICIES | Private Payload: old ancillary allowlist vs new RGB24 IHDR/IDAT/IEND; "Binary PNG bytes are not UTF-8 strings" | A10 CRC/full bounded decode/pixel/dimension checks and actual large legal PNG; A14 exact root PNG transport exclusions. Actual source SDR transformation remains product evidence. |
| ENCODING/HASH-DOMAIN | Hash DAG definition: H(label,x), one byte NUL, exact ASCII label/no LF | A06 Vectors literal bytes and expected SHA, all four labels/wrong separator/order/LF negatives. No expected digest manufactured from production helper. |
| ENCODING/RAW-D-C-RECEIPT | Hash DAG step 1: raw D, exact sorted catalog fields, ECMAScript whitespace, original receipt hash | Vectors raw-byte D, literal catalog and U+0085 preservation, original receipt finite-integer vector; Capture immutable D/C/receipt closure. Literal fragments are not complete positive product fixtures. |
| ENCODING/PRODUCT-MANIFEST-HASH | Hash DAG step 2: B(C(manifest)), no acceptance prefix; generation separate | Closure DAG/manifest hash comparisons; Capture exact operation binding/manifest digest and schema; authenticated generation UUID independent of manifest bytes. |
| ENCODING/PRODUCT-SEEK-HASH | Hash DAG step 3: single product target owner; complete Binding; one LF; command/observation separate | A11 actual sealed product-file golden and capture/rereader batch instrumentation; real player presentation separate from command receipt. No acceptance-local hash fallback. |
| ENCODING/CAPTURE-MANIFEST | Hash DAG step 4: ASCII path sort/exact seven+PNG payloads; exclusions | A05 inventory mutations and Closure DAG; compare every byteLength/hash/path/order after full repairs. Self/receipt/binding/inventory are not payload predecessors. |
| ENCODING/BINDING-AND-BUNDLE | Hash DAG steps 5-6: complete binding/protocol, bundle exact two predecessors | Vectors exact preimage/golden; real binding comparison and foreign-task repaired-DAG negative; original receipt and inventory excluded from bundle preimage. |
| ENCODING/OUTER-INVENTORY-DAG | Hash DAG step 7 and dependency order: all payload+three derived, final LF, no self | Capture exact inventory symlink/hardlink/duplicate/order/LF/missing cases and re-read replacement checks. Integrity hashes never substitute authenticated source authority. |
| ENCODING/NINE-CLOSURES | Closure and Public Derivation table; "captured iff ALL predicates hold" | A12 initial and on-disk independent maps, final authenticated fences, strict authority predicates. Native cleanup still requires actual product evidence, not schema booleans. |
| ENCODING/COUNTS-AND-AUTHORITY | Closure: separate four counts; frames=chapters; positive-only fixed six authority | A12/A16 count recomputation and false predicate/missing/limited/cleanup negatives; semantic thumbnails remain 0..8, separate from displayFrames. |
| ENCODING/PUBLIC-DERIVATION | Closure: re-read captured facts only, null unavailable, zero proved; exact digests/summary | A15 source-hash allowed-slot refusal and actual publisher positive derivation; Major 2 open for current-run source action scoping. Unknown journal is not proved zero. |
| ENCODING/PUBLIC-PUBLISH-REVIEW | Closure: allowlist -> validate/scan -> serialize/re-read; six rows/two sentinels; machine-negative no review | A21 actual publisher entry probes and structural-vs-semantic-NO-GO rules; no actual semantic review is claimed from synthetic judgments. Whole stable receipt binding still owed. |
| ENCODING/LEDGER-SHAPE-TIME | Ledger v3: six keys/detail:null; real Gregorian millisecond round-trip | Closure actual append bytes through prepared child, impossible-date/year0/leap-second/round-trip negatives, v1/v2 historical interpretation and raw polyglots; A01 missing local ref. Old calendar/wire notes superseded. |
| ENCODING/LEDGER-EVENTS | Ledger v3: reservation/decode-attempt/commit publication; replay identity and conflicts/gaps | Runtime atomic event facts plus runner projection are located. Major 1 open at retained-stage reconciliation; exact expected replay/conflict/gap tests above. No staged pngCount authority. |
| ENCODING/LEDGER-SCOPES | Ledger v3: "Candidate totals sum v3 display event counts for this run"; independent history; unknown earlier epochs | Majors 1/2 open. Fresh single-run Handoff cannot prove multi-run scoping. Keep unknown legacy coverage null and old-event lifetime totals independently intact. |
| ENCODING/REVIEW-COMPATIBILITY | Review Compatibility: separately sealed protocol; explicit adapter; exact thresholds/sentinel/blind delivery | A18/A19/A20 schedule, complete denominator, full primary/sentinel claim sets and drift rules. Actual independence/blinding is later coordinator evidence, not a test fixture or newly authorized action. |
| ENCODING/VERIFICATION-BOUNDARY | Verification Boundaries: "cases.json tests JSON Schema shape only"; semantic/identity/cleanup separate | This record distinguishes literal vectors, shape refusals, real product execution, authored judgments and external acceptance. No full PASS, new gate, waiver, consumed authorization revival or hidden contract delta. |

## Evidence Still Required For Final I1

- Main's terminal full Runtime and Stage B exits, logs, JUnit/case results and
  exact executed-input inventory; source equality at execution and review.
- Exact current case receipts for the 26 duties above and the ENCODING overlays,
  including newer cases superseding old navigation gaps. Do not add historical
  scoped passes together to manufacture a stable merged pass.
- Consolidated disposition and actual narrow counterexample tests for the two
  Majors. No production repair is made or authorized by this reviewer.
- Goodall's independent product/remaining-D0 review and the jointly complete
  original75 crosswalk. This acceptance preparation cannot certify that scope.
- Preserve honest limits: installed-layout tool identity fixtures are not tool
  capability; resource arithmetic is not a full 256MiB transmission; constructed
  physical installer accounting is not production failure/recovery quota proof;
  synthetic review/sentinel data is not real reviewer independence; layered
  player proof is not a real portal candidate or a live Runtime-player session.

The later actual host review/sentinel duties are not permission to perform them
now and are not newly invented prerequisites for offline implementation review.
I1 must check their implementation/refusal rules without fabricating external
semantic acceptance.

## Source Snapshot

SHA-256 captured during this preparation. These are review identities, not the
complete executed closure or proof of successful execution. Main's source-bound
terminal receipts must match them or request a scoped reread of changed bytes.

```text
c337978925a82da63f1125d77a00e3f5d14ba39dd595417517943205a1aa65c2  scripts/stage_b_b5_3/lib/strict_json.mjs
b052e8b6e40766f549ebbf3aa0a2ce594db0a2e907efbff9113d036126442a63  scripts/stage_b_b5_3/lib/schema_validator.mjs
abfff34c509ff8c01030178197d2d1c9e07ad15133f1a669d7b8240e0054a791  scripts/stage_b_b5_3/lib/display_v2.mjs
dde1d000e16137ba59872aef919d3e2e59b18fe30232e183a72fc65f749cce53  scripts/stage_b_b5_3/lib/display_capture.mjs
2db77f2fd218d6593d132463f28cbcac3a6cd1bd7d59a9af3e785a40b1bcb79f  scripts/stage_b_b5_3/lib/blind_projection_v2.mjs
a970ce8f81067f8e8b7d4ed3fc09a5786b439c22527079c3d8df106e1799319b  scripts/stage_b_b5_3/lib/png_reader.mjs
183ce5239a6f22264370590225b433d8b43c3b82da16faf0859b18e240836990  scripts/stage_b_b5_3/lib/product_seek.mjs
cdfb3be3f6cf81c967a7363af4e87a0e743bcf9b4c5ce1bb1d6223646b27f043  scripts/stage_b_b5_3/lib/b6_authority_v2.mjs
2d168fa8aafa65d02aed3d1876802fe56b4ec09856f0e9a3d2a22fa961372a65  scripts/stage_b_b5_3/lib/b6_aggregate_v2.mjs
6cff6e3dba93aa37840b38d18f601c57330b90880e2a6614a0a3fb5e50b7661f  scripts/stage_b_b5_3/lib/review_protocol_v2.mjs
a2f2bdf2123ab0bfe039cf88a5869376550e6616103991914f940f70afc0a78d  scripts/stage_b_b5_3/lib/action_ledger.mjs
01c8ca9670b344374cb4e53a30947741c650da10295549e7466763098c2c7e30  scripts/stage_b_b5_3/lib/execution_closure.mjs
763d1f6787eb3b536e4264a434a476942ab2b5f6e2c6181f0dbf9e1e5656b548  scripts/stage_b_b5_3/lib/public_evidence.mjs
9dd4a3164ccd65dbb5a6adc56ca5e8bd671e038f7ef5a6bef850da7c0a956274  scripts/stage_b_b5_3/lib/candidate_prepare.mjs
7d1769cce663da9ef680c79d5d45cb7fd508d6a9f67b8d1c8ed9e386c1493e13  scripts/stage_b_b5_3/lib/python/schema_validate.py
e8f0d07f55edefea09dcae169092bafa0f49864cdd103cb70c0ee087a669f620  scripts/stage_b_b5_3/lib/python/product_seek.py
0506674f5c6b68ee50e3a245ea69bc41173fc1ceadd9dcc95b80c524504bf6a8  scripts/stage_b_b5_3/publish_public_evidence.mjs
ae4fe70629a9094056a5ebac4f3808028cf4f07dd8a75d76b1a18c13e39372ec  scripts/stage_b_b5_3/prepare_candidate.mjs
ed0fc1ec034f0dee7946b0c658ec1e2db17b9459b4cfe30a08943eb74c58fe6a  scripts/stage_b_b5_3/sequencer.mjs
efe1eba0118c848d58c920a076d3e44104ca6876960d19766d79445eefafec5a  scripts/stage_b_b5_3/run_one_bvid.mjs
daa5a4ae2403d9e65449d8c93374322474417a5405f31eda2f5ec27fdd3c3b30  scripts/stage_b_b5_3/test/b6ae_c_takeover_capture.node-test.mjs
ce09d4ba50f8de65b893b0c47e190f510b5de3266ea609c4331cc759767460ff  scripts/stage_b_b5_3/test/b6ae_c_takeover_vectors.node-test.mjs
a753f7d7d2f8873aeff56ec61f2d2f41813702885174e4f0ccf719455e6b2196  scripts/stage_b_b5_3/test/b6ae_c_takeover_authority.node-test.mjs
2e6a51d2ad87f6e98c99efdb6e3af02b2fd777256ca522ee69cb2222c390a784  scripts/stage_b_b5_3/test/b6ae_c_closure.node-test.mjs
11dcab1faf9af2d17ab95747edab0277e76016857d08a03f41b9ba14b87ac272  scripts/stage_b_b5_3/test/b6ae_c_versions.node-test.mjs
2b0a288b10e82225f9b61349843b540a1081eb0dae345616e7d32beedb9369b5  scripts/stage_b_b5_3/test/b6ae_c_transport.node-test.mjs
4f7b0179de697d1d49c82e8b54c571181a1cf8ae45cdf7f1800f73369b6b4163  scripts/stage_b_b5_3/test/b6ae_c_p5_resources.node-test.mjs
57f1a07bd6225d490f54af51e7440ab02812a25059578c42a54386d0f7806aa9  scripts/stage_b_b5_3/test/b6ae_c_product_seek.node-test.mjs
0370a4d57ba1833f833eadc164b5fb9b9e0df58bf4149b598647653d8b3e5b26  scripts/stage_b_b5_3/test/b6ae_c_t22_negative.node-test.mjs
5f932849488dd2e04f73ac0d495a2b892f3e8a377649a98a6d960e4be5eac25c  scripts/stage_b_b5_3/test/b6ae_c_t23_runner.node-test.mjs
e10e039fa02d4cfcadd17493dced79832752039e247d1129c792924d8dbaebe4  scripts/stage_b_b5_3/test/b6ae_c_six_source.node-test.mjs
5112ac648fa0c037c8cf4a7196df7f99c2f9a7c43ba2e5619b3edc581ad376a3  scripts/stage_b_b5_3/test/b6ae_c_sequencer_handoff.node-test.mjs
405fdc4306ad0283b4c9c3a5e1c91c45b9974e028e3c7616c1290e49f7407bca  scripts/stage_b_b5_3/test/b6o_runtime_contract_closure.node-test.mjs
34c625eb6816263abdd896f9830703a7ebcba48ccfc66678d89b91e17a3c7db1  docs/active/project/contracts/gc-b6ae/acceptance/semantic-obligations.json
e12f8f38849134cea44466ce94cfba41d9f67c13740724834f1fd373038fdab2  docs/active/project/contracts/gc-b6ae/acceptance/ENCODING.md
b6c84a5b5306c6384001452ba0ac19c104972f8c854c803b414e0ae3cdb230c9  docs/active/project/design/gc-b6ae-i1-closure/03-case-file-command-manifest.json
```

## V3 Coordinate And Boundary

Baseline integration remains unproved; WP0/A/B and B5/D1 have scoped historical
passes; Stage A limited; B6 open, not I1 accepted. Candidate/review/B7/Stage C
remain unpassed; H-preview is planned after Stage C. Companion/Chat/Know human
acceptance is unconfirmed; D/E/real matrix/V3 exit remain blocked; closeout
retrospective pending; optional WP-C deferred. Last passed product checkpoint:
GC-B6AD. Main owns repairs, serial stable gates and evidence binding; Goodall
owns complementary independent review. No external authorization expands.
Next human feedback gate: H-preview after Stage C prerequisites; final formal
acceptance remains E3, including Chat/Know and Manual Runtime.
