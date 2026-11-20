# Case to Production Oracle

| Case | Mutation / condition | Production oracle |
|---|---|---|
| K1.1 | dependency job/staging state changes | managed-tools stable execution identity remains equal |
| K1.2 | active executable and manifest change together | identity comparison returns dependency drift |
| K2.1 | closeout says no Chrome launched | Chrome launch audit accepts without a mute claim |
| K2.2 | Chrome launched without mute | Chrome launch audit rejects; sequencer exits nonzero |
| K2.3 | Chrome launched with mute | Chrome launch audit accepts |
| K3.1 | four frozen source directories absent | shared collector emits four explicit unattempted rows |
| K3.2 | incomplete machine-negative attempt set | real publisher writes and signs a valid no-go package |
| K3.3 | unattempted row carries failure/upload facts | public validator rejects schema |
| K3.4 | five complete rows plus one unattempted row | machine gate remains negative |

The process-level sequencer control also proves all six sources continue when
the closeout log explicitly says no Chrome launched.
