# GC-B6B Binding Diagnosis: One Consolidated Corrective (2026-11-08)

Packet: `GC-B6B-BINDING-DIAGNOSIS` (unchanged tests-only scope). Corrective:
`design/gc-b6b-binding-diagnosis-corrective-review.md`. Contributor: the
original ClaudeCode CLI. Next decision owner: Codex. This is DIAGNOSIS of
the child-08 observation inside B-6. It is not a release gate, not a
product acceptance, not a candidate, and it changes no product byte.

The previous diagnosis package
`gc-b6b-binding-diagnosis-2026-11-08/` is NOT modified by this batch: its
final amended bytes stay as submitted history.

## What was executed

The exact focused packet command, through a fresh repository-external
recording wrapper:

```text
cwd:    services/local-runtime
argv:   -m pytest tests/test_v3_b6b_binding_acquisition_diagnosis.py -vv -ra
```

The Runtime interpreter was resolved through the frozen
`resolveRuntimePython` owner and its identity was required to be present,
executable and complete before anything was invoked. The batch ran inside
the frozen 1200 s outer deadline; no timeout, no forced kill, no signal,
no spawn error and no log error.

Original exit of the batch: **1**. Five cases pass and exactly one case is
the deliberately red target. The red case carries its INTENDED positive
assertion; the expectation was never weakened, the target was never marked
expected-failure, and nothing was changed to make it pass.

The six case outcomes are the outcomes of ONE pytest process. They are NOT
six independent process exit codes: the only process exit code of this
batch is the original exit of the batch, which is 1.

## The five corrected obligations

### BD05 — the real provenance refusals on a reached positive precursor

The control reaches its binding and its immutable semantic generation
FIRST. On that reached task, three refusals are observed independently
through the real consumption owner: a wrong acquisition, a missing
acquisition and a wrong source. Each one is refused and none of them
changes anything.

The fourth refusal is the ACTUAL audio consumption: the durable consumption
receipt that the real transcript service published is CORRUPTED (a
mutation, never an authored receipt), and the real workspace owner then
refuses the binding. The corrupted proof is not restored and not forged.

Across all four refusals the head, the authority epoch, the semantic
generation id, the durable generation record, the RE-READ immutable
semantic artifact bytes and the raw source consumption receipt bytes are
unchanged. The artifact bytes are re-read through the production's own
reference (the durable row's relative path resolved by the production
owner): no directory is searched and no artifact is written.

### BD06 — the same acquisition's cache use and the different task/source

The CALL-level evidence is recorded: the visual use of the SAME acquisition
was served from the cache entry and the doubled transport recorded NO new
download call for it. The cache entry generation, the content digest, the
expiry and the proved receipt's identity are unchanged before and after
that visual use, so no raw lifetime was extended and no old proof was
retagged.

The DIFFERENT source is driven through the real owners: its own task, its
own credential lease, its own real acquisition (one real download), its own
cache entry with its own proved receipt, and its own real visual
materialization that succeeded and was served from its own cache. Its proof
identity differs from the first source's, and the first source's cache and
proof are unchanged after it ran.

The control's workspace is read FRESH after BD06 and BEFORE the
destructive BD05 mutation. The BD05 corruption is the last step of the
run, so no claim of "still bound afterwards" is made from a stale
workspace.

### BD01 — the guards really refuse

Both guards now REJECT instead of only recording a name. The socket guard
is installed in the application interpreter AND in the download child
interpreter, before the pinned tool is imported there. The OS-credential
guard rejects the native credential store classes themselves.

The proof is a representative forbidden call: the socket guard refuses an
outbound connection attempt, the OS-credential guard refuses the native
credential store construction, and the transport double REFUSES an unknown
transport input instead of falling back to the real network. All three
refusals are observed inside the participating interpreters.

### BD04 — the cause is observed, not assigned from an ordered list

The acquisition proof finalizer, the input authority's mapping, source
consumption and audio origin owners and the display service's binding owner
are observed through DELEGATING spies that call the real owner through. A
missing mapping, an explicit refusal and an unknown error stay three
distinct facts. The proof owner's known fixed refusal code is classified as
an expected refusal; every other exception is an unknown error whose CLASS
(and code, when it has one) is kept, never its text.

The observation now shows that the acquisition proof owner was actually
observed to REFUSE with its fixed code in the primary subtitle route. The
cause is therefore observed, not inferred.

### The retained history

The retained original diagnosis attempt was re-verified: its log and exit
receipt hashes are unchanged and its original exit is still 1. Every
corrective attempt of this batch is retained separately with its own
original exit, log digest and receipt digest. The five early attempts of
the ORIGINAL diagnosis batch were deleted during that batch's cleanup;
that loss is irrecoverable, is registered as a residual gap and is NOT
reconstructed.

## What is proved and what is not

PROVED on the owned synthetic fixture:

- the ASR control reaches a real immutable semantic generation and an
  admitted display binding through the production owners, and the real
  proof owner was observed to produce its receipt;
- the primary subtitle route publishes a complete semantic generation but
  does NOT reach a binding, and the acquisition proof owner was observed
  to refuse with its fixed code;
- the wrong acquisition, the missing acquisition, the wrong source and a
  corrupted actual audio consumption each make the real owners refuse,
  without changing the head, the artifact bytes or the raw source lifetime;
- the visual use of the same acquisition is served from the cache with no
  new download and no lifetime extension, and the different source runs
  through the real acquisition, cache and visual owners with its own
  entry, its own proof and its own successful visual materialization.

NOT PROVED, and explicitly not claimed:

- the historical cause of the child-08 rows (no historical receipt, row,
  request or log was read by this batch);
- model availability, model accuracy or any inference quality;
- any human semantic quality of the produced content;
- any release, B-6, B-7, Stage C or V3 gate.

## Boundaries honoured

No real Cookie, Provider, user media, browser, network, child
authorization, review, sentinel, B-7 or Stage C action occurred. Only the
six declared boundaries were doubled. No receipt, mapping, pending proof,
cache binding, semantic head, binding or workspace document was authored by
the fixture; the only authored bytes are the synthetic media, the synthetic
subtitle/transcript text and the synthetic session values.

No product, contract, protocol, threshold, budget, control or old test was
edited. This batch modified only the two allowed new test files and added
this evidence directory. The digests of the exercised production inputs and
of every retained attempt are in `02-input-digests.json`.

## The next decision (Codex)

The discriminating fact is now OBSERVED rather than ranked: the primary
subtitle route cannot finalize the acquisition mapping proof, because that
route extracts no WAV of its acquisition, and the proof owner refuses to
finalize a receipt whose observed output carries an audio stream without a
complete WAV observation of the same acquisition. The question for Codex is
unchanged and is a contract question, not an implementation detail: is the
primary subtitle route supposed to produce a display binding at all, and if
so, which owner may produce that acquisition's mapping proof. This batch
changed nothing to make the target green. No production repair, no contract
change and no new child is proposed or performed here.
