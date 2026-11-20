# Fresh V5 Order2 Actual DATA And Controller

ACTUAL inert DATA, proposed controller; no invocation or live permission yet.
Independent71 accepted diagnostic capability and scoped unchanged-operator20
reuse, not a real-source result. Frozen70 and DATA scope72 govern this proposal.

## Actual DATA

Operation/run gc-b6b-binding-observation-20261112T171839Z; declared normal identity authorization-order2-causal-20261112T171839Z.
Owned root /home/administrator/navia-private/b6-order2-v5-observation-20261112T171839Z.

- Authority SHA256: a5ab807ee1bbb49656c45adc42cc7372fec42e29a7b108ab85af04e9a041f132
- Inventory SHA256: 727883c3b60310fa52788a935e5727d524fad14a7d4e8669d7723917eab6fc7f
- Custody SHA256: ffd9bf2e6d8c122c0a89b9932bba848b4e4a36be0fe417a1cbdb8902da6a1714

Exactly three initial0600 DATA files,0700 directories, empty private/evidence and
private/stage. Current2138 regular hashes+2 no-follow links, source21 and30 extra
pins match. No target import/preflight, Cookie/key/Provider-database contents,
native/browser/Runtime/network, claim, grant or live operation has occurred.

Custodyv2 is an explicit inert internal DATA amendment: current21/68 and final
P5 qualification bindings replace the old original19-unchanged assertion.
Authority/inventory/operator/product/public contracts stay unchanged.

## Complete Finite Procedure

This is46/47's same trusted-controller architecture with new identities and
current68/P5 bindings, plus explicit custodyv2/current I1 checks. No new recorder,
private executable, retry, credential probe or alternate entrypoint.

Both actual DATA and ALL controller source below need independent READY first.
Then run admit-only once (read/hash/environment inspection only). Require its
actual0 and current planning validation before any later action. No target
dispatch may follow any failed prerequisite in the same shell/controller sequence.

Only after both READY and successful actual admission may the current trusted
control create the fresh scope-authorization receipt under standing USER scope,
pin its raw digest and Cookie PATH reference, and activate the single source2
noncandidate overlay. Receipt must bind exact operation/run/normal identity,
source2/BVID, candidate:false and standingUserScope:true. Normal authorization/
grants are solely the existing operator's responsibility, not this DATA step.

The execute controller repeats every predicate immediately before the ONE fixed
operator CLI, writes an exclusive controller-attempt marker, captures actual
exit/signal and private0600 output. No opportunistic control/source/input edit
between activation and operator consumption. Preparation/spawn/early refusal
ends this finite attempt; no retry, reserve or expansion. Retain raw current v5
failure evidence because the compact projection omits it. Interpret natural
result under34, with missing causal facts UNKNOWN. Media Runtime1 plus normal
preflight Runtime1 are distinct; sourceCompletion0/shared8-request budget remain.
Own transient cleanup and original Nov18 cap/deletion receipts remain mandatory.

Use exact source via Node stdin and argv node - admit-only; later ONLY separately
admitted node - execute. No controller execution is claimed by publication here.

```javascript
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { spawn } = require("child_process");
const MODE = process.argv[2];
if (!["admit-only", "execute"].includes(MODE)) throw Error("CONTROLLER_MODE_REFUSED");
const REPO = "/mnt/c/workSpace/navia";
const CONTROL = REPO + "/docs/active/project/design/v3-execution-control.json";
const ROOT = "/home/administrator/navia-private/b6-order2-v5-observation-20261112T171839Z";
const AUTH = ROOT + "/authority/observation-authority.json";
const INVENTORY = ROOT + "/authority/input-inventory.json";
const CUSTODY = ROOT + "/authority/custody.json";
const OPERATOR = "/home/administrator/navia-private/b6-binding-observation-operator-20261109/observe_once.mjs";
const AUTH_SHA = "a5ab807ee1bbb49656c45adc42cc7372fec42e29a7b108ab85af04e9a041f132";
const INVENTORY_SHA = "727883c3b60310fa52788a935e5727d524fad14a7d4e8669d7723917eab6fc7f";
const CUSTODY_SHA = "ffd9bf2e6d8c122c0a89b9932bba848b4e4a36be0fe417a1cbdb8902da6a1714";
const OPERATOR_SHA = "58ac9fc00dd39969d492ed3e9d623f2a7f0b64e52b51b998ac16b3f44ff3c3d5";
const RUN = "gc-b6b-binding-observation-20261112T171839Z";
const AUTH_ID = "authorization-order2-causal-20261112T171839Z";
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
  assert(hash(BASELINE + "/static68/selected-source-inventory.json") === "a56b8ec460d0f80a8765fcbcd2b123663e20cef2c60a4f64419000f2cc2433ae", "CONTROLLER_BASELINE_INVENTORY_DRIFTED");
  const before = json(BASELINE + "/static68/selected-source-inventory.json");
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
  assert(hash(BASELINE + "/inputs-premux-product-whole-stageb-01.json") === "74e7f406d20fa6088facd46a5df51e9ffa10db8ccbb9e2296c9ebf98804af7db", "CONTROLLER_QUALIFICATION_INPUTS_DRIFTED");
  const qualification = json(BASELINE + "/inputs-premux-product-whole-stageb-01.json");
  const expectedSource = REPO + "/docs/active/project/design/gc-b6b-provider-source-causal-closure-2026-11-12/68-premux-product-count-corrected-static-return.json";
  assert(custody.schemaVersion === "navia-order2-data-custody/v2"
    && custody.operationId === RUN && custody.runId === RUN && custody.owner === "Codex"
    && custody.recordsOnly === true && custody.dataOnly === true
    && custody.retentionDeadlineUtc === "2026-11-18T08:09:59.689Z"
    && custody.deletionReceiptRequired === true && custody.regularFiles === 2138 && custody.symlinks === 2
    && custody.sourceManifest.path === expectedSource
    && custody.sourceManifest.sha256 === "fa1aef79fa8e691de9e171fa6c97b1a2e3442ef0c67e9971117d3267319475fb"
    && hash(expectedSource) === custody.sourceManifest.sha256
    && custody.qualifiedInputManifest.path === BASELINE + "/inputs-premux-product-whole-stageb-01.json"
    && custody.qualifiedInputManifest.sha256 === "74e7f406d20fa6088facd46a5df51e9ffa10db8ccbb9e2296c9ebf98804af7db"
    && custody.selectedInventory.path === BASELINE + "/static68/selected-source-inventory.json"
    && custody.selectedInventory.sha256 === "a56b8ec460d0f80a8765fcbcd2b123663e20cef2c60a4f64419000f2cc2433ae"
    && qualification.sourceManifest === "docs/active/project/design/gc-b6b-provider-source-causal-closure-2026-11-12/68-premux-product-count-corrected-static-return.json"
    && qualification.sourceManifestSha256 === custody.sourceManifest.sha256
    && qualification.sourceFiles.length === 21
    && canon(custody.sourceFiles) === canon(qualification.sourceFiles)
    && custody.invariants.current21BoundTo68 === true
    && custody.invariants.selected2140BoundTo68 === true,
    "CONTROLLER_CURRENT_CUSTODY_REFUSED");
  assert(c.lastPassedGate.id === "GC-B6B-PREMUX-DIAGNOSTIC-OFFLINE-I1"
    && c.lastPassedGate.evidence === "docs/active/project/design/gc-b6b-provider-source-causal-closure-2026-11-12/71-premux-diagnostic-independent-i1.md"
    && c.lastPassedGate.evidenceSha256 === "1f47fc0888efad0225230faf78286e89445567625514b7fff47df23cb4566882"
    && hash(REPO + "/" + c.lastPassedGate.evidence) === c.lastPassedGate.evidenceSha256,
    "CONTROLLER_ACTUAL_I1_REFUSED");

  for (const row of qualification.sourceFiles) assert(hash(path.join(REPO,row.file)) === row.sha256,
    "CONTROLLER_SOURCE21_DRIFTED");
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
    regularFiles:2138,symlinks:2,source21Stable:true,invocationClaimed:false,externalActions:0}));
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

