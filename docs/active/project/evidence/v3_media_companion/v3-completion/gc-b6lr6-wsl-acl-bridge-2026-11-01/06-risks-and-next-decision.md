# GC-B6L-R6 Risks And Next Decision

Batch: `GC-B6L-R6 OFFLINE CORRECTIVE`
Date: 2026-11-01

## The risks that remain

| Risk | Why it remains | What bounds it |
|---|---|---|
| the bridge relies on the `WSLENV` semantics of the host | the sharing of a Linux variable with a Windows child is a host property | the owner declares the variable explicitly, the declaration is verified by the process cases, and the REAL-HOST canary proves the whole path on the actual host |
| the ACL flag representation differs between Windows versions | the host reports `ContainerInherit, ObjectInherit` or `ContainerInherit,ObjectInherit` for the same set | the representation is normalized at its owner and the SET is still compared exactly; the policy itself is unchanged |
| the real Windows ACL semantics are exercised only by the canary | the offline suite still doubles the Windows boundary for the other cases | the canary drives the production helpers without doubles, validates the exact facts and fails the checkpoint when the host cannot execute it |
| the canary touches the dedicated scratch base | it needs a real Windows-local directory | it creates EXACTLY ONE owned directory under the dedicated base, deletes only that directory and proves its absence; it never touches a user profile or a retained candidate root |
| the per-path ACL application costs one Windows call per target | the batch owns 22 owned paths | the application and the re-inspection are the SAME list, so they cannot drift; the cost is paid once per candidate |
| the production preflight now runs INSIDE the operator entrypoint | the preparation starts an isolated Runtime and reads the public metadata | the preflight is the SAME script that was already the production gate, it runs BEFORE the authorization is consumed and its receipt reports zero Chrome launches, zero Provider calls, zero downloads and zero media work |

## What is NOT claimed

* No candidate entrypoint was invoked by this batch and no visible run
  happened. No Chrome was launched, no Cookie was read, no Runtime was
  started, no Provider was called, no public metadata was requested, no media
  was downloaded, no real BVID was executed, no blind review was performed,
  no sentinel was produced and no authorization was created or consumed.
* The canary proves the ACL BRIDGE on the real host. It does not prove that a
  six-source candidate succeeds.

## The next decision

The next decision belongs to the Codex checkpoint. The candidate is ready for
it: the bridge owner, the declaration rule, the path-free PowerShell source,
the transactional rollback and the real-host canary are implemented and proven
offline, and the consolidated `855/855` gate is green.

The Stage B candidate authorization `authorization-stageb-20261101T042445Z`
remains UNCONSUMED and has no run id. After this corrective passes the Codex
review, ONE bounded post-corrective preparation entry may use the same
unconsumed one-shot grant; the authorization owner still permits only one
sequencer consumption.

B-6, B-7 and Stage C remain BLOCKED. No visible action is authorized by
this batch.
