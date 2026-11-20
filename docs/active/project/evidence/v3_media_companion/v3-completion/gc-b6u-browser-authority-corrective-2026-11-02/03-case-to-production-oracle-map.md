# Case To Production Oracle Map

| Obligation | Production oracle | Executable proof |
|---|---|---|
| U1 one authority | `resolveBrowserTransportAuthority` | Linux and Windows positive controls; malformed, extra-key and digest mutations |
| U2 preparation parity | `resolveCandidateBrowserScratch`, `candidateEnvironment` | Linux creates no scratch and removes stale ambient bindings |
| U3 child parity | `verifyBrowserTransportAuthority` | Linux-to-Windows and Windows-to-Linux substitutions return stable drift |
| U4 exact reproduction | production preflight process | Linux/no-scratch passes both authority checks and enters dependency probe |
| U5 fail before boundaries | production preflight process | substituted transport leaves all eight guarded boundaries at zero |
| U6 conditional receipt | `validatePreflightReceipt` | Linux requires no child; Windows requires a bound, removed child |
| U7 lock/publication | `buildCandidateLock`, `validateCandidateLock` | production lock v3 is accepted; absent or extra authority data is refused |
| U8 runner composition | production runner plus scratch fixtures | source cleanup succeeds and exact scratch lifecycle reaches consumed |
| U9 closeout determinism | candidate flow signal owner | READY handshake, SIGTERM, exact batch cleanup and non-zero exit |

No test reimplemented a positive decision in the assertion layer; each case
calls the production owner that controls the corresponding candidate path.
