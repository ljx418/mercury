import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { HarnessError } from "./plan.mjs";

const COPY_VERIFIED_PROVIDER = String.raw`
import json, sqlite3, sys
source, target = sys.argv[1], sys.argv[2]
src = sqlite3.connect(f"file:{source}?mode=ro", uri=True)
src.row_factory = sqlite3.Row
src.execute("BEGIN")
selected = src.execute("SELECT selected_provider_id FROM vision_provider_settings WHERE singleton=1").fetchone()
if not selected or not selected[0]: raise SystemExit("no selected vision provider")
row = src.execute("SELECT * FROM vision_providers WHERE id=? AND enabled=1", (selected[0],)).fetchone()
if not row: raise SystemExit("selected vision provider is missing")
status = json.loads(row["test_status_json"] or "{}")
if status.get("status") != "ok": raise SystemExit("selected vision provider is not verified")
generation = None
if ":gen:" in row["secret_ref"]:
    exists = src.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='provider_credential_generations'").fetchone()
    if not exists: raise SystemExit("selected credential generation is missing")
    generation = src.execute("SELECT * FROM provider_credential_generations WHERE reference=?", (row["secret_ref"],)).fetchone()
    if not generation or generation["provider_id"] != row["id"] or generation["state"] != "published" or generation["trust_state"] != "explicit_save":
        raise SystemExit("selected credential generation is not published and trusted")
dst = sqlite3.connect(target)
with dst:
    dst.execute("CREATE TABLE vision_providers (id TEXT PRIMARY KEY, adapter_kind TEXT NOT NULL, name TEXT NOT NULL, base_url TEXT NOT NULL, model TEXT NOT NULL, secret_ref TEXT NOT NULL, secret_storage TEXT NOT NULL, test_status_json TEXT, enabled INTEGER NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)")
    dst.execute("CREATE TABLE vision_provider_settings (singleton INTEGER PRIMARY KEY CHECK(singleton=1), selected_provider_id TEXT, updated_at TEXT NOT NULL)")
    columns = ("id","adapter_kind","name","base_url","model","secret_ref","secret_storage","test_status_json","enabled","created_at","updated_at")
    dst.execute("INSERT INTO vision_providers VALUES (?,?,?,?,?,?,?,?,?,?,?)", tuple(row[name] for name in columns))
    dst.execute("INSERT INTO vision_provider_settings VALUES (1,?,?)", (row["id"], row["updated_at"]))
    if generation is not None:
        dst.execute("CREATE TABLE provider_credential_generations (reference TEXT PRIMARY KEY, provider_id TEXT NOT NULL, metadata_sha256 TEXT NOT NULL, state TEXT NOT NULL, trust_state TEXT NOT NULL, owner_pid INTEGER, owner_start TEXT, writer_token TEXT, closed_at TEXT, created_at TEXT NOT NULL, retired_at TEXT)")
        generation_columns = ("reference", "provider_id", "metadata_sha256", "state", "trust_state", "owner_pid", "owner_start", "writer_token", "closed_at", "created_at", "retired_at")
        dst.execute("INSERT INTO provider_credential_generations VALUES (?,?,?,?,?,?,?,?,?,?,?)", tuple(generation[name] for name in generation_columns))
src.close()
dst.close()
print(row["id"])
`;

export function prepareOwnedVisionProviderMetadata({ sourceDb, ownedRoot, run = spawnSync,
  expectedMetadataSha256 = process.env.NAVIA_HPREVIEW_RECIPIENT_METADATA_SHA256 }) {
  if (expectedMetadataSha256 !== undefined
      && (typeof expectedMetadataSha256 !== "string" || !/^[a-f0-9]{64}$/.test(expectedMetadataSha256))) {
    throw new HarnessError("EXTERNAL-INPUT BLOCK: the Provider metadata binding is invalid.");
  }
  if (!sourceDb || !fs.existsSync(sourceDb) || !fs.statSync(sourceDb).isFile()) {
    throw new HarnessError("EXTERNAL-INPUT BLOCK: the configured vision Provider database is missing.");
  }
  const runtimeRoot = path.join(ownedRoot, "runtime");
  fs.mkdirSync(runtimeRoot, { recursive: true, mode: 0o700 });
  const destination = path.join(runtimeRoot, "vision-providers.sqlite3");
  fs.rmSync(destination, { force: true });
  const result = run("python3", ["-c", COPY_VERIFIED_PROVIDER, sourceDb, destination], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"]
  });
  if (result.status !== 0 || !fs.existsSync(destination) || !fs.statSync(destination).isFile()) {
    fs.rmSync(destination, { force: true });
    throw new HarnessError(
      `EXTERNAL-INPUT BLOCK: no selected, verified vision Provider metadata is available (${String(result.stderr || "copy failed").trim()}).`
    );
  }
  if (expectedMetadataSha256 !== undefined) {
    let matched = false;
    let descriptor;
    try {
      descriptor = fs.openSync(destination, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
      const info = fs.fstatSync(descriptor);
      if (info.isFile() && info.uid === process.getuid() && info.nlink === 1 && info.size <= 262_144) {
        const bytes = fs.readFileSync(descriptor);
        matched = bytes.length <= 262_144 && createHash("sha256").update(bytes).digest("hex") === expectedMetadataSha256;
      }
    } catch { /* Refuse before handing the copied metadata to Runtime. */ }
    finally { if (descriptor !== undefined) fs.closeSync(descriptor); }
    if (!matched) {
      fs.rmSync(destination, { force: true });
      throw new HarnessError("EXTERNAL-INPUT BLOCK: the copied Provider metadata does not match the admitted recipient.");
    }
  }
  return { dbPath: destination, providerId: String(result.stdout).trim() };
}

const COPY_CHAT_METADATA = String.raw`
import hashlib, json, sqlite3, sys
from pathlib import Path
source, target, runtime = sys.argv[1:4]
sys.path.insert(0, runtime)
from navia_runtime.provider_settings import SettingsStore
class NoSecrets:
    storage_kind = "metadata_only_forbidden"
    def get(self, *args): raise AssertionError("metadata reached vault")
    set = delete = get
src = sqlite3.connect(Path(source).as_uri() + "?mode=ro", uri=True)
src.row_factory = sqlite3.Row
src.execute("BEGIN")
settings_columns = ("id","default_provider_id","default_model","core_provider","chat_provider_json","default_profile","profiles_json","settings_migration_json","updated_at")
cfg = src.execute("SELECT " + ",".join(settings_columns) + " FROM llm_settings WHERE id='default'").fetchone()
if cfg is None: raise ValueError("selection missing")
dst = SettingsStore(target, NoSecrets())
with dst._conn:
    dst._conn.execute("INSERT INTO llm_settings (" + ",".join(settings_columns) + ") VALUES (" + ",".join("?" for _ in settings_columns) + ")", tuple(cfg[k] for k in settings_columns))
selection = dst.resolve_chat_provider()
pid, model, core = selection["llmProviderId"], selection["model"], selection["coreProvider"]
if core != "llm_direct" or not isinstance(pid, str) or not isinstance(model, str):
    raise ValueError("selection unsupported")
columns = ("id","type","name","base_url","models_json","default_model","secret_storage","api_key_ref","test_status_json","enabled","created_at","updated_at")
row = src.execute("SELECT " + ",".join(columns) + ",(length(api_key)=0) AS no_plaintext FROM llm_providers WHERE id=? AND enabled=1", (pid,)).fetchone()
if row is None or not row["no_plaintext"] or not row["api_key_ref"] or model not in json.loads(row["models_json"]):
    raise ValueError("metadata unsupported")
generation = None
generation_columns = ("reference","provider_id","metadata_sha256","state","trust_state","owner_pid","owner_start","created_at","retired_at")
if ":gen:" in row["api_key_ref"]:
    generation = src.execute("SELECT " + ",".join(generation_columns) + " FROM llm_credential_generations WHERE reference=?", (row["api_key_ref"],)).fetchone()
    if generation is None: raise ValueError("generation missing")
try:
    with dst._conn:
        if dst._conn.execute("SELECT COUNT(*) FROM llm_providers").fetchone()[0] != 0:
            raise ValueError("target not empty")
        dst._conn.execute("INSERT INTO llm_providers (" + ",".join(columns) + ",api_key,api_key_masked) VALUES (" + ",".join("?" for _ in columns) + ",?,?)", tuple(row[k] for k in columns) + ("", None))
        if generation is not None:
            dst._conn.execute("INSERT INTO llm_credential_generations (" + ",".join(generation_columns) + ") VALUES (" + ",".join("?" for _ in generation_columns) + ")", tuple(generation[k] for k in generation_columns))
        if generation is not None and dst.verified_configuration(pid) is None:
            raise ValueError("generation not verified")
        dst.patch_settings({"defaultProviderId": pid, "defaultModel": model, "coreProvider": "llm_direct", "defaultProfile": "chat",
            "profiles": {"chat": {"coreProvider": "llm_direct", "llmProviderId": pid, "model": model, "enabled": True, "toolPolicy": {"mode": "disabled", "allowedTools": []}},
                         "agent": {"coreProvider": "llm_direct", "enabled": False, "toolPolicy": {"mode": "disabled", "allowedTools": []}}},
            "chatProvider": {"coreProvider": "llm_direct", "llmProviderId": pid, "model": model}})
    resolved = dst.resolve_chat_provider()
    if resolved != {"coreProvider": "llm_direct", "llmProviderId": pid, "model": model}:
        raise ValueError("selection changed")
    state = dst.provider_credential_state(pid)
    if state != ("verified" if generation is not None else "legacy"):
        raise ValueError("credential state changed")
    identity = SettingsStore._credential_metadata_sha256(pid, provider_type=row["type"], base_url=row["base_url"], default_model=row["default_model"], models=json.loads(row["models_json"]))
    print(json.dumps({"providerId": pid, "model": model, "credentialState": state, "recipientSha256": identity}))
finally:
    dst._conn.close()
    src.close()
`;

// Ordinary Chat preserves its existing native reference; this never creates a credential grant.
export function prepareOwnedChatProviderMetadata({ sourceDb, ownedRoot, runtimeRoot, python, run = spawnSync }) {
  const root = path.resolve(ownedRoot);
  const stat = fs.lstatSync(root);
  if (!stat.isDirectory() || stat.isSymbolicLink() || fs.realpathSync(root) !== root
      || stat.uid !== process.getuid() || (stat.mode & 0o077) !== 0
      || !path.isAbsolute(sourceDb) || !path.isAbsolute(runtimeRoot) || !path.isAbsolute(python)) {
    throw new HarnessError("EXTERNAL-INPUT BLOCK: the owned Chat metadata boundary is invalid.");
  }
  const destination = path.join(root, "chat-providers.sqlite3");
  const fd = fs.openSync(destination, "wx", 0o600);
  fs.closeSync(fd);
  try {
    const result = run(python, ["-I", "-B", "-c", COPY_CHAT_METADATA, sourceDb, destination, runtimeRoot], {
      encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 30_000, maxBuffer: 64 * 1024,
    });
    if (result.status !== 0 || result.error) throw new Error("metadata refused");
    const value = JSON.parse(result.stdout);
    if (!value || Object.keys(value).sort().join(",") !== "credentialState,model,providerId,recipientSha256"
        || !["legacy", "verified"].includes(value.credentialState)
        || typeof value.providerId !== "string" || typeof value.model !== "string"
        || !/^[a-f0-9]{64}$/.test(value.recipientSha256)) throw new Error("metadata receipt invalid");
    return { dbPath: destination, ...value };
  } catch {
    fs.rmSync(destination, { force: true });
    throw new HarnessError("EXTERNAL-INPUT BLOCK: selected Chat metadata could not be copied without credentials.");
  }
}
