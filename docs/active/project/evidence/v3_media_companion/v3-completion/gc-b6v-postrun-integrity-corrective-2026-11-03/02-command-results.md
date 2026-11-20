# Command Results

- execution-control and Stage-packet verifiers before the run: exit 0;
- execution-control verifier tests: 12 passed, exit 0;
- pre-run consolidated Stage B offline suite: 974 passed, exit 0;
- fresh sealed candidate: exit 1 as required by its negative machine gate;
- deterministic public publisher: exit 1 with
  `PUBLIC_EVIDENCE_CANDIDATE_LOCK_INVALID`, and wrote zero files;
- focused browser-authority plus durable-attempt suites: 23 passed, exit 0;
- focused lifecycle/accounting/failure suites: 31 passed, exit 0;
- first post-correction consolidated run: stopped after it exposed a stale
  synthetic journal layout; no green claim is made for that run;
- final consolidated Stage B offline suite: 975 passed, 0 failed, exit 0;
- execution-control verifier and its 12 tests: exit 0;
- privacy scan: secret 0 / absolute path 0 / raw-media payload 0;
- syntax checks and `git diff --check`: exit 0.
