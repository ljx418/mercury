# Primary ASR Bootstrap Observation

Status: READ-ONLY STATIC OBSERVATION / NOT AN ACTIVE IMPLEMENTATION PACKET.
No dynamic user-path failure or historical candidate cause is established here.
Do not expand the active nine-file producer packet or enable a live action.

Lovelace submissions01a1c1db-b0b9-7223-844a-fc415ff00f58 and
01a1c1dd-f941-7cd1-840e-a30a79254681 inspected the existing owner sequence:

- MediaAcquisitionClient.start resolves, registers the processing owner and
  executes acquisition without an explicit outline-task creation call.
- Coordinator creation reserves source authority, not a media_tasks row.
- Primary ASR commits the real processing handoff before source consumption
  callback; its TaskStore foreign key requires the outline task row to exist.
- Ordinary sidepanel automatic materialization is reached after transcript
  projection succeeds. That materializer is an actual task-row creator, but the
  inspected path does not establish a creator before primary ASR handoff.
- The runner's concurrent POST outline and the fixture's precreated outline
  cannot prove the ordinary, unassisted primary-ASR entry sequence.

The foreign-key fence DISPROVES a direct assumption that a missing row simply
passes handoff and then silently loses the source callback. Subtitle acquisition
has a different sequence: it may succeed first, then materialization creates the
row before visual input. Neither path may be generalized into a universal warm-
cache failure or claimed as child10/order2 root cause without actual evidence.

## Future Coverage Placement

C0 planning must map this existing user-entry integration requirement to its
agreed preview prerequisites or the Manual Runtime/final integration workpack.
This note is not a new automatic B6 blocker or a demand to move all E3 duties
ahead of the deliberately early H-preview. A preview using an explicitly scoped
fresh official-product task must disclose that scope; it does not certify the
unassisted acquisition bootstrap.

Before final user-entry acceptance, identify the actual authoritative task-row
creator and prove a fresh primary-ASR flow without a runner POST or a fixture-
seeded outline. A bounded synthetic ordering test can compare actual handoff
before/after legitimate row creation, keeping the real store, FK and cleanup.
If handoff fails first, report that real failure; never bypass the fence to
manufacture a callback omission. No production repair is authorized by this note.
