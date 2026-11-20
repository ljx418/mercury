# GC-B6M ClaudeCode Resume Prompt

```text
Resume GC-B6M from the current dirty worktree. Your previous response stream failed before completion. Do not restart, discard, revert, or overwrite unrelated work. Inspect every current GC-B6M diff and finish the work end to end.

Coordinate: V3 / V3-5.10 / Stage B / B-6 / GC-B6M offline corrective.

Before continuing, close these independently observed defects:

1. `run_one_bvid.mjs` currently derives `permissionState` from the consent-policy status through `derivePermissionStateFromPolicy`. This is a false authority substitution. Policy and browser permission are separate facts. Observe the actual named and host permission facts already present in the product capability/session contract, expose only booleans/enums on the machine-readable product surface, and derive permission with the existing `derivePermissionState`. A click and a granted consent policy must never imply browser permission.
2. The Stage A timeout `finishReason` still references deleted `stageADiagnostic.enableState`. Replace it with the exact current typed facts; do not retain BVID-derived text or raw errors in durable/public diagnostics.
3. Re-check every capture failure branch. When enough inputs have been read to derive counts, preserve a valid exact-key capture diagnostic, including thumbnail fetch rejection and seek failure. Do not invent counts for inputs that were never read. Keep every closure rule and `B6_CAPTURE_SEEK_UNCLOSED` unchanged.
4. Re-check cleanup phase buckets against the actual owners. Chrome, Runtime, source scratch and batch scratch facts must be measured by the operation that owns each phase. Do not label an unmeasured phase as measured, and do not weaken terminal cleanup failure. If batch cleanup belongs only to the official candidate flow, retain it there and bind it deterministically instead of fabricating it per source.
5. Ensure Stage A product state is sampled at meaningful transitions, not only immediately after the click. The durable diagnostic must reflect the latest actual product observation associated with authority/resolve convergence or timeout. Keep counts/booleans/allowlisted enums only.
6. `validateStageADiagnostic`, `validateCaptureDiagnostic`, finalizer merge, source-row collection, and deterministic public evidence must reject missing, extra and unknown diagnostic fields. Add process/production-shaped mutations for privacy strings and unknown keys.
7. The new React composition test must use production components and double only browser/OS/network boundaries. Fix any Vitest hang or open handle and make the command terminate normally.

Then complete the original M1-M10 plan:

- Run the new Stage A production-composition tests and focused capture/cleanup tests.
- Run existing lifecycle, runner, public-evidence, aggregate, browser-scratch and dependency regressions.
- Run `python3 scripts/verify_v3_execution_control.py`, `python3 scripts/verify_v3_stage_packet.py`, and the execution-control tests.
- Register all new tests in the consolidated offline suite and run it exactly once after focused tests are green.
- Run `git diff --check`, privacy scans, owned-process/port/temp-root cleanup checks.
- Build a new signed evidence package for the implementation; do not edit historical evidence packages.

No visible run and no external action are authorized in GC-B6M. Do not read the real Cookie file, consume or create an authorization, launch Chrome/Runtime, call a Provider, download media, execute a real BVID, perform review/sentinel, enter B-7/Stage C, or announce Stage B/V3 PASS.

Do not change public APIs, product schemas, quality thresholds, the eight-request cap, registry, denominator, Provider/review policy, relay scope, or historical evidence. Do not commit, push, reset, clean, checkout or revert.

Handoff must report changed files, contract change `none`, exact commands and exit codes, M1-M10 owner mapping, whether a product root cause was fixed or only made observable, zero-action proof, consumed-authorization proof, privacy/cleanup, remaining risks, and coordinate. End exactly with:

GC-B6M OFFLINE CORRECTIVE AWAITING CODEX CHECKPOINT
```
