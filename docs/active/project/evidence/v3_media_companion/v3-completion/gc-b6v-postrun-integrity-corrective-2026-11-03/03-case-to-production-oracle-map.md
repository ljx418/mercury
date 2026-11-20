# Case To Production Oracle Map

| Case | Mutation or fact | Production owner | Oracle |
|---|---|---|---|
| V1 | Prepared Linux authority reaches sequencer | `browser_launch.mjs` + `sequencer.mjs` | exact authority verifies before lock and authorization |
| V2 | Sequencer rewrites candidate lock | `buildCandidateLock()` call site | lock contains the privacy-safe browser authority |
| V3 | Missing or drifted child authority | `verifyBrowserTransportAuthority()` | stable refusal before authorization consumption |
| V4 | Runtime writes a valid durable journal | `attempt_journal.py` + `provider_accounting.mjs` | runner reads exact count from the production private root |
| V5 | Lost Runtime response | `recordDurableProviderAttempts()` | durable count remains authoritative and is recorded once |
| V6 | Journal absent | `reconcileProviderAttempts()` | count remains unknown; response data cannot replace the journal |
| V7 | Synthetic doubles use a different directory | shared doubles and process tests | process tests fail until doubles match production layout |
| V8 | Candidate lock missing browser authority | `validateCandidateLock()` | public publisher writes no payload and exits nonzero |

The run itself remains governed by its original raw receipts. These oracles
only prevent the two harness defects in a future candidate.
