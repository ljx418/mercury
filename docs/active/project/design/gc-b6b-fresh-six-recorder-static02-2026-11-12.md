# Fresh Recorder Consolidated Static02

Status: implemented and AST-only checked; writes/tests/live CLOSED pending
independent actual-source review. This is the SAME two-file private packet,
not a new product stage or acceptance result.

## Actual Sources

- run_once.py: 55ed382c5f85e917e37c5f7fef67832327a2f0f4ad1e5488be25037870d0942f
- recorder_test.py: 9b6575ff689a2e571709f69220f6a5f0b918f4c54745bd8a5b968a2603e3000d
- inputs: 82bdcfe715e147b22ffc3dc1909f8fed17fec52717f9332b3e53a02598b4a01f
- benign payload: fe6baa861875e7516ebe01c1c7d9bf6eacbad758ae2336aa09a295e92ac10adc

Both sources remain0600, only two entries in the0700 private code root. AST
parsing with -I -B exited0; no imports, tests or external actions occurred.
Static01 NOT_READY and its original hashes/reviews remain retained in the
previous static return and machine control; no failed test was relabeled.

## Six Findings To Actual Owners

1. LD_AUDIT is refused by the same inherited/final loader guard and has its
   own negative vector. No loader injection is silently stripped.
2. record_command installs bounded SIGINT/SIGTERM handlers before its actual
   owner. The first interrupt enters cleanup; repeated signals are ignored
   during bounded finalization; previous handlers restore afterward. The new
   actual worker test sends SIGTERM to the recorder while its benign child is
   alive and checks retained interruption/original signal/receipt and cleanup.
3. Qualification argv now literally starts python -B -m pytest; unchanged
   bd_run recognizes that explicit python head. The two pytest source pins,
   loaded-package proof, complete-file/off/900 scope and no-cache stay intact.
4. Catch paths preserve an established primary DEADLINE instead of replacing
   it with a generic failure. An actual SIGTERM-ignoring child test uses a
   reduced PRIVATE test stop grace, actual waits and SIGKILL; product budgets
   and the LIVE default120-second stop grace remain unchanged.
5. Log digest failure records a receipt failure but still publishes original
   Popen/exit facts. A new digest-refusal test runs the actual benign child and
   checks the actual persistent receipt. Existing emergency publication proof
   remains separate.
6. All qualification child/nested-child commands explicitly carry -B; the
   qualification command validator requires that exact prefix. No descendant
   no-bytecode claim is inferred only from the parent flag.

The additional signal/log/deadline tests are WRITTEN, NOT RUN. Codex is the
bounded private implementer and cannot independently accept its own result.
Hooke/Helmholtz must inspect this exact source and amended command, then the
later actual complete qualification receipts, pins and exact owned cleanup.

No repository product/tests, wrapper/guard, schema, quality, request budget,
registry, denominator or protocol changed. Source-readiness I1 remains valid.
No invocation, fresh candidate/grant, Cookie, Provider, browser, native/model,
semantic review, B7 or Stage C is enabled by this static return.

## Static03 Primary-Cause Delta

Both static02 reviews found the same remaining ordered case: an interrupt
after DEADLINE still replaced it. The same two-file correction now preserves
the first failure in the KeyboardInterrupt catch as in every other catch.
The actual worker regression is parametrized: ordinary interrupt, or an
ignoring child first observes the deadline SIGTERM and only THEN the test
terminates the recorder. Original signal/primary cause/receipt and cleanup
must match each distinct case. These are still unexecuted tests.

Final AST-only0 source pins (supersede static02 for next review):

- run_once.py: be19ee9829bcabc06a36ff60ad95ac8d5442d4c4eb1506434a99f5dcee9df35b
- recorder_test.py: 00a4fc6c5f6f3812818285d141c4a336e41b7ba4c98849519ba03303e5757334
- benign payload: 89ae8de2b65f4eb56ba6f9e595acf148e0bec29fe51fd77895be94a8cc0ae0d1
- inputs unchanged: 82bdcfe715e147b22ffc3dc1909f8fed17fec52717f9332b3e53a02598b4a01f

Current execution-control explicitly enabled the exact final two-file delta;
stage metadata remained held until return. This is a synchronization lag, not
an atomic multi-document activation. No test/live/broader source action ran.
All private writes are now closed again for concentrated independent review.

## Static04 Actual Signal Witness

Static03's recorder owner was accepted, but one reviewer correctly found its
test could pass if terminate raced AFTER natural completion. Only the existing
test changed: its worker wraps actual SIGTERM handler registration, writes an
owned signal-observed record on actual delivery, then delegates the real owner
handler. Both ordered and ordinary cases require that actual witness. The test
cannot accept a no-op terminate from the old assertions alone.

- run_once.py unchanged: be19ee9829bcabc06a36ff60ad95ac8d5442d4c4eb1506434a99f5dcee9df35b
- recorder_test.py: 4d11a2774da2cc679eab55beed4eaefd35afcf6703f4cddd798fec1abf42d033
- benign payload unchanged: 89ae8de2b65f4eb56ba6f9e595acf148e0bec29fe51fd77895be94a8cc0ae0d1
- inputs unchanged: 82bdcfe715e147b22ffc3dc1909f8fed17fec52717f9332b3e53a02598b4a01f

AST-only0; no test/import/external action. Both controls explicitly enabled
only this private test delta before editing and now close all writes again.
