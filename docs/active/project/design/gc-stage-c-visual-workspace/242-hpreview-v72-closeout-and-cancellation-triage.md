# V72 closeout and cancellation evidence

Coordinate: V3 / V3-5.10 / Stage C / H-PREVIEW. H-PREVIEW is not delivered.

## Authoritative results

- The [guarded generated-media result](242-hpreview-mapping-guarded-result-v72.json)
  passed six controls, including two 360-second end-to-end cache bindings with
  1971 ms and 1678 ms remaining under the same 10 s / 16 MiB limits. The
  [material review](242-hpreview-mapping-material-v72.json) also binds short
  receipt equivalence and refusal controls. Do not read this as real-media
  source qualification.
- The [V72 reviewed plan](242-bounded-B-prelaunch-v72-reviewed.json) reused
  the independent V66 browser-equivalence receipt. The actual preflight and
  browser identity verified. The [product terminal](../../evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261207T101227Z/preview-terminal.json)
  records order 5 blocked with state/reason `cancelled`, no synthesis and no
  order 6. Recorded Provider calls: zero; end-to-end request total: unknown.
  The terminal does not identify the caller, trigger or last nonterminal phase.
- The [controller](../../evidence/v3_media_companion/v3-completion/hpreview-controller-gc-b6b-20261207T101227Z/controller-exit.json)
  observed exit 1 and the owned root absent. Shared start 13 is consumed.
  Execution Control and Stage Packet are offline; do not reuse the identity,
  grant, plan or disposed root. No further operation is activated here.

## Offline correction

The product has separate outline cancellation and authenticated projection
deletion, plus acquisition cancellation. A projection DELETE can dispatch
to different owners depending on state. Explicit cancellation and automatic
extension ownership changes can use the same route. A worker, page or 2xx
observation is not a cause or proof of cancellation completion.

For a future primary task that the durable poll marks cancelled, capture the
already passive browser observation before cleanup freezes the outcome. Keep
the same Runtime origin and bound task/source; join responses by request
identity, not by path equality alone. Project only route class, actor class
and whether any corresponding HTTP 2xx was seen. Publish a separate
`cancellation-observation.json` with a manifest and digest of that run's
published terminal. The terminal schema and every historical receipt are
unchanged. The sidecar is negative-only and keeps `initiator: unknown`;
null means observation unavailable, an empty list means no matching request
was observed in scope. Neither means no one cancelled the task. Events before
task binding or outside browser instrumentation are not observable here.

The authenticated synthetic route matrix established these causal distinctions:

| Route and phase | Transcript | Product and source authority |
| --- | --- | --- |
| Projection DELETE during a held ASR worker | Cancelled by the route; cleaned once | Product row still created; authority unchanged |
| Outline POST during a held ASR worker | Still transcribing until separate owned test cleanup | Product `TASK_CANCELLED`; authority unchanged |
| Projection DELETE after transcript success and before product publication | Succeeded result retained | Both product and authority cancelled; late publication refused |

No reproduced unexpected cancellation establishes a V72 product root cause.
No production Runtime or extension behavior was changed. The cancellation
observer, closeout and publisher Node suites passed 177/177. Eleven isolated
Runtime cases passed with network and subprocesses denied and in-memory
credentials; these include the route matrix, native timeout and authorization
controls. Independent noncontributor review accepted the final production
delta and, separately, the corrected route tests. Both governance validators
and the V72 public manifest passed. No real browser, media, Cookie or Provider
operation was performed by this follow-up.

The [offline delta manifest](242-hpreview-v72-cancellation-offline.sha256) is
relative to the repository root. It pins eight reviewed source/test files
only. It is not a full executable closure, source-build requalification,
operation approval or replacement for V72's immutable plan.

The [post-V72 proposal](242-hpreview-post-v72-offline-admission-proposal.json)
binds the new cancellation delta and verified static closure to a possible
single next operation. The V66 build was mounted read-only at the canonical
path in a loopback-only network namespace; the unchanged host build was
intentionally not qualified. An independent in-memory reversal recovered the
exact V72 and V66 runner digests from the current runner. This continues the
browser boundary evidence without rewriting its original receipt. The actual
operator admission predicate, called with the current control, still refuses
before effects. No fresh identity was issued and no slot was claimed.

## Remaining delivery

1. Use the pinned offline delta when preparing a new exact admission, only
   when material product or diagnostic evidence warrants it. Do not repeat
   unchanged browser, Provider or mapping qualification.
2. After actual admission, deliver the sequential order-5 full and gated
   order-6 core preview, same-run Chinese HTML, C0-C4 results, redacted
   screenshots and cleanup. Formal B6/B7, Stage C exit, Stage D/E,
   V3-6/7 and V3 retrospective remain separate. No PASS inferred.
3. If the task cancels again, use the exact route/actor/acknowledgement and
   terminal facts before selecting a product owner. If the observation is
   empty or unavailable, preserve unknown; do not spend an unchanged retry.

## Asynchronous review checklist

This is a procedure, not evidence of a preview. A read-only destination check
confirmed that the configured Windows Desktop is a canonical directory and
passes the access check; no folder or report was created. A later export can
still fail independently of that check.

1. Match the run ID in the delivered Desktop folder
   `Navia-H-PREVIEW-<runId>/index.html` to the public terminal and controller
   cleanup receipt supplied for that run. Confirm final preview readiness,
   actual successful exit, and owned root and browser scratch removal. An
   HTML file alone does not close delivery: the exporter can emit a partial
   report, and it runs before final public terminal publication.
2. From that Desktop folder, run `sha256sum -c PAYLOAD_MANIFEST.sha256`
   before reviewing the report. This checks the HTML and frame bytes, not
   their provenance. Use the same-run terminal for the operating result.
3. Review C0–C4 using the table below. Missing evidence remains unverified.
   Record usability feedback separately from the automatic coverage result
   and the formal Stage C exit.

| Item | What to inspect |
| --- | --- |
| C0 | Compare the two bound views and the returned primary view for mixed summaries or evidence. The same-run terminal, not the return image alone, establishes the A-B-A check. |
| C1 | Read each summary and its matching evidence screenshot; look for claims that the displayed evidence does not support. |
| C2 | Play both workspace samples and check the displayed playback time readback and error. The player pixels are masked, so these samples are not proof of the video frame shown. The same-run terminal supplies source and seek binding. |
| C3 | Compare the drag samples with the reopened graph. Check that the moved node retains its position. |
| C4 | Inspect narrow-window keyboard focus and the restored outline for visibility or clipping problems. This is the recorded path, not blanket keyboard accessibility certification. |
