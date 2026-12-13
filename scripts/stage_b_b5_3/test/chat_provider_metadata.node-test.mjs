import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { makeTempRoot } from "../lib/temp_roots.mjs";
import { prepareOwnedChatProviderMetadata } from "../../../apps/chrome-extension/e2e/lib/v3WpBVisibleSession/visionProvider.mjs";

const runtimeRoot = fileURLToPath(new URL("../../../services/local-runtime", import.meta.url));
const python = path.join(runtimeRoot, ".venv/bin/python");
const digest = file => createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const fixture = String.raw`
import sys,json
sys.path.insert(0,sys.argv[1])
from navia_runtime.provider_settings import SettingsStore
class MemorySecrets:
    storage_kind = "memory_fixture"
    def __init__(self): self.values = {}
    def get(self,k): return self.values.get(k)
    def set(self,k,v): self.values[k] = v
    def delete(self,k): self.values.pop(k,None)
s = SettingsStore(sys.argv[2], MemorySecrets())
s.import_provider({"type":"minimax","apiKey":"synthetic-fixture-value","models":["fixture-model"],"defaultModel":"fixture-model"},"selected")
s.import_provider({"type":"minimax","apiKey":"other-synthetic-value","models":["other-model"],"defaultModel":"other-model"},"unrelated")
s.patch_settings({"coreProvider":"llm_direct","defaultProviderId":"selected","defaultModel":"fixture-model","chatProvider":{"coreProvider":"llm_direct","llmProviderId":"selected","model":"fixture-model"}})
scenario = sys.argv[3]
with s._conn:
    if scenario == "legacy":
        s._conn.execute("UPDATE llm_providers SET api_key_ref='native-fixture-reference' WHERE id='selected'")
        s._conn.execute("DROP TABLE llm_credential_generations")
    elif scenario == "missing":
        s._conn.execute("DELETE FROM llm_credential_generations WHERE provider_id='selected'")
    elif scenario == "drift":
        s._conn.execute("UPDATE llm_credential_generations SET metadata_sha256=? WHERE provider_id='selected'", ("0"*64,))
    elif scenario == "retired":
        s._conn.execute("UPDATE llm_credential_generations SET state='retired' WHERE provider_id='selected'")
    elif scenario == "plaintext":
        s._conn.execute("UPDATE llm_providers SET api_key='synthetic-plaintext-not-allowed' WHERE id='selected'")
    elif scenario == "model":
        row = s._conn.execute("SELECT profiles_json FROM llm_settings WHERE id='default'").fetchone()
        profiles = json.loads(row[0]); profiles["chat"]["model"] = "foreign-model"
        s._conn.execute("UPDATE llm_settings SET profiles_json=? WHERE id='default'", (json.dumps(profiles),))
    elif scenario == "stale-chat":
        s._conn.execute("UPDATE llm_settings SET chat_provider_json=? WHERE id='default'", (json.dumps({"coreProvider":"llm_direct","llmProviderId":"unrelated","model":"other-model"}),))
    elif scenario == "migration":
        s._conn.execute("UPDATE llm_settings SET settings_migration_json='{}' WHERE id='default'")
    elif scenario == "disabled":
        s._conn.execute("UPDATE llm_providers SET enabled=0 WHERE id='selected'")
s._conn.close()
`;
const inspect = String.raw`
import sys,json
sys.path.insert(0,sys.argv[1])
from navia_runtime.provider_settings import SettingsStore
class NoSecrets:
    storage_kind="forbidden"
    def get(self,*args): raise AssertionError("vault access")
    set=delete=get
s=SettingsStore(sys.argv[2],NoSecrets())
cfg=s.resolve_chat_provider(); settings=s.get_settings()
print(json.dumps({"selection":cfg,"credentialState":s.provider_credential_state("selected"),"providers":s._conn.execute("SELECT COUNT(*) FROM llm_providers").fetchone()[0],"generations":s._conn.execute("SELECT COUNT(*) FROM llm_credential_generations").fetchone()[0],"plaintext":s._conn.execute("SELECT COUNT(*) FROM llm_providers WHERE length(api_key)>0").fetchone()[0],"agentEnabled":settings["profiles"]["agent"]["enabled"],"tools":settings["profiles"]["chat"]["toolPolicy"]}))
s._conn.close()
`;

for (const scenario of ["legacy", "verified", "missing", "drift", "retired", "plaintext", "model", "disabled", "stale-chat", "migration"]) {
  test(`Chat metadata preserves product purpose without vault calls: ${scenario}`, () => {
    const root = makeTempRoot("navia-chat-metadata-");
    const sourceDb = path.join(root, "source.sqlite3");
    try {
      const made = spawnSync(python, ["-I", "-B", "-c", fixture, runtimeRoot, sourceDb, scenario], { encoding: "utf8" });
      assert.equal(made.status, 0, made.stderr);
      const before = digest(sourceDb);
      const copy = () => prepareOwnedChatProviderMetadata({ sourceDb, ownedRoot: root, runtimeRoot, python });
      if (!["legacy", "verified", "stale-chat"].includes(scenario)) {
        assert.throws(copy, /could not be copied without credentials/);
        assert.equal(fs.existsSync(path.join(root, "chat-providers.sqlite3")), false);
      } else {
        const result = copy();
        assert.equal(result.providerId, "selected"); assert.equal(result.model, "fixture-model");
        assert.equal(result.credentialState, scenario === "legacy" ? "legacy" : "verified");
        const read = spawnSync(python, ["-I", "-B", "-c", inspect, runtimeRoot, result.dbPath], { encoding: "utf8" });
        assert.equal(read.status, 0, read.stderr);
        const facts = JSON.parse(read.stdout);
        assert.deepEqual(facts.selection, { coreProvider: "llm_direct", llmProviderId: "selected", model: "fixture-model" });
        assert.equal(facts.providers, 1); assert.equal(facts.generations, scenario === "legacy" ? 0 : 1);
        assert.equal(facts.plaintext, 0); assert.equal(facts.agentEnabled, false);
        assert.deepEqual(facts.tools, { mode: "disabled", allowedTools: [] });
        const targetBefore = digest(result.dbPath);
        assert.throws(copy, /EEXIST/);
        assert.equal(digest(result.dbPath), targetBefore);
      }
      assert.equal(digest(sourceDb), before);
    } finally { fs.rmSync(root, { recursive: true, force: true }); }
  });
}
