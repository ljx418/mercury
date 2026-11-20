# Next Observation Credential Scope Proposal

Status: PROPOSED / NOT ACTIVE. Documentation lane only. No new live operation,
credential read, authorization child, operator edit or product permission.
This proposal does not alter the consumed observation or its credentialReads:1.
The measured physical read count of that operation remains UNKNOWN.

## Purpose And Sources, Not An Invented Read Counter

A future bounded noncandidate observation needs the same explicit Cookie input
for production prerequisite checking and the single owned browser session, and
the unchanged selected Provider credential through the existing product store
for authorized capability work. These are logical input/purpose authorities,
not a promise that a file or Vault is physically read exactly once.

The future scope must name the exact Cookie input in private authority only and
bind the effective preflight and child configuration to that same input. No
directory search, fallback to a different credential file, credential discovery,
Provider substitution or general credential export is permitted. Provider
selection and endpoint/model remain bound to the independently accepted lock.
Never put a credential value, mask, length, value digest or private input path in
public evidence. A path-reference digest is not a credential-value digest.

Standing user Stage B/C authorization permits necessary credential use, not
arbitrary additional sources or a fabricated physical-read measurement. Any
new source, new purpose or actual external expansion requires its own decision.

## Future Internal Scope And Evidence

Do not silently reinterpret the old field credentialReads. A future operator
contract must explicitly version its replacement and reject the old ambiguous
numeric budget rather than accepting it as physical-read enforcement.

For each source/purpose binding, distinguish:

- Expected private input reference and exact effective child/preflight binding.
- Configuration checked: true/false/unknown, with its actual owner.
- Logical use observed: true/false/unknown, with its actual receipt.
- Physical reads: an actual measured number only if an enforcement/measurement
  owner exists; otherwise null with a stable unknown reason, never zero or one
  copied from a budget or Cookie injection count.

No source-use success may be inferred from configuration alone. Unknown physical
reads are disclosed evidence limits, not evidence of a violation or leakage.
Other real hard limits (one source dispatch, no retries, exact request cap,
zero forbidden upload classes) retain their existing production owners and are
not relaxed by this distinction.

## Implementation And Activation Preconditions

This is a scope proposal, not an approved implementation expansion. Combine its
eventual bounded implementation with post-exit accounting maintenance only
after the current product lane is terminal, so there is one reviewed private
operator delta and one isolated qualification batch, not overlapping writers or
wrapper changes. Preserve old operator bytes and all consumed receipts.

Before activation, independently review the literal new private authority and
receipt schemas, effective input binding checks, safe unknown projection and
legacy ambiguous-budget rejection. Name the enforcement/evidence owner for
each retained numeric limit. Review exact allowed private files and the wrapper
hash-pair rebind separately; no generic path exemption or guard weakening.

No live dispatch follows automatically from offline qualification. It still
requires current product readiness, exact fresh run/authority/roots, explicit
machine activation under standing scope, independent live-scope review, and
closed cleanup/retention obligations. Original T2-positive capability stays open.
No candidate, six-source run, review/sentinel, B7 or Stage C is enabled here.

## Bounded Conceptual Review

McClintock submission01a1c1a3-b21c-7003-9758-73f815974fff: READY for proposal
direction only. No scope/security blocker identified in the source-purpose vs
physical-read distinction. Exact schemas, owners, effective checks and rejection
of the old ambiguous budget still require review before implementation/activation.
No tests or implementation were performed; current five findings and T2 remain.

## Literal Private Contract Draft

This section is still PROPOSED, not an activation. It narrows the next review to
the existing two private operator files, not a new product or credential owner.
The current product verification commands and wrappers must remain untouched.

Use `gc-b6b-single-source-binding-observation-authority/v2` and
`gc-b6b-single-source-binding-observation-receipt/v2`. The authority retains
exactly its current keys plus `credentialScope`. Remove `credentialReads` from
the exact `budget` key set; reject any authority containing that legacy key,
including an otherwise valid v2 authority. Do not accept v1 for a new operation.
All other existing authority identity, trusted-control, invocation, input-map,
grant and root checks remain unconditional. Include `credentialScope` in the
private receipt's `scopeDigest` input, not merely the outer authority digest.
Do not change the unchanged public-v1 projection or add private scope to it.

`credentialScope` has exactly these three keys:

```json
{
  "schemaVersion": "navia-observation-credential-scope/v1",
  "cookie": {
    "environmentName": "NAVIA_BILIBILI_COOKIE_FILE",
    "inputPath": "<exact user-authorized absolute path, private only>",
    "purposes": ["production-prerequisite", "owned-browser-session"]
  },
  "provider": {
    "source": "locked-product-store",
    "purposes": ["readiness-store-availability", "source-vision", "source-comprehension"]
  }
}
```

Each nested object has exactly the displayed keys and values, with only the
private Cookie inputPath supplied by the independently pinned authority. Arrays
have this exact order and no additional purpose. No raw key, Cookie content,
credential-store export, arbitrary store path or replacement Provider is accepted.
The existing candidate dependency and selected-metadata lock remain the Provider
identity authority; this scope does not invent a second Provider digest format.

### Effective Binding Without A New Product Hook

1. Before invocation claim or preparation, require the primary Cookie environment
   entry in authority.bindings to equal the scope's exact canonical absolute path.
   Reject a conflicting inherited primary or product-alias entry; if an alias is
   present it must name that same path. Do not silently strip a conflict. Refuse
   missing/relative/null-like paths and fallback-only configuration. Do not read
   the Cookie file in this check. Call the existing pure `resolveCookieFile()`
   owner on the merged environment and compare its resolved path unconditionally.
2. In the existing onPrepared hook, derive the planned candidate environment
   with the existing pure `candidateEnvironment()` owner and the same actual
   prepared/batch/run/root arguments used by runOfficialCandidateFlow. Check its
   effective Cookie input and the already-prepared Provider dependency identity.
   Retain the existing default production flow. This is a compositional
   preflight-configuration check, NOT observation of the spawned preflight's env.
   Review/test the real flow's preservation of these entries; do not invent an
   unavailable before-preflight hook, intercept secret I/O, or substitute the
   production preflight to claim live proof.
3. At the existing launchSequencer callback, compare the ACTUAL candidateEnv by
   the same resolver and authority before authorization/grant consumption. After
   the existing source-specific additions, compare the final child environment
   again before spawn. A mismatch is a stable private scope refusal. A failed
   preflight never reaches these checks and their receipt facts stay unknown.
4. Provider scope uses the existing prepared dependency verification and lock.
   No additional Vault read is introduced to prove configuration. The default
   preflight already calls the readiness Runtime's `/v1/vision/providers`; its
   VisionProviderStore.list() presentation calls secret_store.get() to report
   credential availability. This existing local purpose is explicitly in scope,
   separately from source vision/comprehension credential use by the media
   Runtime. Metadata copying alone is not a secret read, and the readiness
   availability check is not a Provider network probe. Missing or drifted
   dependency facts refuse as already defined, never trigger discovery. Neither
   source inspection nor this draft proves how many physical reads a historical
   operation actually performed.

The pure-environment reconstruction has no right to claim that preflight's
physical reads were measured. If review finds it cannot prove the configuration
preservation using the existing owners, report the precise missing seam before
any implementation; do not expand the two-file allowance on that assumption.

### Receipt Evidence, Not Counter Defaults

Add exactly one `credentialEvidence` object to the private receipt, with keys
`schemaVersion`, `configuration`, `physicalReads`, `physicalReadReason`:

```json
{
  "schemaVersion": "navia-observation-credential-evidence/v1",
  "configuration": {
    "mergedCookieBinding": "unknown",
    "plannedPreflightCookieBinding": "unknown",
    "actualDispatchCookieBinding": "unknown",
    "finalChildCookieBinding": "unknown",
    "lockedProviderBinding": "unknown"
  },
  "physicalReads": null,
  "physicalReadReason": "not_instrumented"
}
```

All objects have exact key sets. Each configuration value is exactly
`matched`, `refused`, or `unknown`, set only by its named comparison. Never
initialize unknown to matched after a generic successful flow. This draft adds
no logical-use assertion: existing independently bound product/preflight/source
receipts remain the only use evidence. It adds no physical I/O measurement;
physicalReads must remain null and physicalReadReason must remain the displayed
literal. Zero/one, Cookie-injection count, configured budget or successful
configuration cannot substitute for a measured read count.

### Unchanged Numeric Limits And Qualification Boundary

Retain all other budget fields and owners. In particular, runtimeInstances:1
keeps the previously reviewed MEDIA-only meaning; separately retain the at-most
one readiness Runtime, readiness closure before media dispatch and at-most-two
total starts from the existing live-readiness adjudication. This draft does not
newly certify their enforcement or silently broaden them. Before any new live
activation, review the current owners and actual evidence for every hard limit.

Add bounded private tests for v1/legacy-key refusal, exact scope keys/purposes,
missing and conflicting explicit inputs, actual final-child mismatch, digest
binding, and unknown receipt facts on early exit. Use synthetic credential paths
and injected existing boundary doubles; never read the user's file or Vault.
Reuse the real-flow composition qualification rather than adding another product
matrix. Combine with the separately reviewed two temporal process tests only
after F4/F5 terminate. Exact delta review, separately reviewed literal wrapper
hash-pair rebind, isolated qualification and fresh live-scope adjudication remain
mandatory. This document does not issue a child, invocation or live overlay.

### Literal Draft Review Record

McClintock01a1c215-1d19-7b03-ae26-731a3336fcea identified one Major:
the initial literal purpose list omitted the existing readiness-store credential
availability read and incorrectly called the media Runtime the only consumer.
Codex inspected production_preflight.mjs and VisionProviderStore._present(),
added that precise existing purpose and removed the exclusivity claim. The
reviewer otherwise found the pure planned-environment composition implementable
without a new product hook. Correction confirmation
01a1c216-c8f4-7da0-8998-00184fc9aa63 is READY: that single Major is closed and
no remaining concrete issue was identified in the literal draft. This is not
implementation approval, physical-read evidence or live activation.
