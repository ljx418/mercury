# H-PREVIEW preflight handoff correction

One local correction package, no live authority and no change to any budget.
The confirmed defect is a Date passed to a preflight owner that accepts only
numeric milliseconds. Calling that owner with the same types and public v53
plan times refuses before the inert dispatch. This reproduces the boundary,
not the unobserved historical error. The v53 root is not accessed or deleted.

- Normalize once at the operator boundary. Validate strict UTC and ordering,
  preserve all existing cutoff values, and refuse before attempt on invalid time.
- A proven non-dispatch does not imply a started child, and missing proof does
  not permit deletion. Test both paths through the actual shared flow.
- Keep one small independent supervisor exit record with only closed phase,
  reason class and exit/custody facts. This record must survive controller loss
  and must not create or substitute for a product terminal. Reuse the bridge and
  the existing bridge tests; no additional broker or live fallback.
- Run one offline package check with the real bridge entrypoint under the closed
  gate and the same supervisor/operator ownership composition with inert fixture
  children. No real input, Runtime, browser, Provider, task, or grant consumed.
- Report actual product preview readiness separately. Do not broaden acceptance
  or ask the user to review individual source fixes.
