# GC-B6Q Codex Findings

## Major 1: the journal does not bind records to its task or monotonic sequence

Both readers validate the three-key shape and schema but never compare each
record's `taskId` with the requested task. They count duplicate, regressed or
gapped sequences and do not reject more than the frozen eight attempts.

Production reproduction using `readDurableProviderAttempts()`:

```json
{"durable":3,"reconciled":{"count":3,"code":null}}
```

The three records contained one foreign task id and two duplicate sequence-1
records. The result was nevertheless accepted as an exact count.

Owners:

- `services/local-runtime/navia_runtime/modules/media_companion/comprehension/attempt_journal.py`
- `scripts/stage_b_b5_3/lib/provider_accounting.mjs`

## Major 2: present-but-corrupt is treated as absent and may be overridden

The readers return `None`/`null` for both an absent journal and a malformed
existing journal. Reconciliation then accepts a Runtime-reported count when
the durable value is unknown. This converts evidence corruption into a valid
candidate fact.

Production reproduction:

```json
{"durable":null,"reconciled":{"count":1,"code":null}}
```

The journal existed and contained invalid JSON. The reported count replaced
the invalid durable authority with no integrity failure.

Required semantic distinction: `absent`, `valid(count)`, and `invalid(code)`.
An invalid existing journal must be terminal and must never fall back to a
reported count.

## Major 3: the global cap and pre-send durability are fail-open

`_request_budget_available()` checks only `len(self._requests)`. It ignores
`self._attempt_baseline`, although that baseline is documented as the task
total. A second adapter instance bound to a baseline of eight can therefore
send a ninth task request.

`_record_outbound_attempt()` also swallows every observer exception, and
`record_attempt()` returns `None` on a failed durable write. The HTTP send then
continues. If the Runtime response is subsequently lost, an actual Provider
action has no durable accounting record.

The correct order is: validate the journal and task-wide budget, durably append
the next exact record, require append success, then send. A failed append must
prevent the send.

## Minor 1: Runtime full suite did not complete green in the recorded run

The one required full Runtime run ended `1338 passed / 3 skipped / 1 failed`.
The failing WP0 port-acceptance case passed when rerun alone and related bytes
were unchanged, so this is consistent with an environmental flake. It remains
an honestly recorded non-green full run; GC-B6Q-R should run the directly
affected tests and one consolidated full Runtime suite after the corrective.

## Missing Required Mutations

The original GC-B6Q prompt explicitly required disagreement, regression and
exceed-eight mutations. The submitted tests cover disagreement but do not
mutate foreign task ids, duplicate/regressed/gapped sequences, a ninth durable
record, an invalid-existing journal with a reported fallback, or a failed
append followed by a would-be send.
