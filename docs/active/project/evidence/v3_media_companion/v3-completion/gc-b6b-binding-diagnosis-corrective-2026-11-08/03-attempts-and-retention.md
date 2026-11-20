# Attempts, Retention and Cleanup (GC-B6B binding diagnosis corrective, 2026-11-08)

## Every attempt of this corrective batch

Each attempt is retained separately with its OWN original exit, its own log
and its own exit receipt. Nothing of this batch was deleted.

| Attempt | Wrapper | Original exit | Log bytes | Log SHA-256 | What the attempt showed |
| --- | --- | --- | --- | --- | --- |
| `bd-corrective-20261108T093521Z` | revision 2 | 1 | 9055 | `13f3f64a380b1b4897d12c42220a642a5f04894f3a46cbd1f16ff061ffcca1ea` | the red target plus one stale test field name; the wrapper's log-drain defect (below) |
| `bd-corrective2-20261108T093648Z` | revision 3 | 1 | 4245 | `5910f949eba10f55c723bbaf6f96b65d11b36a2f8df0a6159447f0af25b69378` | the red target only, before the independent delta review |
| `bd-corrective3-20261108T093933Z` | revision 3 | 1 | 4245 | `fc12311cc58eea8cd5c67e12dbbb1c49bef38184f7097a2ab87c51fc0c8fec61` | the red target only, after the delta review: the final state of this batch |

The exit receipt digests of the three attempts are in
`02-input-digests.json`. The final attempt also retains the two structural
case observations (the ASR control and the primary subtitle target) with
their digests.

## The wrapper defect of revision 2, recorded and NOT repaired in place

The revision 2 wrapper attached both pipes to one log stream with the
default `end: true`, so the stream that reached EOF first closed the
shared log. The revision 2 attempt is RETAINED exactly as it ran; its
result and its defect are not deleted, not overwritten and not
reconstructed.

Revision 3 attaches BOTH pipes with `{end: false}`, closes the log
explicitly only after the child is closed and reaped, records a stable
`spawnError` and `logError`, and always clears the grace-kill timer. The
two revision 3 attempts record `spawnError: null` and `logError: null`.

The defect did not observably truncate the revision 2 log: the pytest
process captures the child's own output itself, so the wrapper's stderr
carried no separate content in any attempt. That is an observation of the
recorded logs, not a claim that the defect was harmless in general.

## The retained original diagnosis attempt, re-verified

The attempt of the ORIGINAL diagnosis batch is retained and its hashes were
re-verified in this batch:

```text
attempt     bd-official-20261108T092401Z
log         245ade85e807ac3c328a769ff3725e78619ac174554c57549bad83a56518d5fe  (4270 bytes)
receipt     f5f4d24a0444b3d6ee2fbec221ad2bfc13534c26cfb51e55c0187fb5179a09a5
exit        1
```

## Registered historical gap (irrecoverable)

The five early attempts of the ORIGINAL diagnosis batch were deleted during
that batch's owned cleanup, together with their logs AND their exit
receipts. Their original exits are therefore NOT retained and are NOT
reconstructed: no exit value for those attempts is asserted anywhere in
this package, and no historical receipt is regenerated. The packet's "every
original exit and private log" expectation remains unmet for those five
attempts of the original batch, and it is met for every attempt of THIS
batch.

The development child drives that preceded the first recorded attempt of
this batch ran outside the recording wrapper and left no retained log or
exit receipt. They are not packet attempts; they are superseded
development iterations and are registered here rather than presented as
retained history.

## Retention owner and deadline

Owner: the batch operator (ClaudeCode). Deadline: the end of the V3
completion or cancellation of this diagnosis. A deletion receipt (path,
digest, deletion time, absence proof) is required at that deadline and is
NOT yet issued.

## Exact owned cleanup, proved

The owned SYNTHETIC resources of this batch are the temporary roots the
child processes created and the ad-hoc development scratch. They were
removed after the observations were copied into the retained private root,
and their absence was observed:

```text
the operator's temporary test root of this batch, run index 0   removed
the operator's temporary test root of this batch, run index 1   removed
the operator's temporary test root of this batch, run index 2   removed
the operator's temporary test root of this batch, current symlink   removed
the batch's ad-hoc owned scratch roots and helper scripts   removed
absence observed: no matching path remains
```

No user media, no user Cookie, no Provider credential, no real download
and no real authorization existed in any of the removed roots: the whole
batch ran on owned synthetic sources with an authored synthetic credential
envelope and an in-memory synthetic secret backend.

## What was NOT done

No candidate, no review, no sentinel, no B-7, no Stage C and no child
authorization was created or consumed. No full Runtime or Stage B suite was
rerun. No Provider, model, Cookie, user media, browser or network action
occurred. No product, contract, protocol, threshold, budget, control, old
test or previously published evidence file was edited.
