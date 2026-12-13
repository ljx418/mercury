# Evidence-Scoped Assertion Wire: Prospective C3 Correction

Status: proposed offline design, not frozen, not a live grant. Codex is the sole
writer. Purpose/Provider/model/source scope remain unchanged. USER14 and USER222
permit same-purpose versioned design and independent review. B23 remains spent.

## Observed Cause And Limits

B23 used the sealed guided-v3 implementation. Source task ready, summary,
display capture and same-video seek completed; the one graph response reached
the semantic validator with25 nodes/25 edges and failed edge_witness. The exact
failed edge/citation sets are UNKNOWN: normal owned cleanup removed candidate
bytes. Do not reconstruct or resend the old response. B18 had the same failure
class; B20 separately failed candidate shape. No claim that all edges were wrong
or that the source lacked evidence. B23 graph cleanup is complete; that does not
rewrite historical cleanup UNKNOWN.

Current tool schema independently declares node citations and edge citations.
JSON object shape does not enforce their cross-object intersection. A correctly
parsed tool call can therefore fail the original witness rule. Another prompt
wording or paid source rerun is not the correction.

## Wire And Meaning

Add a separate frozen package gc-c3-concept-graph-scoped-v4. Public product
candidate/graph/layout/request/receipt/error schemas remain byte-identical to
guided-v3; the model response wire is explicitly versioned in policy and the
transport annotation. No public route or Provider registry changes.

Generated model response:

```json
{"schemaVersion":"navia-concept-evidence-assertions/v1","status":"generated","assertions":[{"evidenceIds":["mev_11111111111111111111111111111111"],"nodes":[{"candidateKey":"a","label":"A","kind":"concept","seekMs":null},{"candidateKey":"b","label":"B","kind":"claim","seekMs":null}],"edges":[{"sourceKey":"a","targetKey":"b","relation":"supports"}]}]}
```

Each assertion explicitly declares that its exact evidenceIds support EVERY
listed node and asserted directed relation. Nodes and edges have no separate
citation field: inheritance is part of this model-facing declaration, not a
post-hoc repair of a rejected flat candidate. Model labels, relation choices,
keys and seek values are preserved exactly.

Groups1..48; each1..48 nodes and0..96 edges, evidenceIds1..16 unique. All exact
keys/types/text/enums remain checked. Across the completed response, existing
global2..48 nodes and1..96 edges still apply. Insufficient has its own exact
variant with no assertions, nodes or edges.

All candidate keys are globally unique; each edge resolves ONLY within its
declaring group. Duplicate/conflicting keys, cross-group references, unknown
evidence, local/global count overflow or invalid seek fail closed. Do not merge
same labels, candidate keys or evidence sets. Disconnected groups and isolated
nodes are permitted only within the unchanged final graph rules. This encoding
can represent a narrower subset of legacy graphs; it is not a completeness or
semantic-quality guarantee.

## Mechanical Decode And Owners

- concept_graph_contracts.py owns the closed encoding enum, immutable policy
  wire schema, strict wire validation and one deterministic expansion. Legacy
  packages keep identity decoding. Unknown encoding/schema/marker refuses.
- concept_graph.py selects the model schema from that SAME package before
  request hashing; captures encoding alongside responseProfile in prepared
  state and checks both before send-intent admission. Decode once after the
  single response, then run the original full candidate validator unchanged.
- synthesis.py and its Provider transport/parser need no change: the grouped
  response is still one declarative tool argument object, not tool execution.
- policy and transport digest bind the new wire. Request digest covers the
  actual model schema and complete original evidence; no evidence truncation.
- execution_closure.mjs seals original, prompt-v2, guided-v3 and scoped-v4: four
  packages. All three historical packages stay immutable and explicitly loadable.

The expansion only materializes the already declared group scope into the
existing citation fields. It must never accept a legacy flat invalid candidate
and retrofit it, drop an edge, union citations, rename a key or rewrite content.
Original validator still performs membership, witness, identity, time and final
schema checks. It remains the sole final graph acceptance owner.
Expansion visits groups, nodes and edges in input order; copies all original
node/edge fields exactly, appends a fresh copy of that group's original citation
list to each, and emits the fixed old candidate schemaVersion. It does not sort,
deduplicate, merge, fill missing values or discard anything. Canonical ordering
and derived IDs remain exclusively in the unchanged final validator/publisher.

The existing transport.schema.json is already the MODEL candidate wire schema,
not a product-route schema. The new package changes that file structurally to
the grouped wire and pins its exact encoding marker. All other12 schema files
remain byte-identical. Policy declares candidateEncoding explicitly. Existing
MiniMax guided/DeepSeek strict transport profiles remain unchanged; no new
Provider transport or synthesis parser is needed. The exact model schema is
already included in outbound and the confirmed/request hashes. Do not duplicate
it in a second policy-embedded schema. Insufficient is the exact same new wire
schemaVersion/status with assertions:[], mechanically decoded to the original
empty insufficient candidate. All three root keys are mandatory in both variants.

## Required Discriminating Oracles

1. Valid explicit group expands with exact labels/keys/relations/seek and exact
   declared citations; original validator accepts. No implicit citation union.
2. Insufficient remains insufficient. Flat response under scoped encoding,
   unknown fields, duplicate JSON keys, unknown evidence and malformed schema
   refuse with one HTTP attempt and no fallback or repair.
3. Cross-group endpoints, globally duplicate keys and derived identity collision
   refuse. Local and global count boundaries retain the original limits.
4. The original validator still rejects an extra non-shared edge citation in a
   direct flat-candidate control. No witness relaxation in production source.
5. Real route -> confirmation -> one doubled HTTP -> exact grouped request/tool
   response -> decode -> original validator -> graph publication -> layout save
   and reopen -> receipt proves the new hashes/profile/encoding. Caller input,
   snapshot, prepared encoding tamper, spend and cleanup boundaries remain exact.
6. Legacy graph tests explicitly use their old package, preserving assertions;
   a separate scoped-wire suite proves the new default, no masking fallback.
7. Pure schema/data closure tests include the new package; affected graph owner
   suites run coherently once. Reuse unchanged ASR/native/display/build proof
   while its fresh B22 lease and exact source identities remain valid.

## Admission And Stop

Independent prospective review must find the declaration/expansion semantics
sound before any production edit or freeze. Then freeze this separate package,
implement and qualify the complete correction, and obtain concentrated final
review. No implementation/self-review is independent PASS. Only afterward may
a separately fresh bounded operation be assessed under standing scope; old B23
grant/slot/window stay spent. Same graph1/shared8/retry0, same Provider/model,
no capacity probe. A further same-cause failure stops that paid design lane.

Fallback decisions, only if this design cannot preserve meaning: retain strict
witness and postpone graph; explicitly revise witness semantics with USER; or
accept a clearly labeled core-only feedback preview. None is silently selected.
