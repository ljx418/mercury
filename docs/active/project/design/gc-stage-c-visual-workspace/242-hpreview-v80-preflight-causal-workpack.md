# V80 preflight: separate scope IPC from qualification-fact IPC

Coordinate: V3 / Stage C / H-PREVIEW / V80 offline causal diagnosis.
Only the [closed public V80 record](242-hpreview-v80-execution.md) is used.
Both starts are spent and no retry or product/harness write is registered
by this workpack.

## Observed and inferred

V80 published `prerequisites / preflight.unhandled`, child exit 1, parent
scope sent, child scope accepted and scope check passed. It did not publish
the qualification-fact handshake outcome or the last reached prerequisite.
Scope acceptance therefore does not prove that the separate IPC request for
safe qualification facts was served. This request occurs before public
metadata; a refusal rejects out of the prerequisites body and the catch
projects the generic code. A later throw can also reach the same catch.
The actual V80 exception is still unknown, and no Cookie validity, site
failure or Provider fault can be attributed to V80.

The production sender calls its admission predicate twice per facts request.
For ordinal 16 that predicate separately reads full standing authority for
recipient binding and for the current durable debit. Three read-only samples
of the authority-plus-debit path on the closed V80 public inputs and durable
ledger took 1170, 1198, and 1580 ms. Four authority reads can therefore use
roughly the entire 5000 ms child receive budget, even before mount, control,
packet or recipient work. These are isolated measurements, not recovered
V80 timing. Failure is possible without any credentials or scope mismatch.

## Controlled reproduction

In a network namespace with only loopback, an in-memory adjustment to the
existing sealed preflight scope test varied only the synthetic facts or the
parent guard after the scope request. The actual production child, sender
and public diagnostic projection were unchanged. Final Node run: 5/5
(one parent test and four cases), exit 0. The positive selected exactly the
two loopback metadata responses. Wrong fact cardinality, post-scope guard
refusal, and two injected 2700 ms checks each produced the exact V80
public diagnostic: sole `preflight.unhandled`, prerequisites, child exit
1, scope sent/accepted/passed. All three stopped before a metadata request
or Cookie resolution and had zero browser and Runtime spawns. The prior
probe setup/assertion mistakes are not included in that count. There was
no real Cookie, public site, Provider, browser or candidate execution.

## Minimal correction and acceptance

1. Keep real-time revocation, immutable plan and build, recipient, and
   exact persisted debit checks. Share expensive evidence reads only
   within one synchronous guard invocation, never a single verdict.
   Assess the recipient at current time and validate the persisted debit
   at `claimedAt`, including exact debit readback. Keep both sender
   guard calls; scope acceptance cannot authorize the separate facts
   request. No cross-request caching, alternate authority or unfenced
   fallback. The physical input-read count, timers and budgets stay fixed.
2. Project only observed and allowlisted qualification-fact failures
   through existing `failedCheckIds`. Keep v1/v2 exact keys and the
   scope-handshake facts unchanged. Preserve observed sender refusal,
   malformed request/response, receiver disconnect and timeout separately,
   without inferring a sender failure from a receiver disconnect. Later
   unrelated exceptions still use `preflight.unhandled`. Never export a
   raw exception, path, input value, Cookie or identity.
3. Verify through the production sender and real sealed child with
   network isolated and loopback metadata substituted: accepted control;
   fact shape refusal; revocation after valid scope; deterministic slow
   admission crossing the receiver deadline; ordinary prerequisite
   exception after facts; and unchanged no-start/cleanup behavior.
   Assert exact stable outcome, known boundaries and absence of secrets.
   Measure the successful qualifying send on the actual source/ledger
   layout offline before considering a fresh real application.

Proposed owners: `scripts/stage_b_b5_3/lib/owned_session.mjs`,
`lib/candidate_flow.mjs`, `production_preflight.mjs`,
`bounded_human_preview_operation.mjs` and focused existing tests.
Freeze exact required paths and compatibility review before implementation.
No change is needed to C2, browser transport or model budgets for this
failure signature.

Independent noncontributor `01a25605-4486-7562-b83a-2992e818d989`
returned `OFFLINE_SCOPE_READY` for scope SHA-256
`7f24950a6de1d4eee2bdb2e3c41f3b3f16747fc662176b6af31f31dbc2e92689`;
all seven baseline pins matched. Scope review only, no write or real
execution activation.
