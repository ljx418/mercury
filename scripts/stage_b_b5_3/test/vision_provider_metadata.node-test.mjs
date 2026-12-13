import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { prepareOwnedVisionProviderMetadata } from "../../../apps/chrome-extension/e2e/lib/v3WpBVisibleSession/visionProvider.mjs";
import { MAINTENANCE_PROGRAM, runCredentialMaintenance } from "../provider_credential_maintenance.mjs";

const runtime = fileURLToPath(new URL("../../../services/local-runtime", import.meta.url));
const python = process.env.NAVIA_B5_TEST_RUNTIME_PYTHON ?? path.join(runtime, ".venv/bin/python");
const digest = file => createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const setup = String.raw`
import sys
sys.path.insert(0, sys.argv[1])
from navia_runtime.modules.media_companion.vision.provider_settings import VisionProviderStore
class MemorySecrets:
    storage_kind = "memory_test_only"
    def __init__(self): self.values = {}
    def set(self, reference, secret): self.values[reference] = secret
    def get(self, reference): return self.values.get(reference)
    def delete(self, reference): self.values.pop(reference, None)
s = VisionProviderStore(sys.argv[2], MemorySecrets())
pid = "minimax-cn-openai-vision"
s.upsert(pid, {"apiKey": "offline-provider-fixture-key", "model": "MiniMax-M3"})
s.update_test_status(pid, {"status": "ok"})
s.select(pid)
# An unrelated published generation must never enter the selected copy.
s.upsert("openai-responses-vision", {"apiKey": "offline-other-fixture-key"})
scenario = sys.argv[3]
with s._conn:
    if scenario == "legacy":
        s._conn.execute("UPDATE vision_providers SET secret_ref='legacy-fixture-reference' WHERE id=?", (pid,))
    elif scenario == "missing":
        s._conn.execute("DELETE FROM provider_credential_generations WHERE provider_id=?", (pid,))
    elif scenario == "retired":
        s._conn.execute("UPDATE provider_credential_generations SET state='retired' WHERE provider_id=?", (pid,))
    elif scenario == "drift":
        s._conn.execute("UPDATE provider_credential_generations SET metadata_sha256=? WHERE provider_id=?", ("0"*64, pid))
s._conn.close()
`;
const inspect = String.raw`
import sys,json
sys.path.insert(0, sys.argv[1])
from navia_runtime.modules.media_companion.vision.provider_settings import VisionProviderStore
class NoSecrets:
    storage_kind = "forbidden_test_boundary"
    def get(self, *args): raise AssertionError("metadata read reached a secret")
    set = delete = get
s = VisionProviderStore(sys.argv[2], NoSecrets())
pid = "minimax-cn-openai-vision"
print(json.dumps({"state": s.provider_credential_state(pid),
    "configurationVerified": s.verified_configuration(pid) is not None,
    "generations": s._conn.execute("SELECT COUNT(*) FROM provider_credential_generations").fetchone()[0]}))
s._conn.close()
`;

for (const scenario of ["published", "legacy", "missing", "retired", "drift"]) {
  test(`the real credential owner preserves selected metadata without upgrading ${scenario}`, () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "navia-vision-metadata-"));
    fs.chmodSync(root, 0o700);
    try {
      const source = path.join(root, "source.sqlite3");
      const made = spawnSync(python, ["-I", "-B", "-c", setup, runtime, source, scenario], { encoding: "utf8" });
      assert.equal(made.status, 0, made.stderr);
      const before = digest(source);
      const copy = () => prepareOwnedVisionProviderMetadata({ sourceDb: source, ownedRoot: root,
        run: (_executable, args, options) => spawnSync(python, args, options) });
      if (["missing", "retired"].includes(scenario)) {
        assert.throws(copy);
        assert.equal(fs.existsSync(path.join(root, "runtime/vision-providers.sqlite3")), false);
      } else {
        const result = copy();
        const checked = spawnSync(python, ["-I", "-B", "-c", inspect, runtime, result.dbPath], { encoding: "utf8" });
        assert.equal(checked.status, 0, checked.stderr);
        const facts = JSON.parse(checked.stdout);
        assert.equal(facts.configurationVerified, scenario === "published");
        assert.equal(facts.state, scenario === "published" ? "verified" : scenario === "legacy" ? "legacy" : "drift");
        assert.equal(facts.generations, scenario === "legacy" ? 0 : 1);
      }
      assert.equal(digest(source), before, "the real source database stays byte-identical");
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
}

const maintenanceFixture = String.raw`
import sys,json,sqlite3,hashlib
from pathlib import Path
sys.path.insert(0,sys.argv[1])
import navia_runtime.modules.media_companion.vision.provider_settings as owner
import httpx
root=Path(sys.argv[2])
scenario=sys.argv[3]
program=sys.argv[4]
pid="minimax-cn-openai-vision"
class MemoryVault:
    storage_kind="windows_credential_vault"
    before_legacy_read=None
    def __init__(self): self.values={}
    def get(self,reference):
        value=self.values.get(reference)
        if self.before_legacy_read is not None and reference=="vision-provider:minimax-cn-openai-vision:api-key":
            callback=self.before_legacy_read
            self.before_legacy_read=None
            callback()
        return value
    def set(self,reference,secret): self.values[reference]=secret
    def delete(self,reference): self.values.pop(reference,None)
vault=MemoryVault()
db=root/"provider.sqlite3"
store=owner.VisionProviderStore(db,vault)
store.upsert(pid,{"apiKey":"offline-current-provider-fixture-key","model":"MiniMax-M3"})
store.update_test_status(pid,{"status":"ok"})
store.select(pid)
legacy=store._public_secret_ref(pid)
vault.values[legacy]="offline-current-provider-fixture-key"
with store._conn:
    store._conn.execute("UPDATE vision_providers SET secret_ref=? WHERE id=?",(legacy,pid))
row=store._conn.execute("SELECT * FROM vision_providers WHERE id=?",(pid,)).fetchone()
fingerprint=hashlib.sha256(json.dumps(dict(row),sort_keys=True,separators=(",",":")).encode()).hexdigest()
store._conn.close()
plan={"runtimeRoot":sys.argv[1],"operation":{"operationId":"synthetic-maintenance",
    "root":str(root),"sourceDatabase":str(db),"targetProviderId":pid,
    "sourceMetadataSha256":fingerprint,"limits":{"credentialReads":16,"providerRequests":1}}}
plan_path=root/"plan.json"
plan_path.write_text(json.dumps(plan))
requests=[]
if scenario=="before-save-moved":
    def move_before_save():
        other=owner.VisionProviderStore(db,vault)
        other.upsert(pid,{"apiKey":"offline-new-user-fixture-key","model":"MiniMax-M3"})
        other._conn.close()
    vault.before_legacy_read=move_before_save
def exchange(request):
    requests.append(request)
    body=json.loads(request.content)
    assert request.method=="POST" and body["model"]=="MiniMax-M3"
    assert body["messages"][0]["content"][1]["image_url"]["url"].startswith("data:image/png;base64,")
    if scenario=="generation-moved":
        other=owner.VisionProviderStore(db,vault)
        other.upsert(pid,{"apiKey":"offline-current-provider-fixture-key","model":"MiniMax-M3"})
        other._conn.close()
    if scenario=="rate-limited": return httpx.Response(429,json={"error":"synthetic quota"})
    return httpx.Response(200,json={"model":"MiniMax-M3","choices":[{"message":{"content":json.dumps({
        "summary":"Synthetic color blocks","containsText":False,"dominantColors":["green"]})}}],
        "usage":{"prompt_tokens":1,"completion_tokens":1,"total_tokens":2}})
def transport(*,retries):
    assert retries==0
    if scenario=="http-close-refused":
        class RefusedClose(httpx.MockTransport):
            def close(self): raise RuntimeError("synthetic close refusal")
        return RefusedClose(exchange)
    return httpx.MockTransport(exchange)
owner.create_system_secret_store=lambda:vault
httpx.HTTPTransport=transport
sys.argv=["reviewed-maintenance-program",str(plan_path)]
try: exec(compile(program,"<reviewed-maintenance-program>","exec"),{"__name__":"__main__"})
except SystemExit as stopped: exit_code=stopped.code
result=json.loads((root/"result.json").read_text())
expected_requests=0 if scenario=="before-save-moved" else 1
assert len(requests)==expected_requests and result["requestAttempts"]==expected_requests
if scenario=="before-save-moved":
    assert not result["saved"] and result["credentialCalls"]["set"]==0
    assert result["credentialCalls"]["delete"]==0
    assert result["sameKeyReadback"] is None
else: assert result["saved"] and result["sameKeyReadback"]
if scenario=="http-close-refused":
    assert result["connectionsClosed"] is None and result["cleanupFailures"]
else: assert result["connectionsClosed"]
check=owner.VisionProviderStore(db,vault)
assert check.provider_credential_state(pid)=="verified"
row=check._conn.execute("SELECT test_status_json FROM vision_providers WHERE id=?",(pid,)).fetchone()
status=json.loads(row[0])["status"]
if scenario=="success":
    assert exit_code==0 and result["capabilityStatusPersisted"] and status=="ok"
    assert result["providerEndpointModelSelectionUnchanged"]
else:
    assert exit_code==1 and not result["capabilityStatusPersisted"] and status=="untested"
    assert result["failureClass"] is not None
if scenario=="rate-limited": assert result["httpStatus"]==429
check._conn.close()
print(json.dumps({"scenario":scenario,"requests":len(requests),"status":status,"ownerExit":exit_code}))
`;

for (const scenario of ["success", "rate-limited", "generation-moved", "before-save-moved", "http-close-refused"]) {
  test(`the unchanged maintenance owner settles ${scenario} with only vault and HTTP doubled`, () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "navia-credential-maintenance-"));
    fs.chmodSync(root, 0o700);
    try {
      const result = spawnSync(python, ["-I", "-B", "-c", maintenanceFixture,
        runtime, root, scenario, MAINTENANCE_PROGRAM], { encoding: "utf8", timeout: 30000 });
      assert.equal(result.status, 0, result.stderr);
    } finally { fs.rmSync(root, { recursive: true, force: true }); }
  });
}

test("an unbound maintenance entry refuses before spawning or reading credentials", async () => {
  await assert.rejects(() => runCredentialMaintenance("relative-plan.json"), /exact reviewed plan/);
});
