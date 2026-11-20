# Required Product Policy Decision

Status: USER APPROVED; INDEPENDENT VERSIONED FREEZE REQUIRED BEFORE IMPLEMENTATION.
On 2026-11-08 the user explicitly stated:

> 批准 P1、P2，独立冻结后继续实现。

This approves the two narrow product/security revisions below, not a live
candidate, Provider probe or immediate implementation before freeze. Standing
V3 retry authorization remains valid. The earlier proposal and independent
review explain why this is a policy change rather than renewed retry permission.

## Recommended Narrow Amendment

Prepare and independently freeze one explicit versioned policy amendment with
both approved decisions below. Do not rewrite old PRD/registry/D1 bytes or
historical evidence as if this had always been the rule.

### P1: One Auxiliary Local ASR for Subtitle Source Verification

After a primary subtitle succeeds, allow at most one real, same-task,
same-acquisition local ASR consumption solely to satisfy the existing source
mapping qualification during visual materialization. Its text is discarded;
it never participates in route arbitration, replaces subtitles, changes subtitle
timestamps or counts toward a primary ASR-fallback acceptance slot. It uses the
existing verified model, single native lane, validation and resource ceilings.
No automatic installation, model fallback, cloud ASR or extra cloud permission.

Cost: a subtitle task may take longer and perform additional local inference.
This is a deliberate product-purpose amendment to the limited-fallback promise,
not something hidden behind a new internal function name. Do not repeat the
auxiliary attempt if it fails. Primary subtitle capability remains honest; no
eligible new display binding may be invented from a failed auxiliary operation.

Alternative: a distinct non-ASR PCM verification fact could reduce inference
cost, but requires a different versioned D1 qualification design and consumer
compatibility review. It is not a permitted shortcut under the current D1 and
is not the recommended immediate repair.

### P2: Separate Credential Access from Already-Handed-Off Local Processing

Allow already verified, task-owned local input to continue local processing
under its current task/source/consent authority after the credential-access
lease naturally expires. The handoff must occur while the applicable credential
authorization is valid, after the credential-dependent acquisition is complete,
transient cookiefile/credential copies have been released, and the local input
owner has verified the exact input and task/source/acquisition binding.

Before that handoff, existing expiry/refusal/cleanup rules remain: an expired
short lease cannot authorize acquisition or be renewed, silently reissued or
replaced with another credential path. A download that has not completed the
handoff is not silently grandfathered into this exception. Persistent portal
authorization and short leases remain distinct paths; no per-poll OS key or
Cookie reads and no fallback to persistent credentials to mask an expired path.

After handoff, natural credential expiry neither grants further credential
access nor invents a 60-second inference deadline. Only the already-authorized
local work continues within existing processing budgets and original source
expiry. Cancellation, consent/permission revocation, page closure, current
source change, resource deadline or raw-source expiry still stop work and
require exact owned cleanup. No extra raw copy or retention extension.

The exact handoff fact, crash state, revocation connection, policy-version and
compatibility binding must be specified and independently reviewed before code.
Existing long-running ASR behavior is not proof these semantics were previously
approved. This amendment does not retroactively validate historical runs.

## Invariants Not Offered for Relaxation

Six primary identities/order, reserve prohibition, no run-local retries, eight
Provider-request ceiling, quality thresholds, original WAV/PTS/sample proof,
actual ASR consumption meaning, zero forbidden uploads, source/consent binding,
cleanup failure dominance and independent/human gates remain unchanged.
No candidate, new child, Cookie read, actual model/Provider, review or sentinel
is enabled by approving preparation of this policy amendment.

## Next Owner and Permission Boundary

Codex owns the exact versioned policy and complete implementation packet;
a noncontributor independently reviews it before freeze. Then the original
ClaudeCode CLI may implement the one bound offline batch. No additional user
approval of these same two decisions is required. A genuinely broader change
would remain a separate decision. No known-failing candidate is rerun here.
