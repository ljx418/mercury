# Architecture And Ownership

## Execution architecture

```text
standing user scope -> exact fresh child/operator activation
  -> prepare_candidate.mjs
       -> execution closure + dependency seal
       -> repository-external immutable snapshot
       -> owned browser scratch batch
       -> internal production preflight (zero candidate external actions)
       -> sequencer launched from snapshot
            -> six child grants, registry order
            -> owned muted Chrome + isolated Runtime per source
            -> acquisition -> ASR -> frame/OCR/vision -> comprehension
            -> V2.1 publication -> frozen v2 display generation/capture -> cleanup
  -> source_rows + aggregate (machine gate)
       -> negative: deterministic public no-go, stop
       -> positive: stop before fresh independent host gate
            -> blind_projection_v2 only after gate activation
            -> independent host evaluator
            -> six rows + order-3 second-session sentinel
            -> b6_aggregate_v2
  -> independent B-7 recomputation
```

## Ownership

| Boundary | Owner | Authority |
|---|---|---|
| Source order and denominator | registry owner | `lib/registry.mjs` |
| Sealed executable closure | candidate preparation owner | `lib/execution_closure.mjs`, `lib/candidate_prepare.mjs` |
| Dependency parity | dependency owner | `lib/candidate_dependencies.mjs` |
| External action counts | append-only ledger owner | `lib/action_ledger.mjs` |
| Machine source facts | production receipts and artifacts | `lib/source_rows.mjs`, `lib/aggregate.mjs` |
| Private v2 review bundle | display capture owner | `lib/display_capture.mjs`, `lib/display_v2.mjs` |
| Blind v2 projection | projection owner | `lib/blind_projection_v2.mjs` |
| Review protocol | frozen family owner | `lib/review_protocol_v2.mjs`, frozen GC-B6AE acceptance package; no v1 downgrade |
| Semantic decision | independent host evaluator | no implementation-session self-grade |
| B-7 exit | independent Codex reviewer | read-only recomputation |
| Visible/private authorization | user standing scope, exact child binding by Codex | one fresh invocation; spent children never revive |

The Runtime, Extension and harness execute from the sealed snapshot. Product
tools, ASR assets, Provider metadata and Extension build remain external
dependencies whose safe identities are bound into the candidate lock.
