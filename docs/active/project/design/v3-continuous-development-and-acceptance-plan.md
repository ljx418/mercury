# V3 Continuous Development And Acceptance Plan

> 2026-11-05 调度更新：当前完整路线以
> [V3 全阶段交付计划](v3-delivery-plan-2026-11-05/00-master-plan.md) 为入口。
> 本文下方保留 2026-10-26 计划基线，不用其 GC-B6K/授权描述推断当前状态。
> 当前为 B6AE 实现交回、独立 I1 未通过；本轮暂停产品执行，完成全 V3 文档重整。

Status: **AUTOMATION READINESS BASELINE**  
Date: 2026-10-26

This document turns the remaining V3 route into bounded stage batches. It does
not grant external actions, change a product contract, relax a denominator, or
replace the stage gate. Current state is always read from
`v3-execution-control.json`; historical evidence remains immutable.

## 1. Why This Baseline Exists

The repository has strong per-defect evidence but weak execution ergonomics.
Current status is repeated across long append-only documents, later stages are
described at different levels of detail, authorization classes are implicit,
and the former one-workpack/one-stop rule forces review overhead even when
adjacent workpacks share one frozen contract and no external risk.

The repair adopts a stage-batch model:

- freeze all workpacks, ownership, inputs, tests and stop conditions before a
  stage starts;
- let one implementation session complete multiple low-risk workpacks inside
  that stage;
- retain a local receipt and focused tests at every workpack boundary;
- run one consolidated Codex checkpoint and one stage acceptance at the end;
- stop immediately for a public-contract/security change, external/private
  action, human signature, independent review, authority drift or Fatal/Major.

This reduces handoff cost without allowing a failed workpack to disappear
inside a large batch.

## 2. Authority And Conflict Order

For execution status, read in this order:

1. `design/v3-execution-control.json` for the active coordinate and next gate.
2. `stage-gates/v3-media-companion.md` for stage decisions and frozen exits.
3. `01-prd.md` and approved V3 design documents for product behavior.
4. The current stage packet for files, tests, evidence and stop rules.
5. Historical evidence for facts only, never as current authorization.

If these disagree, stop before implementation and repair the authority files.
An evidence report or chat summary cannot override the first three items.

## 3. Authorization Classes

| Class | Examples | May continue automatically? |
|---|---|---|
| Offline repository | source/docs/tests, no private input or external call | Yes, inside an approved stage batch |
| Visible/private/external | Cookie, private media, visible Chrome, Provider/network call | No; run-specific explicit user authorization |
| Human signoff | H01-H10, final UX/content judgment | No; human decision only |
| Independent review | B-7, V3-7, closeout review | No; reviewer must be independent |

A broad instruction to “continue development” authorizes offline repository
work only. It never implies Cookie access, private-media use, Provider spend,
visible Chrome, human signoff or independent-review substitution.

## 4. Standard Stage Packet

Before product edits, each stage must have one directory containing:

```text
00-coordinate.md
01-scope-and-non-goals.md
02-architecture-and-ownership.md
03-workpack-plan.md
04-acceptance-matrix.md
05-risk-and-authorization-register.md
06-claudecode-stage-prompt.md
07-codex-checkpoint-plan.md
stage-control.json
PAYLOAD_MANIFEST.sha256
```

`stage-control.json` must identify: prerequisite checkpoint, ordered workpacks,
owned files, forbidden files, contract policy, test commands, external-action
budget, evidence outputs, per-workpack receipt, stage exit and all hard stops.
No placeholder command, unresolved owner, optional denominator or implicit
authorization is allowed.

## 5. Continuous Execution Rules

ClaudeCode may complete several workpacks in one session only when they are in
the same frozen stage packet and all are `offline_repository`. At each boundary
it writes a receipt and runs focused tests, then continues without waiting for
Codex. It performs the affected subtree/full stage suite once after the final
workpack, not after every edit.

It must stop at the first of:

- a stage boundary or declared checkpoint;
- Fatal/Major or an unresolved false-green;
- public API/schema/FailureCode/threshold/denominator/security change;
- need for Cookie, private input, Provider/network spend or visible Chrome not
  already covered by a run-specific authorization;
- human signoff or independent review;
- source, dependency, lock, registry or evidence drift;
- cleanup failure or an owned-process leak.

Corrective work discovered by the final checkpoint is one consolidated batch.
Repeated review is permitted only for a newly observable independent defect.

## 6. Remaining V3 Stage Batches

### 6.1 Stage B Closeout

Current coordinate: `Stage B / B-6 / GC-B6K CODEX CORRECTIVE PASS`.

GC-B6K closes the three harness defects observed by the latest sealed no-go:
managed-tools identity now seals the active content-addressed executable while
excluding product-owned job/staging state; the mute invariant applies only to
an observed Chrome launch; and the deterministic public publisher represents
all six registry rows, including explicit `not_attempted` rows in a machine
negative package. The consolidated offline gate is `718/718`. This does not
make B-6 positive and does not restore the consumed authorization.

1. `GC-B6B`: one fresh sealed six-source candidate through
   `prepare_candidate.mjs`. This is visible/private/external and needs a fresh
   explicit authorization. No retries, reserve, substitution or history splice.
2. Machine-negative: stop with no projection or review.
3. Machine-positive: execute only the frozen independent host review and the
   order-3 two-session sentinel.
4. `B-7`: independent recomputation of denominator, production path, artifact
   bytes, upload boundary, cleanup, review rows and sentinel. Fatal/Major must
   be zero before Stage C.

No implementation session may self-grade B-7.

### 6.2 Stage C Visual Workspace

Formal Stage C acceptance prerequisite: B-7 PASS. Development scheduling is
superseded by `v3-preview-acceptance.spec.md`: Stage C coding/H-PREVIEW preparation
does not wait for formal B-7. This does not relabel B-7 or Stage C passed.
Proposed workpacks, frozen before implementation:

- `C0`: contract/ownership audit, current UI baseline and real-task fixture
  registry; no product edits.
- `C1`: stable real-frame preview and video-relative timeline model.
- `C2`: wheel, pointer, keyboard, zoom, playhead and bidirectional seek with
  receipts and stale-task fencing.
- `C3`: evidence-backed concept graph, endpoint closure, drag and persisted
  layout while preserving old task rendering.
- `C4`: integrated responsive/accessibility/error/recovery hardening.

`C1-C4` may be one ClaudeCode stage batch after `C0` is frozen. Focused receipts
are required per workpack; one consolidated real-Chrome acceptance is run at
the end. Exit requires real frames, valid seeks, no layout flash, relative
times only, graph evidence closure, four viewport checks, keyboard/ARIA checks,
old-task compatibility, cleanup zero and Fatal/Major zero.

### 6.3 Stage D Exports

Prerequisite: Stage C PASS. Proposed workpacks:

- `D0`: export derivative contract, style registry, authorization and storage
  ownership freeze.
- `D1`: move long article/note/column out of Outline without breaking readers.
- `D2`: at least five prompt-distinct styles with coverage and length controls.
- `D3`: eligible real-frame selection, preview and explicit source/generated
  imagery labeling.
- `D4`: cancellation, restart recovery, deterministic hashes, evidence closure
  and resource/privacy hardening.

`D1-D4` may be one offline stage batch. External Provider generation and final
real-task matrix are a separately authorized stage acceptance. Exit requires
five distinct outputs, selected-scope closure, repeatable hashes, no generated
image represented as a source frame, cleanup zero and Fatal/Major zero.

### 6.4 Stage E Integrated Product Exit

Prerequisite: Stage D PASS. This stage integrates rather than invents features:

- `E0`: freeze the six-video interaction/content matrix and human script.
- `E1`: automated outline/timeline/graph/seek/screenshot-match regression.
- `E2`: independent content and interaction review.
- `E3`: one final stable-candidate H01-H10 and minimal V3-5.1 human review.
- `E4`: consolidate Stage A-E evidence without rewriting historical results.

Human and independent rows cannot be automated or inferred.

### 6.5 V3-6, V3-7 And Closeout

- `V3-6`: one sealed 12-page/media/web/Know matrix; replay signed human rows;
  fault, privacy, cleanup and regression checks; no substitution or cross-run
  assembly.
- `V3-7`: independent read-only final audit. Fatal/Major zero is required for
  technical PASS.
- `V3-CLOSEOUT-R`: project retrospective required by the stage gate. It occurs
  after technical PASS and cannot repair missing product evidence.

## 7. Cost And Rework Controls

- WIP limit: one active product stage and one documentation-preparation lane.
- No concurrent edits to the same authority, Runtime owner or relay scope.
- Offline before external: mutation/composition/cleanup tests precede any real
  run; a failed real run returns to offline diagnosis.
- One external candidate per authorization; no chance-based retries.
- Full Runtime/Extension regression once per stage batch unless a public or
  security boundary changes.
- Evidence is generated from machine receipts; handwritten summaries are
  navigation only.
- Freeze candidate source and dependencies before external acceptance.
- New review work must name the uncovered risk, why existing evidence cannot
  answer it, and the gate it unlocks.

## 8. Mandatory Progress Report

Every stop message and persisted handoff must state:

```text
Coordinate:
Completed this batch:
Last passed gate:
Current blocking gate:
Roadmap: passed | current | blocked | deferred
Remaining work:
Next owner:
Authorization needed:
Evidence:
Exact stop reason:
```

“Tests pass” is never a coordinate. The report must distinguish implementation,
machine acceptance, independent review, human signoff and version closeout.

## 9. Current Decision

Documentation is now sufficient to prepare multi-workpack stage packets and to
resume deterministically after interruption. It does not make future stage
details frozen: Stage C `C0`, Stage D `D0` and Stage E `E0` still must produce
their stage packets after their prerequisites pass.

The next ClaudeCode gate remains `GC-B6B-FRESH-SEALED-SIX-SOURCE`. It is blocked
until a new run-specific visible/private/external authorization is recorded.
Generic development authorization cannot consume that gate.

The executable Stage B closeout packet is frozen at
`docs/active/project/stage-packets/v3-stage-b-closeout-2026-10-31/`. Validate
it with `python3 scripts/verify_v3_stage_packet.py`. It binds the six-source
candidate, machine-positive/negative branching, independent host review and
B-7 recomputation without granting any visible or external action.
