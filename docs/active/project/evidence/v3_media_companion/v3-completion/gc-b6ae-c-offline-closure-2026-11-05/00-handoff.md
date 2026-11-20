# GC-B6AE-C — one consolidated offline closure

Owner: ClaudeCode. Date: 2026-11-05. Coordinate: V3 / V3-5.10 / Stage B / B-6.
Packet: `docs/active/project/design/gc-b6ae-i1-closure/`.

**This is a plan contribution and an implementation report. It is NOT an acceptance.**
No product PASS, no B-6 PASS, no Stage B PASS and no independent review is claimed here.
The independent I1 checkpoint is still required, and the final coordinate is still
`V3 / V3-5.10 / Stage B / B-6 / GC-B6AE-C IMPLEMENTATION SUBMITTED`.

---

## 1. What this batch did

One consolidated offline closure of the fifteen consolidated I1 findings, in four packs:

| Pack | Scope | Findings |
| --- | --- | --- |
| F1 | the durable lifetime of the display generation | I1-R03, I1-R04, I1-R05, I1-R06 |
| F2 | the real acquisition provenance, the exact units, the budgets, the pixel transform | I1-R01, I1-R02, I1-R07, I1-R08 |
| F3 | the normal product path and the real local player | I1-H06, I1-H07 |
| F4 | the complete v2 acceptance family | I1-H01, I1-H02, I1-H03, I1-H04, I1-H05 |

The per-pack facts, the exact commands, the real exits and the known limits are in
`pack-progress.json`. The changed-file inventory with the content digests is in
`01-changed-file-inventory.sha256`.

## 2. The machine gate that was obeyed

The batch was executed only under the machine gate that the execution-control
bound: `GC-B6AE-C`, owner `ClaudeCode`, `implementationAllowed=true`,
`localSyntheticTestsAllowed=true`, `visibleActionAllowed=false`, and the packet
manifest digest `763e4a0f89e907fcef3a8cbe4916aab00691faabe7d3eb3dfe720df3d9845f24`.
The four document gates and the packet manifest check were run BEFORE the first
edit and were green.

No candidate entrypoint was invoked. No child authorization was created or
consumed. No Cookie, no Provider, no public network, no real BVID, no user
Chrome, no blind review and no sentinel was performed. No dependency was
installed. Nothing was committed, pushed, reset, cleaned or reverted.

## 3. The isolation incident, recorded honestly

One early probe imported the runtime application WITHOUT binding the owned
environment roots. The application opens its stores at import time, so the probe
applied an ADDITIVE schema migration to the repository's default runtime
database: one row in the schema version table and additive columns in two
display tables. **No row of any display table was written, changed or deleted.**
No default root was swept, reverted or deleted afterwards.

The closure of that incident is in `tests/conftest.py`: the five ACTUAL owners
(`NAVIA_DB_PATH`, `NAVIA_MEDIA_TASK_ROOT`, `NAVIA_MEDIA_ASR_TASK_ROOT`,
`NAVIA_MEDIA_DOWNLOAD_CACHE_ROOT`, `NAVIA_VISION_PROVIDER_DB_PATH`) are now
bound UNCONDITIONALLY inside one owned pytest root, and
`tests/test_v3_b6ae_c_test_isolation.py` proves in an ISOLATED pytest
subprocess — with decoy ambient roots — that the imported application uses the
owned roots and that the decoys stay empty.

The private test logs of this batch live OUTSIDE the repository under
`/tmp/navia-gcb6ae-c-logs/`; only counts, exits and safe facts are projected
into this evidence directory.

## 4. The scope addendum that was honoured

`apps/chrome-extension/src/modules/media_companion/tests/MediaJumpbackController.test.ts`
was edited during F3 BEFORE the execution-control addendum
`gc-b6ae-c-frontend-test-scope-note.md` (sha256
`cbfdcd1e40f0a262204cd92ab02eb5f0a3d871cfef0313d0a6454426f71fa059`) named it
explicitly. The addendum now names it as writable; the file was NOT rolled back
and no other directory was opened.

## 5. What is NOT claimed

- The v2 family is proven by the OFFLINE producers and their focused suites. A
  real six-source candidate was NOT run, so no candidate authority, no review
  row, no sentinel and no public package of a real candidate exists.
- The frozen contract refuses a stream whose colour facts are missing. The six
  portal streams still need that fact verified at candidate time; this batch
  cannot settle it offline.
- The yt-dlp representation capture and the downloader observations are
  implemented but only exercisable with a live authorized download; the offline
  proof uses the authored observations.
- The historical v1 review rows, the v1 bundles and the v1 authority are
  unchanged. The v2 family is a separate, explicitly dispatched set of
  producers.

## 6. The route to the independent checkpoint

1. The Codex I1 checkpoint reads this directory, the packet and the changed-file
   inventory.
2. I1 verifies every finding, every obligation and every real exit; the
   implementer's own suites are evidence, never a verdict.
3. After I1: a fresh six-source candidate under a NEW run-specific
   authorization, entered only through `scripts/stage_b_b5_3/prepare_candidate.mjs`
   with `--display-mode=v2`; then the independent host review and the frozen
   sentinel; then B-7; then Stage C.

The full V3 outline, the sub-stage status, the exact coordinate, the last passed
gate, the remaining work, the next owner, the next authorization and the human
gates are recorded in `pack-progress.json` and in the handoff summary of this
batch.
