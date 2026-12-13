# Guided C3 Profile v3 (Prospective)

Same producing Recipient, purpose, Provider/model/endpoint and graph1/shared8/
retry0. C3-only single-function guided response, not provider strict enforcement.
Policy/transport marker/same prepared envelope bind both builder and parser.
Historical notes below describe earlier profiles, not approval of this version.
Only this profile's actual independent review and freeze admit offline use.

# Prompt Clarification Profile v2 (Prospective)

This version retains all original public schemas, witness acceptance, limits and
Provider purpose. Only the exact system prompt and ambiguous witness prose are
clarified. The previous approved package remains unchanged. Historical approval
notes below describe the original profile; this version is admitted only by its
own freeze and actual independent review. No live execution authority is implied.

# Approved C3 Concept Graph Contract

Coordinator-v5 approved prospectively by Codex after actual independent READY
msg_3b7785e64de5 and USER14 purpose/offline approval. freeze.json supplies status
and exact provenance. This is offline implementation authority only; no L3.

Normative contract.md is an exact byte copy of independently reviewed draft11.
Its historical proposed/future-review wording is retained as provenance, not
current freeze status. All behavioral requirements remain normative. Namespace
and status promotion only; old gc-b6ae/V2.1 packages are unchanged.

## Files

- definitions: IDs, derived input binding, safe Recipient, private Grant, counters.
- candidate: one generated or explicit insufficient Provider result.
- graph: immutable artifact, content hash and provenance; never a self hash.
- request: expected input plus explicit purpose/input/recipient confirmation.
- operation/status: state-consistent read-only operation/current discovery.
- layout/layout-request: generation-bound full snapshot and nullable prior CAS.
- wire: existing success envelope definitions for ALL seven method/path pairs.
- error: existing failure envelope, C3 code enum and recoverability.
- journal-continuity: private existing-owner marker, not a second attempt ledger.
- receipt: exact private one-call facts, null UNKNOWN distinct from zero.
- transport: root-object inline C3 tool/chat contract, followed by full local validation.

## Wire Data

GET representations: success.data={status:Status}.
POST representations, GET or DELETE operation: success.data={operation:Operation}.
GET graph: success.data={graph:Graph,graphBytesSha256:hex}.
GET layout: success.data={layout:null|Layout}; PATCH: {layout:Layout}.
All use existing request_id and error:null. Standard failures retain
{ok:false,data:null,error:{code,message,recoverable,details:{}},request_id}.
Authentication/origin errors retain existing owners/contracts and precede C3.
No schemaVersion added to an old error envelope. No wrapper ETag pretending to
hash the artifact inside it. Cache-Control private,no-store.

Status combines identity-capability and actual slot state. Absent is never
permission by itself: availability is recomputed from verified input/grant
prerequisites/recipient/continuity. Only an absent eligible slot can generate.
Pending/published/failed/cancelled/revoked never schedule a creator on GET.
Operation/task/semantic IDs and artifact digests cross-match under semantic
checks, not only JSON shape. Every listed key is required/exact.

## Content Identity And Grounding

Canonical core is {schemaVersion:navia-concept-core/v1,binding,policyId,nodes,
edges}; no recipient/config/receipt/live epoch in binding. Sort evidence IDs,
nodes and edges, reject duplicates/collisions/conflicting refs. Node/edge domains
and derive_uuid algorithm are exact in11. First immutable envelope keeps producing
recipient/grant/receipt hash outside core; stored byte digest outside file.
No ID/hash cycle. UTF8 Python canonical encoding specified in11; layout uses
server-normalized finite values and returned digest as opaque, not claimed
generic Python/JS float byte equivalence.

Every edge is directed, evidence-backed and cites at least one item also cited
by EACH endpoint; this is only a conservative structural witness. Labels are
plain text DATA. No inferred chapter edges, executable/link interpretation,
regex-as-truth proof, padded minimum, local semantic repair or extra model call.

| Relation | Source -> target meaning; independent semantic quality still due |
| --- | --- |
| supports | Source supports target; cited text must actually support the assertion. |
| contradicts | Source conflicts with target according to cited text. |
| causes | Source explicitly causes target; sequence alone is insufficient. |
| precedes | Source concept occurs before target in cited text, not chapter order. |
| co_occurs_with | Shared cited interval contains both; no causal claim. |
| generalizes | Source is broader, target is its instance. |
| specializes | Source is narrower, target is broader. |
| qualifies | Source narrows or conditions target. |

Directed cycles allowed, self edges rejected. Insufficient is terminal
CONCEPT_EVIDENCE_INSUFFICIENT with no artifact. seekMs lies in one cited interval
and V2.1 duration; null opens evidence without claiming seek. ID membership
cannot prove causal/semantic truth; real quality remains L3.

## Authority, Continuity And Lifecycle

USER14 is a product-purpose approval. Application confirmation creates private
one-operation Grant at POST, bound to verified input, source policy/epochs and
first-synthesis pinned Recipient. No real operation now. No key reads on GET.
Same lineage/recipient and shared existing synthesis-family cap8; Ask remains
a separate existing purpose. One graph completion, no retry or new allowance.
Fresh V6-created lineage required; legacy evidence/receipt alone never mints
graph budget. First-use/pending/ready/blocked and send order are normative in11,
including poisoned uncertainty/no refund and old-writer/forward recovery rules.

Revoked graph/layout/replay return410 without refs. Authorized semantic
supersession permits exact-ID reads only under valid grant/source/evidence.
Layout writes/generation require current head. Raw expiry is not derived revoke.
Operation/save-owned staging, composite semantic FK, reader barriers, no network
under locks, capacity/recovery for all abandoned phases are specified in11.
No reused object deleted by loser, no charge released before verified deletion.

## Errors

| Code | HTTP | recoverable |
| --- | --- | --- |
| CONCEPT_REQUEST_INVALID | 400 | false |
| CONCEPT_CONFIRMATION_INVALID | 403 | false |
| CONCEPT_CONSENT_REQUIRED | 403 | false |
| CONCEPT_SOURCE_NOT_ELIGIBLE | 409 | false |
| CONCEPT_SOURCE_UNAVAILABLE | 409 | false |
| CONCEPT_STALE_BINDING | 409 | false |
| CONCEPT_OPERATION_CONFLICT | 409 | false |
| CONCEPT_OPERATION_NOT_FOUND | 404 | false |
| CONCEPT_GRAPH_INVALID | 422 | false |
| CONCEPT_EVIDENCE_INSUFFICIENT | 422 | false |
| CONCEPT_BUDGET_EXHAUSTED | 409 | false |
| CONCEPT_ATTEMPT_JOURNAL_INVALID | 409 | false |
| CONCEPT_PROVIDER_UNAVAILABLE | 502 | false |
| CONCEPT_PROVIDER_TIMEOUT | 504 | false |
| CONCEPT_PROVIDER_IDENTITY_DRIFT | 409 | false |
| CONCEPT_LAYOUT_INVALID | 400 | false |
| CONCEPT_LAYOUT_CONFLICT | 409 | true |
| CONCEPT_LAYOUT_STALE_GENERATION | 409 | false |
| CONCEPT_GRAPH_REVOKED | 410 | false |
| CONCEPT_GRAPH_NOT_FOUND | 404 | false |
| CONCEPT_CAPACITY_UNAVAILABLE | 507 | false |
| CONCEPT_CLEANUP_INCOMPLETE | 503 | false |
| CONCEPT_OPERATION_EXPIRED | 409 | false |
| CONCEPT_INTERNAL_FAILURE | 500 | false |

Recoverable true only covers layout conflict with GET-winner resolution.
Budget/terminal/provider failure grants no new graph attempt. Pre-admission
refusal and an admitted failed operation are separate; poisoned count is not0.
Error precedence in11. No reset of slot, grant, lineage or budget.

## Coordinator-v3 Binding And Recovery Clarifications

Eligible discovery exposes confirmationInputSha256 for the exact domain defined
in11: ExpectedInput plus verified ordered Outbound(kind/text/duration/contract),
exact system prompt and transport schema hashes. It reveals no evidence body.
POST and final send recompute it and send the SAME immutable buffer. Published
reopen uses STORED producing Recipient/digest, never a new settings/key read.
Session digest is issuance audit only; grant lifecycle is in the TaskStore.

New-task lineage is seeded by BOTH actual insertion paths through a common
helper, not repeated create or migration. First Recipient commits before first
append. Prepared send intent commits before final fenced append; journal-ready
AND matching committed DB witness required before one owner dispatch CAS/HTTP.
Unknown admission/HTTP is null in operation and private receipt. Count ledger
alone never authenticates a missing recipient/witness or an unproven legacy root.

Committed exact install intent precedes rename; pending object/CAS, capacity
settlement and old-byte deletion are distinct durable phases, with existing
storage owner's strict owned verification. Reads serialize through local file
and final authority fence, NOT display-only leases. State table/hooks/purge
behavior in11 are normative. Revoked410 until verified purge, graph/layout404
thereafter; no permanent tombstone. Current/historical graph actions require
actual matching served evidence catalog or remain disabled.

C3 task dispatch is generate_concept_graph_v1; strict function submit_concept_graph.
Model wire gets annotation-stripped inline transport schema; full candidate
branches enforced locally. Read actual bounded raw HTTP bytes before strict
UTF8/duplicate-key parsing, no greedy extraction/response.json first. Async
absolute cutoff with actual close facts, no generic retry/redirect. Necessary
API authentication header is not credential content in model inputs/artifacts.

## Coordinator-v3 Exact First-Use And Byte Confirmation

confirmationInputSha256 is server-issued by eligible discovery for canonical
ExpectedInput plus exact verified Outbound (including task/kind/text/duration/
inline contract), system prompt SHA and installed transport-file SHA. Only the
digest is public. New POST and final send verify it and use the same buffer.
Published reopen uses stored producing Recipient; current settings affect only
new empty slots. Session binding is issuance audit, not a hidden worker lookup.

Both actual new-task INSERT paths seed a lineage via one shared helper. Pin
Recipient in DB before any first append. Prepared intent is durable before the
final store->journal fence; ready checkpoint AND committed matching DB witness
required before a single owner dispatch. UNKNOWN admission/HTTP is null, not0.
receipt.schema and inline transport.schema are exact private/wire domains.
Async bounded raw read precedes strict outer+inner parse; no generic retry,
redirect, greedy JSON extraction or unbounded response.json in C3.

Committed install intent precedes rename, then revalidated install/CAS, verified
owned capacity settlement and old-file deletion. Reads serialize all local byte
materialization through final store fence instead of display leases. Actual
source transitions, post-commit cleanup scheduling and startup recovery are
specified in11. Revoked410 becomes graph/layout404 only after verified purge.
Historical graph actions are disabled unless current routes serve the EXACT
matching catalog. These are prospective requirements, not claimed behavior.

## Coordinator-v4 Normal Boundary Rules

Credential snapshot relies on BOTH settings mutation/read owners: immutable
random generation refs, durable allocation and metadata binding, atomic row/ref
publication, exact retired-ref cleanup; no overwrite/rollback restore of a
published ref. Legacy mixed/unverified refs never get C3 trust automatically;
explicit existing-API key save creates a verified generation. Metadata-only
C3 reads do not call vision._present, which reads native vault. Tests use actual
settings owners with a doubled SecretStore, never native keys. Read-only normal
availability reflects readiness without inventing a recipient or confirmation.

Absent status constrains only null operation/graph/layout. No-head is all
expectations null; valid-input/unavailable recipient may have ExpectedInput
with null recipient/digest; eligible canGenerate:true requires all three present.
Published reopen keeps stored producing identity. Known states are not forced
into fake values to satisfy a schema.

Layout save has one per-generation owner through settlement/cleanup and final
materialized response. PATCH rechecks source/grant/head/generation AND exact
winning row/hash/path/reservation before returning Layout. Revoke410/stale409
withholds bytes without undoing winner. Later save/purge cannot release an
unsettled winner; incomplete owner blocks writes until reconciliation. This
ordinary first-save/revoke boundary is focused L1, not a new full-suite gate.

## Coordinator-v5 Vision Projection Compatibility

Public secretRef keeps its exact stable vision-provider:{id}:api-key value,
including MiniMax CN, as an opaque display identifier. It is NOT the generated
native-vault locator. Internal snapshot/read/write/retirement uses private
SQLite/credential-generation binding only; do not create a mutable public alias.
The private ownership test is adjusted to dereference the actual owned fixture
row while all public-value/secrecy/region/selection/exact-deletion assertions
remain. Existing mixed Vision test stays L2 until PREVIEW-FULL; normal L1 is
in the new scoped C3 tests. Actual SettingsStore cleanup method is clear.
