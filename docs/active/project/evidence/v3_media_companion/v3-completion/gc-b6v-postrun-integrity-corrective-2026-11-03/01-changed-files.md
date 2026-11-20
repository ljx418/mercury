# Changed Files

Production harness:

- `scripts/stage_b_b5_3/sequencer.mjs`: verify the sealed browser authority
  before authorization consumption and pass it into the lock rewrite.
- `scripts/stage_b_b5_3/run_one_bvid.mjs`: read the durable Provider-attempt
  journal below the Runtime's actual `product-evidence` private root.

Tests and doubles:

- `test/b6u_browser_authority.node-test.mjs`: prove sequencer verification,
  lock binding and ordering before authorization consumption.
- `test/b6qr_durable_attempt_authority.node-test.mjs`: use the production
  journal layout.
- `test/b6q_causal_accounting.node-test.mjs`: use the production journal
  layout.
- `test/structured_failure_evidence.node-test.mjs`: use the production journal
  layout.
- `test/_fixtures/b6_runtime_double.mjs`: use the production journal layout.
- `test/_fixtures/attempt_harness.mjs`: use the production journal layout.

No product Python, public API, V2.1 schema, quality threshold, request cap,
registry denominator, Provider policy or review protocol changed.
