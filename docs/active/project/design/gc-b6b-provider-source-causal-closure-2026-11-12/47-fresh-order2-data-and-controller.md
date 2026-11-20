# Fresh Order2 DATA And Complete Controller Procedure

## Actual DATA (No Live Action)

Fresh operation/run gc-b6b-binding-observation-20261112T112526Z; private DATA root
/home/administrator/navia-private/b6-order2-causal-observation-20261112T112526Z.

- Authority e422240d379d6e8c8b94a686eef452e5f20a0613550ff040c6125b7fc3053719
- Inventory cff73c1ab46bbed871b3c242029d8d7f133a4391fedf706d48598d66c147b92a
- Custody 8ee85634fea11c76e1bc7d81c19cf30571e58de6b468093f9ce6d1da602faf8d

Exactly2138 current regular hashes and2 no-follow link facts, empty owned
private/evidence/stage roots,0700 directories/0600 DATA. All19 source pins also
independently rechecked after DATA creation. Existing private operator unchanged;
all7 tools,10 additional inputs, interpreters and pytest pins stable.
No target imports, preflight, Cookie/key contents, Provider metadata/database,
native/browser/network action, invocation or grant. Authority authorized/false
are proposed DATA values, NOT permission without trusted-control admission.
Only three initial DATA records exist in authority/. No normal grant is created.

Both reviewers concur46's finite controller compensation; operator's missing
status/synthetic value checks remain a documented limitation, not a general
validated property. Actual DATA AND this whole procedure still need independent
review. Standing USER scope is retained, not an old spent invocation revived.

## Execution Contract

The following ONE inline controller is not a new executable helper file. It
accepts only admit-only or execute. The former performs bounded filesystem/hash/
environment checks and never spawns/imports target code. The latter additionally
requires the separately activated live control and fresh scope authorization
receipt, repeats all predicates immediately before the fixed existing CLI and
writes one O_EXCL controller-attempt marker before spawn. Any preparation/spawn
failure spends that finite attempt; no automatic retry. The operator separately
owns its invocation, normal authorization/grant2, snapshot and cleanup.

For execute, create scope-authorization.json only after independent actual
DATA/procedure READY: existing standing USER scope, exact operation/run/normal
authorization IDs, source2/BVID, candidate:false, standingUserScope:true and
unchanged declared credential purposes. Pin its raw digest and Cookie PATH
reference (not Cookie contents) in currentAuthorization. Preserve old spent
authorization history. Require the visible_private_external_acceptance gate,
fresh unconsumed controller authorization and live overlay with exact reviewed
authority/inventory/operator hashes; machine noncandidate/review flags remain
false. No other child/source/reserve, aggregate, reviewer, B7 or Stage C.

The CLI sees the original inspected process environment, with no inherited
NAVIA entries or loader injection. The existing operator merges the frozen
authority.bindings, and its qualified final-child comparator remains authoritative.
Do not inject an offline/test/preload wrapper or another environment transform.
Media Runtime1 plus prerequisite Runtime1 are separate; shared adapter8-request
guard and sourceCompletion0 remain. Do not infer semantic success from exit0.

Use the SAME source below via Node stdin and exact argv:
node - admit-only, then ONLY after independent admission node - execute.
Do not modify source between inspection and use. This document/source digest is
bound in current control. Keep dispatch identities, pins and control state stable
through operator consumption; no opportunistic edits while it runs. All runtime
raw output goes to the new owned0600 controller log, not public evidence. Preserve
actual original exit/signal and finally adjudicate bound retained artifacts under34.
Transient snapshot/dependency/browser/runtime cleanup remains the existing owners'
duty; retained DATA/bundles remain diagnosis-only until original Nov18 deletion
cap with required receipt. No broad process kill or directory-prefix cleanup.

```javascript
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { spawn } = require("child_process");
const MODE = process.argv[2];
if (!["admit-only", "execute"].includes(MODE)) throw Error("CONTROLLER_MODE_REFUSED");
const REPO = "/mnt/c/workSpace/navia";
const CONTROL = REPO + "/docs/active/project/design/v3-execution-control.json";
const ROOT = "/home/administrator/navia-private/b6-order2-causal-observation-20261112T112526Z";
const AUTH = ROOT + "/authority/observation-authority.json";
const INVENTORY = ROOT + "/authority/input-inventory.json";
const CUSTODY = ROOT + "/authority/custody.json";
const OPERATOR = "/home/administrator/navia-private/b6-binding-observation-operator-20261109/observe_once.mjs";
const AUTH_SHA = "e422240d379d6e8c8b94a686eef452e5f20a0613550ff040c6125b7fc3053719";
const INVENTORY_SHA = "cff73c1ab46bbed871b3c242029d8d7f133a4391fedf706d48598d66c147b92a";
const CUSTODY_SHA = "8ee85634fea11c76e1bc7d81c19cf30571e58de6b468093f9ce6d1da602faf8d";
const OPERATOR_SHA = "58ac9fc00dd39969d492ed3e9d623f2a7f0b64e52b51b998ac16b3f44ff3c3d5";
const RUN = "gc-b6b-binding-observation-20261112T112526Z";
const AUTH_ID = "authorization-order2-causal-20261112T112526Z";
const BASELINE = "/home/administrator/navia-private/b6-causal-verification-20261112-codex28";
const hash = file => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const assert = (value, code) => { if (!value) throw Error(code); };
const json = file => JSON.parse(fs.readFileSync(file, "utf8"));
const canon = value => value === null || typeof value !== "object" ? JSON.stringify(value)
  : Array.isArray(value) ? "[" + value.map(canon).join(",") + "]"
  : "{" + Object.keys(value).sort().map(k => JSON.stringify(k) + ":" + canon(value[k])).join(",") + "}";
function privatePath(file, directory, mode) {
  for (let p = file;; p = path.dirname(p)) {
    const s = fs.lstatSync(p);
    assert(!s.isSymbolicLink(), "CONTROLLER_LINK_REFUSED");
    assert(s.uid === process.getuid() || s.uid === 0, "CONTROLLER_PARENT_OWNER_REFUSED");
    assert((s.mode & 0o022) === 0, "CONTROLLER_PARENT_MODE_REFUSED");
    if (path.dirname(p) === p) break;
  }
  const s = fs.lstatSync(file);
  assert(s.uid === process.getuid() && (s.mode & 0o777) === mode
    && (directory ? s.isDirectory() : s.isFile()), "CONTROLLER_PRIVATE_SHAPE_REFUSED");
}
function inspect() {
  const c = json(CONTROL), g = c.nextClaudeCodeGate;
  assert(g.implementationAllowed === false && g.productSourceChangesAllowed === false
    && g.privateToolImplementationAllowed === false && g.semanticReviewAllowed === false,
    "CONTROLLER_SCOPE_REFUSED");
  assert(c.temporaryImplementationTakeover?.active === true
    && c.temporaryImplementationTakeover?.revoked === false
    && c.temporaryImplementationTakeover?.quotaRestoredByUser === false,
    "CONTROLLER_TAKEOVER_REFUSED");
  assert(c.coordinate.stage === "Stage B", "CONTROLLER_STAGE_REFUSED");
  assert(hash(AUTH) === AUTH_SHA && hash(INVENTORY) === INVENTORY_SHA
    && hash(CUSTODY) === CUSTODY_SHA && hash(OPERATOR) === OPERATOR_SHA,
    "CONTROLLER_REVIEWED_BYTES_DRIFTED");
  const a = json(AUTH), inventory = json(INVENTORY), custody = json(CUSTODY);
  // Finite controller compensation46; NOT a general operator validation claim.
  assert(a.status === "authorized" && a.synthetic === false, "CONTROLLER_AUTHORITY_VALUES_REFUSED");
  assert(a.schemaVersion === "gc-b6b-single-source-binding-observation-authority/v2"
    && a.kind === "single-source-binding-observation" && a.repoRoot === REPO
    && a.operationId === RUN && a.runId === RUN && a.authorizationId === AUTH_ID
    && a.source.order === "2" && a.source.bvid === "BV1QcYx6VEAj"
    && a.displayMode === "v2" && a.canary === "order2-diagnostic",
    "CONTROLLER_IDENTITY_REFUSED");
  assert(canon(a.budget) === canon({chromeLaunches:1,runtimeInstances:1,synthesisInvocations:1,
    sourceCompletions:0,retries:0}), "CONTROLLER_BUDGET_REFUSED");
  const registry = REPO + "/docs/active/project/evidence/v3_media_companion/v3-completion/"
    + "gc-b5r-source-set-rebaseline-2026-10-24/02-stage-b-six-video-registry-v2.json";
  assert(hash(registry) === a.registrySha256
    && a.registrySha256 === "9c2da2f4c4c16fc94e1e0d7dfc9362ab1177d2db53f63d4af5a81a44795c9454",
    "CONTROLLER_REGISTRY_DRIFTED");
  const body = {...a}; delete body.authoritySha256;
  assert(crypto.createHash("sha256").update(canon(body)).digest("hex") === a.authoritySha256,
    "CONTROLLER_SELF_CORRUPTION");
  assert(canon(inventory.files) === canon(a.inputs) && Object.keys(a.inputs).length === 2138,
    "CONTROLLER_INPUT_SET_REFUSED");
  assert(hash(BASELINE + "/static40/selected-source-inventory.json") === "7ee158dba0c547ce7db445d4d9cc0018be1ff32ae2b7a4cc9935d83789958f03", "CONTROLLER_BASELINE_INVENTORY_DRIFTED");
  const before = json(BASELINE + "/static40/selected-source-inventory.json");
  const regular = before.files.filter(r => r.kind !== "symlink");
  assert(canon(regular.map(r=>r.file).sort()) === canon(Object.keys(a.inputs).sort()),
    "CONTROLLER_INCOMPLETE_MAP");
  for (const row of regular) {
    const file = path.join(REPO,row.file), s = fs.lstatSync(file);
    assert(s.isFile() && !s.isSymbolicLink() && hash(file) === row.sha256
      && a.inputs[row.file] === row.sha256, "CONTROLLER_INPUT_DRIFTED");
  }
  const links = before.files.filter(r=>r.kind==="symlink");
  assert(canon(inventory.symlinkFacts) === canon(links.map(r=>({file:r.file,target:r.target}))),
    "CONTROLLER_LINK_FACTS_REFUSED");
  for (const row of links) assert(fs.lstatSync(path.join(REPO,row.file)).isSymbolicLink()
    && fs.readlinkSync(path.join(REPO,row.file)) === row.target, "CONTROLLER_LINK_DRIFTED");
  assert(hash(BASELINE + "/inputs-observation-qualification01.json") === "df26ea8fd52c7f4286aa90e4862aeaa59599a5cb5c6d1cb36bebad0a29c29e70", "CONTROLLER_QUALIFICATION_INPUTS_DRIFTED");
  const qualification = json(BASELINE + "/inputs-observation-qualification01.json");
  for (const row of qualification.sourceFiles) assert(hash(path.join(REPO,row.file)) === row.sha256,
    "CONTROLLER_SOURCE19_DRIFTED");
  for (const group of [custody.qualifiedSeven,custody.additionalPins,custody.executablePins,custody.pytestModulePins])
    for (const [file,digest] of Object.entries(group)) assert(hash(path.isAbsolute(file)?file:path.join(REPO,file))
      === digest, "CONTROLLER_PIN_DRIFTED");
  assert(hash(custody.browser.path) === custody.browser.sha256, "CONTROLLER_BROWSER_DRIFTED");
  assert(canon(Object.keys(process.env).filter(k=>k.startsWith("NAVIA_")).sort())
    === canon(custody.inheritedNaviaNames), "CONTROLLER_INHERITED_ENV_DRIFTED");
  for (const name of ["NODE_OPTIONS","NODE_PATH","PYTHONPATH","PYTHONHOME","PYTHONSTARTUP","LD_PRELOAD"])
    assert(!process.env[name], "CONTROLLER_INHERITED_LOADER_REFUSED");
  assert(canon(Object.keys(a.bindings).sort()) === canon(custody.declaredBindingNames),
    "CONTROLLER_BINDING_SET_REFUSED");
  const primary = a.bindings.NAVIA_BILIBILI_COOKIE_FILE;
  assert(primary === "/mnt/c/Users/Administrator/Desktop/myCk.txt"
    && a.bindings.NAVIA_V3_BILIBILI_COOKIE_FILE === primary
    && a.credentialScope.cookie.inputPath === primary, "CONTROLLER_COOKIE_DECLARATION_REFUSED");
  assert(a.retention.deadlineUtc === "2026-11-18T08:09:59.689Z"
    && Date.now() < Date.parse(a.retention.deadlineUtc), "CONTROLLER_RETENTION_REFUSED");
  const expectedRoots = {ownedRoot:ROOT,privateRoot:ROOT+"/private",
    evidenceRoot:ROOT+"/private/evidence",stageRoot:ROOT+"/private/stage"};
  assert(canon(a.roots) === canon(expectedRoots), "CONTROLLER_ROOTS_REFUSED");
  for (const root of Object.values(expectedRoots)) privatePath(root,true,0o700);
  privatePath(ROOT+"/authority",true,0o700);
  for (const file of [AUTH,INVENTORY,CUSTODY]) privatePath(file,false,0o600);
  assert(fs.readdirSync(a.roots.evidenceRoot).length === 0
    && fs.readdirSync(a.roots.stageRoot).length === 0
    && canon(fs.readdirSync(a.roots.privateRoot).sort()) === canon(["evidence","stage"]),
    "CONTROLLER_SPENT_OR_NONEMPTY_ROOT");
  assert(!fs.existsSync(ROOT+"/controller-attempt.json"), "CONTROLLER_ATTEMPT_SPENT");
  assert(!fs.existsSync(a.roots.privateRoot+"/invocation/"+RUN+".invoked"),
    "CONTROLLER_INVOCATION_SPENT");
  if (MODE === "admit-only") {
    assert(g.visibleActionAllowed === false && !Object.hasOwn(c,"bindingObservationDispatch")
      && g.dataPreparationAllowed === true, "CONTROLLER_PREPARATION_SCOPE_REFUSED");
  } else {
    const o = c.bindingObservationDispatch, auth = c.currentAuthorization;
    assert(g.visibleActionAllowed === true && g.kind === "visible_private_external_acceptance"
      && g.status === "authorized_awaiting_claudecode", "CONTROLLER_LIVE_GATE_REFUSED");
    assert(o?.status === "live_authorized" && o.authorityPath === AUTH && o.authoritySha256 === AUTH_SHA
      && o.inputInventoryPath === INVENTORY && o.inputInventorySha256 === INVENTORY_SHA
      && o.operatorSha256 === OPERATOR_SHA && o.operationId === RUN && o.runId === RUN
      && o.authorizationId === AUTH_ID && o.source.order === "2" && o.source.bvid === a.source.bvid
      && o.displayMode === "v2" && o.liveActionAllowed === true
      && o.reviewAllowed === false && o.candidateAllowed === false,
      "CONTROLLER_LIVE_OVERLAY_REFUSED");
    assert(auth.authorizationId === AUTH_ID && auth.consumed === false && auth.runId === null
      && auth.cookiePathReferenceSha256 === crypto.createHash("sha256").update(primary).digest("hex"),
      "CONTROLLER_SCOPE_AUTHORIZATION_SPENT");
    const receipt = ROOT+"/authority/scope-authorization.json";
    privatePath(receipt,false,0o600);
    assert(hash(receipt) === auth.privateReceiptSha256, "CONTROLLER_SCOPE_RECEIPT_DRIFTED");
    const grantScope=json(receipt);
    assert(grantScope.operationId === RUN && grantScope.runId === RUN
      && grantScope.authorizationId === AUTH_ID && grantScope.source.order === "2"
      && grantScope.source.bvid === a.source.bvid && grantScope.candidate === false
      && grantScope.standingUserScope === true, "CONTROLLER_SCOPE_RECEIPT_REFUSED");
  }
  return {a,c};
}
inspect();
if (MODE === "admit-only") {
  console.log(JSON.stringify({admissionOnly:true,statusAuthorized:true,syntheticFalse:true,
    regularFiles:2138,symlinks:2,source19Stable:true,invocationClaimed:false,externalActions:0}));
} else {
  // Repeat all finite predicates at the actual fixed-CLI boundary; no owner import, hook or preflight here.
  inspect();
  fs.writeFileSync(ROOT+"/controller-attempt.json",JSON.stringify({operationId:RUN,runId:RUN,
    beforeOperatorSpawn:true,atUtc:new Date().toISOString()})+"\n",{flag:"wx",mode:0o600});
  const log = fs.openSync(ROOT+"/controller-output.log","wx",0o600);
  const child = spawn(process.execPath,[OPERATOR],{cwd:REPO,env:process.env,stdio:["ignore",log,log]});
  const finish = (code,signal,errorCode=null) => {
    fs.closeSync(log);
    const result={operationId:RUN,operatorPid:child.pid??null,exitCode:code,signal,
      errorCode,finishedAtUtc:new Date().toISOString(),candidate:false,semanticReviewPerformed:false,stagePass:false};
    fs.writeFileSync(ROOT+"/controller-exit.json",JSON.stringify(result,null,2)+"\n",{flag:"wx",mode:0o600});
    console.log(JSON.stringify(result));
    process.exitCode=typeof code==="number"?code:1;
  };
  let settled=false;
  const settle=(code,signal,errorCode)=>{if(!settled){settled=true;finish(code,signal,errorCode);}};
  child.once("error",error=>settle(null,null,error.code??"SPAWN_REFUSED"));
  child.once("exit",(code,signal)=>settle(code,signal,null));
}
```
