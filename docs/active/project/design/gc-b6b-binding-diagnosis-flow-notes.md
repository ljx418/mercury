# Binding Diagnosis: Existing API Wiring Notes

Operational architecture clarification for the already reviewed tests-only
packet, not a changed packet, extra gate, source-edit permission or acceptance.
The four-payload packet manifest stays unchanged. These notes consolidate the
same-packet CLI guidance so later agents need not reconstruct terminal messages.

## Required Existing Flow

1. Bind owned mutable Runtime, ASR and managed-tool roots before app import;
   install the packet's exact external boundary substitutes and guards.
2. Use real app/task/authority and synthetic local authentication inputs.
   Ordinary task/consent setup is allowed, but no provenance or semantic graph
   may be preseeded. Match the actual create/resolve and credential-channel
   contracts rather than inventing body fields.
3. `POST /v1/media/acquisitions/{task_id}/execute` accepts NO request body.
   The real credential-lease owner resolves its lease. Sending a lease JSON
   body is setup refusal, not the target integration defect.
4. Observe the actual acquisition route and transcript projection. Use its
   `terminal` boolean; terminal states also include degraded/blocked. An ASR
   control needs actual staged-WAV consumption and an accepted result. A
   subtitle route has no ASR task by default: do not unconditionally call the
   ASR task getter and mistake that exception for a display refusal.
5. BD02/BD03 require the real visual path:
   `POST /v1/media/outline-tasks/{task_id}/materialize-visual` accepts only an
   empty object or the exact `credentialLeaseId` string field. Supply any
   required ordinary task/vision consent through its actual owner, not a
   fake always-allow authority. Keep real full-video acquisition, frame
   extraction, OCR adapter/governed vision/catalog owners. The text-only
   `/materialize` route is not a substitute for this obligation.
6. Read the actual task revision AFTER materialization; use that revision for
   the existing synthesize request. Do not reuse a pre-materialization number.
7. Read the actual v2 workspace, distinguishing semantic publication from
   admitted source binding. Missing binding does not prove missing publication.
   BD03's target assertion remains POSITIVE binding/generation. Its original
   red result can diagnose an unmet target; expecting null, xfail or catching
   that failure cannot turn it into a passing target.

## Fixture Interface Notes

- SQLite-root variables hold FILE paths: create parents, not directories at
  the database filename. The older ASR task alias is NAVIA_ASR_TASK_ROOT.
- Run the external download substitute during the production downloader's
  current command/context, using its output and observer-wrapper paths. Do
  not precompute another acquisition's stdout or proof and replay it.
- Keep FFmpeg/ffprobe local calls real when dispatching the download boundary;
  replacing the downloader helper wholesale can accidentally replace ffprobe.
- A Python script filename is an argument to the interpreter, not source text
  for its `-c` option.
- LocalOcrAdapter takes an instance `engine_factory`; don't assume a readable
  class attribute exists. Preserve actual observe/PNG/dependency behavior.
- Structural observation output excludes body snippets and complete leases.
  Truncating a body to400 characters is still retaining a body. Only approved
  state/reason enums, numeric status/counts, booleans and safe digests belong
  in the diagnosis projection. Raw original test logs remain separately private.

BD04..BD06 need actual reached coverage or explicit not-reached/BLOCKED, not
labels inferred from three passing functions. No production or old-test edits,
no new child, probe, Provider, browser or user input is enabled by these notes.
