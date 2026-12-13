import fs from "node:fs";import path from "node:path";import crypto from "node:crypto";import net from "node:net";
import {spawn,execFileSync} from "node:child_process";
import {chromium} from "../../apps/chrome-extension/node_modules/playwright/index.mjs";
import {resolveBrowserLaunchPlan,launchOwnedBrowser} from "./lib/browser_launch.mjs";
import {createOwnedProcessTracker} from "./lib/process_ownership.mjs";
import {detectSecretHits} from "./lib/contracts.mjs";
import {detectAbsolutePaths} from "./lib/privacy.mjs";
import {projectWebpageFailure} from "./lib/preview_closeout.mjs";
const repo=process.cwd(),planFile=process.argv[2];
const plan=JSON.parse(fs.readFileSync(planFile)),root=plan.root;
const sha=p=>crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
const rootStat=fs.lstatSync(root);if(!rootStat.isDirectory()||rootStat.isSymbolicLink()||fs.realpathSync(root)!==root||rootStat.uid!==process.getuid()||(rootStat.mode&0o077)!==0)throw Error("web_owned_root_invalid");
const owner=JSON.parse(fs.readFileSync(root+"/owner.json"));
const selectedChat=JSON.parse(fs.readFileSync(root+"/chat-metadata.json"));
if(owner.runId!==plan.runId||owner.deleteByUtc!==plan.deleteByUtc||Date.now()>Date.parse(plan.latestStartAtUtc))throw Error("web_admission_identity");
for(const pin of plan.pins)if(sha(pin.file)!==pin.sha256)throw Error("web_source_drift");
if(sha(root+"/metadata/chat-providers.sqlite3")!==plan.metadataSha256||sha(root+"/chat-metadata.json")!==plan.metadataReceiptSha256)throw Error("web_metadata_drift");
const reviewFile=planFile.replace(".json","-review.json"),review=JSON.parse(fs.readFileSync(reviewFile));
if(review.independent!==true||review.result!=="READY_FOR_COORDINATOR_ACTIVATION"||review.planSha256!==sha(planFile))throw Error("web_review_missing");
const control=JSON.parse(fs.readFileSync("docs/active/project/design/v3-execution-control.json"));
if(control.nextClaudeCodeGate.status!=="bounded_webpage_operation"||control.currentWebpageOperation?.runId!==plan.runId||control.currentWebpageOperation.phase!=="authorized_unconsumed")throw Error("web_phase");
execFileSync("python3",["scripts/verify_v3_execution_control.py"],{stdio:"pipe"});
const free=await new Promise(r=>{const s=net.createServer();s.once("error",()=>r(false));s.listen(17861,"127.0.0.1",()=>s.close(()=>r(true)));});
if(!free)throw Error("web_runtime_port_occupied");
fs.writeFileSync(root+"/operation.started",JSON.stringify({runId:plan.runId,atUtc:new Date().toISOString(),operatorPid:process.pid})+"\n",{flag:"wx",mode:0o600});
const baseNames=["PATH","LANG","LC_ALL","WSL_INTEROP","WSL_DISTRO_NAME","DISPLAY","WAYLAND_DISPLAY","XDG_RUNTIME_DIR","DBUS_SESSION_BUS_ADDRESS","PULSE_SERVER"];
const networkNames=["HTTP_PROXY","HTTPS_PROXY","ALL_PROXY","NO_PROXY","http_proxy","https_proxy","all_proxy","no_proxy"];
const env=Object.fromEntries(baseNames.filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
Object.assign(env,{HOME:root+"/home",TMPDIR:root+"/tmp",XDG_CACHE_HOME:root+"/xdg-cache",XDG_CONFIG_HOME:root+"/xdg-config",XDG_DATA_HOME:root+"/xdg-data",PYTHONDONTWRITEBYTECODE:"1",NAVIA_DB_PATH:root+"/metadata/chat-providers.sqlite3",NAVIA_MEDIA_TASK_ROOT:root+"/tasks",NAVIA_MEDIA_ASR_TASK_ROOT:root+"/asr-tasks",NAVIA_MEDIA_DOWNLOAD_CACHE_ROOT:root+"/download-cache",NAVIA_ASR_ROOT:root+"/asr",NAVIA_BUNDLED_ASR_ROOT:root+"/asr",NAVIA_MEDIA_TOOL_ROOT:root+"/tools",NAVIA_BROWSER_EXECUTABLE:plan.browserExecutable});
process.env.HOME=env.HOME;process.env.TMPDIR=env.TMPDIR;
if(sha(plan.python)!==plan.pythonSha256||sha(plan.browserExecutable)!==plan.browserSha256)throw Error("web_executable_drift");
const tracker=createOwnedProcessTracker();tracker.track(process.pid,{label:"owned-webpage"});
let browser=null,context=null,runtime=null,runtimeTerminal=null,runtimeClosed=null,paidStopped=false,sends=0,ready=false,feedbackReady=false,reason=null,paidPermit=null,automaticDone=false,nativeCommandsIssued=0;
const stop=new AbortController(),deadline=setTimeout(()=>stop.abort(),Math.max(1,Date.parse(plan.sessionStopAtUtc)-Date.now()));
const rows=[],errors=[],streams=[],stopTimers=[];
const chatFacts=new Map();let chatRefusal=null;
const effect=promise=>new Promise((resolve,reject)=>{
 const aborted=()=>reject(Error("web_deadline"));
 if(stop.signal.aborted)aborted();else stop.signal.addEventListener("abort",aborted,{once:true});
 Promise.resolve(promise).then(resolve,reject).finally(()=>stop.signal.removeEventListener("abort",aborted));
});
const interrupted=()=>stop.abort();process.once("SIGTERM",interrupted);process.once("SIGINT",interrupted);
stop.signal.addEventListener("abort",()=>{
 stopTimers.push(setTimeout(()=>tracker.killOwnedLeaks(),8000));
 if(browser)void browser.close().catch(()=>{});
 if(runtime&&runtime.exitCode===null&&runtime.signalCode===null){runtime.kill("SIGTERM");stopTimers.push(setTimeout(()=>{if(runtime.exitCode===null&&runtime.signalCode===null)runtime.kill("SIGKILL")},8000));}
},{once:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const remaining=()=>{if(stop.signal.aborted||Date.now()>=Date.parse(plan.sessionStopAtUtc))throw Error("web_deadline");return Math.max(1,Math.min(30000,Date.parse(plan.sessionStopAtUtc)-Date.now()));};
const state={schemaVersion:"navia-webpage-core-state/v1",runId:plan.runId,phase:"starting",candidate:false,stagePass:false,rows,requestUpperBound:6,sessionStopAtUtc:plan.sessionStopAtUtc};
const persist=()=>fs.writeFileSync(root+"/private/web-state.json",JSON.stringify({...state,chatRequests:sends,paidStopped},null,2)+"\n",{mode:0o600});
const navigate=async(page,url,timeoutMs)=>{
 if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>30000)throw Error("web_navigation_budget_invalid");
 const end=Date.now()+timeoutMs;let timer;
 const documentUrl=value=>{const parsed=new URL(value);parsed.hash="";return parsed.href;};
 const work=async()=>{
  const response=await effect(page.goto(url,{waitUntil:"commit",timeout:timeoutMs}));
  const finalUrl=page.url(),identityMatched=response!==null&&documentUrl(response.url())===documentUrl(finalUrl);
  const fact={ready:false,httpStatus:response?.status()??null,documentReadyState:null,bodyTextPresent:false,identityMatched};
  if(!response?.ok()||!identityMatched)return fact;
  const left=end-Date.now();if(left<=0)throw Error("web_deadline");
  await effect(page.waitForFunction(()=>document.readyState!=="loading"&&Boolean(document.body?.innerText.trim()),null,{timeout:left}));
  const observed=await effect(page.evaluate(()=>({state:document.readyState,bodyTextPresent:Boolean(document.body?.innerText.trim()),url:location.href})));
  fact.documentReadyState=["interactive","complete"].includes(observed.state)?observed.state:null;
  fact.bodyTextPresent=observed.bodyTextPresent===true;
  fact.identityMatched=documentUrl(observed.url)===documentUrl(finalUrl)&&documentUrl(page.url())===documentUrl(finalUrl);
  fact.ready=fact.identityMatched&&fact.documentReadyState!==null&&fact.bodyTextPresent;
  return fact;
 };
 try{return await Promise.race([work(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("web_deadline")),Math.max(1,end-Date.now()));})]);}
 finally{clearTimeout(timer);}
};
const readChatFact=sequence=>{
 const refused=root+"/private/chat-observation-refusal.json";
 if(fs.existsSync(refused)){
  const bytes=fs.readFileSync(refused);if(bytes.length>4096)throw Error("web_chat_observation_invalid");
  const f=JSON.parse(bytes);
  if(f.runId!==plan.runId||f.schemaVersion!=="navia-web-chat-refusal/v1"||!Number.isSafeInteger(f.sequence)
   ||!["chat_stopped","chat_shape_invalid","chat_request_mismatch","chat_body_invalid","chat_permit_invalid"].includes(f.code)
   ||!Number.isSafeInteger(f.count)||f.count<1||f.count>32
   ||f.checks!==null&&(Object.keys(f.checks).sort().join(",")!=="contextMatched,profileMatched,selectionMatched"||Object.values(f.checks).some(x=>typeof x!=="boolean")))throw Error("web_chat_observation_invalid");
  chatRefusal={sequence:f.sequence,code:f.code,count:f.count,checks:f.checks};paidStopped=true;
 }
 const file=root+"/private/chat-observation-"+sequence+".json";
 if(!fs.existsSync(file))return chatRefusal?.sequence===sequence?{state:"failed",code:chatRefusal.code}:{state:"pending"};
 const bytes=fs.readFileSync(file);if(bytes.length>4096)throw Error("web_chat_observation_invalid");
 const f=JSON.parse(bytes);
 if(f.schemaVersion!=="navia-web-chat-observation/v2"||f.runId!==plan.runId||f.sequence!==sequence
  ||!["forwarded","finished"].includes(f.phase)||!Number.isSafeInteger(f.deltaCharacters)||f.deltaCharacters<0
  ||[f.done,f.error,f.fallback,f.invalidStream].some(x=>typeof x!=="boolean")
  ||!(f.deferredStatus===null||["deferred","unknown_attribution"].includes(f.deferredStatus))
  ||f.phase==="finished"&&typeof f.paidStopped!=="boolean"
  ||f.runtimeDiagnosticUnavailable!=null&&typeof f.runtimeDiagnosticUnavailable!=="boolean"
  ||f.errorCode!=null&&!["llm_provider_missing","provider_call_failed","provider_content_policy_rejected","provider_secret_unavailable","provider_secret_missing","llm_model_invalid","UNKNOWN"].includes(f.errorCode)
  ||f.httpStatus!==null&&(!Number.isInteger(f.httpStatus)||f.httpStatus<100||f.httpStatus>599))throw Error("web_chat_observation_invalid");
 sends=Math.max(sends,sequence);paidStopped ||=f.paidStopped===true||f.deferredStatus!==null;
 chatFacts.set(sequence,{sequence,phase:f.phase,httpStatus:f.httpStatus,done:f.done,error:f.error,
  fallback:f.fallback,deferredStatus:f.deferredStatus,deltaCharacters:f.deltaCharacters,invalidStream:f.invalidStream,paidStopped:f.paidStopped??null,errorCode:f.errorCode??null,runtimeDiagnosticUnavailable:f.runtimeDiagnosticUnavailable??null});
 // A local capability boundary is NEVER a model stream, and an unknown
 // attribution fails closed instead of claiming one.
 const state=f.phase!=="finished"?(f.paidStopped?"unknown":"pending")
  :f.deferredStatus==="deferred"?"local_deferred"
  :f.deferredStatus==="unknown_attribution"?"failed"
  :f.paidStopped||f.httpStatus!==200||f.invalidStream||f.error?"failed"
  :f.fallback?"local_fallback":f.done&&f.deltaCharacters>0?"model_stream_complete":"unknown";
 return {state,deltaCharacters:f.deltaCharacters,httpStatus:f.httpStatus};
};
let logBytes=0;
// The ordinary-webpage source return verification.
//
// The Mindmap source-card count is NOT a substitute for it: a card count
// proves that a Mindmap artifact exists, never that the browser returned to
// the page THIS session was bound to.
//
// The bound source comes from the Runtime session (the page bound to this
// session). It is never taken from a model answer.
//
// The verification confirms the ACTUAL browser tab and URL identity on its
// own. The tab facts, the window facts and the DOM of the EXACT document
// of the reported tab are read in ONE observation, and the document
// identity is read inside the same callback as the DOM, so a document that
// navigated after the tab facts can never be spliced into a returned proof.
// The DOM is read by the existing per-tab read-only Chrome scripting owner.
// No marker is injected and no page is rewritten.
//
// The window proof is a MODE and never a claim that a window was focused
// when the browser did not report one: observed_focused, single_window_-
// fallback, rejected or unknown. An unknown focus is not eligible.
//
// Every observation is bounded by the existing abort AND by the same
// absolute deadline as the rest of the run, so a single hanging await can
// neither hang the operator nor hide the terminal state.
const SOURCE_RETURN_OBSERVATION_LIMIT_MS=15000;

// A single observation is bounded by the abort and by the absolute
// deadline. The limit never exceeds the remaining absolute deadline.
const boundedAwait=async(effect,promise,limitMs)=>{
 let timer;
 try{
  return await effect(Promise.race([
   promise,
   new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("web_observation_timeout")),Math.max(1,limitMs));})
  ]));
 }finally{clearTimeout(timer);}
};

const verifyOrdinarySourceReturn=async(deps,boundUrl)=>{
 const {command,worker,bounded}=deps;
 const normalize=value=>{try{const parsed=new URL(value);if(parsed.protocol!=="http:"&&parsed.protocol!=="https:")return null;parsed.hash="";return parsed.href;}catch{return null;}};
 const expected=normalize(boundUrl);
 const empty={status:"not_returned",reason:"source_not_bound",tabId:null,documentUrlMatched:false,tabActive:false,windowProof:"unknown",pageUnmodified:null};
 if(!expected)return empty;
 try{
  const outcome=await bounded(command({action:"return_to_source"}));
  const status=typeof outcome?.status==="string"?outcome.status:"failed_source_tab_unavailable";
  const reportedTabId=Number.isInteger(outcome?.tabId)?outcome.tabId:null;
  if(status!=="returned_to_existing_source_tab"&&status!=="reopened_bound_source_tab")return {...empty,reason:"source_return_refused",tabId:reportedTabId};
  if(reportedTabId===null)return {...empty,reason:"source_identity_unverified"};
  // ONE observation of the reported tab. The tab facts, the window facts and
  // the DOM of the EXACT document of that tab are read together, and the
  // document identity is read INSIDE the same callback as the DOM. A
  // document that navigated after the tab facts can therefore never be
  // spliced into a returned proof.
  const facts=await bounded(worker.evaluate(async tabId=>{
   let windows=[];try{windows=await chrome.windows.getAll({populate:false});}catch{}
   const tabs=await chrome.tabs.query({});
   const tab=tabs.find(t=>t.id===tabId)??null;
   let observedDocument=null;
   try{
    const results=await chrome.scripting.executeScript({target:{tabId},func:()=>({href:location.href,highlighted:document.querySelectorAll("[data-navia-jumpback-highlight='true']").length,marker:Boolean(document.getElementById("navia-jumpback-marker"))})});
    observedDocument=results[0]?.result??null;
   }catch{observedDocument=null;}
   return {windows:windows.map(w=>({id:w.id,focused:w.focused===true})),tab:tab?{id:tab.id,url:tab.url,active:tab.active,windowId:tab.windowId}:null,document:observedDocument};
  },reportedTabId));
  const windowList=Array.isArray(facts?.windows)?facts.windows:[];
  const reported=facts?.tab??null;
  const observedDocument=facts?.document??null;
  // The window proof is a MODE, never a claim that a window was focused
  // when the browser did not report one.
  const focusedWindows=windowList.filter(w=>w.focused===true);
  const focusedWindowId=focusedWindows.length===1?focusedWindows[0].id:null;
  let windowProof="unknown";
  if(focusedWindowId!==null)windowProof=(Boolean(reported)&&reported.windowId===focusedWindowId)?"observed_focused":"rejected";
  else if(windowList.length===1)windowProof=(Boolean(reported)&&reported.windowId===windowList[0].id)?"single_window_fallback":"rejected";
  const documentUrlMatched=Boolean(observedDocument)&&normalize(observedDocument.href)===expected;
  const tabActive=Boolean(reported)&&reported.active===true;
  const pageUnmodified=Boolean(observedDocument)&&typeof observedDocument.highlighted==="number"&&observedDocument.highlighted===0&&observedDocument.marker===false;
  const windowEligible=windowProof==="observed_focused"||windowProof==="single_window_fallback";
  const verified=documentUrlMatched&&tabActive&&pageUnmodified&&windowEligible;
  return {status:verified?"returned":"not_returned",reason:verified?"verified_source_return":"source_identity_unverified",tabId:reportedTabId,documentUrlMatched,tabActive,windowProof,pageUnmodified};
 }catch{
  return {status:"not_returned",reason:"source_return_observation_failed",tabId:null,documentUrlMatched:false,tabActive:false,windowProof:"unknown",pageUnmodified:null};
 }
};
try{
 const resolved=resolveBrowserLaunchPlan({environment:env,repositoryRoot:repo,chromium,profileDir:root+"/profile",extensionRoot:repo+"/apps/chrome-extension/chrome-mv3-unpacked",headless:false});
 if(!resolved.ok)throw Error("web_browser_plan_refused");
 resolved.plan.launchOptions.env=env;resolved.plan.launchOptions.viewport=null;
 browser=await effect(launchOwnedBrowser({plan:resolved.plan,signal:stop.signal}));context=browser.nativeContext;
 if(!context.serviceWorkers().length)await effect(context.waitForEvent("serviceworker",{timeout:remaining()}));
 const worker=context.serviceWorkers()[0];if(!worker)throw Error("web_extension_unavailable");
 const extensionId=new URL(worker.url()).host;
 env.NAVIA_LOCAL_FILES_EXTENSION_ID=extensionId;env.PYTHONPATH=repo+"/scripts/stage_b_b5_3:"+repo+"/services/local-runtime";env.NAVIA_WEB_PREVIEW_ROOT=root;
 const runtimeEnv={...env,...Object.fromEntries(networkNames.filter(k=>Object.hasOwn(process.env,k)).map(k=>[k,process.env[k]]))};
 runtime=spawn(plan.python,["-m","uvicorn","web_preview_runtime:create_app","--factory","--host","127.0.0.1","--port","17861"],{cwd:repo+"/services/local-runtime",env:runtimeEnv,stdio:["ignore","pipe","pipe"]});
 runtimeClosed=new Promise(r=>{runtime.once("error",()=>r({observed:true,exitCode:null,signal:null,spawnError:true}));runtime.once("close",(exitCode,signal)=>r({observed:true,exitCode,signal}));});
 for(const [input,name]of [[runtime.stdout,"stdout"],[runtime.stderr,"stderr"]]){
  const output=fs.createWriteStream(root+"/private/runtime."+name+".log",{flags:"wx",mode:0o600});streams.push(output);output.once("error",()=>{errors.push("runtime_log_write_failed");stop.abort();});
  input.on("data",b=>{logBytes+=b.length;if(logBytes<=8*1024*1024)output.write(b);else stop.abort();});
 }
 let healthy=false;const healthEnd=Date.now()+60000;
 while(Date.now()<healthEnd&&!healthy){remaining();if(runtime.exitCode!==null||runtime.signalCode!==null)throw Error("web_runtime_early_exit");try{healthy=(await fetch("http://127.0.0.1:17861/v1/health",{signal:AbortSignal.timeout(1000)})).ok;}catch{}if(!healthy)await sleep(300);}
 if(!healthy)throw Error("web_runtime_not_ready");
 const issued=await fetch("http://127.0.0.1:17861/v1/companion/sessions",{method:"POST",headers:{origin:"chrome-extension://"+extensionId},signal:AbortSignal.timeout(remaining())});
 const token=(await issued.json())?.data?.token;if(typeof token!=="string"||!token)throw Error("web_companion_refused");
 const headers={origin:"chrome-extension://"+extensionId,authorization:"Bearer "+token};
 const settingsResponse=await fetch("http://127.0.0.1:17861/v1/settings",{headers,signal:AbortSignal.timeout(remaining())});
 const settings=(await settingsResponse.json())?.data;
 const actual=settings?.settings??settings;
 if(actual?.coreProvider!=="llm_direct"||actual?.profiles?.agent?.enabled!==false||actual?.profiles?.chat?.toolPolicy?.mode!=="disabled")throw Error("web_configuration_changed");

 const refreshChatFacts=()=>{for(let n=1;n<=6;n++)readChatFact(n);};
 const allowChat=(sequence,permit)=>{
  const value={runId:plan.runId,sequence,sessionId:permit.sessionId,intent:permit.intent,message:permit.message};
  const tmp=root+"/private/chat-permit.tmp";fs.writeFileSync(tmp,JSON.stringify(value),{flag:"wx",mode:0o600});
  fs.renameSync(tmp,root+"/private/chat-permit.json");
 };
 const closeChatPermit=()=>fs.rmSync(root+"/private/chat-permit.json",{force:true});
 const command=async payload=>{remaining();const result=await effect(worker.evaluate(async x=>{const fn=globalThis.__naviaE2EExecuteSidePanelCommand;return typeof fn==="function"?fn(x):{ok:false,error:"bridge_unavailable"};},payload));if(result?.ok!==true)throw Error("web_bridge_refused");return payload.action==="snapshot"?(result.snapshot??result.result?.snapshot??result):(result.result??result);};
 const until=async predicate=>{const end=Date.now()+30000;while(Date.now()<end){const value=await command({action:"snapshot"});if(predicate(value))return value;await sleep(250);}throw Error("web_view_not_ready");};
 const pages=[];
 for(const [index,sample]of plan.samples.entries()){
  const page=await effect(context.newPage());pages.push(page);
  if(index===0){const session=await effect(context.newCDPSession(page));try{await effect((async()=>{const owned=await session.send("Browser.getWindowForTarget");await session.send("Browser.setWindowBounds",{windowId:owned.windowId,bounds:{windowState:"normal"}});await session.send("Browser.setWindowBounds",{windowId:owned.windowId,bounds:{left:0,top:0,width:1280,height:900}});})());state.nativeBoundsRequested=true;}catch{state.nativeBoundsRequested=false;}finally{await Promise.race([session.detach(),sleep(1000)]);}}
  remaining();const row={kind:sample.kind,url:sample.url,loaded:false,captured:false,submitted:false,summary:"not_exercised",question:"not_exercised",sourceJumpback:"not_exercised",sourceReturn:{status:"not_exercised",reason:"not_exercised",tabId:null,documentUrlMatched:false,tabActive:false,windowProof:"unknown",pageUnmodified:null},boundSourceUrl:null,isolation:false};
  row.nativeEntry={actionInvocations:null,nativeOpen:null,tabMatched:null,bridgeRoot:null};
  let attemptedPhase="unknown";
  rows.push(row);state.phase="page-"+sample.kind;persist();
  try{
   attemptedPhase="navigation";
   row.navigation=await navigate(page,sample.url,remaining());
   if(!row.navigation.ready)throw Error("web_navigation_refused");
   row.loaded=true;row.finalUrl=page.url();

   attemptedPhase="action_request";
   await effect(page.bringToFront());
   const target=await effect(worker.evaluate(async url=>{
    const matches=(await chrome.tabs.query({})).filter(t=>t.url===url);
    if(matches.length!==1||!Number.isInteger(matches[0].id))return null;
    const tabId=matches[0].id,options=await chrome.sidePanel.getOptions({tabId});
    const commands=(await chrome.commands.getAll()).filter(c=>c.name==="open-navia-sidepanel");
    return {tabId,count:globalThis.__naviaActionInvocationCount??0,prepared:options?.enabled===true&&options.path==="sidepanel.html?naviaE2ETabId="+tabId,bound:commands.length===1&&commands[0].shortcut==="Ctrl+Shift+Y"};
   },page.url()));
   if(!target?.prepared||!target.bound||target.count!==nativeCommandsIssued)throw Error("web_target_tab_missing");
   state.phase="awaiting-native-command";state.waitingIndex=index;persist();
   console.log(JSON.stringify({phase:state.phase,index,kind:sample.kind,title:await effect(page.title()),runId:plan.runId}));
   const ackFile=root+"/private/native-"+index+".json",ackEnd=Math.min(Date.now()+120000,Date.parse(plan.sessionStopAtUtc));
   while(!fs.existsSync(ackFile)&&Date.now()<ackEnd){remaining();await sleep(100);}
   if(!fs.existsSync(ackFile))throw Error("web_deadline");
   const ack=JSON.parse(fs.readFileSync(ackFile));
   if(ack.runId!==plan.runId||ack.index!==index||ack.action!=="native_command_sent")throw Error("web_target_tab_missing");
   nativeCommandsIssued++;
   attemptedPhase="native_panel";
   const panelEnd=Date.now()+remaining();let native=false;
   while(Date.now()<panelEnd){
    const x=await effect(worker.evaluate(()=>({fact:globalThis.__naviaE2ENativeSidePanelOpen??null,count:globalThis.__naviaActionInvocationCount??0})));
    const delta=x.count-target.count;row.nativeEntry.actionInvocations=Number.isSafeInteger(delta)&&delta>=0?delta:null;
    row.nativeEntry.nativeOpen=typeof x.fact?.ok==="boolean"?x.fact.ok:null;row.nativeEntry.tabMatched=Number.isInteger(x.fact?.tabId)?x.fact.tabId===target.tabId:null;
    if(delta===1&&x.fact?.ok===true&&x.fact.tabId===target.tabId){native=true;break;}
    if(delta>1||delta===1&&x.fact?.ok===false)break;await sleep(100);
   }
   if(!native)throw Error("web_native_panel_not_ready");
   attemptedPhase="panel_identity";
   let connected=false;const bridgeEnd=Date.now()+remaining();
   while(Date.now()<bridgeEnd){
    try{const identity=await command({action:"panel_identity"});row.nativeEntry.bridgeRoot=identity.hasNaviaRoot===true;
     row.nativeEntry.rootVisible=identity.naviaRootVisible===true;row.nativeEntry.identityTabMatched=new URL(identity.locationHref).searchParams.get("naviaE2ETabId")===String(target.tabId);
     row.nativeEntry.viewportWidth=Number.isInteger(identity.viewport?.width)?identity.viewport.width:null;
     if(row.nativeEntry.bridgeRoot&&row.nativeEntry.rootVisible&&row.nativeEntry.identityTabMatched){connected=true;break;}}
    catch{}await sleep(100);
   }
   if(!connected)throw Error("web_panel_bridge_missing");
   attemptedPhase="session_setup";
   await command({action:"check_runtime"});await command({action:"view",view:"chat"});const session=await command({action:"new_session"});row.sessionId=session.sessionId??null;
   attemptedPhase="capture";
   await command({action:"capture"});await until(s=>["capture_ready","captured","failed","unsupported"].includes(s.pageContextState));
   attemptedPhase="submit";
   await command({action:"submit"});const submitted=await until(s=>["captured","failed","unsupported"].includes(s.pageContextState));
   row.captured=["capture_ready","captured"].includes(submitted.pageContextState);row.submitted=submitted.pageContextState==="captured";row.pageContextState=submitted.pageContextState;
   row.isolation=typeof submitted.sessionId==="string"&&rows.slice(0,-1).every(x=>x.sessionId!==submitted.sessionId);
   row.sessionId=submitted.sessionId??row.sessionId;
   attemptedPhase="source_binding";
   if(row.submitted&&typeof row.sessionId==="string"){
    const stored=await fetch("http://127.0.0.1:17861/v1/sessions/"+encodeURIComponent(row.sessionId),{headers,signal:AbortSignal.timeout(remaining())});
    const data=(await stored.json())?.data,active=data?.activePage;
    row.activePageUrlMatched=active?.url===page.url();row.contentHashPresent=typeof active?.content_hash==="string"&&active.content_hash.length>0;
    row.boundSourceUrl=typeof active?.url==="string"?active.url:null;
    row.perceptionPresent=active?.perception!==null&&typeof active?.perception==="object";
    row.isolation=row.isolation&&row.activePageUrlMatched&&row.contentHashPresent;
    if(!row.isolation)row.submitted=false;
   }
   if(row.submitted&&sample.paid&&!paidStopped){
    for(const action of ["summarize","question"]){
     if(paidStopped)break;attemptedPhase=action==="summarize"?"summary":"question";const before=sends;
     paidPermit={sessionId:row.sessionId,intent:action==="summarize"?"summarize_page":"page_qa",message:action==="summarize"?"总结当前页面":sample.question};

     const sequence=before+1;allowChat(sequence,paidPermit);
     let fact={state:"unknown"};
     try{
      await command(action==="question"?{action,message:sample.question}:{action});
      const waitEnd=Date.now()+remaining();
      do{fact=readChatFact(sequence);if(fact.state!=="pending")break;await sleep(100);}while(Date.now()<waitEnd);
      if(fact.state==="pending")fact={state:"unknown"};
     }finally{paidPermit=null;closeChatPermit();}
     row[action==="summarize"?"summary":"question"]=fact.state;
     if(fact.state!=="model_stream_complete"){paidStopped=true;errors.push(fact.state==="local_deferred"?"chat_turn_deferred_locally":"chat_turn_failed_or_unknown");}
    }
   }
   attemptedPhase="source_jumpback";
   // Every observation of the source return is bounded by the existing abort
   // and by the same absolute deadline as the rest of the run.
   const bounded=promise=>boundedAwait(effect,promise,Math.min(remaining(),SOURCE_RETURN_OBSERVATION_LIMIT_MS));
   row.sourceReturn=await verifyOrdinarySourceReturn({command,worker,bounded},row.boundSourceUrl);

   attemptedPhase="screenshot";
   await effect(page.screenshot({path:root+"/private/page-"+index+".png",fullPage:false}));
  }catch(error){row.failureClass="page_flow_refused";row.failureObservation=projectWebpageFailure(attemptedPhase,error);if(["summary","question"].includes(attemptedPhase)||sends>0)paidStopped=true;if(["action_request","native_panel","panel_identity"].includes(attemptedPhase)){errors.push("native_entry_failed");persist();break;}}
  persist();
 }
 automaticDone=true;paidPermit=null;state.paidAllowanceClosed=true;
 refreshChatFacts();closeChatPermit();
 ready=rows.some(x=>x.submitted&&x.isolation&&x.summary==="model_stream_complete"&&x.question==="model_stream_complete"&&x.sourceReturn?.status==="returned");
 const feedbackCandidate=rows.some(x=>x.submitted&&x.isolation&&x.summary==="model_stream_complete"&&x.question==="model_stream_complete");
 feedbackReady=feedbackCandidate;
 state.phase=ready?"awaiting-human-webpage-partial":feedbackReady?"awaiting-human-summary-qa-partial":"webpage-not-ready";
 state.ready=ready;state.feedbackReady=feedbackReady;
 state.feedbackLimitations=["paid_allowance_closed","video_and_formal_stage_c_not_verified",...(ready?[]:["source_return_not_verified"])];persist();
 console.log(JSON.stringify({phase:state.phase,runId:plan.runId,ready,feedbackReady,rows:rows.map(({kind,loaded,submitted,summary,question,isolation})=>({kind,loaded,submitted,summary,question,isolation})),chatRequests:sends,sessionStopAtUtc:plan.sessionStopAtUtc}));
 if(feedbackReady)while(!stop.signal.aborted&&!fs.existsSync(root+"/private/end.json"))await sleep(500);
}catch(error){
 const own=["web_admission_identity","web_source_drift","web_metadata_drift","web_review_missing","web_runtime_port_occupied","web_executable_drift","web_browser_plan_refused","web_extension_unavailable","web_runtime_early_exit","web_runtime_not_ready","web_companion_refused","web_configuration_changed","web_bridge_refused","web_view_not_ready","web_deadline"];
 reason=own.includes(error?.message)?error.message:"web_operation_refused";state.phase="failed";state.failureFamily=["TypeError","ReferenceError","SyntaxError","TimeoutError"].includes(error?.name)?error.name:"other";persist();
}
finally{
 clearTimeout(deadline);paidPermit=null;automaticDone=true;
 try{fs.rmSync(root+"/private/chat-permit.json",{force:true});}catch{errors.push("chat_permit_cleanup_failed");reason="web_cleanup_incomplete";}
 let browserCleanup=false;
 if(browser)try{const closed=await Promise.race([browser.close(),sleep(8000).then(()=>null)]);browserCleanup=closed?.ok===true&&Array.isArray(closed.failures)&&closed.failures.length===0&&browser.cleanupFailure==null;}catch{}
 if(runtime){if(runtime.exitCode===null&&runtime.signalCode===null)runtime.kill("SIGTERM");runtimeTerminal=await Promise.race([runtimeClosed,sleep(8000).then(()=>null)]);if(!runtimeTerminal){runtime.kill("SIGKILL");runtimeTerminal=await Promise.race([runtimeClosed,sleep(8000).then(()=>null)]);}}
 for(const timer of stopTimers)clearTimeout(timer);for(const stream of streams)stream.end();await sleep(500);
 const sightings=tracker.leaks();const killed=tracker.killOwnedLeaks();if(killed.length)await sleep(500);const left=tracker.leaks();tracker.stop();
 try{for(const pin of plan.pins)if(sha(pin.file)!==pin.sha256){reason="web_source_drift";break;}}catch{reason="web_source_unavailable";}
 const cleanupGate=browserCleanup&&runtimeTerminal?.observed===true&&!runtimeTerminal.spawnError&&(Number.isInteger(runtimeTerminal.exitCode)||["SIGTERM","SIGKILL"].includes(runtimeTerminal.signal))&&left.length===0;
 const runtimeLogSignals={available:false,source:"run_level_original_logger",requestBinding:"not_proven",signals:[]};
 try{
  const file=root+"/private/chat-observation-runtime-signals.json";
  if(fs.existsSync(file)){
   const bytes=fs.readFileSync(file);if(bytes.length>8192)throw Error("runtime_signal_invalid");
   const f=JSON.parse(bytes),families=["ConnectError","ConnectTimeout","ReadTimeout","WriteTimeout","PoolTimeout","RemoteProtocolError","LocalProtocolError","ProxyError","SSLError","RuntimeError","ValueError","KeyError","UNKNOWN"];
   if(Object.keys(f).sort().join(",")!=="runId,schemaVersion,signals"||f.runId!==plan.runId||f.schemaVersion!=="navia-preview-runtime-log-signals/v1"||!Array.isArray(f.signals)||f.signals.length>6)throw Error("runtime_signal_invalid");
   for(const s of f.signals)if(!s||Object.keys(s).sort().join(",")!=="errorFamily,httpStatus"
    ||!(Number.isInteger(s.httpStatus)&&s.httpStatus>=100&&s.httpStatus<=599&&s.errorFamily===null||s.httpStatus===null&&families.includes(s.errorFamily)))throw Error("runtime_signal_invalid");
   runtimeLogSignals.available=true;runtimeLogSignals.signals=f.signals;
  }
 }catch{errors.push("runtime_log_signal_invalid");paidStopped=true;reason="web_runtime_diagnostic_invalid";}
 for(let n=1;n<=6;n++)try{readChatFact(n);}catch{paidStopped=true;reason="web_chat_observation_invalid";errors.push("web_chat_observation_invalid");}
 const webAcceptanceComplete=rows.length===plan.samples.length&&rows.every(x=>x.submitted&&x.isolation)&&rows.filter(x=>plan.samples.find(s=>s.kind===x.kind)?.paid).every(x=>x.summary==="model_stream_complete"&&x.question==="model_stream_complete"&&x.sourceReturn?.status==="returned");
 if(!webAcceptanceComplete)reason??="web_acceptance_incomplete";if(!cleanupGate)reason="web_cleanup_incomplete";
 const report={schemaVersion:"navia-webpage-core-terminal/v3",webAcceptanceComplete,cleanupGate,runId:plan.runId,candidate:false,stagePass:false,readyEver:ready,feedbackReadyEver:feedbackReady,feedbackLimitations:state.feedbackLimitations??[],reason,rows,chatStreamRequests:sends,chatObservations:[...chatFacts.values()],chatRefusal,runtimeLogSignals,providerHttpAttempts:"UNKNOWN",paidStopped,errors,runtimeTerminal,browserCleanup,ownedLeakSightings:sightings.length,stillAliveAtCloseout:left.length,cleanupPending:true,atUtc:new Date().toISOString()};
 const output=plan.publicTerminal,bytes=JSON.stringify(report,null,2)+"\n";
 let terminalWritten=false,removed=false,disposalWritten=false;
 try{if(detectSecretHits(bytes).length||detectAbsolutePaths(bytes).length)throw Error("web_projection_privacy");const fd=fs.openSync(output,"wx",0o600);try{fs.writeFileSync(fd,bytes);fs.fsyncSync(fd);terminalWritten=true;}finally{fs.closeSync(fd);}}
 catch{reason="web_terminal_write_failed";}
 finally{
  try{if(cleanupGate&&fs.realpathSync(root)===root&&fs.lstatSync(root).uid===process.getuid())fs.rmSync(root,{recursive:true});}catch{reason="web_cleanup_failed";}
  removed=!fs.existsSync(root);
  const disposal={runId:plan.runId,rootRef:crypto.createHash("sha256").update(root).digest("hex"),removed,terminalWritten,withinOriginalCap:Date.now()<Date.parse(plan.deleteByUtc),atUtc:new Date().toISOString()};
  try{fs.writeFileSync(output+".cleanup.json",JSON.stringify(disposal,null,2)+"\n",{mode:0o600,flag:"wx"});disposalWritten=true;}catch{reason="web_cleanup_receipt_failed";}
 }
 process.removeListener("SIGTERM",interrupted);process.removeListener("SIGINT",interrupted);console.log(JSON.stringify({phase:"terminal",removed,terminalWritten,disposalWritten,readyEver:ready}));process.exitCode=reason||left.length||!removed||!disposalWritten?1:0;
}
