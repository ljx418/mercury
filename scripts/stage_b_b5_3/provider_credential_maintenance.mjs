
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawn, execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createOwnedProcessTracker } from "./lib/process_ownership.mjs";

export const MAINTENANCE_PROGRAM = String.raw`
import sys, os, json, sqlite3, hashlib, re
from pathlib import Path
from datetime import datetime, timezone
plan = json.loads(Path(sys.argv[1]).read_text())
op = plan["operation"]
root = Path(op["root"])
sys.path.insert(0, plan["runtimeRoot"])
from navia_runtime.modules.media_companion.vision.provider_settings import (
    VisionProviderStore, create_system_secret_store, VISION_PROVIDER_CATALOG,
    VisionProviderAdapterRegistry, MiniMaxChatVisionAdapter, VisionProviderError, SecretStoreError,
)
import httpx
pid = op["targetProviderId"]
def now(): return datetime.now(timezone.utc).isoformat().replace("+00:00","Z")
def fingerprint(row):
    return hashlib.sha256(json.dumps(dict(row),sort_keys=True,separators=(",",":")).encode()).hexdigest()
def tuple_of(row):
    return tuple(row[k] for k in ("id","adapter_kind","name","base_url","model","enabled","created_at"))
counts = {"get":0,"set":0,"delete":0}
facts = {"operationId":op["operationId"],"startedAtUtc":now(),"saved":False,"sameKeyReadback":None,
    "requestAttempts":0,"httpStatus":None,"productCapabilityPassed":False,"capabilityStatusPersisted":False,
    "providerEndpointModelSelectionUnchanged":None,"connectionsClosed":False,"credentialContentsRecorded":False,
    "cookieRead":False,"userMediaRead":False,"browserStarts":0,"retryCount":0,"failureClass":None,
    "persistentConfigurationIsNotTemporary":True}
store = None
src = None
clients = []
client_close_failures = []
class ObservedClient(httpx.Client):
    def close(self):
        try: return super().close()
        except Exception:
            client_close_failures.append("http_client_close")
            raise
    def __exit__(self, *args):
        try: return super().__exit__(*args)
        except Exception:
            client_close_failures.append("http_client_context_close")
            raise
key = None
provider = None
scope = None
original = None
try:
    src = sqlite3.connect("file:"+op["sourceDatabase"]+"?mode=ro",uri=True)
    src.row_factory = sqlite3.Row
    before = src.execute("SELECT * FROM vision_providers WHERE id=? AND enabled=1",(pid,)).fetchone()
    selected = src.execute("SELECT selected_provider_id FROM vision_provider_settings WHERE singleton=1").fetchone()
    assert before is not None and selected[0]==pid and fingerprint(before)==op["sourceMetadataSha256"]
    assert ":gen:" not in before["secret_ref"]
    original = dict(before)
    src.close()
    src = None
    spec = VISION_PROVIDER_CATALOG[pid]
    assert (before["adapter_kind"],before["base_url"]) == (spec["adapterKind"],spec["baseUrl"])
    assert before["model"] in spec["models"]
    underlying = create_system_secret_store()
    assert underlying.storage_kind == before["secret_storage"] == "windows_credential_vault"
    old = before["secret_ref"]
    class ScopedSecrets:
        storage_kind = underlying.storage_kind
        expected = None
        owned = set()
        def get(self, reference):
            assert reference==old or reference in self.owned
            counts["get"]+=1
            assert counts["get"]<=op["limits"]["credentialReads"]
            return underlying.get(reference)
        def set(self, reference, secret):
            assert reference!=old and re.fullmatch(re.escape(old)+r":gen:[a-f0-9]{32}",reference)
            assert self.expected is not None and secret==self.expected
            counts["set"]+=1
            assert counts["set"]<=1
            self.owned.add(reference)
            return underlying.set(reference,secret)
        def delete(self, reference):
            assert reference==old or reference in self.owned
            counts["delete"]+=1
            assert counts["delete"]<=2
            return underlying.delete(reference)
    scope = ScopedSecrets()
    store = VisionProviderStore(op["sourceDatabase"],scope)
    assert old == store._public_secret_ref(pid)
    current = store._conn.execute("SELECT * FROM vision_providers WHERE id=?",(pid,)).fetchone()
    assert fingerprint(current)==op["sourceMetadataSha256"]
    store._conn.execute("BEGIN")
    current = store._conn.execute("SELECT * FROM vision_providers WHERE id=?",(pid,)).fetchone()
    assert fingerprint(current)==op["sourceMetadataSha256"]
    expected_lifecycle = store._lifecycle_witness(pid)
    store._conn.commit()
    provider = store.get(pid,include_secret=True)
    key = provider["apiKey"]
    assert isinstance(key,str) and key and key.strip()==key
    scope.expected = key
    store.upsert(pid,{"apiKey":key,"model":before["model"],"name":before["name"]},
        expected_lifecycle=expected_lifecycle)
    saved = store._conn.execute("SELECT * FROM vision_providers WHERE id=?",(pid,)).fetchone()
    assert tuple_of(saved)==tuple_of(before) and saved["secret_ref"] in scope.owned
    facts["saved"]=True
    assert store.provider_credential_state(pid)=="verified"
    assert json.loads(saved["test_status_json"])["status"]=="untested"
    provider = store.credential_snapshot(pid)
    assert provider is not None and provider["apiKey"]==key
    facts["sameKeyReadback"]=True
    new_ref = saved["secret_ref"]
    expected_tuple = tuple_of(saved)
    endpoint = before["base_url"].rstrip("/")+"/chat/completions"
    def on_request(request):
        assert request.method=="POST" and str(request.url)==endpoint
        facts["requestAttempts"]+=1
        assert facts["requestAttempts"]<=op["limits"]["providerRequests"]
        marker=root/"request-used.json"
        with marker.open("x") as handle:
            os.chmod(marker,0o600)
            json.dump({"operationId":op["operationId"],"atUtc":now(),"kind":"product-generated-neutral-png"},handle)
    def on_response(response):
        facts["httpStatus"]=response.status_code
    def client_factory():
        client=ObservedClient(timeout=120.0,follow_redirects=False,trust_env=False,
            transport=httpx.HTTPTransport(retries=0),
            event_hooks={"request":[on_request],"response":[on_response]})
        clients.append(client)
        return client
    adapter=MiniMaxChatVisionAdapter(client_factory=client_factory,retry_delays=())
    result=VisionProviderAdapterRegistry(minimax=adapter).test(provider)
    assert result["status"]=="ok" and facts["requestAttempts"]==1
    facts["productCapabilityPassed"]=True
    # The network is complete before the short conditional metadata commit.
    with store._lock:
        store._conn.execute("BEGIN IMMEDIATE")
        row=store._conn.execute("SELECT * FROM vision_providers WHERE id=?",(pid,)).fetchone()
        assert row["secret_ref"]==new_ref and tuple_of(row)==expected_tuple
        assert store.selected_provider_id()==pid and store.provider_credential_state(pid)=="verified"
        store.update_test_status(pid,result)
    facts["capabilityStatusPersisted"]=True
    after=store._conn.execute("SELECT * FROM vision_providers WHERE id=?",(pid,)).fetchone()
    assert tuple_of(after)==tuple_of(before) and store.selected_provider_id()==pid
    assert store.verified_configuration(pid) is not None
    facts["providerEndpointModelSelectionUnchanged"]=True
except Exception as error:
    facts["failureClass"]="secret_store_refusal" if isinstance(error,SecretStoreError) else (
        "product_capability_refusal" if isinstance(error,VisionProviderError) else "configuration_invariant_refusal")
finally:
    cleanup_failures=[]
    if src is not None:
        try: src.close()
        except Exception: cleanup_failures.append("source_connection_close")
    for client in clients:
        try: client.close()
        except Exception: cleanup_failures.append("http_client_close")
    try: facts["connectionsClosed"]=None if client_close_failures else all(client.is_closed for client in clients)
    except Exception:
        facts["connectionsClosed"]=None
        cleanup_failures.append("http_client_state_unknown")
    facts["httpClientsCreated"]=len(clients)
    if store is not None:
        try:
            if store._conn.in_transaction: store._conn.rollback()
            row=store._conn.execute("SELECT * FROM vision_providers WHERE id=?",(pid,)).fetchone()
            facts["publishedOwnedGenerationPresent"]=bool(row and scope and row["secret_ref"] in scope.owned)
            facts["saved"]=facts["saved"] or facts["publishedOwnedGenerationPresent"]
            if row is not None and original is not None:
                facts["providerEndpointModelSelectionUnchanged"]=tuple_of(row)==tuple_of(original) and store.selected_provider_id()==pid
            facts["currentCredentialState"]=store.provider_credential_state(pid)
        except Exception:
            facts["currentCredentialState"]="unknown"
            cleanup_failures.append("configuration_final_observation")
        finally:
            try: store._conn.close()
            except Exception: cleanup_failures.append("configuration_connection_close")
    if scope is not None: scope.expected=None
    provider=None
    key=None
    facts["credentialCalls"]=counts
    cleanup_failures.extend(client_close_failures)
    facts["cleanupFailures"]=sorted(set(cleanup_failures))
    facts["finishedAtUtc"]=now()
    result_path=root/"result.json"
    with result_path.open("x") as handle:
        os.chmod(result_path,0o600)
        json.dump(facts,handle,sort_keys=True)
    print(json.dumps(facts,sort_keys=True))
sys.exit(0 if facts["capabilityStatusPersisted"] and facts["connectionsClosed"] and not facts["failureClass"] and not cleanup_failures else 1)
`;

const HERE = fileURLToPath(import.meta.url);
const REPO = path.resolve(path.dirname(HERE), "../..");
const CONTROL = path.join(REPO, "docs/active/project/design/v3-execution-control.json");
const sha = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const read = file => JSON.parse(fs.readFileSync(file));

export async function runCredentialMaintenance(planFile) {
  if (!path.isAbsolute(planFile)) throw new Error("an exact reviewed plan is required");
  const planBytes = fs.readFileSync(planFile), plan = JSON.parse(planBytes);
  const control = read(CONTROL), active = control.activeCredentialMaintenance;
  const op = plan.operation;
  if (!active || active.status !== "authorized_unconsumed" || active.consumed !== false
      || active.planSha256 !== sha(planBytes) || active.planFile !== planFile
      || JSON.stringify(active.operation) !== JSON.stringify(op)) throw new Error("maintenance admission refused");
  const reviewBytes = fs.readFileSync(active.reviewFile), review = JSON.parse(reviewBytes);
  if (sha(reviewBytes) !== active.reviewSha256 || review.independent !== true
      || review.result !== "READY_FOR_COORDINATOR_ACTIVATION"
      || review.snapshotSha256 !== sha(planBytes) || review.operationId !== op.operationId) {
    throw new Error("maintenance independent review refused");
  }
  if (sha(fs.readFileSync(HERE)) !== op.operatorSourceSha256
      || sha(fs.readFileSync(op.python)) !== op.pythonSha256
      || sha(fs.readFileSync(plan.ownerSource)) !== op.ownerSourceSha256) throw new Error("maintenance source drift");
  for (const pin of plan.sourcePins) {
    if (sha(fs.readFileSync(path.join(REPO, pin.file))) !== pin.sha256) throw new Error("maintenance package drift");
  }
  if (op.sourceDatabase !== path.join(REPO, ".navia/navia.sqlite3")
      || op.targetProviderId !== "minimax-cn-openai-vision"
      || op.limits.providerRequests !== 1 || op.limits.retries !== 0
      || op.limits.seconds !== 300 || op.limits.credentialReads !== 16
      || ["browser", "cookie", "userMedia"].some(k => op.limits[k] !== 0)) throw new Error("maintenance scope refused");
  const root = op.root, stat = fs.lstatSync(root), owner = read(path.join(root, "owner.json"));
  if (!stat.isDirectory() || stat.isSymbolicLink() || stat.uid !== process.getuid()
      || (stat.mode & 0o777) !== 0o700 || fs.realpathSync(root) !== root
      || owner.root !== root || owner.operationId !== op.operationId
      || owner.deleteByUtc !== op.deleteByUtc) throw new Error("maintenance root ownership refused");
  for (const script of ["scripts/verify_v3_execution_control.py", "scripts/verify_v3_stage_packet.py"]) {
    execFileSync("/usr/bin/python3", [script], { cwd: REPO, stdio: "pipe" });
  }
  const now = Date.now();
  if (now > Date.parse(plan.latestAdmissibleStartAtUtc)
      || now + 330000 >= Date.parse(plan.cleanupDeadlineUtc)
      || now + 330000 >= Date.parse(op.deleteByUtc)) throw new Error("maintenance window closed");
  const env = { PATH: path.dirname(op.python) + ":/usr/bin:/bin:/mnt/c/Windows/System32/WindowsPowerShell/v1.0",
    LANG: "C.UTF-8", LC_ALL: "C.UTF-8", HOME: root + "/home", TMPDIR: root + "/tmp",
    XDG_CACHE_HOME: root + "/cache", XDG_CONFIG_HOME: root + "/config", XDG_DATA_HOME: root + "/data",
    PYTHONNOUSERSITE: "1", PYTHONDONTWRITEBYTECODE: "1" };
  for (const key of ["WSL_INTEROP", "WSL_DISTRO_NAME", "WSLENV", "WSL2_GUI_APPS_ENABLED",
    "DISPLAY", "WAYLAND_DISPLAY", "XDG_RUNTIME_DIR", "DBUS_SESSION_BUS_ADDRESS"]) {
    if (process.env[key]) env[key] = process.env[key];
  }
  fs.writeFileSync(root + "/started.json", JSON.stringify({ operationId: op.operationId,
    atUtc: new Date().toISOString() }) + "\n", { mode: 0o600, flag: "wx" });
  active.status = "running_consumed";
  active.consumed = true;
  control.updatedAt = new Date().toISOString();
  const temporary = CONTROL + ".maintenance-" + crypto.randomUUID();
  fs.writeFileSync(temporary, JSON.stringify(control, null, 2) + "\n", { mode: 0o600, flag: "wx" });
  fs.renameSync(temporary, CONTROL);

  const tracker = createOwnedProcessTracker();
  const child = spawn(op.python, ["-I", "-B", "-c", MAINTENANCE_PROGRAM, planFile], {
    cwd: REPO, env, detached: true, stdio: ["ignore", "pipe", "pipe"] });
  let closed = false, timedOut = false, spawnError = false, outputBytes = 0;
  let termTimer, killTimer;
  const close = new Promise(resolve => {
    child.once("error", () => { spawnError = true; });
    child.once("close", (code, signal) => { closed = true; resolve({ code, signal }); });
  });
  const signalOwned = signal => { if (!closed && Number.isInteger(child.pid)) {
    try { process.kill(-child.pid, signal); } catch {}
  } };
  const stop = () => { timedOut = true; signalOwned("SIGTERM");
    killTimer ??= setTimeout(() => signalOwned("SIGKILL"), 15000); };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  try {
    tracker.track(child.pid, { label: op.operationId });
    fs.writeFileSync(root + "/child-start.json", JSON.stringify({ pid: child.pid, pgid: child.pid,
      atUtc: new Date().toISOString() }) + "\n", { mode: 0o600, flag: "wx" });
    for (const stream of [child.stdout, child.stderr]) stream.on("data", bytes => {
      outputBytes += bytes.length;
      if (outputBytes > 65536) stop();
    });
    termTimer = setTimeout(stop, op.limits.seconds * 1000);
  } catch { stop(); }
  const terminal = await close;
  clearTimeout(termTimer);
  clearTimeout(killTimer);
  process.removeListener("SIGINT", stop);
  process.removeListener("SIGTERM", stop);
  await new Promise(resolve => setTimeout(resolve, 1000));
  const sightings = tracker.leaks(), killed = tracker.killOwnedLeaks();
  if (killed.length) await new Promise(resolve => setTimeout(resolve, 1000));
  const remaining = tracker.leaks();
  tracker.stop();
  const resultFile = root + "/result.json", result = fs.existsSync(resultFile) ? read(resultFile) : null;
  const receipt = { operationId: op.operationId, ...terminal, timedOut, spawnError,
    ownedLeakSightings: sightings.length, ownedPidsKilled: killed.length, remaining: remaining.length,
    result, finishedAtUtc: new Date().toISOString() };
  fs.writeFileSync(root + "/terminal.json", JSON.stringify(receipt, null, 2) + "\n",
    { mode: 0o600, flag: "wx" });
  console.log(JSON.stringify(receipt));
  return receipt;
}

if (process.argv[1] && path.resolve(process.argv[1]) === HERE) {
  try {
    const file = process.argv.slice(2).find(arg => arg.startsWith("--plan="))?.slice(7);
    const result = await runCredentialMaintenance(file ?? "");
    process.exitCode = result.code === 0 && !result.timedOut && !result.spawnError
      && result.ownedLeakSightings === 0 && result.remaining === 0 ? 0 : 1;
  } catch {
    console.error("The bound credential maintenance did not complete.");
    process.exitCode = 1;
  }
}

