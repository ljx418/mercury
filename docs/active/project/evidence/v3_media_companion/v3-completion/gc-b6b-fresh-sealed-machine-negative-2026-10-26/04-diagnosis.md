# GC-B6B Fresh Sealed Candidate — Diagnosis

Run: `gc-b6b-20261026T125627Z`
Machine gate: NEGATIVE (`0 complete / 0 limited / 1 blocked / 1 failed`).

This run is a CANDIDATE, not a corrective. It neither repairs a defect nor
reinterprets the spent GC-B6B run. It reports two facts.

## 1. The dependency parity of the GC-B6J corrective is PROVEN on a real run

The spent GC-B6B run failed every source before the Runtime startup because
the sealed snapshot child resolved the vision Provider source database below
the snapshot. In this run:

| Fact | The spent run | This run |
|---|---|---|
| the vision Provider metadata resolved in the snapshot child | no | **yes** (`providerId=minimax-cn-openai-vision`, the owned copy written into the source scratch) |
| the isolated Runtime started | 0 | **1** |
| the authorized Cookie was injected | 0 | **28** |
| the media task was created | 0 | 0 |
| the comprehension Provider was called | 0 | 0 |

The candidate path therefore crossed the exact boundary that stopped the
spent run. The product's own dependency resolution was reached from the
snapshot with the tool-root dependencies, the Runtime came up, and the
authorized Cookie reached the owned profile.

## 2. The managed-tools dependency identity is NOT stable across a run

The source 2 refusal was `B6_DEPENDENCY_INPUT_DRIFTED`, produced by the
identity-level dependency parity before the grant, the Cookie read and
Chrome. The drifted dependency is the managed tools:

```text
the prepared identity   managedTools.treeSha256 = 00a37ef43029cee752a4773001e56cf406dea5db25099e9effa913d633f275de
the observed identity   managedTools.treeSha256 = 7696b5c573400b4703620836582e21f41f20a5c055be357b5be406bd2372b3e7
```

The ASR root, the extension build root and the Provider metadata were
unchanged. The managed tools are a PRODUCT-MANAGED directory: the product's
own dependency manager resolves and records their state inside the tool root
while the Runtime starts, so the tree's metadata identity changes during a
normal run.

The consequence for the candidate: an identity seal over a directory that the
product legitimately maintains cannot distinguish "the product updated its
own managed state" from "the executed dependency was substituted". The
current seal reports the first as the second, and the candidate fails closed
on a false positive.

### What the Codex has to decide

The dependency seal must keep its meaning (a substituted or missing executed
dependency must stop the candidate) while it stops refusing the product's own
routine maintenance of the managed tools. The options are a decision for the
Codex, not for this run:

1. seal the managed tools by their EXECUTABLE CONTENT (the binaries that are
   actually executed) and leave the product's mutable bookkeeping out of the
   identity;
2. seal the managed tools by the PRODUCT's own declared state (the resolved
   version identity the product records) instead of the file metadata;
3. compare the dependency identities only at the preparation and at the
   closeout, and let the per-source check compare the RESOLUTION and the
   presence only.

## 3. The Stage A boundary of source 1 is a real product observation

Source 1 reached the owned Chrome, the Runtime, the authorized Cookie and the
bilibili page, and the `media-companion-enable` click timed out
(`enable_state=failed; permission_state=denied`). The authority row therefore
never appeared and the source hit the FROZEN 5-minute authority budget with
the stable code `B6_STAGE_A_AUTHORITY_TIMEOUT` and the disposition
`blocked`. No media task, no download, no synthesis and no Provider call
followed. The timeout prose is derived from the constant, and the durable
receipt carries the exact Stage A observation (13 stable keys) and the
execution-closure verdict (8 stable keys).

## 4. The early stop is a harness interaction, not a product result

The sequencer's pre-existing `--mute-audio` guard fired on source 2: the
source was refused before its Chrome launch, so its `chrome_launch.log`
records that no Chrome was started, and the guard read that as a mute-audio
violation and stopped the batch. Four sources were therefore never
attempted and the attempt set is incomplete.

The machine gate is negative either way, so no result changes. The Codex
should decide whether a source that was refused BEFORE its Chrome launch must
be treated as a mute-audio violation, because that rule decides whether the
remaining four sources are attempted at all.

## 5. What this run did NOT do

- No blind projection, no review row, no score and no sentinel receipt.
- No deterministic public machine evidence: the sealed publisher REFUSED the
  incomplete attempt set (exit 1) and wrote nothing.
- No retry, no reserve, no substitution, no history reuse, no threshold
  change, no request-budget change, no contract change.
- No B-7 and no Stage C.
