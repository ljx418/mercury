# H-PREVIEW v52 Permission Observation Diagnostic Workcard

Coordinate: V3 / V3-5.10 / Stage C / H-PREVIEW. Owner: Codex.
Mode: offline-only; no browser, Runtime, Cookie, Provider, media, grant, or operation.

## Causal Finding

The public v52 terminal does not contain Stage A diagnostic fields, so it does
not establish the actual permission values or explain why the media task was
blocked. The exact product cause of that task block remains UNKNOWN; disposed
private data must not be consulted to refine it.

Current source has two privacy-safe product channels for permission facts:

- `MediaCompanionLaunchCard` publishes named/host values from the capability.
- `StageAOrchestrator` publishes named/host facts in its exact typed Stage A
  observation.

The runner reads data attributes as strings, but its current permission mapper
accepts only JavaScript booleans. Since `getAttribute()` returns strings, the
literal values `"true"` and `"false"` are currently converted to `null` before
`derivePermissionState()`. This deterministically yields `unknown` for valid DOM
permission facts. It is a harness diagnostic parsing bug, not a product
permission denial and not a demonstrated cause of the media-task failure.

Separately, the product's typed Stage A observation carries nullable booleans
for the same two permission fields. The runner currently keeps its phase/failure
facts but not a field-level comparison, and `projectPreviewMachine()` does not
carry Stage A diagnostics into the bounded public terminal. A future operation
needs this safe comparison to show whether the two product channels agree; the
new diagnostic is observational only and is not itself a preview-unblocking
condition.

## Bounded Correction

Read the complete launch-card attribute set and typed Stage A observation in a
single DOM `evaluate()` snapshot. Parse capability attributes only as exact
strings `"true"` and `"false"`; `"absent"`, missing and empty values are
unavailable, while any other present value is malformed. Parse typed
observation fields only as boolean or null; an invalid observation document
makes both typed permission fields unavailable.

Per field, comparison precedence is: a malformed present value or two valid
but unequal values => `mismatch`; otherwise, if either source is unavailable
=> `unavailable`; otherwise => `match`. Thus a known malformed DOM attribute
remains `mismatch` even when the typed document is unavailable. `null` and
missing values are unavailable, not malformed.

Derive the harness permission enum only when both fields are `match`: both true
=> granted; either false => denied. Any unavailable or mismatching field keeps
the enum `unknown`. This corrects representation parsing only when both
independent product channels agree; it never infers from a click or grants
permission. It does not alter product authorization, acquisition control flow,
or preview predicates. Never retain or publish a permission boolean, DOM value,
raw attribute, path, identity, environment variable, credential, or page
content.

Carry the two safe comparison enums through the runner's existing typed Stage A
diagnostic, the exact owned-receipt projection, and `navia-hpreview-bounded-terminal/v5`.
The new exact top-level key is `permissionFieldDiagnostics`; it is an ordered
array of exactly two records:
`[{"field":"permissionNamed","outcome":"match|mismatch|unavailable"},
{"field":"permissionHost","outcome":"match|mismatch|unavailable"}]`.
No permission booleans or other fields are allowed in these records. Preserve
validation of historical terminal v1-v4 unchanged.
Add a process-level negative test that alters exactly one source field and
proves the mismatch reaches the validated public terminal and keeps
`permissionState=unknown`, while authorization, browser, Runtime, Cookie,
Provider, media, and download counters remain zero. Add exact string parsing,
absent/malformed, per-field disagreement, both-field matching, and v1-v4
terminal compatibility controls. Preserve all existing contracts, thresholds,
budgets, and historical evidence.

## Exact Proposed Files

Product/harness implementation:

- `scripts/stage_b_b5_3/run_one_bvid.mjs`
- `scripts/stage_b_b5_3/lib/stage_a_diagnostics.mjs`
- `scripts/stage_b_b5_3/lib/preview_closeout.mjs`
- `scripts/stage_b_b5_3/bounded_human_preview_operation.mjs`
- `scripts/stage_b_b5_3/test/b6t_stage_a_observation.node-test.mjs`
- `scripts/stage_b_b5_3/test/preview_closeout.node-test.mjs`
- `scripts/stage_b_b5_3/test/bounded_human_preview_operation.node-test.mjs`

Exact zero-external-budget gate binding:

- `docs/active/project/design/v3-execution-control.json`
- `docs/active/project/stage-packets/v3-stage-b-closeout-2026-10-31/stage-control.json`
- `docs/active/project/stage-packets/v3-stage-b-closeout-2026-10-31/PAYLOAD_MANIFEST.sha256`
- `scripts/verify_v3_execution_control.py`
- `scripts/test_verify_v3_execution_control.py`
- `scripts/verify_v3_stage_packet.py`
- `scripts/tests/test_verify_v3_stage_packet.py`
- `docs/active/project/design/gc-stage-c-visual-workspace/243-v52-permission-observation-diagnostic-workcard-2026-12-04.md`
- `docs/active/project/design/gc-stage-c-visual-workspace/244-v52-permission-diagnostic-scope-2026-12-04.json`
- `docs/active/project/design/gc-stage-c-visual-workspace/245-v52-permission-diagnostic-independent-review-2026-12-04.json`
- `docs/active/project/design/gc-stage-c-visual-workspace/246-v52-permission-diagnostic-final-delta-review-2026-12-04.json`

Before implementation, bind the scope in Execution Control and Stage Packet as
`status=offline_scoped_correction`, `kind=codex_scoped_offline_correction`,
`owner=Codex`, `contractPolicy=none`, with the exact scope path/hash and
independent scope-review path/hash. The consumed operation must remain v52's
run/authorization with `retryAllowed=false`. Only harness-source and local
synthetic-test changes are enabled. Product source, visible action, semantic
review, full gates, Claude dispatch, installation and every external budget
remain false/zero. After final implementation review, restore the existing
`offline_design_required` gate and keep all budgets zero; the restoration must
be exercised by governance tests.

No product extension, Runtime, adapter, frozen product schema, public product
contract, registry, rubric, prompt, budget, threshold, or PRD file is in scope.
The private diagnostic shape and preview-terminal evidence version may advance
additively; historical readers must remain supported. A new terminal version
must have an exact key set; v1-v4 validation behavior must remain unchanged.
The execution-control and stage-packet validators/tests must bind the exact
scope manifest, source hashes, terminal v5 exact-key rules and workcard before source edits; add only the
minimum governance support needed for this offline harness correction. The
gate may enable only the listed harness files and local synthetic tests. It
must keep product-source, visible-action, semantic-review, full-gate, Provider,
graph, Cookie, browser, Runtime, media, download, installation, retry and
reserve permissions disabled/zero. The current gate's external-action budgets
remain zero throughout.

## Verification

Focused L0/L1:

- `node --test scripts/stage_b_b5_3/test/b6t_stage_a_observation.node-test.mjs`
- `node --test scripts/stage_b_b5_3/test/bounded_human_preview_operation.node-test.mjs`
- affected preview-closeout projection tests identified during review
- bounded-terminal builder/validator tests, including v1-v4 compatibility
- extension typecheck only if the final implementation touches extension code;
  this workcard does not permit such changes

Consolidated package gate after the final delta:

- `node scripts/stage_b_b5_3/test/run_offline_suite.mjs`
- `python3 scripts/verify_v3_execution_control.py`
- `python3 scripts/verify_v3_stage_packet.py`
- `git diff --check`

Tests must prove exact diagnostic keys/enums, no raw permission values in
terminal JSON, one-field mismatch end-to-end, malformed/absent fail-closed
behavior, and zero external-action counters. No live operation is part of this
workcard.

## Risks And Exit

The correction fixes the runner's deterministic string/boolean mismatch and
improves future attribution; it cannot retrospectively determine v52's actual
permission facts or explain the media-task refusal. A later operation would
still require a new source snapshot, plan, independent review, fresh identities,
and its own execution gate. This workcard grants no such operation.

Exit: offline implementation reviewed and verified, then remain at a zero-
external-budget gate for the next separately planned operation. Do not claim
H-PREVIEW, Stage C, B6/B7, or V3 PASS.
