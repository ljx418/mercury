# Dedicated Test Operator: ONE COMPLETE Runtime

Read COMPLETE266/267/268/current control and265. You are a TEST EXECUTOR, NOT a product writer or acceptance reviewer. Current USER238 allows Codex continuation; original ClaudeCode stays idle. Do ONLY this Task, no helper/subagents/new agents. No source/test/doc/memory/control/stage/plan/input/claim/private-helper edits. Only the unchanged guard and exact DATA custody may write their owned outputs. No installs, model/key/session reroute, live media/Cookie/real Provider/browser/inference or other test commands.

Main will bind YOUR exact Task ID in codexVerification.operatorTaskId and create claim after five validators. If that admission/claim is missing, ASK once and end turn; do not poll/resend/create a claim or run. All THREE AFTER authority files must stay byte-identical throughout. Do not close flags yourself. No product/StageB/V3 PASS claim.

## 1. Exact Read-Only Prelaunch Check

Run this inline Node DATA checker with your ACTUAL Task ID as the sole program argument (replace ACTUAL_TASK_ID); no executable file/helper is created. Nonzero stops BEFORE launch; report failed, never silently repair input or retry.

```sh
node -e '
const fs=require('\''fs'\''),path=require('\''path'\''),cr=require('\''crypto'\''),b='\''docs/active/project/design/gc-b6b-provider-source-causal-closure-2026-11-12/'\'',root='\''/home/administrator/navia-private/b6-t107-v6-full-runtime-20261115T062436Z'\'',read=p=>JSON.parse(fs.readFileSync(p)),dig=x=>cr.createHash('\''sha256'\'').update(x).digest('\''hex'\''),hash=p=>dig(fs.readFileSync(p)),fail=m=>{throw Error(m);};
const control=read('\''docs/active/project/design/v3-execution-control.json'\''),g=control.nextClaudeCodeGate,v=g.codexVerification,receipt=read(b+'\''267-v6-full-runtime-data-receipt.json'\''),input=root+'\''/inputs-t107-v6-full-runtime-01.json'\'',x=read(input),before=read(x.authorityBeforeBaselinePath),inv=read(x.selectedInventoryPath),entry=read(x.sourceEntrySetPath),progress=read(b+'\''146-t107-design-progress.json'\''),nodes=progress.lifecycleReadinessReview212.architectureReadiness.proposedNodeids;
if(g.implementationAllowed||g.productSourceChangesAllowed||g.testFixtureChangesAllowed||!v.commandsEnabled||!v.testsActivated||!v.claimCreationAllowedOnce||v.targetLaunchesObserved!==0||v.deadlineSeconds!==7200||v.mode!=='\''off'\'')fail('\''gate flags'\'');
for(const row of receipt.files)if(hash(root+'\''/'\''+row.file)!==row.sha256)fail('\''DATA drift '\''+row.file);
if(v.inputManifest!==input||v.inputManifestSha256!==hash(input)||v.task!==g.entrypoint||v.taskSha256!==hash(v.task)||v.sourceSnapshot!==x.sourceManifest||x.sourceManifestSha256!==hash(x.sourceManifest))fail('\''authority/input binding'\'');
if(JSON.stringify(v.argv)!==JSON.stringify(x.argv)||JSON.stringify(x.argv)!==JSON.stringify(['\''python'\'','\''-B'\'','\''-m'\'','\''pytest'\'','\''tests/'\'','\''-q'\'','\''-r'\'','\''s'\'','\''-p'\'','\''no:cacheprovider'\''])||x.completeRuntimeDirectory!==true||x.fullGate!==true)fail('\''whole Runtime argv'\'');
if(x.cwdArgument!=='\''services/local-runtime'\''||x.mode!=='\''off'\''||x.deadlineSeconds!==7200||x.candidate!==false||x.historicalMirrorInputsAllowed!==false||x.memoryInputsAllowed!==false)fail('\''scope'\'');
for(const a of [x.sourceFiles,read(x.sourceManifest).protected])for(const row of a)if(hash(row.file)!==row.sha256)fail('\''source drift '\''+row.file);
for(const pins of [x.qualifiedTools,x.pytestModulePins,x.executablePins,x.additionalIntegrityPins,before.immutableValidatorPins])for(const[p,h]of Object.entries(pins))if(hash(p)!==h)fail('\''tool/pin drift '\''+p);
for(const[p,r]of Object.entries(x.requiredNativeAssets))if(hash(p)!==r.sha256)fail('\''native drift'\'');
if(fs.realpathSync(x.venvEntry)!==x.venvRealPath||hash(x.selectedInventoryPath)!==x.selectedInventorySha256||hash(x.sourceEntrySetPath)!==x.sourceEntrySetSha256||hash(x.authorityBeforeBaselinePath)!==x.authorityBeforeBaselineSha256)fail('\''inventory identity'\'');
for(const row of inv.files){const s=fs.lstatSync(row.file);if(row.kind==='\''symlink'\''){if(!s.isSymbolicLink()||fs.readlinkSync(row.file)!==row.target)fail('\''link drift'\'');}else if(!s.isFile()||s.isSymbolicLink()||hash(row.file)!==row.sha256)fail('\''typed drift '\''+row.file);}
const entries=[],excluded=new Set(entry.excludedGeneratedDirectoryNames);function walk(p){const s=fs.lstatSync(p);if(s.isSymbolicLink())entries.push({file:p,kind:'\''symlink'\''});else if(s.isDirectory()){entries.push({file:p,kind:'\''directory'\''});for(const n of fs.readdirSync(p).sort()){if(excluded.has(n))continue;const q=path.posix.join(p,n);if(q!==entry.excludedSeparatelyPinnedLeaf)walk(q);}}else if(s.isFile())entries.push({file:p,kind:'\''file'\''});else fail('\''unsupported source'\'');}for(const p of entry.recursiveRoots)walk(p);for(const p of entry.explicitSingletons)walk(p);const norm=a=>JSON.stringify(a.slice().sort((a,b)=>a.file<b.file?-1:a.file>b.file?1:0));if(entries.length!==2291||norm(entries)!==norm(entry.entries))fail('\''entry set drift'\'');

if(v.operatorTaskId!==process.argv[1])fail('\''wrong dispatched operator Task'\'');
if(!v.mainFiveValidatorsPassed||!v.claimCreationAllowedOnce||v.targetLaunchesObserved!==0)fail('\''main admission missing'\'');
if(fs.existsSync(v.outputRoot)||fs.readdirSync(root).length!==5)fail('\''output/root not fresh'\'');
const st=fs.lstatSync(v.claim);if(!st.isFile()||st.isSymbolicLink()||(st.mode&0o777)!==0o600)fail('\''claim identity'\'');
const c=read(v.claim);if(c.inputSha256!==hash(input)||c.outputRoot!==v.outputRoot||JSON.stringify(c.argv)!==JSON.stringify(x.argv)||c.deadlineSeconds!==7200||c.taskSha256!==hash(v.task))fail('\''claim binding'\'');
for(const[p,h]of Object.entries(c.authorityAfterPins))if(hash(p)!==h)fail('\''AFTER authority drift'\'');
console.log(JSON.stringify({operatorAdmissionVerified:true,entireRuntimeDirectory:true,sourceStable:true,targetStarted:false}));
' ACTUAL_TASK_ID
```

## 2. Launch ONCE, Await SAME Process

```sh
/usr/bin/env -i PATH=/usr/bin:/bin LANG=C.UTF-8 LC_ALL=C.UTF-8 NAVIA_OPERATOR_STAGEB_MODE=off /usr/bin/node /home/administrator/navia-private/b6ae-c/wrappers/bd_run.mjs /home/administrator/navia-private/b6-t107-v6-full-runtime-20261115T062436Z/t107-v6-full-runtime-01 services/local-runtime 7200 -- python -B -m pytest tests/ -q -r s -p no:cacheprovider
```

Use shell tool with yield; if it returns a session id await THAT SAME session with empty write/poll until terminal. Observation timeout is NOT process timeout or rerun permission. Never launch another command/test/split/selector/collection/native probe. Output may be quiet while raw run.log grows; bounded tail of THIS run.log for progress only is allowed. No historical logs as inputs. Expected duration about prior 80min, deadline7200. Do not report or end Task while this required exec still runs. Do NOT poll Orca inbox. On context compaction retain exact exec session and continue awaiting it.

## 3. Terminal And Exact Custody

After actual wrapper exit, bounded read of run.exit.json/raw log summary; verify actual THREE claim.authorityAfterPins against current bytes BEFORE any main closeout. Preserve actual original/wrapper codes, signal/timeout, total/pass/fail/skips/warnings. A nonzero is NEGATIVE, still finish safe custody. Do not change control. Use ONLY this approved DATA custodian inline Node code below: stream1MiB regular bytes, sparse cp-a no dereference, FIFO metadata only/no streams, exact four owned groups/PIDs and raw8, compare archive BEFORE removal. It writes exact archive and cleanup JSON in this owned root; no executable helper file. It accepts integer terminal0 or nonzero without relabeling and records actual codes. Unexpected shape -> original retained; STOP and report failed, no improvisational cleanup/extra search/prefix delete.

```sh
node -e '
const fs=require('\''fs'\''),path=require('\''path'\''),cr=require('\''crypto'\''),cp=require('\''child_process'\''),root='\''/home/administrator/navia-private/b6-t107-v6-full-runtime-20261115T062436Z'\'',attempt='\''t107-v6-full-runtime-01'\'',out=root+'\''/'\''+attempt,owned=out+'\''/owned'\'',archive=root+'\''/'\''+attempt+'\''-archive'\'',read=p=>JSON.parse(fs.readFileSync(p)),fail=m=>{throw Error(m);};
function hash(p){const h=cr.createHash('\''sha256'\''),fd=fs.openSync(p,'\''r'\''),buf=Buffer.allocUnsafe(1024*1024);try{let n;while((n=fs.readSync(fd,buf,0,buf.length,null))>0)h.update(buf.subarray(0,n));}finally{fs.closeSync(fd);}return h.digest('\''hex'\'');}
const x=read(root+'\''/inputs-'\''+attempt+'\''.json'\''),r=read(out+'\''/run.exit.json'\''),s=read(x.sourceManifest),claim=read(root+'\''/claim-'\''+attempt+'\''.json'\'');
if(!Number.isInteger(r.originalExitCode)||!Number.isInteger(r.wrapperExitCode)||r.phase!=='\''execute-settled'\''||!r.recordingDirectoryOwned||!r.processGroup.closed||!r.processGroup.provenEmpty||r.processGroup.cleanupFailure)fail('\''terminal/finality mismatch'\'');
for(const a of [s.sourceFiles,s.protected])for(const e of a)if(hash(e.file)!==e.sha256)fail('\''source drift '\''+e.file);
for(const pins of [x.qualifiedTools,x.pytestModulePins,x.executablePins,x.additionalIntegrityPins])for(const[p,h]of Object.entries(pins))if(hash(p)!==h)fail('\''pin drift '\''+p);
const inv=read(x.selectedInventoryPath);for(const e of inv.files){const st=fs.lstatSync(e.file);if(e.kind==='\''symlink'\''){if(!st.isSymbolicLink()||fs.readlinkSync(e.file)!==e.target)fail('\''typed link drift'\'');}else if(!st.isFile()||st.isSymbolicLink()||hash(e.file)!==e.sha256)fail('\''typed drift '\''+e.file);}
const es=read(x.sourceEntrySetPath),found=[],excluded=new Set(es.excludedGeneratedDirectoryNames);function srcwalk(p){const st=fs.lstatSync(p);if(st.isSymbolicLink())found.push({file:p,kind:'\''symlink'\''});else if(st.isDirectory()){found.push({file:p,kind:'\''directory'\''});for(const n of fs.readdirSync(p).sort()){if(excluded.has(n))continue;const q=path.posix.join(p,n);if(q!==es.excludedSeparatelyPinnedLeaf)srcwalk(q);}}else if(st.isFile())found.push({file:p,kind:'\''file'\''});else fail('\''source special'\'');}for(const p of es.recursiveRoots)srcwalk(p);for(const p of es.explicitSingletons)srcwalk(p);const norm=a=>JSON.stringify(a.slice().sort((a,b)=>a.file<b.file?-1:a.file>b.file?1:0));if(norm(found)!==norm(es.entries)||found.length!==2291)fail('\''path kind drift'\'');
const groups=[r.processGroup.pid,...r.preparationProcesses.map(p=>p.pid)];if(groups.some(p=>!Number.isInteger(p)||p<=1))fail('\''bad group'\'');for(const p of r.preparationProcesses)if(!p.cleanup?.provenEmpty||p.cleanup.members?.length||p.originalExitCode!==0)fail('\''prep finality'\'');
const members=[];for(const n of fs.readdirSync('\''/proc'\'')){if(!/^\d+$/.test(n))continue;let raw;try{raw=fs.readFileSync('\''/proc/'\''+n+'\''/stat'\'','\''utf8'\'');}catch(e){if(e.code==='\''ENOENT'\''||e.code==='\''ESRCH'\'')continue;throw e;}const a=raw.slice(raw.lastIndexOf('\'')'\'')+2).split('\'' '\''),pg=Number(a[2]);if(groups.includes(pg))members.push({pid:Number(n),pg});}if(members.length||groups.some(p=>fs.existsSync('\''/proc/'\''+p)))fail('\''owned groups/pids present'\'');
if(!fs.lstatSync(owned).isDirectory()||fs.lstatSync(owned).isSymbolicLink()||fs.existsSync(archive))fail('\''owned/archive identity'\'');
function inventory(base){const rows=[];function walk(rel){const p=rel?path.join(base,rel):base,st=fs.lstatSync(p),mode=st.mode&0o7777;if(st.isSymbolicLink())rows.push({file:rel,kind:'\''symlink'\'',mode,target:fs.readlinkSync(p)});else if(st.isDirectory()){rows.push({file:rel,kind:'\''directory'\'',mode});for(const n of fs.readdirSync(p).sort())walk(rel?rel+'\''/'\''+n:n);}else if(st.isFile())rows.push({file:rel,kind:'\''file'\'',mode,bytes:st.size,sha256:hash(p)});else if(st.isFIFO())rows.push({file:rel,kind:'\''fifo'\'',mode,streamCaptured:false});else fail('\''unsupported owned special '\''+rel);}walk('\'''\'');return rows;}
const original=inventory(owned),names=fs.readdirSync(out).filter(n=>n!=='\''owned'\'').sort();if(names.length!==8)fail('\''raw set'\'');const raw=names.map(name=>{const p=out+'\''/'\''+name,st=fs.lstatSync(p);if(!st.isFile()||st.isSymbolicLink())fail('\''raw kind'\'');return{name,sha256:hash(p),bytes:st.size};});
fs.mkdirSync(archive,{mode:0o700});fs.mkdirSync(archive+'\''/raw'\'',{mode:0o700});
const copied=cp.spawnSync('\''/bin/cp'\'',['\''-a'\'','\''--no-dereference'\'','\''--sparse=always'\'','\''--'\'',owned,archive+'\''/owned'\''],{encoding:'\''utf8'\''});if(copied.status!==0)fail('\''copy failure; original retained '\''+copied.stderr);
if(JSON.stringify(original)!==JSON.stringify(inventory(archive+'\''/owned'\'')))fail('\''archive differs; original retained'\'');
for(const v of raw){const p=archive+'\''/raw/'\''+v.name;fs.copyFileSync(out+'\''/'\''+v.name,p,fs.constants.COPYFILE_EXCL);fs.chmodSync(p,0o600);if(hash(p)!==v.sha256||hash(out+'\''/'\''+v.name)!==v.sha256)fail('\''raw mismatch; original retained'\'');}
const custody={schemaVersion:'\''navia-t107-exact-custody/v1'\'',attemptId:attempt,sourceOwnedRoot:owned,archiveRoot:archive,ownedEntries:original,rawFiles:raw,sourceFiles:26,typedEntries:2141,pathKindEntries:2291,archiveCompared:true,originalExit:r.originalExitCode,wrapperExit:r.wrapperExitCode,groups:groups.map(pid=>({pid,empty:true})),actualGroupMembers:members,retentionDeadlineUtc:x.retentionDeadlineUtc,wrapperRawDefaultDeadlineUtc:r.retentionDeadlineUtc,deletionReceiptRequired:true,candidateReuse:false,method:'\''Fixed1MiB regular-byte streaming hashes, cp-a sparse copy, symlinks not followed; FIFO stream not read if present.'\''};
fs.writeFileSync(archive+'\''/custody.json'\'',JSON.stringify(custody,null,2)+'\''\n'\'',{mode:0o600,flag:'\''wx'\''});
if(JSON.stringify(original)!==JSON.stringify(inventory(owned)))fail('\''original changed before removal'\'');
fs.rmSync(owned,{recursive:true,force:false});if(fs.existsSync(owned))fail('\''owned remains'\'');
for(const v of raw)if(hash(out+'\''/'\''+v.name)!==v.sha256)fail('\''raw modified after cleanup'\'');
const cleanup={schemaVersion:'\''navia-causal-witness-cleanup/v1'\'',atUtc:new Date().toISOString(),attemptId:attempt,entries:original.length,regularFiles:original.filter(x=>x.kind==='\''file'\'').length,symlinks:original.filter(x=>x.kind==='\''symlink'\'').length,fifoNodes:original.filter(x=>x.kind==='\''fifo'\'').length,fifoStreamsCaptured:false,rawFilesUnchanged:8,groupsClosed:4,originalPidsAbsent:true,originalOwnedAbsent:true,sourceFilesStable:26,selectedPathsStable:2141,sourceEntrySetStable:2291,qualifiedToolsStable:7,pytestModulePinsStable:2,executablePinsStable:2,actualOriginalExit:r.originalExitCode,actualWrapperExit:r.wrapperExitCode,retentionDeadlineUtc:x.retentionDeadlineUtc,wrapperRawDefaultDeadlineUtc:r.retentionDeadlineUtc,deletionReceiptRequired:true,candidateReuse:false,archiveRoot:archive,custodySha256:hash(archive+'\''/custody.json'\''),scope:'\''Exact FOUR owned groups/raw8/this attempt owned root only, not all host or historical mirrors'\''};
const receipt=root+'\''/'\''+attempt+'\''-cleanup.json'\'';fs.writeFileSync(receipt,JSON.stringify(cleanup,null,2)+'\''\n'\'',{mode:0o600,flag:'\''wx'\''});
console.log(JSON.stringify({cleanup,cleanupSha256:hash(receipt),claimSha256:hash(root+'\''/claim-'\''+attempt+'\''.json'\'')},null,2));
'
```

## 4. Return Once

Finish only after actual terminal AND custody (or a precisely described safe failure retaining originals). worker_done FINAL tool call, no memory afterward. Outcome succeeded ONLY if Runtime original0/wrapper0 AND custody closed; otherwise failed with explicit actual result, not hidden prose. Include exact raw log/run.exit/cleanup/custody/claim SHA, counts/skips/warnings/duration, owned groups/root removal and source26/typed2141/entry2291/tools stability. Report paths not contents. Main independently verifies these before Node/S5/I1. Do not run Node or dependent tests, modify source, self-accept or retry. Preserve all old negatives, old cause UNKNOWN, method residue obligations and originalNov18T08:09:59.689Z cap/deletion receipts; helper raw default seven days never extends it.
