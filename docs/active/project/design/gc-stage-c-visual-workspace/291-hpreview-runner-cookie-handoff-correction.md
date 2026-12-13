# 291 H-PREVIEW runner handoff correction

Status: offline design only. No new execution or retry authorized.

The v57 preflight passed. The order-5 runner passed sealed-source validation
and reached Cookie receive, then reported a generic refusal before Chromium.
The parent starts its five-second sender clock at spawn. The runner only requests
the payload after sealed snapshot validation and child grant verification. An
inert child delaying its request by 5.25 seconds reproduced the same generic
refusal; a seven-second laboratory setting admitted the same synthetic request.
There is no v57 sender-side timestamps or refusal category to establish that
this was its actual cause. Preserve 290's UNKNOWN value.

## Proposed exact functional scope

- `scripts/stage_b_b5_3/bounded_human_preview_operation.mjs`: when the owned
  runner is accepted, bind the sender's wait to the earlier of the existing
  latest-start and session/stop boundaries. Keep the current admission check
  immediately before releasing payload. Revoke on cancellation, IPC loss,
  process terminal, or cutoff. No admission or request budget changes.
- `scripts/stage_b_b5_3/lib/owned_session.mjs`: separate waiting for the owned
  child request from its existing bounded response wait. Latch a single
  request and one payload transfer; never reopen, retransmit, or read a second
  time. Preserve existing preflight facts-only handoff. Report closed refusal
  categories, not errors from the runtime or IPC payload.
- `scripts/stage_b_b5_3/run_one_bvid.mjs`: honor the same owned deadline with
  no Cookie fallback. Keep snapshot and grant validation before requesting
  payload. Distinguish refusal from browser launch, provider, and source failure.
- Owning focused tests: synthetic real processes using the existing launch and
  handoff owners. Delay startup past five seconds but before the bound cutoff;
  compare against late cutoff, wrong grant/run, abort/disconnect, malformed
  response, and duplicate request. Assert no Cookie content read or transfer
  in rejected cases except where a previous single read is explicitly part of
  the setup. Verify exited owners and no residual private files. Preserve
  all normal preflight and replay tests.

The correction's diagnostic plane carries only enum status and bounded timing
facts. In particular, do not persist Cookie row counts or payload bytes, paths,
tokens, dataset content, provider details, or raw IPC. The later operation must
prove the actual launcher sends both required environment settings, that metadata
passes before any claim, and that the sender uses the exact bound cutoff.

One future admission may group this exact offline correction and independently
reviewed focused verification with one fresh delegated dual-video run and
desktop evidence. It must explicitly grant that new attempt. v57/286 stay spent;
do not launch again to diagnose v57. No scope, product contract, analysis budget,
source order, or time cap is expanded.
