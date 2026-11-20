# Negative Receipts

1. Missing authority: `B6_BROWSER_AUTHORITY_MISSING`.
2. Malformed, extra-key or digest-mutated authority:
   `B6_BROWSER_AUTHORITY_INVALID`.
3. Prepared Linux with effective Windows, or prepared Windows with effective
   Linux: `B6_BROWSER_AUTHORITY_DRIFTED`.
4. Cross-transport production preflight: non-zero exit, final receipt written,
   and dependency probe, metadata, Cookie, Runtime, fixture, Provider metadata,
   browser and authorization boundary counts all remain zero.
5. Linux transport with stale scratch environment: drift refusal rather than
   silently consuming the scratch.
6. Candidate lock without the authority, with an extra authority key or with
   an invalid authority identity: deterministic public publisher refusal.

The original missing-scratch reproduction is closed by its positive process
control: Linux authority, no scratch environment, both browser authority
checks green, no missing-scratch code and the next local prerequisite boundary
entered.
