# GC-B6AE-C test-root isolation clarification

Date: 2026-11-05. Owner: Codex. This is a narrow test-support write-scope
addition under the existing F1 execution-scope requirement, not a new workpack,
product contract, external permission, sample or acceptance threshold.

## Observed source facts

`services/local-runtime/tests/conftest.py` already creates an owned temporary
pytest DB and sets NAVIA_MEDIA_TASK_ROOT with setdefault. It sets
NAVIA_ASR_TASK_ROOT, but app.default_media_asr_task_root consumes
NAVIA_MEDIA_ASR_TASK_ROOT instead. It does not bind the download-cache root or
an explicitly inherited Provider DB. App globals open stores/sandboxes at import.
These are static source facts; no private task rows were read for this check.
The implementer separately disclosed an early direct-import probe's default-DB
additive migration. That incident remains independently auditable; this note
does not erase it, assert no other effect, authorize rollback or delete default data.

## Authorized addition and owner

ClaudeCode, already the sole product/test writer for GC-B6AE-C, may additionally
edit exactly `services/local-runtime/tests/conftest.py`. The original packet's
existing test_v3_b6ae_*.py allowance already permits the associated regression.
No frozen file/manifest is rewritten. Execution-control binds this additive note
and preserves the parent packet hash and all external-action prohibitions.

Before the next app-importing test, bind these globals unconditionally inside
the single owned pytest root, rather than inheriting arbitrary caller roots:

- NAVIA_DB_PATH
- NAVIA_MEDIA_TASK_ROOT
- NAVIA_MEDIA_ASR_TASK_ROOT (the actual app owner spelling)
- NAVIA_MEDIA_DOWNLOAD_CACHE_ROOT
- NAVIA_VISION_PROVIDER_DB_PATH (empty synthetic DB, no key or metadata copy)

Keep the older NAVIA_ASR_TASK_ROOT alias only if an existing owner consumes it,
and make it point to the same owned ASR task subtree. Do not touch installed
model/tool trees, user databases, actual Provider stores or historical media.
Direct import probes outside pytest must use the same actual variable owners
with freshly created owned roots before import, and close only their own roots.

## Verification and continuation

Add a focused regression in an already allowed test filename: start an isolated
pytest subprocess with ambient variables pointing to decoy owned directories;
prove the actual imported app globals use the pytest-owned roots for all five
variables, not the decoys/defaults. Inspect root/schema metadata only, never
private content or key values. Preserve an unrelated decoy unchanged. Verify
child termination and exact owned-root cleanup; no prefix sweep or live user DB.

This is part of F1's execution-scope evidence and the final independent I1 audit.
Continue F2..F4 in the same approved batch, with focused tests followed by the
already-required serial consolidated gates. Do not replay earlier tests solely
to recreate missing summaries; report their evidence limits honestly. This note
does not independently accept F1 or change the goal endpoint at C H-preview.
