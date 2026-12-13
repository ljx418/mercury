# C3 Final Prospective Contract Draft: One Coherent Package

Coordinator owns architecture and freeze. This delegates DRAFT DOCUMENTATION
only to the original ClaudeCode chain. Independent review09 is NOT_READY; it
is neither a product failure nor permission to implement. Close ALL six review
groups together against actual owners, not another placeholders-only proposal.
No product source/test/private/Git/live actions. Frozen packages stay immutable.

## Read First

Active workflow/preview spec, workcard06, actual proposal07 and complete actual
independent review09 in this directory. Read named actual owners as necessary.
Scheduling supersedes old B7-before-coding; no other requirement is waived.
Do not run the old implementation package or repeat full tests.

## Exact Draft-Only Write Scope

- docs/active/project/design/gc-stage-c-visual-workspace/11-c3-final-contract-draft.md
- docs/active/project/contracts/gc-c3-concept-graph-proposed/README.md
- Same proposed directory: definitions.schema.json, graph.schema.json,
  candidate.schema.json, request.schema.json, operation.schema.json,
  status.schema.json, layout.schema.json, layout-request.schema.json,
  error.schema.json.

No freeze.json, approved status, public registry registration, production
validator/client/store code, test fixture files or authoritative manifests.
All new normative-looking JSON is explicitly PROPOSED until the prospective
decision. Use apply_patch, no helper scripts or shell file writes. Do not edit
the active plan/control/AGENTS; coordinator owns these. No other new files.

## Recommended Decisions To Make Concrete In This Draft

1. Separate immutable graph, preserve old v1/v2 exact-key documents and chapter
   tree. Reuse existing mindmap view/route for graph mode, not a new navigation
   taxonomy. Read-only current-slot discovery on concept-representations GET;
   explicit generation POST only. Generation/operation/layout reads remain
   task scoped/authenticated and carry clear absent/revoked handling.
2. Introduce a C3 DERIVED binding rather than frozen raw-display Binding.
   Bind task/revision/source, semantic generation, exact derivative and ordered
   catalog digests, plus distinct immutable provenance and live epochs/consent.
   Eligible published owner must be VERIFIED: active-only is wrong, and legacy
   published-unverified is not proof. Request confirmation alone grants nothing.
   Pin actual approved Provider/model/endpoint/config identity; no fallback.
   No raw age/renewed Cookie/download/decoding precondition. Specify exact
   current consent/send-admission/publication/revoke order and lock ordering.
3. Shared task-wide cap8, real durable send admission first, then local request
   accounting, then HTTP. Audit BOTH adapters and synthesis ensure/binder paths,
   not only the new graph purpose. Published tasks never recreate a missing
   ledger. Define minimal durable continuity checkpoint in the existing ledger
   owner with descriptor identity, prefix and floor; every cooperative writer
   validates/advances it under the same lock. Explain first-use initialization,
   restart and append/checkpoint interruption with safe refusal for uncertain
   outcomes. Historical tasks lacking a defensible continuity witness keep
   their old tree readable but must not gain invented remaining graph budget.
   Never promise arbitrary privileged disk tamper proof. No new allowance.
4. A NON-CIRCULAR graph content core: exact immutable derived binding/policy/
   validated canonical nodes/edges only -> core hash -> generation UUID domain.
   Receipt/counters/elapsed/operation ids cannot change that semantic identity.
   First installed immutable envelope remains authoritative on exact-core reuse;
   actual FILE byte digest is stored outside its bytes. Define IDs/order and
   canonical byte/number rules precisely. No graph-id/hash fixed point.
5. One immutable generation slot per semantic generation/policy with explicit
   idempotency/conflict/terminal refusal; do not silently regenerate on reopen.
   Exact discovery and operation shapes plus every method/status/error wrapper.
   Use privileged JSON response with separate verified artifact byte digest,
   not raw derivative bytes interpreted through success.data. Reuse current
   authentication/origin/CORS rules and name necessary helper verb changes.
6. Generation-bound layout, PATCH with required nullable expected prior hash;
   null means first save only. A complete bounded positions/viewport snapshot
   replaces the previous layout; absent nodes use deterministic local defaults,
   unknown nodes reject. Server verifies/recomputes digest over exact canonical
   content without self hash; CAS stays inside store transaction. First-save,
   409 winner retention, stale generation, read-only reopen and normal drag save
   must be a usable path. Define finite bounds and reject nonfinite/ambiguous
   inputs; don't claim generic Python/JS float serialization equivalence.
7. Use operations OWN staging, durable intent/reservation before bytes, exact
   object ownership and commit/install reconciliation. Never delete another
   operation's reused publication. Recover ALL abandoned nonterminal states,
   pending/incomplete cleanup and committed-but-unsettled storage, after actual
   owner finality. Separate SQLite commit from external capacity settlement.
   Graph/layout/staging/previous versions stay charged until actual deletion.
   Use existing semantic scope with its unchanged shared quotas. Name actual
   policy replace/task cancel/revoke/purge/startup hooks, graph/layout read fences,
   FK cascade and cleanup receipts; no new public deletion API/framework.
8. Proposed v6 additive migration must install DDL/version transactionally after
   the existing fence; old writers must be closed for upgrade. List exact rows,
   indexes, FKs, ownership and recovery fields. Preserve old semantic/display
   bytes. A missing cleanup receipt is not a complete operation.
9. Genuine evidence-backed concept relations, not chapter order. Allow directed
   cycles except self edges. Recommend2..48 nodes and1..96 meaningful edges;
   never fabricate an edge to meet a minimum. Choose a justified closed relation
   vocabulary with directions/evidence semantics and insufficient-evidence
   refusal. Plain-text rendering/no executable or link interpretation, not a
   promise that regex rejects all 'instruction' concepts. Server-validated
   nullable seek time must lie in referenced evidence and media duration;
   unsupported/no-time nodes still open evidence, never fake a seek success.

These are prospective recommendations, not previously frozen thresholds. Keep
existing quality thresholds, request budget, outbound scope and public contracts
unchanged. Explicitly mark any real authorization-purpose change as unresolved
and excluded rather than claiming it is the same by name.

## Architecture And Verification Appendix Required In Draft11

- Requirement -> owner -> producer/consumer -> exact file path -> decisive L1.
- Complete proposed production/schema registration/package/client/UI/lifecycle/
  journal/store/migration/test scope. Include ordinary successful graph -> GET
  -> first layout save -> reopen -> evidence/seek using ONLY declared external
  boundaries doubled, plus ordinary invalid-edge/no-consent/no-budget/stale/
  revoke controls. Not just helper tests or graph denial as positive evidence.
- Ordered continuous implementation plan; one writer; affected L0/L1 while
  developing. Exhaustive race/platform/full frontend/Runtime/StageB/relay at
  PREVIEW-FULL only. Real Provider/semantic quality/player seek separately L3,
  NOT RUN in this documentation batch and no actual live grant inferred.
- Exact new failure-code owner and registration, backward compatibility,
  upgrade/rollback operational rules, remaining risk and material approval list.
- Close review09 finding1..6 explicitly by section/path; no 'mirrors display'
  substitute for a specified derived lifecycle or source permission.

## Allowed Checks And Return

Only standard-library JSON parsing of the new proposed schemas, local-ref/file
existence inspection and whitespace checks. No target imports/validator suite,
tests/typecheck/build/installation/network/native/browser/Runtime/Provider or
credential/private evidence reads. No new executable/temp/report scripts.
Return all draft file hashes, actual parse/whitespace outcomes, review closure
map and honest unresolved material choices. No implementation, freeze or stage
PASS. New429 immediately STOP, no retry/reroute/takeover. worker_done final tool.
