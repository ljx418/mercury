# Worker Phase And Accounting

Status: GC-B6AE-C implementation note, not an independent I1 decision or a new
gate. Scope remains the original T19/COUNTERS-02 limits and existing failure
accounting duties. D1 changed versioned product/acceptance contracts; this note
does not refreeze or weaken those contracts.

## Authorities

- `display_representation/worker.py` observes native work and measured progress.
- `phase_watchdog.py` owns the bounded private phase representation, monotonic
  interval validation and phase-deadline calculation.
- `isolation.py` owns the existing child, polling, termination, reaping and
  scratch cleanup. A worker's successful return alone is not attestation.
- `task_store.py` owns durable operation state and private measurement
  completeness. `service.py` carries validated facts into that authority.
- The existing event journal remains the separate owner of accepted slots,
  charged chapter attempts and committed PNG-publication events.

## Deadline Composition

The worker publishes an identity-bound atomic checkpoint before entering an
opaque probe or chapter boundary. Completed intervals remain immutable. The
chapter start survives fallback/reopens, and probe intervals accumulate across
reopens; neither gives another allowance.

The parent uses the earliest applicable deadline:

```text
original operation deadline - existing cleanup reserve
active probe start + (original 10000ms - completed probe duration)
original active chapter start + original 30000ms
```

Its existing polling interval is at most 50ms, shortened to the earliest
deadline. It terminates outstanding owned work on expiry instead of waiting
for a blocked native call to return. Completed phases are checked too, so an
overrun between two observations cannot become success. Final reply counters
must match the finished checkpoint before the parent attests completeness.

The private record uses a fresh parent nonce and bounded, exact-key metadata.
Reads reject unsafe filesystem types, symlinks, multiple links, broad modes,
oversized data, malformed identities and regressing intervals/counters.
Missing data after observation cannot clear a deadline. Before media work has
entered, startup remains bounded by the original operation deadline.

Deadline enforcement initiates termination; it does not promise that an
uninterruptible kernel call or reaping finishes at the exact nanosecond.
Termination/cleanup failure stays terminal and the existing reserve is not
renewed. No new process owner, public endpoint, threshold or retry is added.

## Distinct Accounting Facts

Durable event counts are not estimates of physical decoder totals. A hard kill
does not make an already recorded slot or charged attempt unknown, and it does
not fabricate a publication event. A17 accounting-known therefore continues
to depend on the actual journal, not on worker physical-measurement completion.

The child carrier's `counters_complete` defaults to false. Only a validated
finished checkpoint/reply sets it true. Collection/cleanup exceptions preserve
the attestation or its absence. Latest confirmed read/frame measurements are
retained after termination, without inventing the lost final delta.

The private SQL `measurements_complete` column also defaults to zero, including
migrated or interrupted rows. Staging stores the merged counter body and its
attestation in one transaction. Failure persistence likewise stores body and
flag together; failure/lost response leaves abort's flag false. An already
merged body must not acquire the same decoder bytes again. Failure/recovery
must not infer completeness from cleanup or journal availability.
The SQL publication guard refuses incomplete measurements, and a purported
successful decoder outcome without attestation cannot publish. This private
field is excluded from the frozen public operation document. Public errors use
the existing enum and exact generic copy `Display operation unavailable.`

## Verification

The authored native-block fault children prove the parent deadline mechanism,
not namespace isolation or a claim that PyAV itself was deliberately hung.
Separate real-media namespace tests exercise the actual worker/helper mounts,
pixel output and matching final snapshot. Original cache tests separately
prove inherited inode-lock closure before deletion ACK; real service tests
prove revocation prevents a new head.

Relevant declarations are in `test_v3_b6ae_c_phase_watchdog.py`,
`test_v3_b6ae_c_input_probe_limits.py`, `test_v3_b6ae_c_source_deletion.py`,
`test_v3_b6ae_c_source_lifetime.py` and `test_v3_b6ae_c_lifecycle.py`.
Authored cases are not a PASS: retain original commands, exits, logs, JUnit and
bound source identities, then finish the original 75-duty/ENCODING crosswalk
and noncontributor I1. No visible candidate or later stage is authorized here.
