# GC-B6Q-R — the Python/Node parity matrix

The durable attempt journal has TWO readers: the Runtime owner (Python) and
the runner owner (Node). They must apply the SAME matrix, or a corrupt
journal would be accepted on one side and refused on the other.

The mechanism is ONE shared fixture of journal shapes with the EXPECTED
decision of each shape:

`scripts/stage_b_b5_3/test/_fixtures/provider_attempt_journal_vectors.json`

Both suites read that file and assert the same state, the same count and the
same reason. A drift in either implementation fails its own suite, so the two
readers cannot drift apart silently.

## The matrix

| Vector | Journal shape | Expected state | Expected count | Expected reason |
|---|---|---|---|---|
| `absent` | no file | `absent` | null | null |
| `valid-empty` | an empty file | `valid` | 0 | null |
| `valid-one` | one record, sequence 1 | `valid` | 1 | null |
| `valid-three` | three contiguous records | `valid` | 3 | null |
| `valid-eight` | eight contiguous records | `valid` | 8 | null |
| `foreign-task-id` | one record of another task | `invalid` | null | `task_mismatch` |
| `foreign-task-id-after-valid` | a valid record then a foreign one | `invalid` | null | `task_mismatch` |
| `duplicate-sequence` | sequence 1 twice | `invalid` | null | `sequence_invalid` |
| `regressed-sequence` | sequence 1 then 3 | `invalid` | null | `sequence_invalid` |
| `gapped-sequence` | sequence 1 then 3 | `invalid` | null | `sequence_invalid` |
| `first-sequence-not-one` | sequence 2 only | `invalid` | null | `sequence_invalid` |
| `zero-sequence` | sequence 0 | `invalid` | null | `sequence_invalid` |
| `nine-records` | nine contiguous records | `invalid` | null | `cap_exceeded` |
| `malformed-json` | one malformed line | `invalid` | null | `record_invalid` |
| `truncated-json` | one truncated line | `invalid` | null | `record_invalid` |
| `extra-blank-record` | a valid record and a blank line | `invalid` | null | `record_invalid` |
| `extra-key` | a record with a fourth key | `invalid` | null | `record_invalid` |
| `missing-key` | a record without the sequence | `invalid` | null | `record_invalid` |
| `wrong-schema-version` | a record with another schema | `invalid` | null | `record_invalid` |
| `non-object-record` | a JSON array | `invalid` | null | `record_invalid` |
| `non-integer-sequence` | a string sequence | `invalid` | null | `record_invalid` |

## The readers that apply it

| Reader | Owner | The case that proves it |
|---|---|---|
| Python | `services/local-runtime/navia_runtime/modules/media_companion/comprehension/attempt_journal.py` | `tests/test_v3_gc_b6qr_durable_attempt_authority.py` → "the Python reader matches every shared parity vector" |
| Node | `scripts/stage_b_b5_3/lib/provider_accounting.mjs` | `scripts/stage_b_b5_3/test/b6qr_durable_attempt_authority.node-test.mjs` → "the Node reader matches EVERY shared parity vector" |

## The rules the matrix encodes

1. the exact key set and the exact schema version;
2. the record `taskId` is EXACTLY the task whose journal is read;
3. the integer `sequence` is EXACTLY the next value of one canonical sequence
   that starts at 1 and continues without a duplicate, a regression or a gap;
4. the total number of records never exceeds the frozen cap of EIGHT;
5. no malformed or truncated JSON and no unsupported record;
6. a bounded file size (64 KiB) and a bounded line size (512 bytes).
