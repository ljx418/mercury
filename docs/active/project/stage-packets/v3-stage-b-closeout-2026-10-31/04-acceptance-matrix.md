# Acceptance Matrix

| Obligation | Production path | Oracle | Negative condition | Failure action |
|---|---|---|---|---|
| Six frozen identities | registry -> sequencer grants -> source receipts | orders 1..6 and exact BVIDs, no reserve | missing, duplicate, reordered or substituted row | machine-negative, stop |
| Fresh sealed execution | prepare -> closure manifest -> snapshot child | pre/post/per-source closure green; executed hashes equal lock | worktree execution, missing/extra/drifted file | stop before review |
| Dependency parity | prepared dependency object -> child re-resolution | safe identities equal at every source | missing, drifted or foreign dependency | fail closed |
| Muted owned browser | runner launch -> launch audit | each observed Chrome argv has `--mute-audio`; owned process only | unmuted or unowned launch | stop and clean owned tree |
| Product completion | acquisition -> synthesis -> publication | six `complete`; valid V2.1 artifacts and durable receipts | blocked, limited, failed or not_attempted | machine-negative |
| Provider accounting | outbound boundary -> receipt -> ledger | exact request totals; one locked Provider per task | unknown/mismatched count or mixed Provider | machine-negative |
| Upload boundary | dispatch receipts and scans | raw video/audio/frame/Cookie/key/path uploads all zero | any nonzero or unmeasurable counter | Fatal, stop |
| B6 bundle closure | capture -> re-read -> manifest validation | identity/catalog/thumbnails/seek all closed | missing, malformed or stale bundle | machine-negative |
| Cleanup | finally -> process audit -> root audit | no owned leak; profiles/scratch removed; port free | sighting, survivor or cleanup failure | stop, no review |
| Blindness | bundle -> blind projection | no Provider/model/endpoint/private path or receipt content | identity/content leak | review invalid |
| Semantic quality | independent evaluator -> B6 aggregate | all four axes >=4; critical errors zero | any low axis or critical error | B6 NO-GO |
| Sentinel | order 3, two sessions/two positions | same thesis and material-claim verdict set | reversal, same session/position or changed claim set | Major, B6 NO-GO |
| Independent exit | B-7 read-only recomputation | Fatal=0 and Major=0 | unverifiable or inconsistent evidence | B7 NO-GO |

Machine-positive requires six complete rows. The B-5 historical allowance of a
blocked row is not used to fabricate a B-6 reviewable artifact: an absent
bundle cannot be reviewed and therefore cannot satisfy this matrix.
