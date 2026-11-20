# GC-B6M ClaudeCode Finalize Prompt

```text
Finalize the current GC-B6M work from the existing dirty worktree. Do not restart or rerun the consolidated offline suite: the single completed run in `/tmp/suite_b6m.txt` is green with `890/890`, zero failures and `OFFLINE SUITE PASSED` (duration 653487 ms). Your previous response stream failed after launching that run.

Coordinate: V3 / V3-5.10 / Stage B / B-6 / GC-B6M offline corrective.

First inspect the final current diffs and focused results. Confirm all seven resume corrections are present, especially:

- browser permission is derived only from the actual capability permission facts, separately from consent policy and click;
- the deleted `enableState` is not referenced;
- product state is re-sampled at meaningful Stage A transitions;
- capture refusal preserves exact privacy-safe diagnostics when derivable without changing closure semantics;
- cleanup phases are measured by their real owners, with batch scratch owned by official candidate flow;
- diagnostic/public projections are exact-key and fail closed;
- the React production-composition test terminates normally.

Do not rerun the 890-test consolidated suite. You may run only short read-only checks and any missing focused verifier that was not previously completed. Run or confirm:

- `python3 scripts/verify_v3_execution_control.py`
- `python3 scripts/verify_v3_stage_packet.py`
- execution-control tests
- `git diff --check`
- privacy scan and cleanup audit

Create a new implementation evidence package under `docs/active/project/evidence/v3_media_companion/v3-completion/` with deterministic payloads and a final `PAYLOAD_MANIFEST.sha256`; verify it with `sha256sum -c`. Do not edit any historical evidence package, including the Codex prompt package.

The package and handoff must state:

- exact changed files attributable to GC-B6M;
- contract change `none`;
- exact commands, exits and the completed consolidated result `890/890`;
- M1-M10 case-to-production-owner mapping;
- product root cause fixed versus made observable;
- external actions all zero and the previous visible authorization remains consumed;
- privacy and cleanup results;
- remaining risks and exact project coordinate.

Do not read the real Cookie file, create/consume authorization, launch a real Chrome/Runtime, call Providers, download media, execute a real BVID, review/sentinel, enter B-7/Stage C, commit, push, reset, clean, checkout or revert. Preserve unrelated dirty changes.

End exactly with:

GC-B6M OFFLINE CORRECTIVE AWAITING CODEX CHECKPOINT
```
