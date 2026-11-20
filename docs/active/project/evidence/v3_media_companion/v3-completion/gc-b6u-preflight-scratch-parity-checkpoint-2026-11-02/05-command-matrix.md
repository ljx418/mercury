# Command Matrix

| Command | Result |
|---|---|
| `node scripts/stage_b_b5_3/test/run_offline_suite.mjs` | `963/963`, exit `0` before the invocation |
| `prepare_candidate.mjs` through the one-time wrapper | one invocation, exit `1` |
| production preflight | `scratch-authority`, `B6_BROWSER_SCRATCH_MISSING` |
| deterministic public publisher | refused, exit `1`, `PUBLIC_EVIDENCE_PRECOMMIT_INVALID` |
| authorization marker inspection | absent; zero grants consumed |
| owned process inspection | zero remaining |
| port `17861` inspection | no listener |

The publisher refusal is retained as evidence. It was not bypassed with a
candidate-package transcription.
