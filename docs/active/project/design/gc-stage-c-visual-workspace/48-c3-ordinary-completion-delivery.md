# C3 Ordinary Completion: The DeepSeek Confirmed Route (actual)

Task `task_f930a5d57186` / dispatch `ctx_ead249579dfd`. Authority: card 47,
coordinator 39, plan 35, report 45, baseline 46, environment 42, contract
unchanged. Method: the bound `apply_patch` launcher of 42, called directly.
No temporary source/patch/body/helper file, no agent memory write, no Git
mutation, no installation, no native/live/Provider/browser/media/Cookie
operation.

Scope: the SAME 24 paths. Exactly ONE of them changed in this completion:
`services/local-runtime/tests/test_v3_concept_graph.py`. Twenty-three are
byte identical to the baseline 46, so the scoped extension evidence of 45
(19 passed / direct 0 / typecheck 0) is REUSED BY HASH: the extension files
and the contract they depend on did not change, and the card does not require
their re-run.

Report 45 was NOT rewritten; its content stands and the mismatch of its
quoted hash is explained in §5.

## 1. The known ordinary gap, closed

Report 45 §7 item 1 named the missing ordinary proof: the DEEPSEEK confirmed
POST route was never driven end to end, and the reason given was the
module-wide provider selection of the fixture. That reason was a FIXTURE
composition problem, so it is closed inside the ordinary fixture.

ONE new independent scenario was added to the EXISTING
`services/local-runtime/tests/test_v3_concept_graph.py`:
`test_the_deepseek_confirmed_route_publishes_its_own_graph`.

The only other change in that file is the DOUBLED HTTP boundary: it now
answers the STRICT TOOL WIRE when the REAL adapter asks for it (the tool
name of the request is echoed, so the strict synthesis wire and the strict
C3 wire are both answered in their own form), and it records the method, the
URL and the RESPONSE BYTES of every exchange. The MiniMax chat wire is
unchanged: it is still answered with the ordinary JSON content.

Nothing was stubbed: the generic settings store, the DeepSeek adapter, the
comprehension service, the budget owner, the journal, the concept graph
owner, the capacity owner and the routes are all the REAL ones. Only the
SecretStore (the ordinary memory store with the read spy) and the HTTP
exchange are doubled.

### What the scenario drives

1. The generic settings owner CONFIGURES the DeepSeek provider through its
   public save API (`import_provider`), VERIFIES it through its public test
   status owner (`update_test_status` with the
   `deepseek_beta_strict_tool_v1` capability) and SELECTS it as the chat
   provider of the synthesis family through the public settings owner
   (`patch_settings` on the chat profile).
2. The REAL first synthesis of a fresh owned task runs through the REAL
   DeepSeek factory and pins the DeepSeek recipient in the lineage of the
   task.
3. The AUTHENTICATED discovery of that task runs with the SecretStore read
   spy armed and reports the DeepSeek recipient.
4. The EXPLICIT confirmed POST captures the coherent credential of the
   DeepSeek owner and the REAL strict beta tool wire leaves the machine.
5. The durable intent, the journal, the receipt validation, the publication
   and the authenticated read are asserted.
6. The CANONICAL REPLAY of the same confirmation is posted again.
7. The previous selection and the settings are RESTORED through the public
   settings owner and the restored composition is asserted.

### What the scenario asserts

- The exchange of the graph send: the method is `POST`, the URL is exactly
  `https://provider.deepseek.example.test/v1/beta/chat/completions`, the
  model is `deepseek-chat`, the tool is `submit_concept_graph` with
  `strict: true`, and the request carries NO `thinking` field.
- The pinned recipient of the lineage is the DeepSeek one: the provider id,
  the endpoint class `deepseek_strict_tool`, the structure mode
  `deepseek_beta_strict_tool_v1` and the model `deepseek-chat`.
- The DISCOVERY reads NO key: the spy counts zero `get`, zero `set` and zero
  `delete` across the authenticated discovery.
- EXACTLY ONE graph HTTP left the machine: the request list grew by exactly
  one across the confirmed POST.
- The SHARED sequence: the ledger count before the POST is the count the
  synthesis consumed, the receipt's `admittedSequence` and `taskAdmissions`
  are that count plus ONE, the ledger advanced by exactly ONE, and the
  durable intent carries the same admitted sequence, the same request
  digest, the same recipient digest and the operation id of that send.
- The digests are the digests of the ACTUAL exchange: the receipt's
  `requestSha256` is the digest of the sent bytes, its `responseSha256` is
  the digest of the received bytes and the two differ.
- The frozen receipt: `durableAdmissions` 1, `httpAttempts` 1,
  `finishReason` `completed` and `transportFinality` `closed`.
- The authenticated read of the published graph returns the two nodes.
- The CANONICAL REPLAY answers 200 with the SAME operation id and sends
  NOTHING again.
- The RESTORE: the chat provider of the settings is byte identical to the
  one before the case and the synthesis factory resolves the MiniMax
  provider again (`minimax_chat_completions` / `openai_chat_object`).

The refusal of a FOREIGN response form by the REAL adapter is NOT repeated
here: it is already asserted by the existing adapter oracle
`test_both_actual_adapters_keep_their_own_wire_and_strict_parse`, which is
reused unchanged.

## 2. The actual result and the REDs

The new scenario PASSED ON ITS FIRST EXECUTION. That is the truthful fact and
it is not a weak proof: the assertions are non-vacuous — a MiniMax wire has
no `tools` key at all (the assertion would raise), the MiniMax endpoint is
not `/beta/chat/completions` (the URL assertion is exact), a key reading
during the discovery would make the spy non-empty, an own allowance would
make the sequence 1 instead of the shared count plus one, and a replay that
scheduled a creator would grow the request list.

So the known gap was a COVERAGE gap of an implementation that was already
correct after the previous package: no ACTUAL owner defect was exposed by
this route and NO product source was changed for it. The REDs of the
package (the eight observed failures of the previous completion) are kept in
report 45 §1 and are not disturbed.

## 3. The actual commands and their direct exits

The bounded startup check under the bound interpreter of 42 (no
`sitecustomize`, none of the three guard authorities, no ambient
`PYTEST_ADDOPTS`/`PYTHONPATH`, every dependency importable at the resolved
version of 42): exit 0. The guard and conftest byte identities are UNCHANGED
(`tests/conftest.py` `11bb4da7234ead8cab70f38df9451656e0aa1e611b1b88349f1538f7ee519bd2`,
`tests/binding_acquisition_fixture.py`
`df23c245e866afdd2f7fd68bc1cf245e88820aef7d38360796b4a9466523e51a`).

The ONE merged two-file L1 run that binds the final Python source:

```
cd services/local-runtime
HOME=$ROOT/run-home XDG_CONFIG_HOME=$ROOT/run-home/.config \
XDG_CACHE_HOME=$ROOT/run-home/.cache XDG_DATA_HOME=$ROOT/run-home/.local/share \
PYTHONDONTWRITEBYTECODE=1 $ROOT/venv/bin/python -m pytest -q \
  tests/test_v3_concept_graph.py tests/test_v3_concept_graph_budget.py --maxfail=1
```

DIRECT exit **0** — 45 passed (30 in `test_v3_concept_graph.py`, 15 in
`test_v3_concept_graph_budget.py`), 1 warning (the starlette/httpx
deprecation of the environment's own versions).

The extension evidence is REUSED BY HASH and was NOT re-run: none of
`ComprehensionViews.tsx`, `MediaConceptGraphCore.test.tsx`,
`MediaConceptClientCore.test.ts`, `runtimeClient.ts`, `MediaWorkspaceShell.tsx`,
`MediaWorkspaceRouter.ts`, `evidenceReturn.ts` or `workspace/style.css` changed
(`ec64c87d701f8ab9b31f0054fc730ca27d618f84344741376d48e56b8bd32c72`,
`7b3cf27ec0db61f89d26aaefbef5549e6732ea9579d36a4555ed15eaedf5e2dd`,
`42b767ea6bac4e815c1130291d9ddab844db4b75382846adcc60dcc1a78849ba`,
`305ec9725cd7af44159c6252daface0f9b6ba91b1ed55865dc2db2cde9d62241`,
`23490ff18534fab40810f7080df87a7a9fb6eff8c531697047aa1cfd89e70770`,
`e2a992121ad6802b2f7f93555fa03e2fa9ea34b1d75353bbed791c9540135cc1`,
`725461089f11f737058b659a7ce4365e250c4deee4711dd78a214a0d455e32ac`,
`e243ff8d890c1ff9602bfd9b92617711c9e8f938fae6eab428afdd84071c2ea3`).
The scoped 19 passed / direct 0 and the typecheck 0 of report 45 therefore
stand against the same bytes.

## 4. The current source identities of the 24 paths

CHANGED since the baseline 46 (1):

| file | sha256 |
| --- | --- |
| services/local-runtime/tests/test_v3_concept_graph.py | b9cef6b4cb85509e725cd4675fa814299383673cf8c1d8a02397194e6e4d9599 |

UNCHANGED since the baseline 46 (23): `attempt_journal.py`
(`be29b2dbd2d563b9e2d980a09fd26ff9f1be5d423a9cc7296414500ca858113a`),
`synthesis.py` (`aff0e343a771e3dd37353067122f9fc94e60d3b2c8998732a57ae217f5921647`),
`service.py` (`ae86196a3b429f010771d918dca1c59268014785e6055e3acf00efed0e558f7d`),
`task_store.py` (`004914ccd6eea44948f973a82e590243e2cb7cc1d0303843089604dad66d04af`),
`product_materializer.py` (`cfd72e7cd029b902b109fff2a693400e8a8c8da2ab87162b3ce4911f3d98ebad`),
`app.py` (`afa2c47377031f38847bc062615c2ea27fc27e621aa6cbcaaf421d57ff0b473a`),
`provider_settings.py` (`2791b3dc4130c6ad8ebfc2c13d2894dafb0e3eb5dee9b336da926cc91c5eabfb`),
`vision/provider_settings.py` (`8cd20a15f63afc5668334c2633be3b017d8193a6f12fec642d3dc1c17f4a78ca`),
`storage.py` (`ccd0db3717e5b43749f66c44b9e141f7b8b7fe55ed98ac8ea92cef7619573665`),
`concept_graph.py` (`474ab37fda87b951ab7955c904137e32fad03f2c07321f877e59789e4014590b`),
`concept_graph_contracts.py` (`a06bcf3d92dd7901634aeab3d97071984a881ab57a9aae829d99476c6f538e10`),
`test_v3_concept_graph_budget.py` (`800966a8b5599f0038beaaed2d3fc1407ccaa83b1f547a01ffacac90283cae05`),
`test_v3_vision_provider_settings.py` (`d1ba26916613cc4e561c6a5b9ae2960cd4dbfa8acf20f9a5970b9c5d27706c65`),
`runtimeClient.ts` (`305ec9725cd7af44159c6252daface0f9b6ba91b1ed55865dc2db2cde9d62241`),
`ComprehensionViews.tsx` (`ec64c87d701f8ab9b31f0054fc730ca27d618f84344741376d48e56b8bd32c72`),
`MediaWorkspaceShell.tsx` (`23490ff18534fab40810f7080df87a7a9fb6eff8c531697047aa1cfd89e70770`),
`MediaWorkspaceRouter.ts` (`e2a992121ad6802b2f7f93555fa03e2fa9ea34b1d75353bbed791c9540135cc1`),
`evidenceReturn.ts` (`725461089f11f737058b659a7ce4365e250c4deee4711dd78a214a0d455e32ac`),
`workspace/style.css` (`e243ff8d890c1ff9602bfd9b92617711c9e8f938fae6eab428afdd84071c2ea3`),
`MediaConceptGraphCore.test.tsx` (`7b3cf27ec0db61f89d26aaefbef5549e6732ea9579d36a4555ed15eaedf5e2dd`),
`MediaConceptClientCore.test.ts` (`42b767ea6bac4e815c1130291d9ddab844db4b75382846adcc60dcc1a78849ba`),
`v3-test-policy.json` (`6c3f10f082ae703bdbfc1e4ab91e319ea593335602f889c3817f7e7348fa0900`),
`v3-test-inventory.json` (`2f6f14bcdf0b7959048852e338c3129d4c00b50fb6ea0903539a1bd8ab952774`).

## 5. The provenance of the report 45 hash mismatch

The ACTUAL ordering is known, and it is recorded here without touching 45.

1. Report 45 was created with one `apply_patch` Add File. Its sha256 right
   after that patch was
   `25833bedc330a0f9a5a78c9576470bee4422bad82bac0e0528308161cffe7a72`.
2. A LATER, separate `apply_patch` corrected ONE quoted hash INSIDE 45: the
   `runtimeClient.ts` line carried a mistyped digest. After that correction
   the file's sha256 became
   `d005f41fdb0eb3b2fcce99ae11682bdce65fc903100f6ab40907de1ce61f8c37` — the
   value the coordinator measured after the arrival.
3. The worker_done body quoted the value of step 1 and described it as
   "re-verified". That description was inaccurate: the value was not
   refreshed after the correction of step 2, even though the digest of the
   file was measured again immediately before the message was sent.

So the reported identity and the observed identity are both preserved: the
reported one is the pre-correction digest of 45, the observed one is the
post-correction digest of the SAME file. 45 was not rewritten to conceal
anything; the only content change was the factual fix of a quoted digest, and
the correction is recorded in this report. The 24 source hashes quoted in 45
DO match the current source (twenty-three unchanged and one changed by the
ordinary completion of this card, as §4 states).

## 6. Owned cleanup, liveness and the environment

- The new scenario owns nothing outside the roots of the UNCHANGED conftest:
  its task, its evidence and its provider row live under the conftest root,
  which the conftest removes with its own teardown.
- The previous provider selection and the settings are restored through the
  public settings owner inside a `finally`, and the restore is asserted; the
  MiniMax scenarios of the module keep passing (45 passed in the merged run).
- The isolated environment of 42 is CODEX owned and was neither installed
  into, upgraded, duplicated nor removed; the guard and the conftest are
  byte identical to 42.
- No user profile, product store, model, native keyring or credential was
  read or written. The SecretStore of the case is the ordinary memory store
  of the vision owner with the read spy. The HTTP exchange is doubled with
  `httpx.MockTransport` and no request reached a network.
- No Git mutation, no package change, no environment change, no L2
  reclassification, no mixed L2, no full Runtime/frontend/Stage B/relay run.

## 7. What remains

- The NATIVE credential store of both owners stays unproven (the L1 doubles
  the SecretStore); the native proof is a native/L2 obligation.
- The REAL Provider wire, the real timeout and the real error families stay
  L3; the L1 proves the adapter and route behaviour with the exchange
  doubled.
- The exhaustive L2 fault matrix, the platform matrix, the packaging checks
  and the complete Runtime/frontend/Stage B/relay gates stay due once after
  the package freeze, at PREVIEW-FULL.
- The legacy L2 fixture `tests/test_v3_b6ae_c_acquisition_lineage.py` still
  carries the future version `6` against `_SUPPORTED_SCHEMA_VERSION = 6`; it
  is outside the 24 paths and it stays untouched.
- The prior negatives are unchanged: the actual429 stop and its receipt, the
  repeated core NOT_READY of 32, the method deviations of the earlier
  segments (the temp patch staging, the temp helpers, the agent memory
  writes of `task_85d6382f01b0`, the earlier conftest bypass observation)
  as NONCOMPLIANT, and the `MediaWorkspaceShell` worker-start timeout as a
  negative.

The source and the tests HOLD after this return for ONE concentrated final
delta review. No Stage C / B6 / B7 / V3 / PREVIEW PASS is claimed, and no
automatic full, preview or live run follows.
