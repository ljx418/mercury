# Bounded B Presented-Packet Extent Correction

Inherit ../gc-audio-timing-bounded-v2/semantics.md SHA256
059da53436319fcdc22acb3d82141c504f5111a8a08c7bac127efb05c3f047aa,
with ONLY the following explicit replacements. All10ms TOTAL/local1ms budgets,
raw native probe, exact recipe and fixed-origin composition rules remain.

Actual generated AAC control: final packet duration628/F, skipEnd396,
K1024, native decoded628; duration ALREADY describes the presented extent.
Subtracting skipEnd again incorrectly rejected valid media. Old frozenR2 and
its negative results remain immutable.

Final native frame MUST equal packet.duration*F-skipStart, NOT subtractskipEnd.
Its count must be <=K-skipStart. A nonzero skipEnd MUST equal
K-skipStart-nativeLastSamples. Raw final excess remains allowed ONLY when raw
samples=K-skipStart; exact excess=raw-native. Zero skipEnd never authorizes
extra trimming beyond packet's actual presented extent and declared K.
Nonterminal native frames MUST equal K-skipStart; their packet duration is
not a second exact-continuity condition: original PTS/source whole-track and
local residual budgets apply. Known fully skipped leading AU remains exact.

Version coupling replaces every /v2 with /v3 in profileId, policyId and recipe
schemaVersion, bounded-audio-v2 with bounded-audio-v3 in remux config/mapping
schemaVersion, bounded-v2 with bounded-v3 in nested audio observation/schema URI.
No other key, digest preimage or numeric policy changes. Exact legacyv1 stays.
