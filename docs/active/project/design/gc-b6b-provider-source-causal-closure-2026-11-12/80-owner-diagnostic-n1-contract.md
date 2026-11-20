# N1 Owner Diagnostic Contract

Status: PROPOSED for independent design review, NOT source activation. This
document advances76/78's N1 only. Current product remains qualified private-v5.
The spent171839Z operation cannot be repeated. Codex takeover27 is active;
original ClaudeCode is idle. No target imports, tests, native tools or external
actions are permitted by this document.

## Decision And Cost Boundary

Actual merge failure is timeline/untagged; its exact refusing condition is
unknown. Add only diagnostic facts at existing owners. Do not guess a codec
fix, relax admission, increase budgets, change argv/env/CWD, rerun media parsing,
reset a clock, change output bytes or create another recorder/browser machine.
Provider429 is a separate availability block; this design does not repair it.

Alternative: report only inner phase and owner code. That is cheaper but still
leaves many DISPLAY_TIME_MAPPING_UNSUPPORTED predicates indistinguishable and
risks another paid run without a cause. Message/traceback parsing is rejected
because it leaks data and is unstable. Explicit source-bound finite tags are
selected; their larger mechanical diff must prove non-diagnostic AST unchanged.
No speculative physical changes belong to this batch.

## Reachability And Single Catalog

79 is a source-bound AST overapproximation, NOT a runtime coverage proof. Its
six roots are the actual timeline entry points consumed by observe_merge_inputs.
It includes nested callbacks, all _ObservationBudget/_ObservedReader methods,
and lexical local references. Both serializer-called deserializers are included.
The result is50 functions,194 candidate refusing sites,28 excluded sites of
the whole-module222. The forwarding constructor in _unsupported is excluded
from predicate ownership: its actual callers own their refusing conditions.
Unrelated compare/import/receipt paths remain excluded; no automatic whole-
module rewrite. Native/library calls and implicit runtime dispatch remain
outside this static proof; exceptions without an explicit owner tag stay null.

Freeze79's exact source/function/line/column/call-AST binding before writing.
Its t001..t194 IDs are opaque, NOT codec or severity labels. A proposed NEW
acquisition/timeline_refusal_predicates.json is the sole runtime catalog read
by Python codec and Node runner. Its canonical object contains schemaVersion,
sourceBeforeSha256 and predicates (each exactly id/function/line/column/
callFamily/callAstSha256/expectedOwnerCode). expectedOwnerCode is derived from
the source AST: _unsupported callers use its fixed code, direct constructors
use their actual literal code. The194 rows split192 unsupported and2 source-
unavailable codes. No messages or source snippets. Catalog digest is
SHA-256 of UTF-8 canonical JSON (sorted keys, compact separators, ASCII escaping,
no LF); source binding identifies BEFORE bytes, not a self-referential final
source hash. The independent final return separately pins final source bytes.
Runtime catalog schemaVersion is navia-timeline-refusal-predicates/internal-v1.
79's projected exact canonical catalog is46634 bytes, SHA-256
3435609908aa34004506aee6227129f1d0eaa2ae3b1f1631a762ae14b984a92b.
This freezes proposed runtime DATA bytes, not permission to create that file.

The runtime catalog is NOT79's complete analysis object. Do not ship excluded
sites, graph metadata or a caller-selected path. execution_closure.mjs must add
the fixed relative JSON as an explicit data input: its import traversal cannot
discover a data read. Missing/drifted catalog cannot become current proof.
Catalog IO is lazy and confined to the best-effort diagnostic boundary, never
eager module-import work that can escape into native dispatch. Missing,
malformed or drifted catalog invalidates current diagnostic facts and retains
the existing best-effort INVALID fallback and original native behavior; it
must not introduce a media-admission exception or suppress legacy dispatch.
Historical readers/configuration acquire no dependency on the new catalog.
The same catalog/digest is authoritative for both languages; no duplicated
hand-maintained tag ranges or accept-any-tNNN regex. Future new sites need
explicit catalog amendment; absent tags never acquire guessed IDs.

## Owner Responsibilities

| Owner | Exact proposed delta |
| --- | --- |
| timeline_provenance.py | optional private predicate on the real TimelineProvenanceError; explicit fixed tag at79's194 sites; _unsupported forwards tag; no public code/message/cause changes |
| remux_observer.py | set actual inner phase immediately before each existing observe/serialize/encode call; retain existing first-valid failure/invocation behavior |
| source_producer_diagnostics.py | sole current-v6 codec and strict failure-v2 validator; load fixed catalog; extract only real owner attributes and normalized direct cause family |
| run_one_bvid.mjs | strict v6 private reader from same catalog, exact cross-relations and historical profile isolation |
| execution_closure.mjs | explicitly seal the one new runtime data file, not a new discovery mechanism |
| existing tests/fixture | real generated-wrapper/parent/service/runner route, genuine native matched controls and refusal/privacy/version regressions |

yt_dlp.py delegates to the codec and is held unchanged unless actual static
impact proves a necessary exact amendment. Qualified seven private tools stay
unchanged. No new standalone classifier package or diagnostic public endpoint.

## Exact Failure Capsule

Proposed schemaVersion is navia-premux-failure/internal-v2. EXACT nine keys:

```
schemaVersion invocationId operation exceptionFamily causeClass
ownerCode predicateCode wrappedExceptionFamily catalogSha256
```

- invocationId: existing32 lowercase hex, actual parent nonce and actual owned
  descriptor binding still mandatory. Not retained in public diagnostic facts.
- operation: existing seven occupied_descriptor/budget_initialization/
  merge_observation/encoding/owner_revalidation/transport_write/final_budget_check,
  plus video_observation/video_serialization/audio_observation/
  audio_serialization/merge_document_encoding. The outer merge_observation is
  retained for argument/selection work before a finer phase is entered; never
  infer a phase retrospectively from an exception code.
- exceptionFamily: attribute/os/timeline/value/other, same actual-class ordering
  as v5. Arbitrary code/cause/predicate attributes on foreign errors are ignored.
- causeClass: time_exhausted/size_exhausted/invalid/untagged, preserving the v5
  true-owner-only mapping. Non-timeline requires untagged.
- ownerCode: null, DISPLAY_TIME_MAPPING_UNSUPPORTED or DISPLAY_SOURCE_UNAVAILABLE.
  Non-timeline requires null. True owner yields only its actual known code;
  a future/foreign code is null, never copied as an arbitrary string.
- predicateCode: null or exact catalog member. Non-timeline or null ownerCode
  requires null. True owner without an explicit recognized tag remains null.
  When non-null, ownerCode MUST equal that row's expectedOwnerCode in both
  Python and Node; two independently allowed enums are not sufficient.
  No nearest-line, traceback, message or opcode inference.
- wrappedExceptionFamily: null or attribute/os/timeline/value/other from the
  actual true owner's direct explicit __cause__ only. No recursive traversal;
  implicit __context__ is not this fact. Non-timeline requires null. Null means
  no recorded explicit cause, not absence of every possible lower-level error.
- catalogSha256: exact current canonical catalog digest (64 lowercase hex),
  even when predicateCode is null. A merely well-formed caller hash is rejected.

The normalized exception family never includes library/class names, message,
paths, arguments, response text, media, IDs or traceback. The predicate is a
private code identifying an owner condition, NOT authority to publish proof.
Internal v2 serialized size remains1..512 bytes. A conservative independently
computed upper bound using longest enum strings and non-null fields is390
ASCII bytes, leaving122 bytes; this is a wire sizing calculation, not a target
test or permission to spend the remainder on content. Runtime enforces512
regardless of static arithmetic. No mixed v1/v2 capsule is accepted as current.

## Inner Phase And Original Failure Semantics

observe_merge_inputs keeps its default behavior and call order. An optional
private observer hook, supplied only by the wrapper's in-memory enum setter,
marks video_observation before observe_container, video_serialization before
serialize_mapping_observation, then audio_observation/audio_serialization only
if selected audio exists, then merge_document_encoding before document budget
encoding/checking. No hook IO, reads, retry or budget change. Argument grammar
and video/audio selection failures before a finer boundary keep merge_observation.
Initialization/owner/write/final-budget boundaries remain their actual owners.

Capture the exception that actually escapes the owner. Preserve Python's
existing cleanup/exception precedence; do not report a swallowed earlier error
as the escaping error. The existing same-invocation first-valid failure latch
still cannot be overwritten by a later native fixup. A known owner predicate
does not prove downstream mapping, cache provenance or source readiness.

## Producer-v6 And Historical Isolation

New current producer schema: navia-media-source-producer-diagnostic/v6. Its
transport exact keys stay readState/byteCount/payloadClass/wrapperFailure.
wrapperFailure is EXACT seven capsule fields (all except schemaVersion and
invocationId). It uses the same finite enums, digest equality and nullable
relations as the capsule. Existing byteCount/readState/payloadClass bounds stay:
failure1..512, legacy_invalid exactly7, zero iff empty, un-read nullable facts.
Parent transport-read refusal and wrapper owner failure remain separate facts.

Historical v5 retains its exact three-key wrapperFailure and v1 failure capsule;
v4/v3 retain their own accepted shapes. Reader selection is by explicit record
version, not old-or-new key unions. Historical facts are never upgraded into
current-v6 proof. Legacy5 and Current6 config key sets and nonce behavior remain
unchanged. Legacy behavior, parent single pread and descriptor device/inode
binding are unchanged. Public product API/V2.1/FailureCode/quality thresholds/
registry/denominator/review protocol remain untouched. This IS an explicit
private record amendment, not a claim of no internal schema change.

## Admission Before Any Source Write

81 is proposed BEFORE inventory only, not implementation authority. Old55's
nine paths cannot authorize the timeline owner or new catalog/closure edits.
N2 must independently review an exact new fixed scope and update the existing
governance owner/reference chain first. No caller-supplied arbitrary path scope,
generic root, validator bypass or renamed harness escape hatch. Preserve old
D1/SourceProof metadata and all public contract payloads. Pin the new exact
reference continuation, archive only explicitly authorized DATA, then qualify
the governed checker delta before product activation. Reuse56-64's explicit
mechanism, not their stale hashes or their source permission.

One writer, consolidated source return. Affected exact-profile test migration
must preserve every old refusal/privacy/cleanup obligation; do not accept both
profiles to keep fixtures green. Any path not in81 remains held until a new
bounded impact decision. No source change is active at N1.

## Qualification And Exit Oracles

1. Static: all194 sites bijectively match79; only diagnostic kwargs/constructor
   state differ after AST normalization; all old code/message/cause and native
   parsing predicates remain unchanged. Both language readers consume the same
   catalog and reject missing/extra/duplicate/foreign IDs and drifted digests.
   Reject a valid predicate paired with the wrong otherwise-valid owner code.
2. Unit: each capsule field missing/extra/wrong type/foreign enum/null relation,
   fake owner attributes, implicit versus direct cause, oversize512/513,
   historical-v5 exact shape/current-v6 non-upgrade and first-failure retention.
   Missing/malformed/drifted catalog keeps original native dispatch and legacy
   behavior unchanged, while current diagnostic facts remain unavailable.
   Static exhaustive site coverage is NOT194 dynamically executed conditions.
3. Actual integration: existing authored native refusal, genuine DASH and single
   A/V controls; actual phase/tag through generated wrapper -> single parent
   read -> service -> runner; Legacy/current native output byte hashes equal.
   A tagged authored refusal is not the historical natural cause.
4. Whole affected files, readiness, complete Runtime and WHOLE Stage B serially
   on one held final source using qualified tools/fresh roots. Three planning
   validators must actually return0 before claim and target dispatch; nonzero
   stops orchestration immediately. No stitched full PASS, no skip-as-pass.
5. Concentrated independent I1, exact cleanup/source/tool stability and retained
   negatives. Existing v5 full results stay v5 scoped, not v6 requalification.

Before N2 execution, freeze concrete commands/complete test files and bounded
cases as one plan; do not start another expensive qualification cycle during
speculative physical design. No Provider request belongs to N1/N2. Live remains
held pending material availability evidence plus separate fresh admission.

After accepted diagnostic qualification, any physical correction requires actual
cause and matched genuine positive. Then separately admitted six-source machine
candidate -> positive-only fresh independent blinded review/sentinel -> B7 ->
STOP BEFORE STAGE C. N1 acceptance alone is none of those gates.
