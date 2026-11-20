# N2 Serial Qualified Process Executor

## Sole Scope: The ONE Requested Active Step

This extends103's delegated process-launch role to the already frozen remaining
P2-P5 commands from98/99/101/102. It does NOT activate all commands at once, permit
source edits, change input hashes or delegate qualification admission/custody.
Codex controller checks predecessor closure, activates one step, runs validators,
verifies pins/entry set and creates its one-use claim BEFORE sending the task.
Execute ONLY the step explicitly named by the current dispatch and control.
Do NOT choose another step, make a claim, advance a gate or retry any command.

Read this complete prompt/current AGENTS and only relevant current control fields
nextClaudeCodeGate.codexVerification (do not dump the historical whole control).
Require commandsEnabled/testsActivated true and source/tool/test writes false;
delegatedExecutorTask must name this file with its actual digest. Exact expected
input identities under the fixed private metadata02 root are:

| Step | Attempt | Input SHA256 | Predecessor |
| --- | --- | --- | --- |
|P2|n2-qual-affected-node-01|a62d7c60201c146b2e4dc533f7b27efb3b80862a60c5e573678567cd0674a20f|n2-qual-affected-python-01|
|P3|n2-qual-readiness-node-01|a61aca876805680860445664195bbea94c9e893e0649a926198768471ddee385|n2-qual-affected-node-01|
|P4|n2-qual-full-runtime-01|8b468d9e5cce87c044293d4dd1fde354f2516e5cca825bc10e3306b3e27452ec|n2-qual-readiness-node-01|
|P5|n2-qual-whole-stageb-01|4f630b96027ef6c3cd29cd20a60a10be1826f93cb9bacbc33f6fb5721852634c|n2-qual-full-runtime-01|

ROOT=/home/administrator/navia-private/b6-n2-qualification-20261113T032842Z-metadata02
WRAPPER=/home/administrator/navia-private/b6ae-c/wrappers/bd_run.mjs
WrapperSHA=39e33d894057e884293f843f23ee6e8fb92312aa9ff351480820dce42e80b692.
Read/hash only known input, claim, predecessor-cleanup JSON, task/control/wrapper
before the command. Require current input hash/argv/env/cwd/deadline/output match,
claim oneUse/inputSha256/candidate:false and output root ABSENT; predecessor
cleanup actual original0/wrapper0 and originalPidsAbsent/originalOwnedAbsent true.
Mismatch means report FAILURE without execution, no fix or substitute command.

## Exact Commands (Run Only The Dispatched Row)

P2/off/cwd ./600s:

```bash
/usr/bin/env -i PATH=/usr/bin:/bin LANG=C.UTF-8 LC_ALL=C.UTF-8 NAVIA_OPERATOR_STAGEB_MODE=off /usr/bin/node /home/administrator/navia-private/b6ae-c/wrappers/bd_run.mjs /home/administrator/navia-private/b6-n2-qualification-20261113T032842Z-metadata02/n2-qual-affected-node-01 . 600 -- node --test --test-concurrency=1 scripts/stage_b_b5_3/test/b6d_balance_diagnostic.node-test.mjs scripts/stage_b_b5_3/test/b6f_candidate_diagnostic.node-test.mjs scripts/stage_b_b5_3/test/runner_failure_evidence.node-test.mjs scripts/stage_b_b5_3/test/structured_failure_evidence.node-test.mjs
```

P3/readiness/cwd ./1200s:

```bash
/usr/bin/env -i PATH=/usr/bin:/bin LANG=C.UTF-8 LC_ALL=C.UTF-8 NAVIA_OPERATOR_STAGEB_MODE=readiness NAVIA_OPERATOR_ASR_SOURCE=/mnt/c/workspace/navia/.navia/asr NAVIA_OPERATOR_BROWSER_ROOT=/home/administrator/.cache/ms-playwright /usr/bin/node /home/administrator/navia-private/b6ae-c/wrappers/bd_run.mjs /home/administrator/navia-private/b6-n2-qualification-20261113T032842Z-metadata02/n2-qual-readiness-node-01 . 1200 -- node --test --test-concurrency=1 scripts/stage_b_b5_3/test/b6b_semantic_binding_diagnostic.node-test.mjs
```

P4/off/cwd services/local-runtime/7200s:

```bash
/usr/bin/env -i PATH=/usr/bin:/bin LANG=C.UTF-8 LC_ALL=C.UTF-8 NAVIA_OPERATOR_STAGEB_MODE=off /usr/bin/node /home/administrator/navia-private/b6ae-c/wrappers/bd_run.mjs /home/administrator/navia-private/b6-n2-qualification-20261113T032842Z-metadata02/n2-qual-full-runtime-01 services/local-runtime 7200 -- python -B -m pytest tests/ -q -r s -p no:cacheprovider
```

P5/readiness/cwd ./7200s:

```bash
/usr/bin/env -i PATH=/usr/bin:/bin LANG=C.UTF-8 LC_ALL=C.UTF-8 NAVIA_OPERATOR_STAGEB_MODE=readiness NAVIA_OPERATOR_ASR_SOURCE=/mnt/c/workspace/navia/.navia/asr NAVIA_OPERATOR_BROWSER_ROOT=/home/administrator/.cache/ms-playwright /usr/bin/node /home/administrator/navia-private/b6ae-c/wrappers/bd_run.mjs /home/administrator/navia-private/b6-n2-qualification-20261113T032842Z-metadata02/n2-qual-whole-stageb-01 . 7200 -- node scripts/stage_b_b5_3/test/run_offline_suite.mjs
```

## Execution, Completion And Stop

Use a sufficient tool wait/poll for THIS fixed original child only until actual
terminal exit. No fail-fast, narrowed selection, retries or second target test.
No source/test/doc/memory/control/input/claim/private-tool edits or helper files.
Only the unchanged qualified wrapper's owned guards/preparations/authored-native
fixtures and admitted owned loopback test endpoints may execute. Readiness asset
preparation is NOT model inference/browser launch. No real user media/Cookie/key/
Provider/model/native model/real download/external network/live/candidate/review.
No git operation. A genuine safety/ownership breach permits necessary safe stop,
not abandoning a process or erasing an adverse outcome.

Read only the fixed run.exit.json/run.log afterward; report original/wrapper
exit, phase/signal/timeout, actual counts/skips/warnings/failure nodeids, process
group and preparation cleanup facts. For P5 separately report isolated and main
counts. Skip reasons remain explicit, never capability passes; external canary
not run is NOT a pass. Preserve raw/default wrapper retention facts but actual
admitted Nov18T08:09:59.689Z cap/deletion receipt always governs.

Do NOT rename/delete the owned tree: main coordinator owns exact source-set/
archive/custody verification. Return worker_done then IDLE. Nonzero outcome is
FAILED, never a successful capture relabeled product success. No automatic next
step, no self-signed I1/B6/StageB/C/V3 PASS. ANY NEW ClaudeCode429 means immediate
escalation and no NEW dispatch/development/retry/model/key/session reroute; only
bounded monitoring and necessary finality of an already-started child may remain.
