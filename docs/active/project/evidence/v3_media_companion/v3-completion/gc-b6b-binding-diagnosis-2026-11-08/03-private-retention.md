# Private Retention and Cleanup Receipt (GC-B6B binding diagnosis, 2026-11-08)

## Retained private artifacts

The ORIGINAL raw log, the original exit receipt and the two structural
case observations of the ONE official attempt are retained in the
operator's repository-external private root, under the attempt id
`bd-official-20261108T092401Z`. The absolute host path is private
execution metadata and is deliberately NOT published here.

| Artifact | Bytes | SHA-256 |
| --- | --- | --- |
| `bd.log` (the original pytest stdout/stderr) | 4270 | `245ade85e807ac3c328a769ff3725e78619ac174554c57549bad83a56518d5fe` |
| `bd.exit.json` (the original exit receipt) | 181 | `f5f4d24a0444b3d6ee2fbec221ad2bfc13534c26cfb51e55c0187fb5179a09a5` |
| `observations/case-asr-observations.json` | 2170 | `4bbae0d217245f88b833eef63f6facfd24be7d4e77dedf8312b493e4f96c2293` |
| `observations/case-subtitle-observations.json` | 2156 | `fbee1ddebc9697b0c133cbb62385b6edf8587fc8e592a54307192b104f811a52` |

The exit receipt carries the ORIGINAL exit code `1`, no signal, no
timeout and no forced kill. The wrapper's own exit is not the diagnosis
result; the original exit is.

Privacy probe of the retained private artifacts: no credential value, no
Cookie value, no Provider key and no media content is present. The log
contains the local interpreter path and the local repository path, which
are private execution metadata of the operator's own machine.

Retention owner: the batch operator (ClaudeCode). Retention deadline: the
end of the V3 completion or cancellation of this diagnosis. A deletion
receipt (path, digest, deletion time, absence proof) is required at that
deadline and is NOT yet issued.

## Exact owned cleanup, proved

The owned SYNTHETIC resources of this batch are the temporary roots the
child processes created. They were removed after the observations were
copied into the retained private root, and their absence was observed:

```text
the operator's temporary test root of this batch, run index 5   removed
the operator's temporary test root of this batch, run index 6   removed
the operator's temporary test root of this batch, run index 7   removed
the operator's temporary test root of this batch, current symlink   removed
the batch's ad-hoc owned scratch roots and helper scripts   removed
absence observed: no matching path remains
```

The five superseded private attempt roots of the SAME batch (the earlier
iterations of this diagnosis, whose logs are superseded by the official
attempt) were removed as well. The earlier phase's private roots, which
belong to other batches, were left untouched.

## Registered retention gap

The packet asks that EVERY original exit and every private log of the batch
be retained. That is NOT satisfied here, and the gap is registered instead
of being repaired:

- The retained private root holds ONE attempt: the official attempt
  `bd-official-20261108T092401Z`, with its original log and its original
  exit receipt.
- The five superseded iteration roots of the SAME batch were deleted
  during the owned cleanup, together with their logs AND their exit
  receipts. Their original exits are therefore NOT retained and are NOT
  reconstructed here: no exit value for those attempts is asserted in this
  package, and no historical receipt is regenerated.
- Consequently this package carries exactly ONE original exit receipt, for
  the official attempt (original exit code 1). The batch's iteration
  history is not evidenced, and the packet's "every original exit and
  private log" expectation is only met for the official attempt.

The deletion of those roots was an owned-cleanup decision of the batch
operator; it was not a capability loss, a retention failure of the harness,
or a redaction of a refusal. No content, credential or private user input
was in them.

No user media, no user Cookie, no Provider credential, no real download
and no real authorization existed in any of the removed roots: the whole
batch ran on an owned synthetic source with an authored synthetic
credential envelope and an in-memory synthetic secret backend.

## What was NOT done

No candidate, no review, no sentinel, no B-7, no Stage C, no child
authorization was created or consumed. No heavy suite was rerun. No
product, contract, protocol, threshold, budget, control or old test file
was edited.
