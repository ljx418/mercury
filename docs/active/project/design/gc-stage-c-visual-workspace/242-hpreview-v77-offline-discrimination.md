# V77 Offline Discrimination

This is evidence for the offline design, not admission. V76's graph failure
predicate remains unknown. No V76 private data was read or reused.

## Independent closeout audit

Orca Codex dispatch `ctx_5ab5354a560b` settled with a read-only report.
The normal status discovery captures evidence, but the cleanup DELETE reply
and the subsequent exact-operation GET can bypass that capture. The proposed
shared observer must run on those paths as well as on status discovery.
Before accepting state, binding evidence, reading diagnostics or issuing a
DELETE, check admitted task/key and one latched scalar operation ID, and
recheck the deadline after parsing the reply. Do not send DELETE for an
already terminal failure. Preserve a proved refusal if cleanup later fails,
without conflating teardown finality and refusal observation.

For a failed machine row, the negative-only sidecar needs the typed source
qualification, exact receipt identity and complete-quality derivative,
independently bound to its bytes, task, source, positive revision and bounded
request count. The generic artifact-bound boolean alone is insufficient
(rejected quality and nullable request counts can satisfy that projection).
Require the matched single spent graph admission and refusal authority.
Existing verified-runner custody, negative public terminal, cleanup and
privacy predicates remain mandatory. Do not change readiness or order-6
admission. These constraints supplement the pinned offline workcard.

## Browser closeout counterexample

In-memory Node probe reused the official supervisor fixture and production
`superviseRunnerResources`. The first observation verified the browser. On
the next tick the executable read returned ENOENT and the immediate rescan
found no descendant, with the same runner still present. The stop hook was
called exactly once with `browser_proc_entry_missing` and sent SIGTERM
before the fixture could complete its planned natural nonzero exit. The
probe passed 1/1 as a counterexample of current behavior. It did not start
Chrome or send an OS signal. This proves the race is reachable in the
supervisor; it does not establish whether V76's browser was closing normally.
The corrected control must add the bound pre-close transition, not simply
forgive any disappearance after an earlier good observation.

## Candidate strategy fixture comparison

In-memory Python probe loaded the existing scoped-wire fixtures and passed
each graph document through the production scoped decoder and final candidate
validator. A small policy simulator modeled adapter responses and guards;
it did not use the Provider, production HTTP transport, journal or publication.
Cells are validator-accepted candidates (0 or 1) / modeled requests.

| Case | Single | Two in one response | One corrective request |
| --- | ---: | ---: | ---: |
| Valid first candidate | 1/1 | 1/1 | 1/1 |
| Missing label | 0/1 | 1/1 | 1/2 |
| Duplicate node key | 0/1 | 1/1 | 1/2 |
| Truncated full response | 0/1 | 0/1 | 1/2 |
| Insufficient evidence | 0/1 | 0/1 | 0/1 |
| Foreign evidence | 0/1 | 0/1 | 0/1 |
| Only one request available | 0/1 | 1/1 | 0/1 |
| Unknown remaining allowance | 0/0 | 0/0 | 0/0 |
| Revoked before dispatch | 0/0 | 0/0 | 0/0 |
| 429 on first dispatch | 0/1 | 0/1 | 0/1 |
| Total | 1/8 | 4/8 | 4/11 |

For reproduction use `wire()` and `validate()` from
`services/local-runtime/tests/test_v3_concept_graph_scoped_wire.py`.
Drop the first label or duplicate the second key for the recoverable shape
cases; use one out-of-catalog citation for foreign evidence and the explicit
`insufficient` struct for the hard rejection. Stub the second answer as the
original valid wire, not a mutation of a refused graph. For truncation there
is no parseable first response. For the two-candidate policy, model up to two
documents in one response, prioritizing the first valid one, without merging;
the production transport does not accept this hypothetical envelope.
Guard revocation and unknown allowance before dispatch. A shared hard veto
blocks publication or a second send for foreign evidence, insufficient
evidence and 429. The cases were deliberately constructed, not sampled.

At a fixed mocked latency per send, the first two policies take one
latency unit in every dispatched case; the corrective policy takes two in
three cases. A bigger single response could itself add time or truncate;
no measured real-provider latency or yield is implied. The output only
shows whether a fixture passed the existing graph validators. It is not a
publication receipt.

The separate targeted pytest command did not reach collection: repository
`conftest.py` refused the operator bootstrap as PARTIAL (exit 4). That run
is not a pass. The in-memory comparison above did not run the pytest
composition or exercise the guard. Read-only process inspection confirmed
the OS Python `sitecustomize` is loaded, while all three Navia guard
environment bindings are absent. Do not remove OS startup hooks or fabricate
a passed guard. The immediate scoped correction is JS-only, so its required
new evidence comes from the affected Node paths; any future Python product
change still needs its own admitted Runtime test path.

Recommendation: preserve the single-candidate policy for the immediate
attribution fix. If correctly retained real evidence later identifies
recoverable model output failures and the shared budget proves room, prefer
evaluating one bounded correction first: it can reuse the unchanged
single-candidate wire and recover a truncated response. Its second send still
needs its own durable journal/finality proof, the original eight-request cap,
explicit policy admission, and no more than one publication. A multi-candidate
envelope is a separate transport-contract proposal, not an implicit fallback.
